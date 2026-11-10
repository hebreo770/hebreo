import "server-only";
import { Timestamp } from "firebase-admin/firestore";
import { listPlans, subscriptionsCol, toSubscription } from "@/modules/billing/repository";
import { bookingsCol, getTeacherProfile, toBooking } from "@/modules/calls/repository";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import { notify } from "./service";

const DAY = 86_400_000;
/** Días sin practicar antes del recordatorio, y cada cuánto se repite como máximo. */
const PRACTICE_AFTER_DAYS = 3;
const PRACTICE_EVERY_DAYS = 7;
const EXPIRING_DAYS = 3;

/**
 * Tareas diarias (las ejecuta Vercel Cron una vez por día):
 * recordatorios de llamadas, planes por vencer o vencidos y recordatorio de práctica.
 * Cada aviso se marca para no repetirse.
 */
export async function runDailyTasks(now = Date.now()) {
  const result = { callReminders: 0, expiring: 0, expired: 0, practice: 0, errors: 0 };
  const db = adminDb();

  // 1. Llamadas de las próximas 24 horas.
  const soon = await bookingsCol()
    .where("status", "==", "booked")
    .where("startAt", ">", Timestamp.fromMillis(now))
    .where("startAt", "<", Timestamp.fromMillis(now + DAY))
    .get();
  for (const doc of soon.docs) {
    if (doc.data().reminderSent) continue;
    const booking = toBooking(doc);
    if (!booking) continue;
    try {
      const teacherTz = (await getTeacherProfile(booking.teacherUid)).timeZone ?? "Asia/Jerusalem";
      await notify(booking.studentUid, "call_reminder", { name: booking.teacherName, at: booking.startAt, tz: booking.studentTimeZone ?? "Asia/Jerusalem" }, "/panel/llamadas");
      await notify(booking.teacherUid, "call_reminder", { name: booking.studentName, at: booking.startAt, tz: teacherTz }, `/panel/profesor/llamadas/${booking.id}`);
      await doc.ref.update({ reminderSent: true });
      result.callReminders += 1;
    } catch (error) {
      result.errors += 1;
      logError("daily.callReminder", error);
    }
  }

  // 2. Planes por vencer y vencidos.
  const plans = await listPlans();
  const active = await subscriptionsCol().where("status", "==", "active").get();
  for (const doc of active.docs) {
    const sub = toSubscription(doc);
    if (!sub?.endsAt) continue;
    const end = new Date(sub.endsAt).getTime();
    const plan = plans.find((p) => p.id === sub.planId);
    const names = { plan_es: plan?.name.es ?? sub.planId, plan_he: plan?.name.he ?? sub.planId };
    try {
      if (end <= now) {
        await doc.ref.update({ status: "expired" });
        await notify(sub.uid, "plan_expired", names, "/panel/plan");
        result.expired += 1;
      } else if (end - now <= EXPIRING_DAYS * DAY && !doc.data().expiringNotified) {
        await notify(sub.uid, "plan_expiring", { ...names, date: sub.endsAt }, "/panel/plan");
        await doc.ref.update({ expiringNotified: true });
        result.expiring += 1;
      }
    } catch (error) {
      result.errors += 1;
      logError("daily.plan", error);
    }
  }

  // 3. Recordatorio de práctica para quien no entra hace días (sin repetirlo seguido).
  const inactive = await db
    .collection("users")
    .where("role", "==", "student")
    .where("stats.lastActivityAt", "<", Timestamp.fromMillis(now - PRACTICE_AFTER_DAYS * DAY))
    .limit(300)
    .get();
  for (const doc of inactive.docs) {
    const last = doc.data().practiceRemindedAt;
    if (last instanceof Timestamp && now - last.toMillis() < PRACTICE_EVERY_DAYS * DAY) continue;
    try {
      await notify(doc.id, "practice_reminder", { name: String(doc.data().displayName ?? "").split(" ")[0] }, "/panel/juego");
      await doc.ref.update({ practiceRemindedAt: Timestamp.fromMillis(now) });
      result.practice += 1;
    } catch (error) {
      result.errors += 1;
      logError("daily.practice", error);
    }
  }
  return result;
}
