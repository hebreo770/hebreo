import "server-only";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { cached } from "@/modules/cache";
import { adminDb } from "@/modules/firebase/admin";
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

export const listMissions = () =>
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
