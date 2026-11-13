import Link from "next/link";
import { ConfirmForm } from "@/components/ConfirmForm";
import { requireRole } from "@/modules/auth/session";
import { cancelBookingAction, cancelSlotAction } from "@/modules/calls/actions";
import { CallSettingsForm, MeetingLinkForm, SlotForm } from "@/modules/calls/forms";
import { bookingsForSlots, getSettings, getTeacherProfile, listTeacherSlots, teacherBookings, upcomingBookings } from "@/modules/calls/repository";
import { dayKey, joinState } from "@/modules/calls/rules";
import { requestNow, requestTimeZone, timeFormats } from "@/modules/calls/time";
import type { Booking } from "@/modules/calls/types";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function AgendaPage({ params, searchParams }: PageProps<"/[lang]/panel/profesor/agenda">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["teacher", "admin"]);
  const query = await searchParams;
  const isAdmin = user.role === "admin";
  const [messages, tz, profile, slots, mine, settings, all] = await Promise.all([
    getDictionary(locale),
    requestTimeZone(),
    getTeacherProfile(user.uid),
    listTeacherSlots(user.uid),
    teacherBookings(user.uid),
    isAdmin ? getSettings() : null,
    isAdmin ? upcomingBookings() : null,
  ]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "calls.", "common.");
  const f = timeFormats(locale, tz);
  const now = await requestNow();
  const callPage = (id: string) => `/${locale}/panel/profesor/llamadas/${id}`;

  const openSlots = slots.filter((s) => s.status === "open" && new Date(s.endAt).getTime() > now);
  const attendees = await bookingsForSlots(openSlots.map((s) => s.id));
  const upcoming = mine.filter((b) => b.status === "booked" && new Date(b.endAt).getTime() > now).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const toClose = mine.filter((b) => b.status === "booked" && new Date(b.startAt).getTime() <= now && !upcoming.includes(b));
  const today = dayKey(new Date(), tz);

  const reasonField = (
    <label className="block">
      <span className="field-label">{t("calls.reason")}</span>
      <input name="reason" maxLength={200} className="field-input" />
    </label>
  );

  const BookingRow = ({ b, showTeacher = false }: { b: Booking; showTeacher?: boolean }) => {
    const state = joinState(b.startAt, b.endAt, now);
    return (
      <li className="flex flex-wrap items-center gap-3 p-4" data-testid="teacher-booking">
        <div className="min-w-0 flex-1">
          <p className="font-semibold first-letter:uppercase">{f.full(b.startAt)}</p>
          <p className="text-sm text-ink-soft">
            {b.kind === "group" ? `${b.title} · ` : ""}
            {b.studentName}
            {showTeacher ? ` · ${t("calls.withTeacher", { name: b.teacherName })}` : ""}
          </p>
        </div>
        <Link href={callPage(b.id)} className="btn btn-ghost btn-small">{t("calls.prepare")}</Link>
        {state === "open" && (
          <a href={`/api/llamadas/${b.id}/entrar`} target="_blank" rel="noopener" className="btn btn-primary btn-small">{t("calls.enter")}</a>
        )}
      </li>
    );
  };

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("calls.agendaTitle")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("calls.agendaText")}</p>
        <p className="mt-1 text-sm text-ink-soft">{t("calls.zoneNote", { zone: f.zoneLabel })}</p>
      </div>
      {query.sala === "cerrada" && <p role="status" className="rounded-xl bg-sun/20 p-4 font-medium">{t("calls.roomClosed")}</p>}
      {!profile.meetUrl && <p role="status" className="rounded-xl bg-danger/10 p-4 font-medium text-danger-deep">{t("calls.needLink")}</p>}

      {toClose.length > 0 && (
        <section className="space-y-3" aria-labelledby="close-title">
          <h2 id="close-title" className="font-display text-2xl">{t("calls.toCloseTitle")}</h2>
          <ul className="card divide-y divide-line border-2 border-sun bg-white">
            {toClose.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-3 p-4" data-testid="call-to-close">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{b.studentName}</span>
                  <span className="text-sm text-ink-soft first-letter:uppercase">{f.short(b.startAt)}</span>
                </span>
                <Link href={callPage(b.id)} className="btn btn-primary btn-small">{t("calls.closeCall")}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3" aria-labelledby="upcoming-title">
        <h2 id="upcoming-title" className="font-display text-2xl">{t("calls.teacherUpcoming")}</h2>
        {upcoming.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("calls.teacherNoUpcoming")}</p>
        ) : (
          <ul className="card divide-y divide-line bg-white">{upcoming.map((b) => <BookingRow key={b.id} b={b} />)}</ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4 bg-white p-5" aria-labelledby="new-title">
          <h2 id="new-title" className="font-display text-2xl">{t("calls.newSlots")}</h2>
          <SlotForm m={m} today={today} zoneLabel={f.zoneLabel} />
        </section>
        <section className="card space-y-4 bg-white p-5" aria-labelledby="link-title">
          <h2 id="link-title" className="font-display text-2xl">{t("calls.roomTitle")}</h2>
          <MeetingLinkForm m={m} current={profile.meetUrl} />
          {settings && (
            <div className="border-t border-line pt-4">
              <h3 className="mb-2 font-display text-xl">{t("calls.settingsTitle")}</h3>
              <CallSettingsForm m={m} settings={settings} />
            </div>
          )}
        </section>
      </div>

      <section className="space-y-3" aria-labelledby="slots-title">
        <h2 id="slots-title" className="font-display text-2xl">{t("calls.mySlots")}</h2>
        {openSlots.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("calls.noMySlots")}</p>
        ) : (
          <ul className="card divide-y divide-line bg-white">
            {openSlots.map((slot) => {
              const people = attendees.filter((b) => b.slotId === slot.id && b.status === "booked");
              return (
                <li key={slot.id} className="flex flex-wrap items-center gap-3 p-4" data-testid="my-slot">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold first-letter:uppercase">
                      {f.full(slot.startAt)}
                      <span className="ms-2 badge">{slot.kind === "group" ? t("calls.kindGroup") : t("calls.kindIndividual")}</span>
                    </p>
                    <p className="text-sm text-ink-soft">
                      {slot.kind === "group" && `${slot.title} · `}
                      {people.length ? people.map((p) => p.studentName).join(", ") : t("calls.free")}
                      {slot.kind === "group" && ` (${slot.booked}/${slot.capacity})`}
                    </p>
                  </div>
                  {people.length === 1 && slot.kind === "individual" && (
                    <Link href={callPage(people[0].id)} className="btn btn-ghost btn-small">{t("calls.prepare")}</Link>
                  )}
                  {people.length === 1 && slot.kind === "individual" ? (
                    <ConfirmForm
                      action={cancelBookingAction}
                      hidden={{ bookingId: people[0].id }}
                      triggerLabel={t("calls.cancel")}
                      title={t("calls.teacherCancelTitle", { name: people[0].studentName })}
                      text={t("calls.teacherCancelText")}
                      confirmLabel={t("calls.cancel")}
                      cancelLabel={t("common.back")}
                      dialogFields={reasonField}
                    />
                  ) : (
                    <ConfirmForm
                      action={cancelSlotAction}
                      hidden={{ slotId: slot.id }}
                      triggerLabel={t("calls.removeSlot")}
                      title={t("calls.removeSlotTitle")}
                      text={people.length ? t("calls.removeSlotTextBooked", { n: people.length }) : t("calls.removeSlotText")}
                      confirmLabel={t("calls.removeSlot")}
                      cancelLabel={t("common.back")}
                      dialogFields={reasonField}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {all && (
        <section className="space-y-3" aria-labelledby="all-title">
          <h2 id="all-title" className="font-display text-2xl">{t("calls.allUpcoming")}</h2>
          {all.length === 0 ? (
            <p className="card p-5 text-ink-soft">{t("calls.teacherNoUpcoming")}</p>
          ) : (
            <ul className="card divide-y divide-line bg-white">{all.map((b) => <BookingRow key={b.id} b={b} showTeacher />)}</ul>
          )}
        </section>
      )}
    </div>
  );
}
