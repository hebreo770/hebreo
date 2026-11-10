import type { ActivityKind, Skill } from "./skills";

export type SlotKind = "individual" | "group";

export interface Slot {
  id: string;
  teacherUid: string;
  teacherName: string;
  kind: SlotKind;
  startAt: string;
  endAt: string;
  capacity: number;
  booked: number;
  /** Solo en encuentros grupales: el tema. */
  title: string;
  status: "open" | "cancelled";
  /** Enlace propio de este horario; si no hay, se usa el del profesor. */
  meetUrl: string | null;
  cancelReason: string;
}

export type BookingStatus = "booked" | "cancelled" | "done" | "missed";

export interface Booking {
  id: string;
  slotId: string;
  teacherUid: string;
  teacherName: string;
  studentUid: string;
  studentName: string;
  kind: SlotKind;
  title: string;
  startAt: string;
  endAt: string;
  status: BookingStatus;
  /** Lo que el alumno quiere practicar. */
  studentNote: string;
  /** Zona horaria del alumno al reservar: para los avisos y recordatorios. */
  studentTimeZone: string | null;
  /** Objetivo sugerido al reservar, según su habilidad más floja. */
  goalSkill: Skill | null;
  cancelledBy: "student" | "teacher" | null;
  cancelReason: string;
  observations: string;
}

export interface Assignment {
  id: string;
  studentUid: string;
  teacherName: string;
  kind: ActivityKind;
  targetId: string | null;
  skill: Skill | null;
  note: string;
  status: "pending" | "done";
  createdAt: string | null;
  doneAt: string | null;
}
