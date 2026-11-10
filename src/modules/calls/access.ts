import "server-only";
import type { AppUser } from "@/modules/users/repository";
import { getBooking, getSlot, getTeacherProfile } from "./repository";

/** La reserva, solo para el alumno que la hizo, su profesor o un administrador. */
export async function bookingFor(user: AppUser, id: string) {
  const booking = await getBooking(id);
  if (!booking) return null;
  const allowed = booking.studentUid === user.uid || booking.teacherUid === user.uid || user.role === "admin";
  return allowed ? booking : null;
}

/** Enlace de la sala: el propio del horario o el del profesor. */
export async function meetingUrlFor(slotId: string, teacherUid: string): Promise<string | null> {
  const [slot, profile] = await Promise.all([getSlot(slotId), getTeacherProfile(teacherUid)]);
  return slot?.meetUrl ?? profile.meetUrl;
}
