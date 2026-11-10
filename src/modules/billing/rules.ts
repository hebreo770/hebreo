/**
 * Planes y límites. Nada de esto tiene precios fijos: los planes se editan desde el panel
 * del administrador. Son reglas sin base de datos, probadas en tests/unit/billing.test.ts.
 */

export const CURRENCIES = ["USD", "ILS", "ARS", "EUR"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const INTERVALS = ["month", "quarter", "year", "once"] as const;
export type Interval = (typeof INTERVALS)[number];

/** Días que dura cada período cuando el administrador activa un plan a mano. */
export const INTERVAL_DAYS: Record<Interval, number> = { month: 30, quarter: 90, year: 365, once: 365 };

export interface PlanLimits {
  /** Semanas abiertas de cada curso. null = todas. */
  courseWeeks: number | null;
  /** Días de la historia del juego disponibles. null = todos. */
  missionDays: number | null;
  /** Conversaciones con IA por día. */
  aiTurnsPerDay: number;
  /** Mensajes por voz por día. */
  voicePerDay: number;
  /** Llamadas individuales con el profesor por mes. */
  callsPerMonth: number;
  /** Puede anotarse en encuentros grupales. */
  groupCalls: boolean;
  /** Recibe certificado al completar un curso. */
  certificates: boolean;
}

/** Si no existe el plan gratuito en la base, se usa este. */
export const FREE_FALLBACK: PlanLimits = {
  courseWeeks: 1,
  missionDays: 2,
  aiTurnsPerDay: 15,
  voicePerDay: 20,
  callsPerMonth: 0,
  groupCalls: false,
  certificates: false,
};

/** El profesor y el administrador no tienen límites. */
export const STAFF_LIMITS: PlanLimits = {
  courseWeeks: null,
  missionDays: null,
  aiTurnsPerDay: 1000,
  voicePerDay: 1000,
  callsPerMonth: 1000,
  groupCalls: true,
  certificates: true,
};

export interface SubscriptionInfo {
  planId: string;
  status: "active" | "cancelled" | "expired";
  endsAt: string | null;
}

/** ¿La suscripción está vigente en este momento? */
export function isActive(sub: SubscriptionInfo | null, now = Date.now()): boolean {
  if (!sub || sub.status !== "active") return false;
  return sub.endsAt === null || new Date(sub.endsAt).getTime() > now;
}

/** Fecha de fin al activar o renovar: si todavía estaba vigente, se suma al final. */
export function extendEnd(currentEnd: string | null, days: number, now = Date.now()): string {
  const base = currentEnd && new Date(currentEnd).getTime() > now ? new Date(currentEnd).getTime() : now;
  return new Date(base + days * 86_400_000).toISOString();
}

/** Precio por mes, para comparar planes y estimar ingresos. */
export function monthlyEquivalent(price: number, interval: Interval): number {
  if (interval === "quarter") return price / 3;
  if (interval === "year") return price / 12;
  if (interval === "once") return 0;
  return price;
}

/** ¿El plan permite ver esta semana? (índice 0 = primera semana publicada) */
export function weekAllowed(index: number, limits: PlanLimits): boolean {
  return limits.courseWeeks === null || index < limits.courseWeeks;
}

export function missionAllowed(day: number, limits: PlanLimits): boolean {
  return limits.missionDays === null || day <= limits.missionDays;
}

/** Mes calendario (UTC) de un instante, para contar las llamadas del plan. */
export function monthKey(instant: string | number | Date): string {
  return new Date(instant).toISOString().slice(0, 7);
}

/** Cuántas llamadas individuales le quedan este mes. */
export function callsLeft(limits: PlanLimits, bookingsThisMonth: number): number {
  return Math.max(0, limits.callsPerMonth - bookingsThisMonth);
}

export function formatPrice(price: number, currency: Currency, locale: string): string {
  return new Intl.NumberFormat(locale === "he" ? "he-IL" : "es-AR", { style: "currency", currency, maximumFractionDigits: price % 1 ? 2 : 0 }).format(price);
}
