import "server-only";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { cached } from "@/modules/cache";
import { adminDb } from "@/modules/firebase/admin";
import { COURSES_TAG, getCourseTree, listCourses } from "@/modules/academy/repository";
import { assembleMissions, cityReady, missionFromLesson, type LessonSource } from "./lessonMissions";
import type { GameState, Mission } from "./types";

export const gameCol = () => adminDb().collection("game");
export const missionsCol = () => adminDb().collection("missions");
export const runsCol = () => adminDb().collection("missionRuns");
export const MISSIONS_TAG = "missions";

const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);

export function toGameState(snap: DocumentSnapshot): GameState {
  const d = snap.data() ?? {};
  const completed: GameState["completed"] = {};
  for (const [id, value] of Object.entries((d.completed ?? {}) as Record<string, { at: unknown; bestScore: number; plays: number }>)) {
    completed[id] = { at: iso(value.at), bestScore: value.bestScore ?? 0, plays: value.plays ?? 0 };
  }
  return {
    avatar: d.avatar ?? null,
    xp: d.xp ?? 0,
    badges: Array.isArray(d.badges) ? d.badges : [],
    completed,
    position: d.position ?? null,
  };
}

export async function getGameState(uid: string): Promise<GameState> {
  return toGameState(await gameCol().doc(uid).get());
}

/** Misiones escritas a mano (historia principal), guardadas en la base. */
const writtenMissions = () =>
  cached(
    async (): Promise<Mission[]> => {
      const snap = await missionsCol().get();
      return snap.docs
        .map((doc) => ({ ...(doc.data() as Omit<Mission, "id">), id: doc.id }))
        .filter((m) => m.status === "published")
        .sort((a, b) => a.order - b.order);
    },
    ["missions"],
    [MISSIONS_TAG],
  );

/** Lecciones publicadas que tienen "En la ciudad" completo, en el orden del curso. */
async function lessonSources(): Promise<LessonSource[]> {
  const courses = await listCourses(false);
  const trees = await Promise.all(courses.map((c) => getCourseTree(c.id)));
  const sources: LessonSource[] = [];
  trees.forEach((tree, c) => {
    if (!tree) return;
    for (const week of tree.weeks) {
      if (week.status !== "published") continue;
      for (const lesson of tree.lessons.filter((l) => l.weekId === week.id && l.status === "published")) {
        if (!cityReady(lesson.city)) continue;
        sources.push({ id: lesson.id, title: lesson.title, city: lesson.city, position: c * 100_000 + week.order * 1000 + lesson.order });
      }
    }
  });
  return sources;
}

/**
 * Todas las misiones del juego: las escritas a mano y las que se arman solas con las lecciones.
 * Se renueva al editar una misión o un curso.
 */
export const listMissions = () =>
  cached(
    async (): Promise<Mission[]> => {
      const [written, sources] = await Promise.all([writtenMissions(), lessonSources()]);
      return assembleMissions(written, sources.map(missionFromLesson));
    },
    ["missions-all"],
    [MISSIONS_TAG, COURSES_TAG],
  );

export interface RunTurn {
  stepId: string;
  text: string;
  errorType: string;
  advanced: boolean;
  /** El alumno lo dijo con el micrófono. */
  voice?: boolean;
}

export async function recentRuns(uid: string, limit = 10) {
  const snap = await runsCol().where("uid", "==", uid).orderBy("startedAt", "desc").limit(limit).get();
  return snap.docs.map((doc) => {
    const d = doc.data();
    return {
      id: doc.id,
      missionId: d.missionId as string,
      score: (d.score ?? null) as number | null,
      finished: !!d.finishedAt,
      hintsUsed: (d.hintsUsed ?? 0) as number,
      turns: (d.turns ?? []) as RunTurn[],
      startedAt: iso(d.startedAt),
    };
  });
}
