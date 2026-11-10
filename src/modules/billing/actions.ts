"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { notifyAdminsLater, notifyLater } from "@/modules/notify/service";
import { logError } from "@/modules/observability/logger";
import { writeAudit } from "@/modules/users/repository";
import { PLANS_TAG, listPlans, myPendingRequest, planRequestsCol, plansCol, subscriptionsCol, toSubscription } from "./repository";
import { allowAction } from "@/modules/security/limits";
import { demoPayments } from "./provider";
import { CURRENCIES, INTERVALS, INTERVAL_DAYS, extendEnd, isActive } from "./rules";

export type BillingState = { status: "idle" | "ok" | "error"; error?: string; n: number };
const ok = (prev: BillingState): BillingState => ({ status: "ok", n: prev.n + 1 });
const fail = (prev: BillingState, error: string): BillingState => ({ status: "error", error, n: prev.n + 1 });
const safeId = (id: unknown): id is string => typeof id === "string" && !!id && id.length < 200 && !id.includes("/");

function refresh() {
  revalidatePath("/[lang]/panel", "layout");
}

async function requireAdmin() {
  return requireRole(await requestLocale(), ["admin"]);
}

/** Activa (o extiende) un plan. Si ya tenía ese plan vigente, se suman los días al final. */
async function activatePlan(uid: string, planId: string, days: number, actorUid: string, source: "manual" | "demo" = "manual") {
  const ref = subscriptionsCol().doc(uid);
  const endsAt = await adminDb().runTransaction(async (tx) => {
    const current = toSubscription(await tx.get(ref));
    const sameAndActive = current && current.planId === planId && isActive(current);
    const end = extendEnd(sameAndActive ? current.endsAt : null, days);
    tx.set(
      ref,
      {
        planId,
        status: "active",
        endsAt: Timestamp.fromDate(new Date(end)),
        source,
        activatedBy: actorUid,
        expiringNotified: false,
        updatedAt: FieldValue.serverTimestamp(),
        ...(sameAndActive ? {} : { startedAt: FieldValue.serverTimestamp() }),
      },
      { merge: true },
    );
    return end;
  });
  const plan = (await listPlans()).find((p) => p.id === planId);
  notifyLater(uid, "plan_activated", { plan_es: plan?.name.es ?? planId, plan_he: plan?.name.he ?? planId, date: endsAt }, "/panel/plan");
  return endsAt;
}

// ---------- Alumno ----------

const requestSchema = z.object({ planId: z.string().min(1).max(60), message: z.string().trim().max(300).optional() });

/** El alumno pide un plan. Sin servicio de pagos conectado, el administrador lo activa a mano. */
export async function requestPlanAction(prev: BillingState, form: FormData): Promise<BillingState> {
  const student = await requireRole(await requestLocale(), ["student"]);
  const parsed = requestSchema.safeParse({ planId: form.get("planId"), message: form.get("message") || undefined });
  if (!parsed.success) return fail(prev, "common.error");
  const plan = (await listPlans()).find((p) => p.id === parsed.data.planId);
  if (!plan || plan.status !== "published" || plan.isDefault || plan.price === null) return fail(prev, "plan.errorUnavailable");
  if (await myPendingRequest(student.uid)) return fail(prev, "plan.errorPending");
  try {
    await planRequestsCol().add({
      uid: student.uid,
      userName: student.displayName,
      userEmail: student.email,
      emailVerified: student.emailVerified,
      planId: plan.id,
      message: parsed.data.message ?? "",
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    logError("billing.request", error);
    return fail(prev, "common.error");
  }
  notifyAdminsLater("plan_request", { name: student.displayName, plan_es: plan.name.es, plan_he: plan.name.he }, "/panel/admin/planes");
  refresh();
  return ok(prev);
}

/**
 * Compra de prueba (solo con PAYMENT_PROVIDER=demo). No recibe datos de tarjeta: el formulario
 * no los envía. Activa el plan por su período, marcado como "demo" para distinguirlo de los pagos reales.
 */
export async function demoPurchaseAction(prev: BillingState, form: FormData): Promise<BillingState> {
  const student = await requireRole(await requestLocale(), ["student"]);
  if (!demoPayments()) return fail(prev, "plan.errorUnavailable");
  const planId = form.get("planId");
  const plan = (await listPlans()).find((p) => p.id === planId);
  if (!plan || plan.status !== "published" || plan.isDefault || !plan.price) return fail(prev, "plan.errorUnavailable");
  if (!(await allowAction(student.uid, "demoPurchase"))) return fail(prev, "common.tooMany");
  try {
    await activatePlan(student.uid, plan.id, INTERVAL_DAYS[plan.interval], student.uid, "demo");
    await writeAudit({ actorUid: student.uid, action: "plan.demoPurchase", target: student.uid, detail: plan.id });
  } catch (error) {
    logError("billing.demoPurchase", error);
    return fail(prev, "common.error");
  }
  // La página se actualiza cuando la persona cierra el mensaje de compra aprobada.
  return ok(prev);
}

export async function cancelRequestAction(form: FormData): Promise<void> {
  const student = await requireRole(await requestLocale(), ["student"]);
  const id = form.get("requestId");
  if (!safeId(id)) return;
  const ref = planRequestsCol().doc(id);
  const snap = await ref.get();
  if (snap.data()?.uid !== student.uid || snap.data()?.status !== "pending") return;
  await ref.update({ status: "cancelled", resolvedAt: FieldValue.serverTimestamp() });
  refresh();
}

// ---------- Administrador ----------

export async function approveRequestAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = form.get("requestId");
  const days = Number(form.get("days"));
  if (!safeId(id) || !Number.isInteger(days) || days < 1 || days > 3650) return;
  const ref = planRequestsCol().doc(id);
  const request = (await ref.get()).data();
  if (!request || request.status !== "pending") return;
  try {
    await activatePlan(request.uid, request.planId, days, admin.uid);
    await ref.update({ status: "approved", days, resolvedBy: admin.uid, resolvedAt: FieldValue.serverTimestamp() });
    await writeAudit({ actorUid: admin.uid, action: "plan.approve", target: request.uid, detail: `${request.planId}:${days}` });
  } catch (error) {
    logError("billing.approve", error);
  }
  refresh();
}

export async function rejectRequestAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = form.get("requestId");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!safeId(id)) return;
  const ref = planRequestsCol().doc(id);
  const request = (await ref.get()).data();
  if (!request || request.status !== "pending") return;
  await ref.update({ status: "rejected", reason, resolvedBy: admin.uid, resolvedAt: FieldValue.serverTimestamp() });
  await writeAudit({ actorUid: admin.uid, action: "plan.reject", target: request.uid, detail: request.planId });
  notifyLater(request.uid, "plan_rejected", { reason: reason || "—" }, "/panel/plan");
  refresh();
}

const assignSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  planId: z.string().min(1).max(60),
  days: z.coerce.number().int().min(1).max(3650),
});

/** Asignar un plan a mano (por ejemplo, después de una transferencia o como regalo). */
export async function assignPlanAction(prev: BillingState, form: FormData): Promise<BillingState> {
  const admin = await requireAdmin();
  const parsed = assignSchema.safeParse({ email: form.get("email"), planId: form.get("planId"), days: form.get("days") });
  if (!parsed.success) return fail(prev, "plan.errorAssign");
  const plan = (await listPlans()).find((p) => p.id === parsed.data.planId);
  if (!plan || plan.isDefault) return fail(prev, "plan.errorAssign");
  const users = await adminDb().collection("users").where("emailLower", "==", parsed.data.email).limit(1).get();
  const user = users.docs[0];
  if (!user || user.data().role !== "student") return fail(prev, "plan.errorNoStudent");
  try {
    await activatePlan(user.id, plan.id, parsed.data.days, admin.uid);
    await writeAudit({ actorUid: admin.uid, action: "plan.assign", target: user.id, detail: `${plan.id}:${parsed.data.days}` });
  } catch (error) {
    logError("billing.assign", error);
    return fail(prev, "common.error");
  }
  refresh();
  return ok(prev);
}

export async function cancelSubscriptionAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const uid = form.get("uid");
  if (!safeId(uid)) return;
  await subscriptionsCol().doc(uid).update({ status: "cancelled", cancelledBy: admin.uid, updatedAt: FieldValue.serverTimestamp() });
  await writeAudit({ actorUid: admin.uid, action: "plan.cancel", target: uid });
  refresh();
}

const lines = (value: FormDataEntryValue | null) =>
  String(value ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 12);

const optionalCount = z.preprocess((v) => (v === "" || v === null ? null : v), z.coerce.number().int().min(0).max(1000).nullable());

const planSchema = z.object({
  planId: z.string().min(1).max(60),
  nameEs: z.string().trim().min(2).max(60),
  nameHe: z.string().trim().min(2).max(60),
  descEs: z.string().trim().max(300),
  descHe: z.string().trim().max(300),
  price: z.preprocess((v) => (v === "" || v === null ? null : v), z.coerce.number().min(0).max(100000).nullable()),
  currency: z.enum(CURRENCIES),
  interval: z.enum(INTERVALS),
  courseWeeks: optionalCount,
  missionDays: optionalCount,
  aiTurnsPerDay: z.coerce.number().int().min(0).max(1000),
  voicePerDay: z.coerce.number().int().min(0).max(1000),
  callsPerMonth: z.coerce.number().int().min(0).max(60),
  order: z.coerce.number().int().min(0).max(99),
  status: z.enum(["draft", "published"]),
});

export async function savePlanAction(prev: BillingState, form: FormData): Promise<BillingState> {
  const admin = await requireAdmin();
  const parsed = planSchema.safeParse(
    Object.fromEntries(
      ["planId", "nameEs", "nameHe", "descEs", "descHe", "price", "currency", "interval", "courseWeeks", "missionDays", "aiTurnsPerDay", "voicePerDay", "callsPerMonth", "order", "status"].map((k) => [k, form.get(k) ?? ""]),
    ),
  );
  if (!parsed.success) return fail(prev, "plan.errorFields");
  const d = parsed.data;
  if (!safeId(d.planId)) return fail(prev, "common.error");
  const current = (await listPlans()).find((p) => p.id === d.planId);
  if (!current) return fail(prev, "common.error");
  // Un plan sin precio no se puede publicar: nunca se muestra un precio inventado.
  if (d.status === "published" && d.price === null) return fail(prev, "plan.errorNoPrice");
  if (current.isDefault && (d.price !== 0 || d.status !== "published")) return fail(prev, "plan.errorDefault");

  try {
    await plansCol().doc(d.planId).update({
      name: { es: d.nameEs, he: d.nameHe },
      description: { es: d.descEs, he: d.descHe },
      benefits: { es: lines(form.get("benefitsEs")), he: lines(form.get("benefitsHe")) },
      price: d.price,
      currency: d.currency,
      interval: d.interval,
      limits: {
        courseWeeks: d.courseWeeks,
        missionDays: d.missionDays,
        aiTurnsPerDay: d.aiTurnsPerDay,
        voicePerDay: d.voicePerDay,
        callsPerMonth: d.callsPerMonth,
        groupCalls: form.get("groupCalls") === "on",
        certificates: form.get("certificates") === "on",
      },
      order: d.order,
      status: d.status,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await writeAudit({ actorUid: admin.uid, action: "plan.save", target: d.planId, detail: `${d.status}:${d.price ?? "-"}${d.currency}` });
  } catch (error) {
    logError("billing.savePlan", error);
    return fail(prev, "common.error");
  }
  updateTag(PLANS_TAG);
  revalidatePath("/[lang]", "layout");
  return ok(prev);
}
