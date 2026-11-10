import { getSessionUser, requestLocale } from "@/modules/auth/session";
import { publicOrigin } from "@/modules/security/origin";
import { bookingFor } from "@/modules/calls/access";
import { buildIcs } from "@/modules/calls/rules";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";

/** Evento para agregar la llamada al calendario del celular o la computadora, con recordatorios. */
export async function GET(request: Request, { params }: RouteContext<"/api/llamadas/[bookingId]/calendario">) {
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  const { bookingId } = await params;
  const booking = await bookingFor(user, bookingId);
  if (!booking || booking.status !== "booked") return new Response(null, { status: 404 });

  const locale = await requestLocale();
  const t = translatorFor(await getDictionary(locale));
  const forStudent = booking.studentUid === user.uid;
  const page = new URL(forStudent ? `/${locale}/panel/llamadas` : `/${locale}/panel/profesor/llamadas/${booking.id}`, publicOrigin(request)).toString();
  const title = booking.kind === "group"
    ? t("calls.icsGroupTitle", { title: booking.title })
    : forStudent
      ? t("calls.icsTitle", { name: booking.teacherName })
      : t("calls.icsTitle", { name: booking.studentName });

  const ics = buildIcs({ uid: booking.id, startAt: booking.startAt, endAt: booking.endAt, title, description: t("calls.icsDescription", { url: page }), url: page });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="videollamada.ics"`,
      "Cache-Control": "no-store",
    },
  });
}
