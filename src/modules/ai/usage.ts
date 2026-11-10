import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/modules/firebase/admin";
import type { LlmResult } from "./llm";

/**
 * Control de consumo de IA. Cada plan tiene su límite por persona; las variables de entorno
 * ponen el tope general (por persona y total). Si se pasa el límite, el juego sigue con reglas.
 */
export const LIMITS = {
  perUserPerDay: Number(process.env.AI_DAILY_TURNS_PER_USER ?? 80),
  totalPerDay: Number(process.env.AI_DAILY_TURNS_TOTAL ?? 3000),
  voicePerUserPerDay: Number(process.env.AI_DAILY_VOICE_PER_USER ?? 120),
};

/** Precio por millón de tokens del proveedor actual, para estimar el costo (0 con IA local). */
const PRICE_PER_MILLION = {
  input: Number(process.env.AI_PRICE_INPUT_PER_M ?? 0),
  output: Number(process.env.AI_PRICE_OUTPUT_PER_M ?? 0),
};

const today = () => new Date().toISOString().slice(0, 10);
const usageDoc = (day = today()) => adminDb().collection("aiUsage").doc(day);

type Kind = "turns" | "voice";

/** Reserva un uso si hay cupo. Devuelve false si se alcanzó algún límite. */
export async function reserve(uid: string, kind: Kind = "turns", planLimit?: number): Promise<boolean> {
  const ref = usageDoc();
  return adminDb().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() ?? {};
    const userCount = data.users?.[uid]?.[kind] ?? 0;
    const total = data[kind] ?? 0;
    // El límite del plan manda, pero nunca supera el tope general de la variable de entorno.
    const envLimit = kind === "turns" ? LIMITS.perUserPerDay : LIMITS.voicePerUserPerDay;
    const userLimit = Math.min(planLimit ?? envLimit, envLimit);
    if (userCount >= userLimit || (kind === "turns" && total >= LIMITS.totalPerDay)) return false;
    tx.set(ref, { [kind]: FieldValue.increment(1), users: { [uid]: { [kind]: FieldValue.increment(1) } } }, { merge: true });
    return true;
  });
}

export async function recordLlm(usage: LlmResult, ok: boolean) {
  const cost = (usage.inputTokens * PRICE_PER_MILLION.input + usage.outputTokens * PRICE_PER_MILLION.output) / 1_000_000;
  await usageDoc().set(
    {
      inputTokens: FieldValue.increment(usage.inputTokens),
      outputTokens: FieldValue.increment(usage.outputTokens),
      totalMs: FieldValue.increment(usage.ms),
      calls: FieldValue.increment(1),
      failures: FieldValue.increment(ok ? 0 : 1),
      costUsd: FieldValue.increment(cost),
      model: usage.model,
    },
    { merge: true },
  );
}

/** Lo que usó una persona hoy. */
export async function userUsageToday(uid: string) {
  const data = (await usageDoc().get()).data() ?? {};
  return { turns: (data.users?.[uid]?.turns ?? 0) as number, voice: (data.users?.[uid]?.voice ?? 0) as number };
}

/** Uso de los últimos días, para las estadísticas. */
export async function usageHistory(days = 7) {
  const ids = Array.from({ length: days }, (_, i) => new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
  const snaps = await adminDb().getAll(...ids.map((id) => usageDoc(id)));
  return snaps.map((snap, i) => {
    const d = snap.data() ?? {};
    return { day: ids[i], turns: (d.turns ?? 0) as number, voice: (d.voice ?? 0) as number, costUsd: (d.costUsd ?? 0) as number };
  });
}

export async function usageToday() {
  const data = (await usageDoc().get()).data() ?? {};
  const calls = data.calls ?? 0;
  return {
    turns: (data.turns ?? 0) as number,
    voice: (data.voice ?? 0) as number,
    users: Object.keys(data.users ?? {}).length,
    avgMs: calls ? Math.round((data.totalMs ?? 0) / calls) : 0,
    failures: (data.failures ?? 0) as number,
    costUsd: (data.costUsd ?? 0) as number,
    model: (data.model ?? null) as string | null,
  };
}
