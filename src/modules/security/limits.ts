import "server-only";
import { adminDb } from "@/modules/firebase/admin";

/** Topes por persona para acciones que crean datos nuevos. Cortan el abuso sin molestar el uso normal. */
export const ACTION_LIMITS = {
  mission: { max: 40, windowSec: 3600 },
  quiz: { max: 30, windowSec: 3600 },
  reaction: { max: 300, windowSec: 3600 },
  verification: { max: 3, windowSec: 3600 },
  clientError: { max: 20, windowSec: 3600 },
  demoPurchase: { max: 10, windowSec: 3600 },
} as const;

export type LimitedServerAction = keyof typeof ACTION_LIMITS;

/** Cuenta la acción y devuelve false si la persona pasó el tope de la ventana. */
export async function allowAction(uid: string, action: LimitedServerAction, now = Date.now()): Promise<boolean> {
  const { max, windowSec } = ACTION_LIMITS[action];
  const ref = adminDb().collection("rateLimits").doc(`${uid}_${action}`);
  return adminDb().runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as { windowStart?: number; count?: number } | undefined;
    const fresh = !data?.windowStart || now - data.windowStart >= windowSec * 1000;
    const count = fresh ? 0 : (data?.count ?? 0);
    if (count >= max) return false;
    tx.set(ref, { windowStart: fresh ? now : data!.windowStart, count: count + 1 });
    return true;
  });
}
