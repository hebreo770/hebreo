"use server";

import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { notifyAdminsLater, notifyLater } from "@/modules/notify/service";
import { logError } from "@/modules/observability/logger";
import { allowAction } from "@/modules/security/limits";
import { writeAudit } from "@/modules/users/repository";
import { newPlanCode, normalizePlanCode, normalizeWhatsapp } from "./codes";
import { BILLING_SETTINGS_TAG, PLANS_TAG, billingSettingsDoc, listPlans, planCodesCol, plansCol, subscriptionsCol, toSubscription } from "./repository";
import { CURRENCIES, INTERVALS, extendEnd, isActive } from "./rules";
import type { Subscription } from "./types";

export type BillingState = { status: "idle" | "ok" | "error"; error?: string; n: number };
export type CodesState = BillingState & { codes?: string[] };
export type RedeemState = BillingState & { plan?: string; endsAt?: string };
const ok = (prev: BillingState): BillingState => ({ status: "ok", n: prev.n + 1 });
const fail = (prev: BillingState, error: string): BillingState => ({ status: "error", error, n: prev.n + 1 });
const safeId = (id: unknown): id is string => typeof id === "string" && !!id && id.length < 200 && !id.includes("/");

function refresh() {
  revalidatePath("/[lang]/panel", "layout");
}

async function requireAdmin() {
  return requireRole(await requestLocale(), ["admin"]);
}

/** Error esperado (código inválido, ya usado...) que se muestra a la persona tal cual. */
class BillingError extends Error {}

/**
 * Activa (o extiende) un plan. Si ya tenía ese plan vigente, se suman los días al final.
 * `prepare` permite leer y validar otros documentos en la misma transacción (por ejemplo, el
 * código que se canjea) y devuelve lo que hay que escribir: así el código no puede usarse dos veces.
 */
async function activatePlan(
  uid: string,
  planId: string,
  days: number,
  actorUid: string,
  source: Subscription["source"],
  prepare?: (tx: Transaction) => Promise<(tx: Transaction) => void>,
) {
  const ref = subscriptionsCol().doc(uid);
  const endsAt = await adminDb().runTransaction(async (tx) => {
    const write = prepare ? await prepare(tx) : null;
    const current = toSubscription(await tx.get(ref));
    const sameAndActive = current && current.planId === planId && isActive(current);
    const end = extendEnd(sameAndActive ? current.endsAt : null, days);
    write?.(tx);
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

/**
 * El alumno canjea el código que le mandó la academia después de pagar.
 * Todo en una transacción: el código se marca como usado y el plan se activa juntos.
 */
export async function redeemCodeAction(prev: RedeemState, form: FormData): Promise<RedeemState> {
  const student = await requireRole(await requestLocale(), ["student"]);
  const code = normalizePlanCode(String(form.get("code") ?? ""));
  if (!code) return fail(prev, "plan.codeInvalid");
  if (!(await allowAction(student.uid, "codeRedeem"))) return fail(prev, "common.tooMany");
  const ref = planCodesCol().doc(code);
  try {
    const data = (await ref.get()).data();
    if (!data || data.status !== "available") return fail(prev, "plan.codeInvalid");
    const plan = (await listPlans()).find((p) => p.id === data.planId);
    if (!plan || plan.isDefault) return fail(prev, "plan.codeInvalid");
    const endsAt = await activatePlan(student.uid, plan.id, data.days, student.uid, "code", async (tx) => {
      const fresh = (await tx.get(ref)).data();
      if (!fresh || fresh.status !== "available") throw new BillingError("plan.codeInvalid");
      return (t) =>
        t.update(ref, { status: "used", usedBy: student.uid, usedByName: student.displayName, usedByEmail: student.email, usedAt: FieldValue.serverTimestamp() });
    });
    await writeAudit({ actorUid: student.uid, action: "plan.redeem", target: student.uid, detail: `${plan.id}:${data.days}` });
    notifyAdminsLater("code_redeemed", { name: student.displayName, plan_es: plan.name.es, plan_he: plan.name.he }, "/panel/admin/planes");
    refresh();
    return { status: "ok", n: prev.n + 1, plan: plan.id, endsAt };
  } catch (error) {
    if (error instanceof BillingError) return fail(prev, error.message);
    logError("billing.redeem", error);
    return fail(prev, "common.error");
  }
}

// ---------- Administrador ----------

const generateSchema = z.object({
  planId: z.string().min(1).max(60),
  days: z.coerce.number().int().min(1).max(3650),
  quantity: z.coerce.number().int().min(1).max(20),
  note: z.string().trim().max(120),
});

/** Genera códigos para un plan. Se entregan uno por persona, después de confirmar el pago. */
export async function generateCodesAction(prev: CodesState, form: FormData): Promise<CodesState> {
  const admin = await requireAdmin();
  const parsed = generateSchema.safeParse({ planId: form.get("planId"), days: form.get("days"), quantity: form.get("quantity"), note: form.get("note") ?? "" });
  if (!parsed.success) return fail(prev, "plan.errorCodes");
  const plan = (await listPlans()).find((p) => p.id === parsed.data.planId);
  if (!plan || plan.isDefault) return fail(prev, "plan.errorCodes");
  const codes: string[] = [];
  try {
    for (let tries = 0; codes.length < parsed.data.quantity && tries < parsed.data.quantity * 3; tries++) {
      const code = newPlanCode();
      // create() falla si el código ya existiera (casi imposible): en ese caso se prueba con otro.
      const created = await planCodesCol()
        .doc(code)
        .create({
          planId: plan.id,
          days: parsed.data.days,
          note: parsed.data.note,
          status: "available",
          createdBy: admin.uid,
          createdAt: FieldValue.serverTimestamp(),
        })
        .then(
          () => true,
          () => false,
        );
      if (created) codes.push(code);
    }
    await writeAudit({ actorUid: admin.uid, action: "plan.codes", target: plan.id, detail: `${codes.length}x${parsed.data.days}` });
  } catch (error) {
    logError("billing.codes", error);
    return fail(prev, "common.error");
  }
  if (codes.length === 0) return fail(prev, "common.error");
  refresh();
  return { status: "ok", n: prev.n + 1, codes };
}

/** Anula un código que todavía no se usó (por ejemplo, si se mandó a quien no correspondía). */
export async function voidCodeAction(form: FormData): Promise<void> {
  const admin = await requireAdmin();
  const code = normalizePlanCode(String(form.get("code") ?? ""));
  if (!code) return;
  const ref = planCodesCol().doc(code);
  await adminDb().runTransaction(async (tx) => {
    if ((await tx.get(ref)).data()?.status !== "available") return;
    tx.update(ref, { status: "void", voidedBy: admin.uid, voidedAt: FieldValue.serverTimestamp() });
  });
  await writeAudit({ actorUid: admin.uid, action: "plan.voidCode", target: code });
  refresh();
}

/** Número de WhatsApp al que escriben los interesados en un plan. */
export async function saveWhatsappAction(prev: BillingState, form: FormData): Promise<BillingState> {
  const admin = await requireAdmin();
  const number = normalizeWhatsapp(String(form.get("whatsapp") ?? ""));
  if (number === null) return fail(prev, "plan.errorWhatsapp");
  await billingSettingsDoc().set({ whatsapp: number, updatedBy: admin.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await writeAudit({ actorUid: admin.uid, action: "plan.whatsapp", target: "settings" });
  updateTag(BILLING_SETTINGS_TAG);
  refresh();
  return ok(prev);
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
    await activatePlan(user.id, plan.id, parsed.data.days, admin.uid, "manual");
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
