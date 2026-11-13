import "server-only";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { cache } from "react";
import { cached } from "@/modules/cache";
import { adminDb } from "@/modules/firebase/admin";
import type { AppUser } from "@/modules/users/repository";
import { CURRENCIES, FREE_FALLBACK, INTERVALS, STAFF_LIMITS, isActive, type PlanLimits } from "./rules";
import type { Plan, PlanCode, Subscription } from "./types";

export const plansCol = () => adminDb().collection("plans");
export const subscriptionsCol = () => adminDb().collection("subscriptions");
/** Pedidos de plan del sistema anterior: solo se leen para exportar o borrar los datos de una persona. */
export const planRequestsCol = () => adminDb().collection("planRequests");
export const planCodesCol = () => adminDb().collection("planCodes");
export const billingSettingsDoc = () => adminDb().collection("settings").doc("billing");
export const PLANS_TAG = "plans";
export const BILLING_SETTINGS_TAG = "billing-settings";

const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);

function toLimits(d: Partial<PlanLimits> | undefined): PlanLimits {
  const n = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : fallback);
  const orNull = (v: unknown, fallback: number | null) => (v === null ? null : typeof v === "number" && v >= 0 ? v : fallback);
  return {
    courseWeeks: orNull(d?.courseWeeks, FREE_FALLBACK.courseWeeks),
    missionDays: orNull(d?.missionDays, FREE_FALLBACK.missionDays),
    aiTurnsPerDay: n(d?.aiTurnsPerDay, FREE_FALLBACK.aiTurnsPerDay),
    voicePerDay: n(d?.voicePerDay, FREE_FALLBACK.voicePerDay),
    callsPerMonth: n(d?.callsPerMonth, FREE_FALLBACK.callsPerMonth),
    groupCalls: !!d?.groupCalls,
    certificates: !!d?.certificates,
  };
}

export function toPlan(snap: DocumentSnapshot): Plan | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    name: d.name ?? { es: snap.id, he: snap.id },
    description: d.description ?? { es: "", he: "" },
    benefits: { es: d.benefits?.es ?? [], he: d.benefits?.he ?? [] },
    price: typeof d.price === "number" ? d.price : null,
    currency: (CURRENCIES as readonly string[]).includes(d.currency) ? d.currency : "USD",
    interval: (INTERVALS as readonly string[]).includes(d.interval) ? d.interval : "month",
    limits: toLimits(d.limits),
    status: d.status === "published" ? "published" : "draft",
    isDefault: !!d.isDefault,
    order: d.order ?? 99,
  };
}

/** Todos los planes (también borradores), ordenados. Se guardan en caché y se renuevan al editar. */
export const listPlans = () =>
  cached(
    async (): Promise<Plan[]> => {
      const snap = await plansCol().get();
      return snap.docs.map(toPlan).filter((p): p is Plan => p !== null).sort((a, b) => a.order - b.order);
    },
    ["plans"],
    [PLANS_TAG],
  );

export async function publishedPlans() {
  return (await listPlans()).filter((p) => p.status === "published" && p.price !== null);
}

export function toSubscription(snap: DocumentSnapshot): Subscription | null {
  const d = snap.data();
  if (!d) return null;
  return {
    uid: snap.id,
    planId: d.planId,
    status: d.status === "cancelled" || d.status === "expired" ? d.status : "active",
    startedAt: iso(d.startedAt),
    endsAt: iso(d.endsAt),
    source: d.source === "provider" || d.source === "demo" || d.source === "code" ? d.source : "manual",
  };
}

export async function getSubscription(uid: string) {
  return toSubscription(await subscriptionsCol().doc(uid).get());
}

export interface Entitlements {
  plan: Plan | null;
  subscription: Subscription | null;
  limits: PlanLimits;
  /** Tiene un plan pago vigente. */
  paid: boolean;
}

/**
 * Lo que puede hacer cada persona según su plan. Sin plan vigente, se aplica el gratuito.
 * Se calcula una vez por pedido.
 */
export const entitlementsFor = cache(async (user: Pick<AppUser, "uid" | "role">): Promise<Entitlements> => {
  const [plans, subscription] = await Promise.all([listPlans(), getSubscription(user.uid)]);
  const fallbackPlan = plans.find((p) => p.isDefault) ?? null;
  if (user.role !== "student") return { plan: null, subscription, limits: STAFF_LIMITS, paid: false };
  const current = isActive(subscription) ? plans.find((p) => p.id === subscription!.planId) ?? null : null;
  const plan = current ?? fallbackPlan;
  return { plan, subscription, limits: plan?.limits ?? FREE_FALLBACK, paid: !!current && !current.isDefault };
});

/** Número de WhatsApp para consultas y pagos ("" = sin configurar). */
export const billingSettings = () =>
  cached(
    async () => {
      const d = (await billingSettingsDoc().get()).data() ?? {};
      return { whatsapp: typeof d.whatsapp === "string" ? d.whatsapp : "" };
    },
    ["billing-settings"],
    [BILLING_SETTINGS_TAG],
  );

function toCode(snap: DocumentSnapshot): PlanCode | null {
  const d = snap.data();
  if (!d) return null;
  return {
    code: snap.id,
    planId: String(d.planId ?? ""),
    days: Number(d.days ?? 0),
    note: String(d.note ?? ""),
    status: d.status === "used" || d.status === "void" ? d.status : "available",
    createdAt: iso(d.createdAt),
    usedByName: d.usedByName ? String(d.usedByName) : null,
    usedByEmail: d.usedByEmail ? String(d.usedByEmail) : null,
    usedAt: iso(d.usedAt),
  };
}

/** Últimos códigos generados, del más nuevo al más viejo. */
export async function latestCodes(limit = 60): Promise<PlanCode[]> {
  const snap = await planCodesCol().orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map(toCode).filter((c): c is PlanCode => c !== null);
}

export async function activeSubscriptions(): Promise<Subscription[]> {
  const snap = await subscriptionsCol().where("status", "==", "active").limit(500).get();
  return snap.docs.map(toSubscription).filter((s): s is Subscription => s !== null);
}
