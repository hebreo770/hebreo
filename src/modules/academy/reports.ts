import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import type { Locale } from "@/modules/i18n/config";
import { computeCourseAccess, type CourseAccess } from "./access";
import {
  attemptsCol,
  getCourseTree,
  getProgressMap,
  getWeekOverrides,
  listCourses,
  notesCol,
} from "./repository";
import type { Lesson } from "./types";

const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);

export interface StudentReport {
  courses: CourseAccess[];
  strengths: { lessonTitle: string; percent: number }[];
  frequentErrors: { prompt: string; lessonTitle: string; times: number }[];
  attempts: { id: string; lessonTitle: string; percent: number | null; passed: boolean; finished: boolean; at: string | null }[];
  notes: { id: string; text: string; author: string; at: string | null }[];
}

/** Informe para el profesor: qué sabe hacer el alumno y qué necesita practicar. */
export async function buildStudentReport(uid: string, locale: Locale): Promise<StudentReport> {
  const [courses, progress, overrides, attemptsSnap, notesSnap] = await Promise.all([
    listCourses(false),
    getProgressMap(uid),
    getWeekOverrides(uid),
    attemptsCol().where("uid", "==", uid).orderBy("startedAt", "desc").limit(40).get(),
    notesCol().where("studentUid", "==", uid).orderBy("createdAt", "desc").limit(30).get(),
  ]);

  const lessons = new Map<string, Lesson>();
  const access: CourseAccess[] = [];
  for (const course of courses) {
    const tree = await getCourseTree(course.id);
    if (!tree) continue;
    tree.lessons.forEach((lesson) => lessons.set(lesson.id, lesson));
    access.push(computeCourseAccess(tree, progress, overrides));
  }

  const strengths = [...progress.values()]
    .filter((p) => p.passed && (p.bestPercent ?? 0) >= 90 && lessons.has(p.lessonId))
    .map((p) => ({ lessonTitle: lessons.get(p.lessonId)!.title[locale], percent: p.bestPercent ?? 0 }));

  const errorCount = new Map<string, { prompt: string; lessonTitle: string; times: number }>();
  for (const doc of attemptsSnap.docs) {
    const data = doc.data();
    const lesson = lessons.get(data.lessonId);
    if (!lesson) continue;
    for (const [questionId, answer] of Object.entries((data.answers ?? {}) as Record<string, { correct: boolean }>)) {
      if (answer.correct) continue;
      const question = lesson.quiz.questions.find((q) => q.id === questionId);
      if (!question) continue;
      const key = `${lesson.id}:${questionId}`;
      const entry = errorCount.get(key) ?? { prompt: question.prompt[locale], lessonTitle: lesson.title[locale], times: 0 };
      entry.times += 1;
      errorCount.set(key, entry);
    }
  }

  return {
    courses: access,
    strengths,
    frequentErrors: [...errorCount.values()].sort((a, b) => b.times - a.times).slice(0, 8),
    attempts: attemptsSnap.docs.slice(0, 10).map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        lessonTitle: lessons.get(data.lessonId)?.title[locale] ?? "",
        percent: data.percent ?? null,
        passed: !!data.passed,
        finished: !!data.finishedAt,
        at: iso(data.startedAt),
      };
    }),
    notes: notesSnap.docs.map((doc) => {
      const data = doc.data();
      return { id: doc.id, text: data.text, author: data.authorName, at: iso(data.createdAt) };
    }),
  };
}
