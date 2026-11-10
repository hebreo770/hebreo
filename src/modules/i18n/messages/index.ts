import es from "./es.json";
import he from "./he.json";
import type { Locale } from "../config";

export type MessageKey = keyof typeof es;

// Textos originales. Lo que se edite desde el panel se guarda aparte y se aplica encima.
export const DEFAULT_MESSAGES: Record<Locale, Record<MessageKey, string>> = { es, he };

export const MESSAGE_KEYS = Object.keys(es) as MessageKey[];

export function isMessageKey(key: string): key is MessageKey {
  return key in es;
}
