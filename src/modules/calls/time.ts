import "server-only";
import { cookies } from "next/headers";
import type { Locale } from "@/modules/i18n/config";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "./rules";

export const TZ_COOKIE = "tz";

/** Zona horaria de quien mira la página (la informa su navegador). */
export async function requestTimeZone(): Promise<string> {
  const value = (await cookies()).get(TZ_COOKIE)?.value;
  const decoded = value ? decodeURIComponent(value) : "";
  return isValidTimeZone(decoded) ? decoded : DEFAULT_TIME_ZONE;
}

/** Hora del pedido: se lee una vez por página para que todas las cuentas usen el mismo instante. */
export async function requestNow(): Promise<number> {
  return Date.now();
}

/** Formatos de fecha y hora en la zona de quien mira. */
export function timeFormats(locale: Locale, timeZone: string) {
  const day = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long" });
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const full = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const short = new Intl.DateTimeFormat(locale, { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return {
    day: (iso: string) => day.format(new Date(iso)),
    time: (iso: string) => time.format(new Date(iso)),
    full: (iso: string) => full.format(new Date(iso)),
    short: (iso: string) => short.format(new Date(iso)),
    /** Nombre corto de la zona, para que nadie se confunda de hora. */
    zoneLabel: timeZone.split("/").pop()!.replaceAll("_", " "),
  };
}
