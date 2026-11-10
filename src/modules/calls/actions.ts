"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole, requireUser } from "@/modules/auth/session";
import { notesCol } from "@/modules/academy/repository";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import { getUser, writeAudit } from "@/modules/users/repository";
import { entitlementsFor } from "@/modules/billing/repository";
import { callsLeft, monthKey } from "@/modules/billing/rules";
import { after } from "next/server";
import { notify, notifyLater } from "@/modules/notify/service";
import { hasCompletedWeek, buildSkillReport } from "./report";
import {
  assignmentsCol,
  bookingId,
  bookingsCol,
  getSettings,
  getTeacherProfile,
  individualCallsInMonth,
  settingsDoc,
  studentBookings,
  slotsCol,
  teachersCol,
  toBooking,
  toSlot,
} from "./repository";
import {
  DURATIONS,
  MAX_GROUP_CAPACITY,
  MAX_REPEAT_WEEKS,
  canBook,
  canCancel,
  checkMeetingUrl,
  weeklyStarts,
} from "./rules";
import { SKILLS } from "./skills";
import { requestTimeZone } from "./time";
import type { Booking, Slot } from "./types";

export type CallState = { status: "idle" | "ok" | "error"; error?: string; n: number; info?: string };

const ok = (prev: CallState, info?: string): CallState => ({ status: "ok", n: prev.n + 1, info });
const fail = (prev: CallState, error: string): CallState => ({ status: "error", error, n: prev.n + 1 });
const safeId = (id: unknown): id is string => typeof id === "string" && !!id && id.length < 200 && !id.includes("/");
const STAFF = ["teacher", "admin"] as const;

function refresh() {
  revalidatePath("/[lang]/panel", "layout");
}

async function requireStaff() {
  return requireRole(await requestLocale(), STAFF);
}

// ---------- Profesor: enlace y disponibilidad ----------

export async function saveMeetingLinkAction(prev: CallState, form: FormData): Promise<CallState> {
  const teacher = await requireStaff();
  const url = checkMeetingUrl(String(form.get("meetUrl") ?? ""));
  if (!url) return fail(prev, "calls.errorLink");
  try {
    await teachersCol().doc(teacher.uid).set({ meetUrl: url, timeZone: await requestTimeZone(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  } catch (error) {
    logError("calls.saveLink", error);
    return fail(prev, "common.error");
  }
  refresh();
  return ok(prev);
}

const slotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  duration: z.coerce.number().refine((n) => (DURATIONS as readonly number[]).includes(n)),
  repeat: z.coerce.number().int().min(1).max(MAX_REPEAT_WEEKS),
  kind: z.enum(["individual", "group"]),
  capacity: z.coerce.number().int().min(2).max(MAX_GROUP_CAPACITY).optional(),
  title: z.string().trim().max(80).optional(),
});

/** Crea uno o varios horarios (repetidos cada semana) en la hora local del profesor. */
export async function createSlotsAction(prev: CallState, form: FormData): Promise<CallState> {
  const teacher = await requireStaff();
  const parsed = slotSchema.safeParse({
    date: form.get("date"),
    time: form.get("time"),
    duration: form.get("duration"),
    repeat: form.get("repeat") || 1,
    kind: form.get("kind"),
    capacity: form.get("kind") === "group" ? form.get("capacity") : undefined,
    title: form.get("title") || undefined,
  });
  if (!parsed.success) return fail(prev, "calls.errorSlotFields");
  const { date, time, duration, repeat, kind } = parsed.data;
  if (kind === "group" && (!parsed.data.title || parsed.data.title.length < 3 || !parsed.data.capacity)) return fail(prev, "calls.errorGroupFields");

  const profile = await getTeacherProfile(teacher.uid);
  if (!profile.meetUrl) return fail(prev, "calls.errorNoLink");

  const tz = await requestTimeZone();
  const starts = weeklyStarts(date, time, tz, repeat).filter((d) => d.getTime() > Date.now() + 15 * 60_000);
  if (!starts.length) return fail(prev, "calls.errorPast");

  // Que no se superponga con otro horario del mismo profesor.
  const first = starts[0].getTime();
  const last = starts.at(-1)!.getTime() + duration * 60_000;
  const existing = await slotsCol()
    .where("teacherUid", "==", teacher.uid)
    .where("startAt", ">", Timestamp.fromMillis(first - 3 * 3_600_000))
    .where("startAt", "<", Timestamp.fromMillis(last))
    .get();
  const busy = existing.docs.map(toSlot).filter((s) => s && s.status === "open");
  const overlaps = starts.some((start) => {
    const end = start.getTime() + duration * 60_000;
    return busy.some((s) => s && start.getTime() < new Date(s.endAt).getTime() && end > new Date(s.startAt).getTime());
  });
  if (overlaps) return fail(prev, "calls.errorOverlap");

  try {
    const batch = adminDb().batch();
    for (const start of starts) {
      batch.create(slotsCol().doc(), {
        teacherUid: teacher.uid,
        teacherName: teacher.displayName,
        kind,
        startAt: Timestamp.fromDate(start),
        endAt: Timestamp.fromMillis(start.getTime() + duration * 60_000),
        capacity: kind === "group" ? parsed.data.capacity : 1,
        booked: 0,
        title: kind === "group" ? parsed.data.title : "",
        status: "open",
        meetUrl: null,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
    await teachersCol().doc(teacher.uid).set({ timeZone: tz }, { merge: true });
  } catch (error) {
    logError("calls.createSlots", error);
    return fail(prev, "common.error");
  }
  refresh();
  return ok(prev, String(starts.length));
}

/** El profesor cancela un horario: se avisa a quienes lo habían reservado. */
export async function cancelSlotAction(form: FormData): Promise<void> {
  const teacher = await requireStaff();
  const slotId = form.get("slotId");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!safeId(slotId)) return;
  const ref = slotsCol().doc(slotId);
  const slot = toSlot(await ref.get());
  if (!slot || slot.status !== "open" || (slot.teacherUid !== teacher.uid && teacher.role !== "admin")) return;
  try {
    const active = await bookingsCol().where("slotId", "==", slotId).where("status", "==", "booked").get();
    const batch = adminDb().batch();
    batch.update(ref, { status: "cancelled", cancelReason: reason, booked: 0 });
    for (const doc of active.docs) {
      batch.update(doc.ref, { status: "cancelled", cancelledBy: "teacher", cancelReason: reason, cancelledAt: FieldValue.serverTimestamp() });
    }
    await batch.commit();
    for (const doc of active.docs) {
      const booking = toBooking(doc);
      if (booking) notifyOtherParty(booking, "teacher", "call_cancelled");
    }
    await writeAudit({ actorUid: teacher.uid, action: "calls.cancelSlot", target: slotId, detail: `${active.size}` });
  } catch (error) {
    logError("calls.cancelSlot", error);
  }
  refresh();
}

// ---------- Alumno: reservar, cancelar y cambiar ----------

/** Avisa a la otra persona de la llamada, con la hora en su zona horaria. */
function notifyOtherParty(booking: Booking, by: "student" | "teacher", type: "call_cancelled" | "call_rescheduled") {
  after(async () => {
    if (by === "student") {
      const tz = (await getTeacherProfile(booking.teacherUid)).timeZone ?? booking.studentTimeZone ?? "Asia/Jerusalem";
      await notify(booking.teacherUid, type, { name: booking.studentName, at: booking.startAt, tz }, "/panel/profesor/agenda");
    } else {
      await notify(booking.studentUid, type, { name: booking.teacherName, at: booking.startAt, tz: booking.studentTimeZone ?? "Asia/Jerusalem" }, "/panel/llamadas");
    }
  });
}

const bookSchema = z.object({ slotId: z.string().min(1).max(200).refine((v) => !v.includes("/")), note: z.string().max(300).optional() });

export async function bookSlotAction(prev: CallState, form: FormData): Promise<CallState> {
  const locale = await requestLocale();
  const student = await requireRole(locale, ["student"]);
  const parsed = bookSchema.safeParse({ slotId: form.get("slotId"), note: form.get("note") || undefined });
  if (!parsed.success) return fail(prev, "common.error");
  const { slotId } = parsed.data;
  const note = (parsed.data.note ?? "").trim();

  const [settings, completedWeek, report, entitlements, history, tz] = await Promise.all([
    getSettings(),
    hasCompletedWeek(student.uid),
    buildSkillReport(student.uid, locale),
    entitlementsFor(student),
    studentBookings(student.uid, 60),
    requestTimeZone(),
  ]);
  let booked: Slot | null = null;
  const slotRef = slotsCol().doc(slotId);
  const ref = bookingsCol().doc(bookingId(slotId, student.uid));

  try {
    const outcome = await adminDb().runTransaction(async (tx) => {
      const [slotSnap, existing, mine] = await Promise.all([
        tx.get(slotRef),
        tx.get(ref),
        tx.get(bookingsCol().where("studentUid", "==", student.uid).where("status", "==", "booked")),
      ]);
      const slot = toSlot(slotSnap);
      if (!slot) return "calls.errorUnavailable";
      if (existing.data()?.status === "booked") return "calls.errorAlreadyBooked";
      const now = Date.now();
      const hasUpcomingIndividual = mine.docs.map(toBooking).some((b) => b && b.kind === "individual" && new Date(b.endAt).getTime() > now);
      // El plan decide cuántas llamadas individuales por mes y si incluye encuentros grupales.
      const planAllows =
        slot.kind === "individual"
          ? callsLeft(entitlements.limits, individualCallsInMonth(history, monthKey(slot.startAt))) > 0
          : entitlements.limits.groupCalls;
      const check = canBook({ slot, now, settings, hasUpcomingIndividual, completedWeek, planAllows });
      if (!check.ok) return check.error;
      tx.set(ref, {
        slotId,
        teacherUid: slot.teacherUid,
        teacherName: slot.teacherName,
        studentUid: student.uid,
        studentName: student.displayName,
        kind: slot.kind,
        title: slot.title,
        startAt: Timestamp.fromDate(new Date(slot.startAt)),
        endAt: Timestamp.fromDate(new Date(slot.endAt)),
        status: "booked",
        studentNote: note,
        studentTimeZone: tz,
        goalSkill: slot.kind === "individual" ? report.weakest : null,
        cancelledBy: null,
        cancelReason: "",
        observations: "",
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(slotRef, { booked: FieldValue.increment(1) });
      booked = slot;
      return "ok";
    });
    if (outcome !== "ok") return fail(prev, outcome);
  } catch (error) {
    logError("calls.book", error);
    return fail(prev, "common.error");
  }
  const slotInfo = booked as Slot | null;
  if (slotInfo) {
    const teacherTz = (await getTeacherProfile(slotInfo.teacherUid)).timeZone ?? tz;
    notifyLater(slotInfo.teacherUid, "call_booked", { name: student.displayName, at: slotInfo.startAt, tz: teacherTz }, `/panel/profesor/llamadas/${ref.id}`);
  }
  refresh();
  return ok(prev);
}

export async function cancelBookingAction(form: FormData): Promise<void> {
  const user = await requireUser(await requestLocale());
  const id = form.get("bookingId");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!safeId(id)) return;
  const settings = await getSettings();
  const ref = bookingsCol().doc(id);
  try {
    const cancelled = await adminDb().runTransaction(async (tx) => {
      const booking = toBooking(await tx.get(ref));
      if (!booking) return null;
      const by: "student" | "teacher" | null = booking.studentUid === user.uid ? "student" : booking.teacherUid === user.uid || user.role === "admin" ? "teacher" : null;
      if (!by || !canCancel({ startAt: booking.startAt, status: booking.status, now: Date.now(), by, cancelHours: settings.cancelHours })) return null;
      tx.update(ref, { status: "cancelled", cancelledBy: by, cancelReason: reason, cancelledAt: FieldValue.serverTimestamp() });
      tx.update(slotsCol().doc(booking.slotId), { booked: FieldValue.increment(-1) });
      return { booking, by };
    });
    if (cancelled) notifyOtherParty(cancelled.booking, cancelled.by, "call_cancelled");
  } catch (error) {
    logError("calls.cancelBooking", error);
  }
  refresh();
}

/** Cambiar de horario: cancela la reserva vieja y toma la nueva en un solo paso. */
export async function rescheduleAction(prev: CallState, form: FormData): Promise<CallState> {
  const locale = await requestLocale();
  const student = await requireRole(locale, ["student"]);
  const oldId = form.get("bookingId");
  const slotId = form.get("slotId");
  if (!safeId(oldId) || !safeId(slotId)) return fail(prev, "common.error");
  const settings = await getSettings();
  const oldRef = bookingsCol().doc(oldId);
  const newSlotRef = slotsCol().doc(slotId);
  const newRef = bookingsCol().doc(bookingId(slotId, student.uid));
  let moved: Booking | null = null;
  try {
    const outcome = await adminDb().runTransaction(async (tx) => {
      const [oldSnap, slotSnap, existing] = await Promise.all([tx.get(oldRef), tx.get(newSlotRef), tx.get(newRef)]);
      const old = toBooking(oldSnap);
      const slot = toSlot(slotSnap);
      if (!old || old.studentUid !== student.uid || !slot) return "calls.errorUnavailable";
      if (old.slotId === slotId || existing.data()?.status === "booked") return "calls.errorAlreadyBooked";
      const now = Date.now();
      if (!canCancel({ startAt: old.startAt, status: old.status, now, by: "student", cancelHours: settings.cancelHours })) return "calls.errorTooLate";
      if (slot.kind !== old.kind) return "calls.errorUnavailable";
      // Ya tenía una semana completa cuando reservó: no se vuelve a pedir.
      const check = canBook({ slot, now, settings, hasUpcomingIndividual: false, completedWeek: true });
      if (!check.ok) return check.error;
      tx.update(oldRef, { status: "cancelled", cancelledBy: "student", cancelReason: "", rescheduledTo: newRef.id, cancelledAt: FieldValue.serverTimestamp() });
      tx.update(slotsCol().doc(old.slotId), { booked: FieldValue.increment(-1) });
      tx.set(newRef, {
        slotId,
        teacherUid: slot.teacherUid,
        teacherName: slot.teacherName,
        studentUid: student.uid,
        studentName: student.displayName,
        kind: slot.kind,
        title: slot.title,
        startAt: Timestamp.fromDate(new Date(slot.startAt)),
        endAt: Timestamp.fromDate(new Date(slot.endAt)),
        status: "booked",
        studentNote: old.studentNote,
        studentTimeZone: old.studentTimeZone,
        goalSkill: old.goalSkill,
        cancelledBy: null,
        cancelReason: "",
        observations: "",
        rescheduledFrom: oldRef.id,
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(newSlotRef, { booked: FieldValue.increment(1) });
      moved = { ...old, id: newRef.id, startAt: slot.startAt, endAt: slot.endAt, slotId };
      return "ok";
    });
    if (outcome !== "ok") return fail(prev, outcome);
    if (moved) notifyOtherParty(moved, "student", "call_rescheduled");
  } catch (error) {
    logError("calls.reschedule", error);
    return fail(prev, "common.error");
  }
  refresh();
  return ok(prev);
}

// ---------- Después de la llamada ----------

const closeSchema = z.object({
  bookingId: z.string().min(1).max(200).refine((v) => !v.includes("/")),
  attended: z.enum(["yes", "no"]),
  observations: z.string().trim().max(2000),
  activity: z.string().max(200),
  activityNote: z.string().trim().max(300),
});

/** El profesor cierra la llamada: asistencia, observaciones y una actividad de refuerzo. */
export async function closeBookingAction(prev: CallState, form: FormData): Promise<CallState> {
  const teacher = await requireStaff();
  const parsed = closeSchema.safeParse({
    bookingId: form.get("bookingId"),
    attended: form.get("attended"),
    observations: form.get("observations") ?? "",
    activity: form.get("activity") ?? "none",
    activityNote: form.get("activityNote") ?? "",
  });
  if (!parsed.success) return fail(prev, "calls.errorCloseFields");
  const { attended, observations, activity, activityNote } = parsed.data;
  const ref = bookingsCol().doc(parsed.data.bookingId);
  const booking = toBooking(await ref.get());
  if (!booking || (booking.teacherUid !== teacher.uid && teacher.role !== "admin")) return fail(prev, "common.error");
  if (booking.status !== "booked") return fail(prev, "calls.errorAlreadyClosed");
  if (new Date(booking.startAt).getTime() > Date.now()) return fail(prev, "calls.errorNotStarted");

  const assignment = parseActivity(activity);
  try {
    const batch = adminDb().batch();
    batch.update(ref, {
      status: attended === "yes" ? "done" : "missed",
      observations,
      closedAt: FieldValue.serverTimestamp(),
      closedBy: teacher.uid,
    });
    // Las observaciones también quedan en el seguimiento del alumno.
    if (observations) {
      batch.create(notesCol().doc(), {
        studentUid: booking.studentUid,
        authorUid: teacher.uid,
        authorName: teacher.displayName,
        text: observations,
        bookingId: booking.id,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
    if (assignment) {
      batch.create(assignmentsCol().doc(), {
        studentUid: booking.studentUid,
        teacherUid: teacher.uid,
        teacherName: teacher.displayName,
        ...assignment,
        note: activityNote,
        bookingId: booking.id,
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
        doneAt: null,
      });
    }
    await batch.commit();
  } catch (error) {
    logError("calls.close", error);
    return fail(prev, "common.error");
  }
  if (assignment) notifyLater(booking.studentUid, "assignment_new", { name: teacher.displayName }, "/panel/llamadas");
  refresh();
  return ok(prev);
}

/** "lesson:abc:construction" → actividad. "none" → sin actividad. */
function parseActivity(value: string) {
  if (!value || value === "none") return null;
  const [kind, targetId, skill] = value.split(":");
  if (!["lesson", "mission", "challenge", "practice"].includes(kind)) return null;
  if (targetId && !safeId(targetId)) return null;
  return {
    kind,
    targetId: targetId || null,
    skill: (SKILLS as readonly string[]).includes(skill) ? skill : null,
  };
}

/** Asignar una actividad sin llamada de por medio (desde el informe del alumno). */
export async function assignActivityAction(prev: CallState, form: FormData): Promise<CallState> {
  const teacher = await requireStaff();
  const studentUid = form.get("studentUid");
  const assignment = parseActivity(String(form.get("activity") ?? ""));
  const note = String(form.get("note") ?? "").trim().slice(0, 300);
  if (!safeId(studentUid) || !assignment) return fail(prev, "calls.errorActivity");
  if (assignment.kind === "practice" && !note && !assignment.skill) return fail(prev, "calls.errorActivity");
  const student = await getUser(studentUid);
  if (!student || student.role !== "student") return fail(prev, "common.error");
  try {
    await assignmentsCol().add({
      studentUid,
      teacherUid: teacher.uid,
      teacherName: teacher.displayName,
      ...assignment,
      note,
      bookingId: null,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      doneAt: null,
    });
  } catch (error) {
    logError("calls.assign", error);
    return fail(prev, "common.error");
  }
  notifyLater(studentUid, "assignment_new", { name: teacher.displayName }, "/panel/llamadas");
  refresh();
  return ok(prev);
}

export async function completeAssignmentAction(form: FormData): Promise<void> {
  const user = await requireUser(await requestLocale());
  const id = form.get("assignmentId");
  if (!safeId(id)) return;
  const ref = assignmentsCol().doc(id);
  const snap = await ref.get();
  if (snap.data()?.studentUid !== user.uid || snap.data()?.status !== "pending") return;
  await ref.update({ status: "done", doneAt: FieldValue.serverTimestamp() });
  refresh();
}

// ---------- Administrador: condiciones ----------

const settingsSchema = z.object({
  cancelHours: z.coerce.number().int().min(0).max(72),
  minNoticeHours: z.coerce.number().int().min(0).max(48),
});

export async function saveCallSettingsAction(prev: CallState, form: FormData): Promise<CallState> {
  const admin = await requireRole(await requestLocale(), ["admin"]);
  const parsed = settingsSchema.safeParse({ cancelHours: form.get("cancelHours"), minNoticeHours: form.get("minNoticeHours") });
  if (!parsed.success) return fail(prev, "calls.errorSettings");
  try {
    await settingsDoc().set({ ...parsed.data, requireWeek: form.get("requireWeek") === "on" }, { merge: true });
    await writeAudit({ actorUid: admin.uid, action: "calls.settings", target: "calls", detail: JSON.stringify(parsed.data) });
  } catch (error) {
    logError("calls.settings", error);
    return fail(prev, "common.error");
  }
  refresh();
  return ok(prev);
}
