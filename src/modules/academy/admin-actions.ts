"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { MAX_CITY_STEPS, cityReady, type LessonCity } from "@/modules/game/lessonMissions";
import { PLACES } from "@/modules/game/places";
import { isCharacter } from "@/modules/game/three/assets";
import { signedUploadUrl, storedSize, removeStored } from "@/modules/media/storage";
import { logError } from "@/modules/observability/logger";
import { writeAudit } from "@/modules/users/repository";
import type { ActionState } from "@/modules/users/actions";
import {
  COURSES_TAG,
  courseTag,
  coursesCol,
  lessonsCol,
  toLesson,
  videosCol,
  weeksCol,
} from "./repository";
import { DEFAULT_QUIZ, LEVELS, QUESTION_TYPES, type Question } from "./types";

async function requireAdmin() {
  return requireRole(await requestLocale(), ["admin"]);
}

function refresh(courseId?: string) {
  updateTag(COURSES_TAG);
  if (courseId) updateTag(courseTag(courseId));
  revalidatePath("/[lang]/panel", "layout");
}

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1).max(max);
const bilingual = (form: FormData, name: string) => ({
  es: String(form.get(`${name}_es`) ?? ""),
  he: String(form.get(`${name}_he`) ?? ""),
});

async function run(scope: string, work: () => Promise<void>): Promise<ActionState> {
  try {
    await work();
    return { status: "ok" };
  } catch (error) {
    logError(scope, error);
    return { status: "error", error: "common.error" };
  }
}

// ---------------- Cursos ----------------

const courseSchema = z.object({
  title: z.object({ es: required(120), he: required(120) }),
  description: z.object({ es: text(1000), he: text(1000) }),
  level: z.enum(LEVELS),
  status: z.enum(["draft", "published"]),
  unlockMode: z.enum(["auto", "manual"]),
  requireVideo: z.boolean(),
  requirePass: z.boolean(),
});

function parseCourse(form: FormData) {
  return courseSchema.safeParse({
    title: bilingual(form, "title"),
    description: bilingual(form, "description"),
    level: form.get("level"),
    status: form.get("status") ?? "draft",
    unlockMode: form.get("unlockMode") ?? "auto",
    requireVideo: form.get("requireVideo") === "on",
    requirePass: form.get("requirePass") === "on",
  });
}

export async function createCourseAction(_: ActionState, form: FormData): Promise<ActionState & { id?: string }> {
  const admin = await requireAdmin();
  const parsed = parseCourse(form);
  if (!parsed.success) return { status: "error", error: "admin.errorRequired" };
  const ref = coursesCol().doc();
  const result = await run("admin.createCourse", async () => {
    const count = (await coursesCol().count().get()).data().count;
    await ref.set({ ...parsed.data, order: count, createdAt: FieldValue.serverTimestamp() });
    await writeAudit({ actorUid: admin.uid, action: "course.create", target: ref.id });
  });
  refresh(ref.id);
  return { ...result, id: ref.id };
}

export async function updateCourseAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const id = String(form.get("courseId"));
  const parsed = parseCourse(form);
  if (!parsed.success) return { status: "error", error: "admin.errorRequired" };
  const result = await run("admin.updateCourse", async () => {
    await coursesCol().doc(id).update(parsed.data);
    await writeAudit({ actorUid: admin.uid, action: "course.update", target: id });
  });
  refresh(id);
  return result;
}

// ---------------- Semanas ----------------

export async function addWeekAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const courseId = String(form.get("courseId"));
  const title = z.object({ es: required(120), he: required(120) }).safeParse(bilingual(form, "title"));
  if (!title.success) return { status: "error", error: "admin.errorRequired" };
  const result = await run("admin.addWeek", async () => {
    const count = (await weeksCol(courseId).count().get()).data().count;
    await weeksCol(courseId).add({ title: title.data, order: count, status: "draft" });
  });
  refresh(courseId);
  return result;
}

export async function updateWeekAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const courseId = String(form.get("courseId"));
  const weekId = String(form.get("weekId"));
  const parsed = z
    .object({ title: z.object({ es: required(120), he: required(120) }), status: z.enum(["draft", "published"]) })
    .safeParse({ title: bilingual(form, "title"), status: form.get("status") });
  if (!parsed.success) return { status: "error", error: "admin.errorRequired" };
  const result = await run("admin.updateWeek", () => weeksCol(courseId).doc(weekId).update(parsed.data).then(() => {}));
  refresh(courseId);
  return result;
}

/** Sube o baja un elemento intercambiando su posición con el vecino. */
async function swapOrder(
  items: { id: string; order: number; ref: FirebaseFirestore.DocumentReference }[],
  id: string,
  direction: "up" | "down",
) {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((item) => item.id === id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= sorted.length) return;
  [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
  // Cada documento se escribe una sola vez, con su posición final.
  const batch = coursesCol().firestore.batch();
  sorted.forEach((item, i) => batch.update(item.ref, { order: i }));
  await batch.commit();
}

export async function moveWeekAction(form: FormData) {
  await requireAdmin();
  const courseId = String(form.get("courseId"));
  const snap = await weeksCol(courseId).get();
  await swapOrder(
    snap.docs.map((d) => ({ id: d.id, order: d.data().order ?? 0, ref: d.ref })),
    String(form.get("weekId")),
    form.get("direction") === "up" ? "up" : "down",
  );
  refresh(courseId);
}

export async function deleteWeekAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const courseId = String(form.get("courseId"));
  const weekId = String(form.get("weekId"));
  const lessons = await lessonsCol().where("weekId", "==", weekId).limit(1).get();
  if (!lessons.empty) return { status: "error", error: "admin.errorWeekNotEmpty" };
  const result = await run("admin.deleteWeek", () => weeksCol(courseId).doc(weekId).delete().then(() => {}));
  refresh(courseId);
  return result;
}

// ---------------- Lecciones ----------------

export async function addLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const courseId = String(form.get("courseId"));
  const weekId = String(form.get("weekId"));
  const title = z.object({ es: required(120), he: required(120) }).safeParse(bilingual(form, "title"));
  if (!title.success) return { status: "error", error: "admin.errorRequired" };
  const result = await run("admin.addLesson", async () => {
    const count = (await lessonsCol().where("weekId", "==", weekId).count().get()).data().count;
    await lessonsCol().add({
      courseId,
      weekId,
      order: count,
      title: title.data,
      description: { es: "", he: "" },
      videoId: null,
      materials: [],
      status: "draft",
      quiz: DEFAULT_QUIZ,
    });
  });
  refresh(courseId);
  return result;
}

export async function moveLessonAction(form: FormData) {
  await requireAdmin();
  const lessonId = String(form.get("lessonId"));
  const lesson = toLesson(await lessonsCol().doc(lessonId).get());
  const siblings = await lessonsCol().where("weekId", "==", lesson.weekId).get();
  await swapOrder(
    siblings.docs.map((d) => ({ id: d.id, order: d.data().order ?? 0, ref: d.ref })),
    lessonId,
    form.get("direction") === "up" ? "up" : "down",
  );
  refresh(lesson.courseId);
}

const materialsSchema = z.array(z.object({ label: required(120), url: z.url().max(500) })).max(20);

/** Los materiales se escriben uno por línea: "Texto | https://..." */
function parseMaterials(raw: string) {
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [label, url] = line.split("|").map((part) => part.trim());
      return { label: url ? label : label, url: url ?? label };
    });
}

export async function updateLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const lessonId = String(form.get("lessonId"));
  const parsed = z
    .object({
      title: z.object({ es: required(120), he: required(120) }),
      description: z.object({ es: text(2000), he: text(2000) }),
      videoId: z.string().max(100).nullable(),
      status: z.enum(["draft", "published"]),
      materials: materialsSchema,
    })
    .safeParse({
      title: bilingual(form, "title"),
      description: bilingual(form, "description"),
      videoId: String(form.get("videoId") ?? "") || null,
      status: form.get("status"),
      materials: parseMaterials(String(form.get("materials") ?? "")),
    });
  if (!parsed.success) {
    const materialIssue = parsed.error.issues.some((issue) => issue.path[0] === "materials");
    return { status: "error", error: materialIssue ? "admin.errorMaterials" : "admin.errorRequired" };
  }
  const ref = lessonsCol().doc(lessonId);
  const courseId = (await ref.get()).data()?.courseId as string;
  const result = await run("admin.updateLesson", async () => {
    await ref.update(parsed.data);
    await writeAudit({ actorUid: admin.uid, action: "lesson.update", target: lessonId });
  });
  refresh(courseId);
  return result;
}

/**
 * "En la ciudad" de una lección: con esto el juego arma solo una misión.
 * Si se activa, tiene que tener lugar, personaje y al menos un intercambio completo.
 */
export async function saveLessonCityAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const lessonId = String(form.get("lessonId") ?? "");
  if (!lessonId || lessonId.includes("/")) return { status: "error", error: "common.error" };
  const text = (name: string, max = 300) => String(form.get(name) ?? "").trim().slice(0, max);
  const steps = Array.from({ length: MAX_CITY_STEPS }, (_, i) => {
    const n = i + 1;
    return {
      npc: text(`step${n}_npc`, 200),
      npcHe: text(`step${n}_npcHe`, 200),
      goal: { es: text(`step${n}_goal_es`, 120), he: text(`step${n}_goal_he`, 120) },
      answer: text(`step${n}_answer`, 200),
      keywords: text(`step${n}_keywords`, 200).split(",").map((k) => k.trim()).filter(Boolean).slice(0, 12),
    };
  }).filter((step) => step.npc || step.answer);
  const placeId = text("placeId", 40);
  const npcModel = text("npcModel", 20);
  const city: LessonCity = {
    enabled: form.get("enabled") === "on",
    placeId: PLACES.some((p) => p.id === placeId && p.id !== "plaza") ? placeId : "",
    npcName: text("npcName", 40),
    npcRole: { es: text("npcRole_es", 80), he: text("npcRole_he", 80) },
    npcModel: isCharacter(npcModel) ? npcModel : "",
    intro: { es: text("intro_es", 600), he: text("intro_he", 600) },
    outro: { es: text("outro_es", 600), he: text("outro_he", 600) },
    steps,
  };
  if (city.enabled && !cityReady(city)) return { status: "error", error: "cityEdit.errorIncomplete" };
  if (city.steps.some((s) => (s.npc && !s.answer) || (!s.npc && s.answer))) return { status: "error", error: "cityEdit.errorStep" };
  const ref = lessonsCol().doc(lessonId);
  const courseId = (await ref.get()).data()?.courseId as string | undefined;
  if (!courseId) return { status: "error", error: "common.error" };
  const result = await run("admin.saveLessonCity", async () => {
    await ref.update({ city });
    await writeAudit({ actorUid: admin.uid, action: "lesson.city", target: lessonId, detail: city.enabled ? city.placeId : "off" });
  });
  refresh(courseId);
  return result;
}

export async function deleteLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const lessonId = String(form.get("lessonId"));
  const ref = lessonsCol().doc(lessonId);
  const courseId = (await ref.get()).data()?.courseId as string;
  const result = await run("admin.deleteLesson", async () => {
    await ref.delete();
    await writeAudit({ actorUid: admin.uid, action: "lesson.delete", target: lessonId });
  });
  refresh(courseId);
  return result;
}

// ---------------- Evaluaciones ----------------

const bilingualSchema = z.object({ es: text(500), he: text(500) });
const questionSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1),
    type: z.enum(["choice", "translate", "listen"]),
    prompt: bilingualSchema,
    explanation: bilingualSchema,
    speak: text(300).optional(),
    options: z.array(z.object({ id: z.string().min(1), text: required(200) })).min(2).max(8),
    correctOptionId: z.string().min(1),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("fill"),
    prompt: bilingualSchema,
    explanation: bilingualSchema,
    sentence: required(300).refine((s) => s.includes("___")),
    accepted: z.array(required(100)).min(1).max(10),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("order"),
    prompt: bilingualSchema,
    explanation: bilingualSchema,
    answer: required(300).refine((s) => s.split(/\s+/).length >= 2),
  }),
  z.object({
    id: z.string().min(1),
    type: z.literal("match"),
    prompt: bilingualSchema,
    explanation: bilingualSchema,
    pairs: z.array(z.object({ id: z.string().min(1), left: required(120), right: required(120) })).min(2).max(10),
  }),
]);

const quizSchema = z.object({
  passPercent: z.number().int().min(0).max(100),
  maxAttempts: z.number().int().min(0).max(50),
  timeLimitSec: z.number().int().min(30).max(7200).nullable(),
  shuffle: z.boolean(),
  feedback: z.enum(["immediate", "end"]),
  questions: z.array(questionSchema).max(50),
});

/** Guarda la evaluación completa. El editor la envía como un único bloque. */
export async function saveQuizAction(lessonId: string, quiz: unknown): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = quizSchema.safeParse(quiz);
  if (!parsed.success) return { status: "error", error: "quizEditor.errorInvalid" };
  const broken = parsed.data.questions.some(
    (q) => "correctOptionId" in q && !q.options.some((o) => o.id === q.correctOptionId),
  );
  if (broken) return { status: "error", error: "quizEditor.errorCorrect" };
  if (!parsed.data.questions.every((q) => QUESTION_TYPES.includes(q.type))) {
    return { status: "error", error: "quizEditor.errorInvalid" };
  }

  const ref = lessonsCol().doc(String(lessonId));
  const courseId = (await ref.get()).data()?.courseId as string | undefined;
  if (!courseId) return { status: "error", error: "common.error" };
  const result = await run("admin.saveQuiz", async () => {
    await ref.update({ quiz: parsed.data as { questions: Question[] } });
    await writeAudit({ actorUid: admin.uid, action: "quiz.save", target: lessonId });
  });
  refresh(courseId);
  return result;
}

// ---------------- Videos ----------------

const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

const uploadSchema = z.object({
  title: required(120),
  contentType: z.enum(Object.keys(VIDEO_TYPES) as [string, ...string[]]),
  sizeBytes: z.number().int().positive().max(MAX_VIDEO_BYTES),
});

export type UploadTicket =
  | { ok: true; videoId: string; uploadUrl: string; thumbUploadUrl: string }
  | { ok: false; error: string };

/** Prepara la subida: el archivo va directo del navegador al almacenamiento, sin pasar por el servidor. */
export async function createVideoUploadAction(input: z.infer<typeof uploadSchema>): Promise<UploadTicket> {
  const admin = await requireAdmin();
  const parsed = uploadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: input.sizeBytes > MAX_VIDEO_BYTES ? "videos.errorSize" : "videos.errorType" };
  }
  const ref = videosCol().doc();
  const key = `videos/${ref.id}/video.${VIDEO_TYPES[parsed.data.contentType]}`;
  const thumbKey = `videos/${ref.id}/thumb.jpg`;
  try {
    await ref.set({
      title: parsed.data.title,
      key,
      thumbKey: null,
      contentType: parsed.data.contentType,
      sizeBytes: parsed.data.sizeBytes,
      durationSec: 0,
      status: "uploading",
      uploadedBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    return {
      ok: true,
      videoId: ref.id,
      uploadUrl: await signedUploadUrl(key),
      thumbUploadUrl: await signedUploadUrl(thumbKey),
    };
  } catch (error) {
    logError("admin.createVideoUpload", error);
    return { ok: false, error: "common.error" };
  }
}

/** Confirma que el archivo llegó completo antes de habilitarlo. */
export async function completeVideoUploadAction(input: {
  videoId: string;
  durationSec: number;
  hasThumb: boolean;
}): Promise<ActionState> {
  const admin = await requireAdmin();
  const ref = videosCol().doc(String(input.videoId));
  const data = (await ref.get()).data();
  if (!data) return { status: "error", error: "common.error" };
  const size = await storedSize(data.key);
  if (size === null || size !== data.sizeBytes) return { status: "error", error: "videos.errorIncomplete" };
  const duration = Number(input.durationSec);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 4 * 3600) {
    return { status: "error", error: "videos.errorDuration" };
  }
  const thumbKey = `videos/${ref.id}/thumb.jpg`;
  const hasThumb = input.hasThumb && (await storedSize(thumbKey)) !== null;
  await ref.update({ status: "ready", durationSec: Math.round(duration), thumbKey: hasThumb ? thumbKey : null });
  await writeAudit({ actorUid: admin.uid, action: "video.upload", target: ref.id });
  revalidatePath("/[lang]/panel/admin", "layout");
  return { status: "ok" };
}

export async function renameVideoAction(_: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const title = required(120).safeParse(form.get("title"));
  if (!title.success) return { status: "error", error: "admin.errorRequired" };
  const result = await run("admin.renameVideo", () =>
    videosCol().doc(String(form.get("videoId"))).update({ title: title.data }).then(() => {}),
  );
  revalidatePath("/[lang]/panel/admin", "layout");
  return result;
}

/**
 * Elige en qué lección se muestra un video (un video por lección). El video aparece arriba de la
 * lección y, si el curso lo pide, la evaluación se habilita cuando el alumno lo termina de ver.
 * lessonId vacío = el video deja de usarse en las lecciones.
 */
export async function assignVideoToLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const videoId = String(form.get("videoId") ?? "");
  const lessonId = String(form.get("lessonId") ?? "");
  if (!videoId || videoId.includes("/") || lessonId.includes("/")) return { status: "error", error: "common.error" };
  const video = (await videosCol().doc(videoId).get()).data();
  if (!video || video.status !== "ready") return { status: "error", error: "videos.errorNotReady" };
  const target = lessonId ? await lessonsCol().doc(lessonId).get() : null;
  if (lessonId && !target?.exists) return { status: "error", error: "common.error" };
  const previous = await lessonsCol().where("videoId", "==", videoId).get();
  const courses = new Set<string>();
  const result = await run("admin.assignVideo", async () => {
    const batch = adminDb().batch();
    for (const doc of previous.docs) {
      if (doc.id === lessonId) continue;
      batch.update(doc.ref, { videoId: null });
      courses.add(doc.data().courseId as string);
    }
    if (target) {
      batch.update(target.ref, { videoId });
      courses.add(target.data()?.courseId as string);
    }
    await batch.commit();
    await writeAudit({ actorUid: admin.uid, action: "video.assign", target: videoId, detail: lessonId || "-" });
  });
  for (const courseId of courses) refresh(courseId);
  if (courses.size === 0) refresh();
  return result;
}

export async function deleteVideoAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const videoId = String(form.get("videoId"));
  const used = await lessonsCol().where("videoId", "==", videoId).limit(1).get();
  if (!used.empty) return { status: "error", error: "videos.errorInUse" };
  const ref = videosCol().doc(videoId);
  const data = (await ref.get()).data();
  const result = await run("admin.deleteVideo", async () => {
    if (data?.key) await removeStored(data.key);
    if (data?.thumbKey) await removeStored(data.thumbKey);
    await ref.delete();
    await writeAudit({ actorUid: admin.uid, action: "video.delete", target: videoId });
  });
  revalidatePath("/[lang]/panel/admin", "layout");
  return result;
}
