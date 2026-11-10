import "server-only";
import { unstable_cache } from "next/cache";

/** Margen de seguridad: aunque nadie edite nada, los datos guardados se renuevan cada 10 minutos. */
const SAFETY_REVALIDATE_SEC = 600;

/**
 * Guarda en la caché de Next.js el resultado de una lectura de la base.
 * Con el simulador no se usa: sus datos se borran al apagarlo y la caché quedaría vieja.
 */
export function cached<T>(work: () => Promise<T>, keyParts: string[], tags: string[]): Promise<T> {
  if (process.env.FIRESTORE_EMULATOR_HOST) return work();
  return unstable_cache(work, keyParts, { tags, revalidate: SAFETY_REVALIDATE_SEC })();
}
