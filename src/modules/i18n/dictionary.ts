import "server-only";
import { cached } from "@/modules/cache";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import type { Locale } from "./config";
import { formatMessage, type Messages } from "./format";
import { DEFAULT_MESSAGES, type MessageKey } from "./messages";

export const translationsDoc = (locale: Locale) => adminDb().collection("translations").doc(locale);
export const translationsTag = (locale: Locale) => `translations-${locale}`;

/**
 * Textos editados por el administrador. Quedan guardados en la caché de Next.js
 * (compartida entre servidores) y se renuevan en el acto cuando se edita un texto.
 */
export async function getOverrides(locale: Locale): Promise<Messages> {
  try {
    return await cached(
      async () => ((await translationsDoc(locale).get()).data()?.values ?? {}) as Messages,
      ["translations", locale],
      [translationsTag(locale)],
    );
  } catch (error) {
    // Si la base falla, el sitio sigue funcionando con los textos originales.
    logError("i18n.getOverrides", error, { locale });
    return {};
  }
}

export async function getDictionary(locale: Locale): Promise<Messages> {
  return { ...DEFAULT_MESSAGES[locale], ...(await getOverrides(locale)) };
}

export type Translator = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translatorFor(messages: Messages): Translator {
  return (key, vars) => formatMessage(messages[key] ?? key, vars);
}

export async function getTranslator(locale: Locale): Promise<Translator> {
  return translatorFor(await getDictionary(locale));
}
