import "server-only";
import { toLessonCity } from "@/modules/game/lessonMissions";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { cached } from "@/modules/cache";
import { adminDb } from "@/modules/firebase/admin";
import type { CourseTree } from "./access";
import {
  DEFAULT_QUIZ,
  type Bilingual,
  type Course,
  type Lesson,
  type LessonProgress,
  type Video,
  type Week,
  type WeekOverride,
} from "./types";

const db = () => adminDb();
export const coursesCol = () => db().collection("courses");
export const weeksCol = (courseId: string) => coursesCol().doc(courseId).collection("weeks");
export const lessonsCol = () => db().collection("lessons");
export const videosCol = () => db().collection("videos");
export const progressCol = () => db().collection("progress");
export const attemptsCol = () => db().collection("attempts");
export const accessCol = () => db().collection("access");
export const notesCol = () => db().collection("notes");

export const progressId = (uid: string, lessonId: string) => `${uid}__${lessonId}`;

// Etiquetas de caché: la estructura de los cursos cambia poco y se lee mucho.
export const COURSES_TAG = "courses";
export const courseTag = (courseId: string) => `course-${courseId}`;

const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);
const bilingual = (value: unknown): Bilingual => {
  const v = (value ?? {}) as Partial<Bilingual>;
  return { es: v.es ?? "", he: v.he ?? "" };
};

export function toCourse(snap: DocumentSnapshot): Course {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    level: d.level ?? "A1",
    title: bilingual(d.title),
    description: bilingual(d.description),
    status: d.status === "published" ? "published" : "draft",
    order: d.order ?? 0,
    unlockMode: d.unlockMode === "manual" ? "manual" : "auto",
    requireVideo: d.requireVideo !== false,
    requirePass: d.requirePass !== false,
  };
}

export function toWeek(snap: DocumentSnapshot, courseId: string): Week {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    courseId,
    title: bilingual(d.title),
    order: d.order ?? 0,
    status: d.status === "published" ? "published" : "draft",
  };
}

export function toLesson(snap: DocumentSnapshot): Lesson {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    courseId: d.courseId,
    weekId: d.weekId,
    order: d.order ?? 0,
    title: bilingual(d.title),
    description: bilingual(d.description),
    videoId: d.videoId ?? null,
    materials: Array.isArray(d.materials) ? d.materials : [],
    status: d.status === "published" ? "published" : "draft",
    quiz: { ...DEFAULT_QUIZ, ...(d.quiz ?? {}) },
    city: toLessonCity(d.city),
  };
}

export function toVideo(snap: DocumentSnapshot): Video {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    title: d.title ?? "",
    key: d.key,
    thumbKey: d.thumbKey ?? null,
    contentType: d.contentType ?? "video/mp4",
    durationSec: d.durationSec ?? 0,
    sizeBytes: d.sizeBytes ?? 0,
    status: d.status === "ready" ? "ready" : "uploading",
    createdAt: iso(d.createdAt),
  };
}

export function toProgress(snap: DocumentSnapshot): LessonProgress {
  const d = snap.data() ?? {};
  return {
    lessonId: d.lessonId,
    courseId: d.courseId,
    weekId: d.weekId,
    watchedSec: d.watchedSec ?? 0,
    durationSec: d.durationSec ?? 0,
    positionSec: d.positionSec ?? 0,
    videoDone: !!d.videoDone,
    attempts: d.attempts ?? 0,
    bestPercent: d.bestPercent ?? null,
    passed: !!d.passed,
    completedAt: iso(d.completedAt),
    updatedAt: iso(d.updatedAt),
  };
}

export const listCourses = (includeDrafts: boolean) =>
  cached(
    async (): Promise<Course[]> => {
      const snap = await coursesCol().orderBy("order").get();
      return snap.docs.map(toCourse).filter((c) => includeDrafts || c.status === "published");
    },
    ["courses", String(includeDrafts)],
    [COURSES_TAG],
  );

export const getCourseTree = (courseId: string) =>
  cached(
    async (): Promise<CourseTree | null> => {
      const courseSnap = await coursesCol().doc(courseId).get();
      if (!courseSnap.exists) return null;
      const [weeks, lessons] = await Promise.all([
        weeksCol(courseId).get(),
        lessonsCol().where("courseId", "==", courseId).get(),
      ]);
      return {
        course: toCourse(courseSnap),
        weeks: weeks.docs.map((w) => toWeek(w, courseId)).sort((a, b) => a.order - b.order),
        lessons: lessons.docs.map(toLesson).sort((a, b) => a.order - b.order),
      };
    },
    ["course-tree", courseId],
    [courseTag(courseId), COURSES_TAG],
  );

export async function getLessonCourseId(lessonId: string): Promise<string | null> {
  const snap = await lessonsCol().doc(lessonId).get();
  return snap.exists ? (snap.data()?.courseId as string) : null;
}

export async function getVideo(videoId: string): Promise<Video | null> {
  const snap = await videosCol().doc(videoId).get();
  return snap.exists ? toVideo(snap) : null;
}

export async function listVideos(): Promise<Video[]> {
  const snap = await videosCol().orderBy("createdAt", "desc").limit(200).get();
  return snap.docs.map(toVideo);
}

export async function getProgressMap(uid: string, courseId?: string): Promise<Map<string, LessonProgress>> {
  let query = progressCol().where("uid", "==", uid);
  if (courseId) query = query.where("courseId", "==", courseId);
  const snap = await query.get();
  return new Map(snap.docs.map((doc) => [doc.data().lessonId as string, toProgress(doc)]));
}

export async function getWeekOverrides(uid: string): Promise<Record<string, WeekOverride>> {
  const snap = await accessCol().doc(uid).get();
  return (snap.data()?.weeks ?? {}) as Record<string, WeekOverride>;
}
