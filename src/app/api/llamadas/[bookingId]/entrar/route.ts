import { NextResponse } from "next/server";
import { publicOrigin } from "@/modules/security/origin";
import { getSessionUser, requestLocale } from "@/modules/auth/session";
import { bookingFor, meetingUrlFor } from "@/modules/calls/access";
import { joinState } from "@/modules/calls/rules";

/**
 * Lleva a la sala de la videollamada. El enlace no aparece en la página:
 * solo se entrega a quien reservó (o a su profesor) y solo cuando la sala está abierta.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/llamadas/[bookingId]/entrar">) {
  const locale = await requestLocale();
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(new URL(`/${locale}/ingresar`, publicOrigin(request)));
  const { bookingId } = await params;
  const booking = await bookingFor(user, bookingId);
  const back = new URL(booking && booking.studentUid !== user.uid ? `/${locale}/panel/profesor/agenda` : `/${locale}/panel/llamadas`, publicOrigin(request));
  if (!booking || booking.status !== "booked") return NextResponse.redirect(back);
  if (joinState(booking.startAt, booking.endAt, Date.now()) !== "open") {
    back.searchParams.set("sala", "cerrada");
    return NextResponse.redirect(back);
  }
  const url = await meetingUrlFor(booking.slotId, booking.teacherUid);
  if (!url) {
    back.searchParams.set("sala", "sin-enlace");
    return NextResponse.redirect(back);
  }
  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
