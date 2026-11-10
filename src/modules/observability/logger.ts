import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/modules/firebase/admin";

const DEDUPE_MS = 60_000;
const MAX_TRACKED = 200;
const lastWritten = new Map<string, number>();

/**
 * Registra un error en la consola del servidor y en la colección errorLogs.
 * El mismo error se guarda como máximo una vez por minuto para no gastar la cuota gratuita.
 * No pasar datos personales en context.
 */
export function logError(scope: string, error: unknown, context?: Record<string, unknown>) {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  console.error(JSON.stringify({ level: "error", scope, message, context, stack }));

  const key = `${scope}:${message}`;
  const now = Date.now();
  if (now - (lastWritten.get(key) ?? 0) < DEDUPE_MS) return;
  if (lastWritten.size >= MAX_TRACKED) lastWritten.clear();
  lastWritten.set(key, now);

  try {
    adminDb()
      .collection("errorLogs")
      .add({ scope, message: message.slice(0, 500), context: context ?? null, at: FieldValue.serverTimestamp() })
      .catch(() => {});
  } catch {
    // Sin base disponible queda solamente el registro de consola.
  }
}
