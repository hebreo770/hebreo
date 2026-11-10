import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { after } from "next/server";
import { issueIfComplete } from "@/modules/certificates/service";
import { notify } from "@/modules/notify/service";
import { logError } from "@/modules/observability/logger";
import { getUser, type AppUser } from "@/modules/users/repository";
import { entitlementsFor } from "@/modules/billing/repository";
import { adminDb } from "@/modules/firebase/admin";
import { computeCourseAccess, findLesson, lessonCompleted, type CourseAccess } from "./access";
import {
  getCourseTree,
  getLessonCourseId,
  getProgressMap,
  getWeekOverrides,
  listCourses,
  progressCol,
} from "./repository";

export const isStaff = (user: AppUser) => user.role === "teacher" || user.role === "admin";

/** Qué puede ver un alumno de un curso, con su progreso aplicado. */
export async function courseAccessFor(user: AppUser, courseId: string): Promise<CourseAccess | null> {
  const tree = await getCourseTree(courseId);
  if (!tree || (tree.course.status !== "published" && !isStaff(user))) return null;
  const [progress, overrides, entitlements] = await Promise.all([
    getProgressMap(user.uid, courseId),
    getWeekOverrides(user.uid),
    entitlementsFor(user),
  ]);
  return computeCourseAccess(tree, progress, overrides, isStaff(user), entitlements.limits.courseWeeks);
}

/** Busca una lección y comprueba que el usuario tenga permiso de verla. */
export async function lessonAccessFor(user: AppUser, lessonId: string) {
  const courseId = await getLessonCourseId(lessonId);
  if (!courseId) return null;
  const access = await courseAccessFor(user, courseId);
  if (!access) return null;
  const found = findLesson(access, lessonId);
  if (!found || !found.week.unlocked || found.lesson.state === "locked") return null;
  return { access, ...found };
}

/** Recalcula el resumen que ve el profesor en la lista de alumnos. */
export async function refreshUserStats(uid: string) {
  const [courses, progress] = await Promise.all([listCourses(false), getProgressMap(uid)]);
  let completed = 0;
  for (const course of courses) {
    const tree = await getCourseTree(course.id);
    if (!tree) continue;
    for (const lesson of tree.lessons) {
      const p = progress.get(lesson.id) ?? null;
      if (p && lessonCompleted(tree.course, lesson, p)) completed += 1;
    }
  }
  const scores = [...progress.values()].map((p) => p.bestPercent).filter((v): v is number => v !== null);
  await adminDb().collection("users").doc(uid).update({
    stats: {
      completedLessons: completed,
      quizAverage: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      lastActivityAt: FieldValue.serverTimestamp(),
    },
  });
}

/** Marca la lección como terminada la primera vez que se cumplen todas las condiciones. */
export async function markCompletedIfDone(uid: string, lessonId: string) {
  const courseId = await getLessonCourseId(lessonId);
  if (!courseId) return;
  const tree = await getCourseTree(courseId);
  const lesson = tree?.lessons.find((l) => l.id === lessonId);
  if (!tree || !lesson) return;
  const ref = progressCol().doc(`${uid}__${lessonId}`);
  const snap = await ref.get();
  const data = snap.data();
  if (!data || data.completedAt) return;
  const progress = (await getProgressMap(uid, courseId)).get(lessonId) ?? null;
  if (lessonCompleted(tree.course, lesson, progress)) {
    await ref.update({ completedAt: FieldValue.serverTimestamp() });
    // Después de responder: avisar si se abrió una semana y emitir el certificado si terminó el curso.
    after(() => afterLessonCompleted(uid, courseId, lesson.weekId).catch((error) => logError("academy.afterLesson", error)));
  }
}

async function afterLessonCompleted(uid: string, courseId: string, weekId: string) {
  const user = await getUser(uid);
  if (!user) return;
  const access = await courseAccessFor(user, courseId);
  if (!access) return;
  const index = access.weeks.findIndex((w) => w.week.id === weekId);
  const next = access.weeks[index + 1];
  if (index >= 0 && access.weeks[index].completed && next?.unlocked && !next.lessons.some((l) => l.progress)) {
    await notify(uid, "week_unlocked", { week_es: next.week.title.es, week_he: next.week.title.he }, `/panel/curso/${courseId}`);
  }
  if (access.completedLessons === access.totalLessons) await issueIfComplete(uid, courseId);
}
