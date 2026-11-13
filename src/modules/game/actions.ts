"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { requestLocale, requireUser } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import { llmFor } from "@/modules/ai/llm";
import { decideWithAi } from "@/modules/ai/npc";
import { recordLlm, reserve } from "@/modules/ai/usage";
import { entitlementsFor } from "@/modules/billing/repository";
import { missionAllowed } from "@/modules/billing/rules";
import { notifyLater } from "@/modules/notify/service";
import { allowAction } from "@/modules/security/limits";
import { BADGES } from "./progression";
import { evaluateTurn, missionScore, simplify, type RunContext } from "./engine";
import { WORLD } from "./places";
import { missionAvailable, rewardFor } from "./progression";
import { gameCol, listMissions, runsCol, toGameState } from "./repository";
import { getProgressMap } from "@/modules/academy/repository";
import { CHARACTERS } from "./three/assets";
import { HAIR_COLORS, HAIR_STYLES, SHIRTS, SKINS, type Avatar, type ErrorType, type NpcMessage, type Tip } from "./types";

type Fail = { ok: false; error: string };
const MAX_TURNS = 40;

const avatarSchema = z.object({
  skin: z.enum(SKINS),
  hair: z.enum(HAIR_STYLES),
  hairColor: z.enum(HAIR_COLORS),
  shirt: z.enum(SHIRTS),
  model: z.enum(CHARACTERS).optional(),
});

export async function saveAvatarAction(input: Avatar): Promise<{ ok: true } | Fail> {
  const user = await requireUser(await requestLocale());
  const parsed = avatarSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "common.error" };
  await gameCol().doc(user.uid).set(
    { uid: user.uid, avatar: parsed.data, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return { ok: true };
}

export async function savePositionAction(x: number, y: number): Promise<void> {
  const user = await requireUser(await requestLocale());
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  await gameCol()
    .doc(user.uid)
    .set(
      { position: { x: Math.round(Math.min(Math.max(x, 0), WORLD.width)), y: Math.round(Math.min(Math.max(y, 0), WORLD.height)) } },
      { merge: true },
    )
    .catch((error) => logError("game.savePosition", error));
}

export type RunStart =
  | { ok: true; runId: string; opening: NpcMessage; stepIndex: number; totalSteps: number }
  | Fail;

/** Empieza una misión: solo si su lugar ya está abierto para este alumno. */
export async function startMissionAction(missionId: string): Promise<RunStart> {
  const user = await requireUser(await requestLocale());
  const missions = await listMissions();
  const mission = missions.find((m) => m.id === String(missionId));
  if (!mission) return { ok: false, error: "common.error" };
  const state = toGameState(await gameCol().doc(user.uid).get());
  if (!missionAvailable(mission, state, missions)) return { ok: false, error: "game.locked" };
  // La historia completa es de los planes pagos; el gratuito tiene los primeros días.
  // Las misiones de las lecciones dependen de la lección: si el plan deja verla y la aprobó, puede practicarla.
  if (!mission.lessonId && !missionAllowed(mission.day, (await entitlementsFor(user)).limits)) return { ok: false, error: "game.planLocked" };
  if (mission.lessonId && !(await getProgressMap(user.uid)).get(mission.lessonId)?.passed) return { ok: false, error: "game.lessonFirst" };
  if (!(await allowAction(user.uid, "mission"))) return { ok: false, error: "common.tooMany" };

  const ref = runsCol().doc();
  await ref.set({
    uid: user.uid,
    missionId: mission.id,
    stepIndex: 0,
    attempts: 0,
    context: { items: [] } satisfies RunContext,
    firstTry: [],
    turns: [],
    dialog: [{ from: "npc", text: mission.steps[0].npc }],
    hintsUsed: 0,
    startedAt: FieldValue.serverTimestamp(),
    finishedAt: null,
  });
  const first = mission.steps[0];
  return { ok: true, runId: ref.id, opening: { text: first.npc, he: first.npcHe }, stepIndex: 0, totalSteps: mission.steps.length };
}

export type TurnResponse =
  | {
      ok: true;
      reply: NpcMessage;
      tip: Tip | null;
      errorType: ErrorType;
      autoHint: { he: string; es: string; example: string } | null;
      stepIndex: number;
      done: null | { score: number; xpGained: number; badges: string[]; unlocks: string[]; firstTime: boolean };
      /** Se alcanzó el límite diario de IA: la conversación sigue con respuestas automáticas. */
      aiLimited: boolean;
    }
  | Fail;

const textSchema = z.string().trim().min(1).max(300);
/** Por debajo de esta claridad, y si no se entendió el objetivo, el personaje pide repetir. */
const CLARITY_MIN = 0.5;
const VOICE_WINDOW_MS = 3 * 60 * 1000;

/** El alumno escribe o habla; el servidor evalúa, guarda el turno y responde como el personaje. */
export async function sendMessageAction(runId: string, message: string): Promise<TurnResponse> {
  const user = await requireUser(await requestLocale());
  const text = textSchema.safeParse(message);
  if (!text.success) return { ok: false, error: "game.emptyMessage" };

  const missions = await listMissions();
  const runRef = runsCol().doc(String(runId));
  const gameRef = gameCol().doc(user.uid);

  // 1. Decidir la respuesta fuera de la transacción: la IA puede tardar unos segundos.
  const initial = (await runRef.get()).data();
  if (!initial || initial.uid !== user.uid || initial.finishedAt) return { ok: false, error: "game.runClosed" };
  if ((initial.turns?.length ?? 0) >= MAX_TURNS) return { ok: false, error: "game.tooManyTurns" };
  const mission = missions.find((m) => m.id === initial.missionId);
  if (!mission) return { ok: false, error: "common.error" };
  const step = mission.steps[initial.stepIndex];

  let result = evaluateTurn(mission, step, text.data, initial.context as RunContext, initial.attempts);
  let usedAi = false;
  let aiLimited = false;
  const llm = llmFor();
  if (llm && result.errorType !== "language") {
    if (await reserve(user.uid, "turns", (await entitlementsFor(user)).limits.aiTurnsPerDay)) {
      const decision = await decideWithAi(
        {
          mission,
          stepIndex: initial.stepIndex,
          text: text.data,
          context: initial.context as RunContext,
          attempts: initial.attempts,
          history: initial.dialog ?? [],
          rules: result,
          level: mission.level ?? "A1",
        },
        llm,
      );
      if (decision.usage) await recordLlm(decision.usage, decision.usedAi).catch(() => {});
      result = decision.result;
      usedAi = decision.usedAi;
    } else aiLimited = true;
  }

  // 2. Si habló por micrófono y no se le entendió, el personaje le pide que repita.
  const voice = initial.lastVoice as { text: string; clarity: number | null; at?: Timestamp } | undefined;
  const fromVoice = !!voice?.at && Date.now() - voice.at.toMillis() < VOICE_WINDOW_MS && simplify(voice.text) === simplify(text.data);
  const clarity = fromVoice ? (voice?.clarity ?? null) : null;
  if (clarity !== null && clarity < CLARITY_MIN && !result.advanced) {
    result = {
      ...result,
      errorType: "pronunciation",
      tip: null,
      reply: { text: "Perdón, no te escuché bien. ¿Me lo repetís más despacio?", he: "סליחה, לא שמעתי טוב. אפשר לחזור על זה לאט יותר?" },
    };
  }

  try {
    const response = await adminDb().runTransaction(async (tx): Promise<TurnResponse> => {
      const [runSnap, gameSnap] = await Promise.all([tx.get(runRef), tx.get(gameRef)]);
      const run = runSnap.data();
      if (!run || run.uid !== user.uid || run.finishedAt) return { ok: false, error: "game.runClosed" } as Fail;
      // Si llegó otro mensaje mientras se pensaba la respuesta, no se mezclan.
      if ((run.turns?.length ?? 0) !== (initial.turns?.length ?? 0)) return { ok: false, error: "game.busy" } as Fail;

      const turns = [
        ...(run.turns ?? []),
        { stepId: step.id, text: text.data, errorType: result.errorType, advanced: result.advanced, voice: fromVoice, clarity, usedAi },
      ];
      const dialog = [...(run.dialog ?? []), { from: "student", text: text.data }, { from: "npc", text: result.reply.text }].slice(-40);
      const firstTry: boolean[] = [...(run.firstTry ?? [])];
      if (result.advanced) firstTry.push(run.attempts === 0 && !run.hintedStep);
      const nextIndex = result.advanced ? run.stepIndex + 1 : run.stepIndex;
      const finished = nextIndex >= mission.steps.length;

      let done: Extract<TurnResponse, { ok: true }>["done"] = null;
      const update: Record<string, unknown> = {
        turns,
        dialog,
        firstTry,
        context: result.context,
        stepIndex: nextIndex,
        attempts: result.advanced ? 0 : run.attempts + 1,
        hintedStep: result.advanced ? false : !!run.hintedStep || result.autoHint,
      };

      if (finished) {
        const score = missionScore(firstTry);
        const state = toGameState(gameSnap);
        const firstTime = !state.completed[mission.id];
        // "Sin ayuda" exige no haber pedido ayuda ni cometido ningún error en la conversación.
        const imperfect = (run.hintsUsed ?? 0) > 0 || turns.some((turn) => turn.errorType !== "ok");
        const reward = rewardFor(mission, firstTime, score, imperfect);
        const previous = gameSnap.data()?.completed?.[mission.id];
        tx.set(
          gameRef,
          {
            uid: user.uid,
            xp: FieldValue.increment(reward.xp),
            ...(reward.badges.length ? { badges: FieldValue.arrayUnion(...reward.badges) } : {}),
            completed: {
              [mission.id]: {
                at: previous?.at ?? Timestamp.now(),
                bestScore: Math.max(previous?.bestScore ?? 0, score),
                plays: (previous?.plays ?? 0) + 1,
              },
            },
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true },
        );
        Object.assign(update, { finishedAt: FieldValue.serverTimestamp(), score });
        done = { score, xpGained: reward.xp, badges: reward.badges, unlocks: firstTime ? mission.rewards.unlocks : [], firstTime };
      }
      tx.update(runRef, update);

      return {
        ok: true,
        reply: result.reply,
        tip: result.tip,
        errorType: result.errorType,
        autoHint: result.autoHint ? step.hint : null,
        stepIndex: nextIndex,
        done,
        aiLimited,
      } as TurnResponse;
    });
    // Cada insignia nueva llega también como aviso.
    if (response.ok && response.done) {
      for (const badge of response.done.badges) {
        const info = BADGES[badge];
        if (info) notifyLater(user.uid, "badge_earned", { badge_es: info.title.es, badge_he: info.title.he }, "/panel/juego");
      }
    }
    return response;
  } catch (error) {
    logError("game.sendMessage", error);
    return { ok: false, error: "common.error" };
  }
}

/** Pedir ayuda queda registrado: la misión sigue valiendo, pero no cuenta como perfecta. */
export async function hintAction(runId: string): Promise<{ ok: true; hint: { he: string; es: string; example: string } } | Fail> {
  const user = await requireUser(await requestLocale());
  const ref = runsCol().doc(String(runId));
  const run = (await ref.get()).data();
  if (!run || run.uid !== user.uid || run.finishedAt) return { ok: false, error: "game.runClosed" };
  const mission = (await listMissions()).find((m) => m.id === run.missionId);
  const step = mission?.steps[run.stepIndex];
  if (!step) return { ok: false, error: "common.error" };
  await ref.update({ hintsUsed: FieldValue.increment(1), hintedStep: true });
  return { ok: true, hint: step.hint };
}
