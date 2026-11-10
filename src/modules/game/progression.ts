import type { Bilingual } from "@/modules/academy/types";
import type { GameState, Mission } from "./types";

/** Lo mínimo de una misión que hace falta para calcular el progreso (sirve también en el navegador). */
export type MissionMeta = Pick<Mission, "id" | "order" | "placeId" | "status" | "rewards">;

export const XP_PER_LEVEL = 100;
export const PERFECT_BONUS_XP = 20;

export function levelFor(xp: number) {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  return { level, inLevel: xp % XP_PER_LEVEL, needed: XP_PER_LEVEL };
}

export const BADGES: Record<string, { title: Bilingual; text: Bilingual }> = {
  first_conversation: {
    title: { es: "Primera conversación", he: "שיחה ראשונה" },
    text: { es: "Completaste tu primera conversación en español.", he: "השלמתם את השיחה הראשונה שלכם בספרדית." },
  },
  first_purchase: {
    title: { es: "Primera compra", he: "קנייה ראשונה" },
    text: { es: "Hiciste tu primera compra en español.", he: "עשיתם את הקנייה הראשונה שלכם בספרדית." },
  },
  no_help: {
    title: { es: "Sin ayuda", he: "בלי עזרה" },
    text: { es: "Completaste una misión sin pedir ayuda y sin errores.", he: "השלמתם משימה בלי עזרה ובלי טעויות." },
  },
  first_challenge: {
    title: { es: "Primer desafío", he: "אתגר ראשון" },
    text: { es: "Respondiste tu primer desafío de la comunidad en español.", he: "עניתם על האתגר הראשון שלכם בקהילה בספרדית." },
  },
};

/** Experiencia por responder un desafío de la comunidad (una vez por desafío). */
export const CHALLENGE_XP = 10;

/** Lugares siempre abiertos: la casa y la plaza, que es la entrada a la comunidad. */
export const ALWAYS_OPEN = ["casa", "plaza"];

/** Lugares abiertos: los de siempre y los que abren las misiones completadas. */
export function unlockedPlaces(state: Pick<GameState, "completed">, missions: MissionMeta[]): Set<string> {
  const open = new Set<string>(ALWAYS_OPEN);
  for (const mission of missions) {
    if (state.completed[mission.id]) mission.rewards.unlocks.forEach((p) => open.add(p));
  }
  return open;
}

/** La próxima misión de la historia: la primera publicada que todavía no se completó. */
export function nextMission<M extends MissionMeta>(state: Pick<GameState, "completed">, missions: M[]): M | null {
  return [...missions].sort((a, b) => a.order - b.order).find((m) => !state.completed[m.id]) ?? null;
}

export function missionAvailable(mission: MissionMeta, state: Pick<GameState, "completed">, missions: MissionMeta[]) {
  return mission.status === "published" && unlockedPlaces(state, missions).has(mission.placeId);
}

/** Recompensa al terminar. Solo la primera vez da experiencia: repetir es práctica. */
export function rewardFor(mission: Mission, firstTime: boolean, score: number, usedHelp: boolean) {
  if (!firstTime) return { xp: 0, badges: [] as string[] };
  const perfect = score === 100 && !usedHelp;
  const badges = [mission.rewards.badge, perfect ? "no_help" : undefined].filter((b): b is string => !!b);
  return { xp: mission.rewards.xp + (perfect ? PERFECT_BONUS_XP : 0), badges };
}
