"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { requestLocale, requireUser } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { signedReadUrl } from "@/modules/media/storage";
import { logError } from "@/modules/observability/logger";
import { correctAnswerText, grade, percent, type Answer } from "./grading";
import { allowAction } from "@/modules/security/limits";
import { fromPublicAnswer, seededShuffle, toPublicQuestion, type PublicQuestion } from "./public-quiz";
import { attemptsCol, getVideo, progressCol, progressId } from "./repository";
import { isStaff, lessonAccessFor, markCompletedIfDone, refreshUserStats } from "./service";
import { WATCH_THRESHOLD, type Question } from "./types";

type Fail = { ok: false; error: string };

// ---------------- Video ----------------

export type PlaybackResult =
  | { ok: true; url: string; posterUrl: string | null; positionSec: number; durationSec: number; watchedSec: number; videoDone: boolean }
  | Fail;

/** Entrega una dirección temporal del video, solo si la lección está abierta para este usuario. */
export async function startPlayback(lessonId: string): Promise<PlaybackResult> {
  const user = await requireUser(await requestLocale());
  const found = await lessonAccessFor(user, String(lessonId));
  if (!found) return { ok: false, error: "lesson.locked" };
  const { lesson } = found.lesson;
  if (!lesson.videoId) return { ok: false, error: "lesson.videoMissing" };

  const video = await getVideo(lesson.videoId);
  if (!video || video.status !== "ready") return { ok: false, error: "lesson.videoMissing" };

  const ref = progressCol().doc(progressId(user.uid, lesson.id));
  const snap = await ref.get();
  await ref.set(
    {
      uid: user.uid,
      lessonId: lesson.id,
      courseId: lesson.courseId,
      weekId: lesson.weekId,
      durationSec: video.durationSec,
      lastBeatAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      ...(snap.exists ? {} : { watchedSec: 0, positionSec: 0, videoDone: false, attempts: 0, passed: false }),
    },
    { merge: true },
  );
  const data = snap.data() ?? {};
  return {
    ok: true,
    url: await signedReadUrl(video.key),
    posterUrl: video.thumbKey ? await signedReadUrl(video.thumbKey) : null,
    positionSec: data.videoDone ? 0 : (data.positionSec ?? 0),
    durationSec: video.durationSec,
    watchedSec: data.watchedSec ?? 0,
    videoDone: !!data.videoDone,
  };
}

const watchSchema = z.object({
  lessonId: z.string().min(1),
  positionSec: z.number().min(0).max(36_000),
  playedSec: z.number().min(0).max(600),
});

/**
 * Suma el tiempo mirado. El servidor nunca acredita más tiempo que el que pasó
 * realmente desde el aviso anterior, así que no se puede "adelantar" el progreso.
 */
export async function recordWatch(input: z.infer<typeof watchSchema>): Promise<{ videoDone: boolean; watchedSec: number } | Fail> {
  const user = await requireUser(await requestLocale());
  const parsed = watchSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "common.error" };
  const { lessonId, positionSec, playedSec } = parsed.data;
  const ref = progressCol().doc(progressId(user.uid, lessonId));

  try {
    const result = await adminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!data || !(data.lastBeatAt instanceof Timestamp)) return null;
      const duration = Number(data.durationSec) || 0;
      const elapsed = (Date.now() - data.lastBeatAt.toMillis()) / 1000;
      // El reproductor avisa cada 15 segundos (y al terminar): ráfagas de avisos seguidos no escriben nada.
      if (elapsed < 1) return { videoDone: !!data.videoDone, watchedSec: data.watchedSec ?? 0, justFinished: false };
      const credit = Math.max(0, Math.min(playedSec, elapsed + 3));
      const watchedSec = Math.min(duration, (data.watchedSec ?? 0) + credit);
      const wasDone = !!data.videoDone;
      const videoDone = wasDone || (duration > 0 && watchedSec >= duration * WATCH_THRESHOLD);
      tx.update(ref, {
        watchedSec,
        positionSec: Math.min(positionSec, duration),
        videoDone,
        lastBeatAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { videoDone, watchedSec, justFinished: videoDone && !wasDone };
    });
    if (!result) return { ok: false, error: "lesson.locked" };
    if (result.justFinished) {
      await markCompletedIfDone(user.uid, lessonId);
      await refreshUserStats(user.uid);
    }
    return { videoDone: result.videoDone, watchedSec: Math.round(result.watchedSec) };
  } catch (error) {
    logError("academy.recordWatch", error);
    return { ok: false, error: "common.error" };
  }
}

// ---------------- Evaluaciones ----------------

export interface QuestionFeedback {
  correct: boolean;
  accentNote: boolean;
  correctAnswer: string;
  explanation: string;
}

export type QuizSession =
  | {
      ok: true;
      attemptId: string;
      questions: PublicQuestion[];
      answered: Record<string, QuestionFeedback | { recorded: true }>;
      feedback: "immediate" | "end";
      remainingSec: number | null;
      attemptNumber: number;
      maxAttempts: number;
      passPercent: number;
    }
  | Fail;

const GRACE_SEC = 15;

function remaining(startedAt: Timestamp, limit: number | null): number | null {
  if (!limit) return null;
  return Math.max(0, Math.round(limit - (Date.now() - startedAt.toMillis()) / 1000));
}

/** Abre un intento nuevo o retoma el que quedó sin terminar. */
export async function startQuiz(lessonId: string): Promise<QuizSession> {
  const locale = await requestLocale();
  const user = await requireUser(locale);
  const found = await lessonAccessFor(user, String(lessonId));
  if (!found) return { ok: false, error: "lesson.locked" };
  if (!found.lesson.quizOpen) return { ok: false, error: "quiz.watchFirst" };
  const { lesson } = found.lesson;
  const quiz = lesson.quiz;
  if (quiz.questions.length === 0) return { ok: false, error: "quiz.empty" };

  const progressRef = progressCol().doc(progressId(user.uid, lesson.id));
  const progressSnap = await progressRef.get();
  const progress = progressSnap.data() ?? {};

  // Retomar un intento abierto que todavía tiene tiempo.
  if (progress.openAttemptId) {
    const open = await attemptsCol().doc(progress.openAttemptId).get();
    const data = open.data();
    if (data && !data.finishedAt) {
      const left = remaining(data.startedAt, quiz.timeLimitSec);
      if (left === null || left > 0) {
        return buildSession(open.id, data, lesson.quiz, locale, left, progress.attempts ?? 1);
      }
      // Se le acabó el tiempo sin entregar: se cierra con lo que alcanzó a responder.
      await finishQuiz(open.id);
    }
  }

  const used = progress.attempts ?? 0;
  if (quiz.maxAttempts > 0 && used >= quiz.maxAttempts && !isStaff(user)) {
    return { ok: false, error: "quiz.noAttempts" };
  }
  if (!(await allowAction(user.uid, "quiz"))) return { ok: false, error: "common.tooMany" };

  const ref = attemptsCol().doc();
  const order = quiz.shuffle ? seededShuffle(quiz.questions.map((q) => q.id), ref.id) : quiz.questions.map((q) => q.id);
  const attempt = {
    uid: user.uid,
    lessonId: lesson.id,
    courseId: lesson.courseId,
    weekId: lesson.weekId,
    questionOrder: order,
    answers: {},
    startedAt: Timestamp.now(),
    finishedAt: null,
  };
  await ref.set(attempt);
  await progressRef.set(
    {
      uid: user.uid,
      lessonId: lesson.id,
      courseId: lesson.courseId,
      weekId: lesson.weekId,
      attempts: used + 1,
      openAttemptId: ref.id,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
  return buildSession(ref.id, attempt, quiz, locale, quiz.timeLimitSec, used + 1);
}

function buildSession(
  attemptId: string,
  data: FirebaseFirestore.DocumentData,
  quiz: { questions: Question[]; shuffle: boolean; feedback: "immediate" | "end"; maxAttempts: number; passPercent: number },
  locale: "he" | "es",
  remainingSec: number | null,
  attemptNumber: number,
): QuizSession {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const order = (data.questionOrder as string[]).filter((id) => byId.has(id));
  const answered: Record<string, QuestionFeedback | { recorded: true }> = {};
  for (const [qid, value] of Object.entries((data.answers ?? {}) as Record<string, { correct: boolean; accentNote: boolean }>)) {
    const question = byId.get(qid);
    if (!question) continue;
    answered[qid] = quiz.feedback === "immediate" ? feedbackFor(question, value, locale) : { recorded: true };
  }
  return {
    ok: true,
    attemptId,
    questions: order.map((id) => toPublicQuestion(byId.get(id)!, locale, attemptId, quiz.shuffle)),
    answered,
    feedback: quiz.feedback,
    remainingSec,
    attemptNumber,
    maxAttempts: quiz.maxAttempts,
    passPercent: quiz.passPercent,
  };
}

function feedbackFor(question: Question, result: { correct: boolean; accentNote: boolean }, locale: "he" | "es"): QuestionFeedback {
  return {
    correct: result.correct,
    accentNote: result.accentNote,
    correctAnswer: correctAnswerText(question),
    explanation: question.explanation[locale],
  };
}

const answerSchema = z.union([
  z.object({ kind: z.literal("option"), optionId: z.string().max(100) }),
  z.object({ kind: z.literal("text"), text: z.string().max(300) }),
  z.object({ kind: z.literal("order"), tokens: z.array(z.string().max(100)).max(40) }),
  z.object({ kind: z.literal("match"), pairs: z.record(z.string(), z.string()) }),
]);

async function loadAttempt(attemptId: string, uid: string) {
  const ref = attemptsCol().doc(String(attemptId));
  const snap = await ref.get();
  const data = snap.data();
  if (!data || data.uid !== uid) return null;
  return { ref, data };
}

async function quizFor(lessonId: string) {
  const { getLessonCourseId, getCourseTree } = await import("./repository");
  const courseId = await getLessonCourseId(lessonId);
  const tree = courseId ? await getCourseTree(courseId) : null;
  return tree?.lessons.find((l) => l.id === lessonId)?.quiz ?? null;
}

/** Corrige una respuesta en el servidor. Cada pregunta se responde una sola vez por intento. */
export async function answerQuestion(
  attemptId: string,
  questionId: string,
  answer: Answer,
): Promise<{ ok: true; result: QuestionFeedback | { recorded: true } } | Fail> {
  const locale = await requestLocale();
  const user = await requireUser(locale);
  const parsedAnswer = answerSchema.safeParse(answer);
  if (!parsedAnswer.success) return { ok: false, error: "common.error" };

  const attempt = await loadAttempt(attemptId, user.uid);
  if (!attempt) return { ok: false, error: "common.error" };
  const quiz = await quizFor(attempt.data.lessonId);
  const question = quiz?.questions.find((q) => q.id === questionId);
  if (!quiz || !question) return { ok: false, error: "common.error" };

  try {
    const outcome = await adminDb().runTransaction(async (tx) => {
      const snap = await tx.get(attempt.ref);
      const data = snap.data()!;
      if (data.finishedAt) return "finished" as const;
      const left = remaining(data.startedAt, quiz.timeLimitSec);
      if (left !== null && left + GRACE_SEC <= 0) return "timeout" as const;
      if (data.answers?.[questionId]) return "repeated" as const;
      // El navegador manda códigos; se traducen a las opciones reales antes de corregir.
      const real = fromPublicAnswer(question, parsedAnswer.data, attempt.ref.id);
      const result = grade(question, real);
      tx.update(attempt.ref, { [`answers.${questionId}`]: { ...result, answer: real } });
      return result;
    });
    if (outcome === "finished" || outcome === "timeout") return { ok: false, error: "quiz.timeUp" };
    if (outcome === "repeated") return { ok: false, error: "quiz.alreadyAnswered" };
    return {
      ok: true,
      result: quiz.feedback === "immediate" ? feedbackFor(question, outcome, locale) : { recorded: true },
    };
  } catch (error) {
    logError("academy.answerQuestion", error);
    return { ok: false, error: "common.error" };
  }
}

export interface QuizSummary {
  ok: true;
  percent: number;
  passed: boolean;
  correct: number;
  total: number;
  passPercent: number;
  attemptsLeft: number | null;
  review: { questionId: string; prompt: string; feedback: QuestionFeedback }[];
}

/** Cierra el intento: las preguntas sin responder cuentan como incorrectas. */
export async function finishQuiz(attemptId: string): Promise<QuizSummary | Fail> {
  const locale = await requestLocale();
  const user = await requireUser(locale);
  const attempt = await loadAttempt(attemptId, user.uid);
  if (!attempt) return { ok: false, error: "common.error" };
  const quiz = await quizFor(attempt.data.lessonId);
  if (!quiz) return { ok: false, error: "common.error" };

  const answers = (attempt.data.answers ?? {}) as Record<string, { correct: boolean; accentNote: boolean }>;
  const questions = (attempt.data.questionOrder as string[])
    .map((id) => quiz.questions.find((q) => q.id === id))
    .filter((q): q is Question => !!q);
  const correct = questions.filter((q) => answers[q.id]?.correct).length;
  const score = percent(correct, questions.length);
  const passed = score >= quiz.passPercent;

  const progressRef = progressCol().doc(progressId(user.uid, attempt.data.lessonId));
  try {
    await adminDb().runTransaction(async (tx) => {
      const [attemptSnap, progressSnap] = await Promise.all([tx.get(attempt.ref), tx.get(progressRef)]);
      if (attemptSnap.data()?.finishedAt) return;
      const startedAt = attemptSnap.data()!.startedAt as Timestamp;
      tx.update(attempt.ref, {
        finishedAt: FieldValue.serverTimestamp(),
        correct,
        total: questions.length,
        percent: score,
        passed,
        durationSec: Math.round((Date.now() - startedAt.toMillis()) / 1000),
      });
      const progress = progressSnap.data() ?? {};
      tx.set(
        progressRef,
        {
          bestPercent: Math.max(progress.bestPercent ?? 0, score),
          passed: !!progress.passed || passed,
          openAttemptId: null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    });
    await markCompletedIfDone(user.uid, attempt.data.lessonId);
    await refreshUserStats(user.uid);
  } catch (error) {
    logError("academy.finishQuiz", error);
    return { ok: false, error: "common.error" };
  }

  const used = (await progressRef.get()).data()?.attempts ?? 1;
  return {
    ok: true,
    percent: score,
    passed,
    correct,
    total: questions.length,
    passPercent: quiz.passPercent,
    attemptsLeft: quiz.maxAttempts > 0 ? Math.max(0, quiz.maxAttempts - used) : null,
    review: questions.map((q) => ({
      questionId: q.id,
      prompt: q.prompt[locale],
      feedback: feedbackFor(q, answers[q.id] ?? { correct: false, accentNote: false }, locale),
    })),
  };
}
