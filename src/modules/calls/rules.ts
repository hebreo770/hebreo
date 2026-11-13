/**
 * Reglas de la agenda que no dependen de la base de datos: horarios en cada zona horaria,
 * cuándo se puede reservar, cancelar o entrar a la llamada. Se prueban en tests/unit/calls.test.ts.
 */

export const DEFAULT_TIME_ZONE = "Asia/Jerusalem";
export const DURATIONS = [30, 45, 60] as const;
export const MAX_REPEAT_WEEKS = 12;
export const MAX_GROUP_CAPACITY = 20;
/** La sala se abre 15 minutos antes y se cierra al terminar el horario. */
export const JOIN_EARLY_MIN = 15;
/** Días hacia adelante que ve el alumno para reservar. */
export const BOOKING_HORIZON_DAYS = 28;

export interface CallSettings {
  /** Exigir una semana completa del curso antes de la primera reserva individual. */
  requireWeek: boolean;
  /** Horas antes del inicio hasta las que el alumno puede cancelar o cambiar el horario. */
  cancelHours: number;
  /** Anticipación mínima para reservar. */
  minNoticeHours: number;
}

export const DEFAULT_SETTINGS: CallSettings = { requireWeek: true, cancelHours: 12, minNoticeHours: 2 };

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Diferencia en milisegundos entre la hora local de una zona y UTC en un instante dado. */
function zoneOffsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/**
 * Convierte una fecha y hora "de reloj" en una zona (por ejemplo 10:00 en Buenos Aires)
 * al instante real. Tiene en cuenta el horario de verano.
 */
export function zonedToUtc(date: string, time: string, tz: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t || !isValidTimeZone(tz)) return null;
  const [y, mo, da, h, mi] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return null;
  const wall = Date.UTC(y, mo - 1, da, h, mi);
  let guess = wall - zoneOffsetMs(wall, tz);
  // Segunda pasada por si el cambio de horario cae justo entre medio.
  guess = wall - zoneOffsetMs(guess, tz);
  const check = new Date(guess + zoneOffsetMs(guess, tz));
  if (check.getUTCDate() !== da || check.getUTCHours() !== h) return null;
  return new Date(guess);
}

/** Fecha "AAAA-MM-DD" de un instante en una zona: sirve para agrupar horarios por día. */
export function dayKey(instant: Date | string, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(instant));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Horarios de una disponibilidad que se repite cada semana. */
export function weeklyStarts(date: string, time: string, tz: string, weeks: number): Date[] {
  const [y, m, d] = date.split("-").map(Number);
  const result: Date[] = [];
  for (let i = 0; i < Math.min(Math.max(weeks, 1), MAX_REPEAT_WEEKS); i++) {
    const day = new Date(Date.UTC(y, m - 1, d + i * 7));
    const key = day.toISOString().slice(0, 10);
    const start = zonedToUtc(key, time, tz);
    if (start) result.push(start);
  }
  return result;
}

export interface SlotInfo {
  status: "open" | "cancelled";
  kind: "individual" | "group";
  startAt: string;
  capacity: number;
  booked: number;
}

export type BookError =
  | "calls.errorUnavailable"
  | "calls.errorFull"
  | "calls.errorTooSoon"
  | "calls.errorHasUpcoming"
  | "calls.errorNeedWeek"
  | "calls.errorPlan";

export function canBook(input: {
  slot: SlotInfo;
  now: number;
  settings: CallSettings;
  /** Ya tiene una llamada individual pendiente. */
  hasUpcomingIndividual: boolean;
  completedWeek: boolean;
  /** El plan del alumno incluye este tipo de llamada y le quedan llamadas este mes. */
  planAllows?: boolean;
}): { ok: true } | { ok: false; error: BookError } {
  const { slot, now, settings } = input;
  const start = new Date(slot.startAt).getTime();
  if (slot.status !== "open" || start <= now) return { ok: false, error: "calls.errorUnavailable" };
  if (slot.booked >= slot.capacity) return { ok: false, error: "calls.errorFull" };
  if (start - now < settings.minNoticeHours * 3_600_000) return { ok: false, error: "calls.errorTooSoon" };
  if (input.planAllows === false) return { ok: false, error: "calls.errorPlan" };
  if (slot.kind === "individual") {
    if (input.hasUpcomingIndividual) return { ok: false, error: "calls.errorHasUpcoming" };
    if (settings.requireWeek && !input.completedWeek) return { ok: false, error: "calls.errorNeedWeek" };
  }
  return { ok: true };
}

/** El alumno puede cancelar o cambiar hasta unas horas antes; el profesor, siempre que no haya empezado. */
export function canCancel(input: { startAt: string; status: string; now: number; by: "student" | "teacher"; cancelHours: number }) {
  if (input.status !== "booked") return false;
  const start = new Date(input.startAt).getTime();
  if (start <= input.now) return false;
  return input.by === "teacher" || start - input.now >= input.cancelHours * 3_600_000;
}

export type JoinState = "early" | "open" | "ended";

export function joinState(startAt: string, endAt: string, now: number): JoinState {
  if (now < new Date(startAt).getTime() - JOIN_EARLY_MIN * 60_000) return "early";
  if (now > new Date(endAt).getTime()) return "ended";
  return "open";
}

const MEETING_HOSTS = ["meet.google.com", "zoom.us", "teams.microsoft.com", "teams.live.com", "meet.jit.si", "whereby.com"];

/** Solo enlaces de salas de videollamada conocidas, siempre con https. */
export function checkMeetingUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (!MEETING_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Archivo de calendario (.ics) con dos recordatorios: un día antes y 30 minutos antes. */
export function buildIcs(input: { uid: string; startAt: string; endAt: string; title: string; description: string; url: string }): string {
  const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const escape = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EspanolParaViajeros//Videollamadas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.uid}@vivi`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(input.startAt)}`,
    `DTEND:${stamp(input.endAt)}`,
    `SUMMARY:${escape(input.title)}`,
    `DESCRIPTION:${escape(input.description)}`,
    `URL:${input.url}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(input.title)}`,
    "END:VALARM",
    "BEGIN:VALARM",
    "TRIGGER:-PT30M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(input.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
