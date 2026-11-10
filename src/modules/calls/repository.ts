import "server-only";
import { Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { adminDb } from "@/modules/firebase/admin";
import { BOOKING_HORIZON_DAYS, DEFAULT_SETTINGS, type CallSettings } from "./rules";
import { SKILLS, type ActivityKind, type Skill } from "./skills";
import type { Assignment, Booking, Slot } from "./types";

export const slotsCol = () => adminDb().collection("slots");
export const bookingsCol = () => adminDb().collection("bookings");
export const teachersCol = () => adminDb().collection("teachers");
export const assignmentsCol = () => adminDb().collection("assignments");
export const settingsDoc = () => adminDb().collection("settings").doc("calls");

export const bookingId = (slotId: string, uid: string) => `${slotId}_${uid}`;
const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : "");
const isoOrNull = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);
const asSkill = (value: unknown): Skill | null => ((SKILLS as readonly string[]).includes(value as string) ? (value as Skill) : null);
const safeId = (id: string) => !!id && !id.includes("/");

export async function getSettings(): Promise<CallSettings> {
  const d = (await settingsDoc().get()).data() ?? {};
  return {
    requireWeek: typeof d.requireWeek === "boolean" ? d.requireWeek : DEFAULT_SETTINGS.requireWeek,
    cancelHours: Number.isFinite(d.cancelHours) ? d.cancelHours : DEFAULT_SETTINGS.cancelHours,
    minNoticeHours: Number.isFinite(d.minNoticeHours) ? d.minNoticeHours : DEFAULT_SETTINGS.minNoticeHours,
  };
}

export async function getTeacherProfile(uid: string): Promise<{ meetUrl: string | null; timeZone: string | null }> {
  const d = (await teachersCol().doc(uid).get()).data() ?? {};
  return { meetUrl: d.meetUrl ?? null, timeZone: d.timeZone ?? null };
}

export function toSlot(snap: DocumentSnapshot): Slot | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    teacherUid: d.teacherUid,
    teacherName: String(d.teacherName ?? ""),
    kind: d.kind === "group" ? "group" : "individual",
    startAt: iso(d.startAt),
    endAt: iso(d.endAt),
    capacity: d.capacity ?? 1,
    booked: d.booked ?? 0,
    title: String(d.title ?? ""),
    status: d.status === "cancelled" ? "cancelled" : "open",
    meetUrl: d.meetUrl ?? null,
    cancelReason: String(d.cancelReason ?? ""),
  };
}

export function toBooking(snap: DocumentSnapshot): Booking | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    slotId: d.slotId,
    teacherUid: d.teacherUid,
    teacherName: String(d.teacherName ?? ""),
    studentUid: d.studentUid,
    studentName: String(d.studentName ?? ""),
    kind: d.kind === "group" ? "group" : "individual",
    title: String(d.title ?? ""),
    startAt: iso(d.startAt),
    endAt: iso(d.endAt),
    status: ["booked", "cancelled", "done", "missed"].includes(d.status) ? d.status : "booked",
    studentNote: String(d.studentNote ?? ""),
    studentTimeZone: typeof d.studentTimeZone === "string" ? d.studentTimeZone : null,
    goalSkill: asSkill(d.goalSkill),
    cancelledBy: d.cancelledBy === "student" || d.cancelledBy === "teacher" ? d.cancelledBy : null,
    cancelReason: String(d.cancelReason ?? ""),
    observations: String(d.observations ?? ""),
  };
}

const slots = (docs: DocumentSnapshot[]) => docs.map(toSlot).filter((s): s is Slot => s !== null);
const bookings = (docs: DocumentSnapshot[]) => docs.map(toBooking).filter((b): b is Booking => b !== null);

export async function getSlot(id: string) {
  return safeId(id) ? toSlot(await slotsCol().doc(id).get()) : null;
}

export async function getBooking(id: string) {
  return safeId(id) ? toBooking(await bookingsCol().doc(id).get()) : null;
}

/** Horarios abiertos de las próximas semanas, de todos los profesores. */
export async function listOpenSlots(now = Date.now()): Promise<Slot[]> {
  const snap = await slotsCol()
    .where("status", "==", "open")
    .where("startAt", ">", Timestamp.fromMillis(now))
    .where("startAt", "<", Timestamp.fromMillis(now + BOOKING_HORIZON_DAYS * 86_400_000))
    .orderBy("startAt", "asc")
    .limit(300)
    .get();
  return slots(snap.docs);
}

export async function listTeacherSlots(teacherUid: string, now = Date.now()): Promise<Slot[]> {
  const snap = await slotsCol()
    .where("teacherUid", "==", teacherUid)
    .where("startAt", ">", Timestamp.fromMillis(now - 3 * 3_600_000))
    .orderBy("startAt", "asc")
    .limit(200)
    .get();
  return slots(snap.docs);
}

/** Reservas activas de una lista de horarios (para saber quién viene a cada uno). */
export async function bookingsForSlots(slotIds: string[]): Promise<Booking[]> {
  const result: Booking[] = [];
  for (let i = 0; i < slotIds.length; i += 30) {
    const chunk = slotIds.slice(i, i + 30);
    const snap = await bookingsCol().where("slotId", "in", chunk).get();
    result.push(...bookings(snap.docs));
  }
  return result.filter((b) => b.status !== "cancelled");
}

export async function studentBookings(uid: string, limit = 30): Promise<Booking[]> {
  const snap = await bookingsCol().where("studentUid", "==", uid).orderBy("startAt", "desc").limit(limit).get();
  return bookings(snap.docs);
}

export async function teacherBookings(uid: string, limit = 60): Promise<Booking[]> {
  const snap = await bookingsCol().where("teacherUid", "==", uid).orderBy("startAt", "desc").limit(limit).get();
  return bookings(snap.docs);
}

/** Todas las llamadas que vienen, para el administrador. */
export async function upcomingBookings(now = Date.now()): Promise<Booking[]> {
  const snap = await bookingsCol()
    .where("status", "==", "booked")
    .where("startAt", ">", Timestamp.fromMillis(now - 3 * 3_600_000))
    .orderBy("startAt", "asc")
    .limit(100)
    .get();
  return bookings(snap.docs);
}

/** Llamadas del día siguiente: el aviso del menú del profesor. */
export async function countSoonForTeacher(uid: string, now = Date.now()): Promise<number> {
  const snap = await bookingsCol().where("teacherUid", "==", uid).where("status", "==", "booked").get();
  return snap.docs
    .map(toBooking)
    .filter((b) => b && new Date(b.endAt).getTime() > now && new Date(b.startAt).getTime() < now + 86_400_000).length;
}

/** Llamadas individuales del alumno en un mes (las canceladas no cuentan). */
export function individualCallsInMonth(list: Booking[], month: string): number {
  return list.filter((b) => b.kind === "individual" && b.status !== "cancelled" && b.startAt.slice(0, 7) === month).length;
}

// ---------- Actividades asignadas ----------

function toAssignment(snap: DocumentSnapshot): Assignment | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    studentUid: d.studentUid,
    teacherName: String(d.teacherName ?? ""),
    kind: (["lesson", "mission", "challenge", "practice"] as const).includes(d.kind) ? (d.kind as ActivityKind) : "practice",
    targetId: d.targetId ?? null,
    skill: asSkill(d.skill),
    note: String(d.note ?? ""),
    status: d.status === "done" ? "done" : "pending",
    createdAt: isoOrNull(d.createdAt),
    doneAt: isoOrNull(d.doneAt),
  };
}

export async function studentAssignments(uid: string, limit = 20): Promise<Assignment[]> {
  const snap = await assignmentsCol().where("studentUid", "==", uid).orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map(toAssignment).filter((a): a is Assignment => a !== null);
}
