/**
 * Reglas de la comunidad que no dependen de la base de datos: qué texto se puede publicar,
 * cuántas veces por hora y cuándo un contenido se oculta solo. Se prueban en tests/unit/community.test.ts.
 */

export type TextKind = "post" | "comment" | "message" | "bio" | "request";

export const MAX_LENGTH: Record<TextKind, number> = {
  post: 500,
  comment: 300,
  message: 500,
  bio: 160,
  request: 200,
};

/** Acciones con límite y su ventana. Cortan el spam sin molestar a quien practica de verdad. */
export const LIMITS = {
  post: { max: 5, windowSec: 60 * 60 },
  comment: { max: 20, windowSec: 60 * 60 },
  message: { max: 60, windowSec: 60 * 60 },
  request: { max: 10, windowSec: 24 * 60 * 60 },
  report: { max: 20, windowSec: 24 * 60 * 60 },
} as const;

export type LimitedAction = keyof typeof LIMITS;

/** Con tantos reportes de personas distintas, el contenido se oculta hasta que un moderador lo revise. */
export const AUTO_HIDE_REPORTS = 3;

/** Días que hay que esperar para volver a invitar a alguien que dijo que no. */
export const REQUEST_COOLDOWN_DAYS = 7;

export const MUTE_DAYS = 7;

export const REPORT_REASONS = ["spam", "offensive", "personal", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type TextError =
  | "community.errorEmpty"
  | "community.errorTooLong"
  | "community.errorLink"
  | "community.errorContact"
  | "community.errorSpanish"
  | "community.errorRepeated";

const HEBREW = /[֐-׿]/;
const LATIN_WORD = /[a-záéíóúüñ]{2,}/i;
const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ly|me|co|ar|il|es|info|xyz|app|link|gg|tv|to|site|online)\b)/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const LONG_REPEAT = /(.)\1{9,}/u;

/** Números de teléfono: 8 dígitos o más, aunque estén separados por espacios o guiones. */
function hasPhone(text: string) {
  return (text.match(/\+?\d[\d\s().-]{6,}\d/g) ?? []).some((m) => m.replace(/\D/g, "").length >= 8);
}

/** Mismo texto con espacios ordenados, para comparar y guardar. */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Comparación sin mayúsculas, tildes ni signos: detecta el mismo mensaje repetido. */
export function fingerprint(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function checkText(raw: string, kind: TextKind): { ok: true; text: string } | { ok: false; error: TextError } {
  const text = cleanText(raw);
  if (text.length < (kind === "bio" || kind === "request" ? 0 : 2)) return { ok: false, error: "community.errorEmpty" };
  if (text.length > MAX_LENGTH[kind]) return { ok: false, error: "community.errorTooLong" };
  // Lo público no lleva datos de contacto: protege a quien recién empieza.
  if (kind !== "message" && (EMAIL.test(text) || hasPhone(text))) return { ok: false, error: "community.errorContact" };
  // Un correo no es un enlace (en privado se puede pasar); una dirección web nunca.
  if (LINK.test(text.replace(new RegExp(EMAIL.source, "g"), " "))) return { ok: false, error: "community.errorLink" };
  if (LONG_REPEAT.test(text)) return { ok: false, error: "community.errorRepeated" };
  // La plaza es para practicar: lo público tiene que tener algo de español.
  if ((kind === "post" || kind === "comment") && HEBREW.test(text) && !LATIN_WORD.test(text)) {
    return { ok: false, error: "community.errorSpanish" };
  }
  return { ok: true, text };
}

/** Identificador de la conversación entre dos personas, igual para las dos. */
export function pairId(a: string, b: string): string {
  return [a, b].sort().join("_");
}

export interface BlockInfo {
  uid: string;
  blocked: string[];
}

/** Si una de las dos personas bloqueó a la otra, no hay contacto en ninguna dirección. */
export function isBlockedBetween(a: BlockInfo, b: BlockInfo): boolean {
  return a.blocked.includes(b.uid) || b.blocked.includes(a.uid);
}

export interface MuteInfo {
  status: "active" | "muted";
  mutedUntil: string | null;
}

/** Silenciado: puede leer, pero no publicar, comentar, invitar ni escribir mensajes. */
export function isMuted(member: MuteInfo, now = Date.now()): boolean {
  if (member.status !== "muted") return false;
  return member.mutedUntil === null || new Date(member.mutedUntil).getTime() > now;
}

/** Resultado de contar una acción dentro de su ventana de tiempo. */
export function nextCounter(
  current: { windowStart: number; count: number; last?: string } | undefined,
  action: LimitedAction,
  now: number,
  text?: string,
): { ok: true; value: { windowStart: number; count: number; last?: string } } | { ok: false; error: "limit" | "duplicate" } {
  const { max, windowSec } = LIMITS[action];
  const fresh = !current || now - current.windowStart >= windowSec * 1000;
  const base = fresh ? { windowStart: now, count: 0 } : current;
  if (text !== undefined && !fresh && current?.last && current.last === fingerprint(text)) return { ok: false, error: "duplicate" };
  if (base.count >= max) return { ok: false, error: "limit" };
  return {
    ok: true,
    value: { windowStart: base.windowStart, count: base.count + 1, ...(text !== undefined ? { last: fingerprint(text) } : {}) },
  };
}

/** Un nombre visible simple: letras, números, espacios, puntos y guiones. */
export function checkAlias(raw: string): string | null {
  const alias = raw.replace(/\s+/g, " ").trim();
  if (alias.length < 2 || alias.length > 30) return null;
  if (!/^[\p{L}\p{N} ._-]+$/u.test(alias)) return null;
  if (LINK.test(alias) || EMAIL.test(alias) || hasPhone(alias)) return null;
  return alias;
}
