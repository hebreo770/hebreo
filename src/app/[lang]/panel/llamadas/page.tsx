import Link from "next/link";
import { ConfirmForm } from "@/components/ConfirmForm";
import { requireRole } from "@/modules/auth/session";
import { entitlementsFor } from "@/modules/billing/repository";
import { callsLeft, monthKey } from "@/modules/billing/rules";
import { cancelBookingAction, completeAssignmentAction } from "@/modules/calls/actions";
import { BookButton } from "@/modules/calls/forms";
import { activityDescriber, hasCompletedWeek } from "@/modules/calls/report";
import { getSettings, individualCallsInMonth, listOpenSlots, studentAssignments, studentBookings } from "@/modules/calls/repository";
import { canCancel, dayKey, joinState } from "@/modules/calls/rules";
import { requestNow, requestTimeZone, timeFormats } from "@/modules/calls/time";
import type { Slot } from "@/modules/calls/types";
import { StatusBadge, activityText, skillLabel } from "@/modules/calls/ui";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function CallsPage({ params, searchParams }: PageProps<"/[lang]/panel/llamadas">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["student"]);
  const query = await searchParams;
  const [messages, tz, settings, completedWeek, slots, bookings, assignments, describe, entitlements] = await Promise.all([
    getDictionary(locale),
    requestTimeZone(),
    getSettings(),
    hasCompletedWeek(user.uid),
    listOpenSlots(),
    studentBookings(user.uid),
    studentAssignments(user.uid),
    activityDescriber(locale),
    entitlementsFor(user),
  ]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "calls.", "common.");
  const f = timeFormats(locale, tz);
  const now = await requestNow();
  const base = `/${locale}/panel/llamadas`;

  const upcoming = bookings.filter((b) => b.status === "booked" && new Date(b.endAt).getTime() > now).sort((a, b) => a.startAt.localeCompare(b.startAt));
  const history = bookings.filter((b) => !upcoming.includes(b));
  const nextIndividual = upcoming.find((b) => b.kind === "individual");
  const rescheduling = typeof query.cambiar === "string" ? upcoming.find((b) => b.id === query.cambiar && b.kind === "individual") : undefined;
  const bookedSlots = new Set(upcoming.map((b) => b.slotId));
  const mustCompleteWeek = settings.requireWeek && !completedWeek;
  // El plan decide cuántas llamadas individuales por mes y si incluye encuentros grupales.
  const planCalls = callsLeft(entitlements.limits, individualCallsInMonth(bookings, monthKey(now)));
  const planBlocksIndividual = !rescheduling && planCalls === 0;
  const canBookIndividual = ((!nextIndividual && !mustCompleteWeek) || !!rescheduling) && !planBlocksIndividual;
  const minStart = now + settings.minNoticeHours * 3_600_000;

  const free = slots.filter((s) => s.booked < s.capacity && new Date(s.startAt).getTime() >= minStart && !bookedSlots.has(s.id));
  const individual = free.filter((s) => s.kind === "individual");
  const groups = slots.filter((s) => s.kind === "group" && new Date(s.startAt).getTime() > now);
  const byDay = new Map<string, Slot[]>();
  for (const slot of individual) byDay.set(dayKey(slot.startAt, tz), [...(byDay.get(dayKey(slot.startAt, tz)) ?? []), slot]);
  const pending = assignments.filter((a) => a.status === "pending");
  const done = assignments.filter((a) => a.status === "done");

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("calls.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("calls.text")}</p>
        <p className="mt-1 text-sm text-ink-soft">{t("calls.zoneNote", { zone: f.zoneLabel })}</p>
      </div>

      {query.sala === "cerrada" && <p role="status" className="rounded-xl bg-sun/20 p-4 font-medium">{t("calls.roomClosed")}</p>}
      {query.sala === "sin-enlace" && <p role="status" className="rounded-xl bg-danger/10 p-4 font-medium text-danger-deep">{t("calls.roomNoLink")}</p>}

      {/* Próximas llamadas */}
      <section aria-labelledby="next-title" className="space-y-3">
        <h2 id="next-title" className="font-display text-2xl">{t("calls.nextTitle")}</h2>
        {upcoming.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("calls.noUpcoming")}</p>
        ) : (
          upcoming.map((booking) => {
            const state = joinState(booking.startAt, booking.endAt, now);
            const cancellable = canCancel({ startAt: booking.startAt, status: booking.status, now, by: "student", cancelHours: settings.cancelHours });
            return (
              <article key={booking.id} className="card bg-ink p-5 text-paper" data-testid="upcoming-call">
                <p className="text-sm font-semibold text-sun">{booking.kind === "group" ? t("calls.groupLabel", { title: booking.title }) : t("calls.individualLabel")}</p>
                <h3 className="mt-1 font-display text-2xl first-letter:uppercase">{f.full(booking.startAt)}</h3>
                <p className="text-paper/80">{t("calls.withTeacher", { name: booking.teacherName })}</p>
                {booking.goalSkill && <p className="mt-2">{t("calls.goal", { skill: skillLabel(t, booking.goalSkill).toLowerCase() })}</p>}
                {booking.studentNote && <p dir="auto" className="mt-1 text-paper/80">«{booking.studentNote}»</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {state === "open" ? (
                    <a href={`/api/llamadas/${booking.id}/entrar`} target="_blank" rel="noopener" className="btn bg-sun text-ink hover:bg-paper">{t("calls.enter")}</a>
                  ) : (
                    <span className="text-sm text-paper/80">{t("calls.roomOpensAt", { time: f.time(new Date(new Date(booking.startAt).getTime() - 15 * 60_000).toISOString()) })}</span>
                  )}
                  <a href={`/api/llamadas/${booking.id}/calendario`} className="btn btn-small bg-paper/10 text-paper hover:bg-paper/20">{t("calls.addToCalendar")}</a>
                  {cancellable && booking.kind === "individual" && (
                    <Link href={`${base}?cambiar=${booking.id}#horarios`} className="btn btn-small bg-paper/10 text-paper hover:bg-paper/20">{t("calls.reschedule")}</Link>
                  )}
                  {cancellable ? (
                    <ConfirmForm
                      action={cancelBookingAction}
                      hidden={{ bookingId: booking.id }}
                      triggerLabel={t("calls.cancel")}
                      triggerClassName="btn btn-small bg-paper/10 text-paper hover:bg-paper/20"
                      title={t("calls.cancelTitle")}
                      text={t("calls.cancelText")}
                      confirmLabel={t("calls.cancel")}
                      cancelLabel={t("common.back")}
                    />
                  ) : (
                    <span className="text-xs text-paper/70">{t("calls.cancelLimit", { hours: settings.cancelHours })}</span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Tareas del profesor */}
      {(pending.length > 0 || done.length > 0) && (
        <section aria-labelledby="tasks-title" className="space-y-3">
          <h2 id="tasks-title" className="font-display text-2xl">{t("calls.tasksTitle")}</h2>
          <ul className="space-y-2">
            {[...pending, ...done].map((a) => {
              const { href } = describe(a.kind, a.targetId);
              return (
                <li key={a.id} className={`card flex flex-wrap items-center gap-3 p-4 ${a.status === "done" ? "opacity-70" : "bg-white"}`} data-testid="assignment">
                  <div className="min-w-0 flex-1">
                    <Link href={href} className="font-semibold underline-offset-4 hover:underline">{activityText(t, describe, a.kind, a.targetId, a.skill)}</Link>
                    {a.note && <p dir="auto" className="text-sm">{a.note}</p>}
                    <p className="text-xs text-ink-soft">{t("calls.assignedBy", { name: a.teacherName })}</p>
                  </div>
                  {a.status === "pending" ? (
                    <form action={completeAssignmentAction}>
                      <input type="hidden" name="assignmentId" value={a.id} />
                      <button type="submit" className="btn btn-ghost btn-small">{t("calls.markDone")}</button>
                    </form>
                  ) : (
                    <span className="badge bg-sea/15 text-sea-deep">✓ {t("calls.doneLabel")}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Reservar */}
      <section id="horarios" aria-labelledby="slots-title" className="space-y-3">
        <h2 id="slots-title" className="font-display text-2xl">{rescheduling ? t("calls.rescheduleTitle") : t("calls.slotsTitle")}</h2>
        {rescheduling && (
          <p className="flex flex-wrap items-center gap-3 rounded-xl bg-sun/20 p-4">
            {t("calls.rescheduleText", { when: f.full(rescheduling.startAt) })}
            <Link href={base} className="font-semibold underline underline-offset-4">{t("common.cancel")}</Link>
          </p>
        )}
        {planBlocksIndividual && (
          <p className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-stamp/40 p-4" data-testid="plan-calls">
            <span className="min-w-0 flex-1">{entitlements.limits.callsPerMonth === 0 ? t("plan.callsNotIncluded") : t("plan.callsUsedUp")}</span>
            <Link href={`/${locale}/panel/plan`} className="btn btn-primary btn-small">{t("plan.seePlans")}</Link>
          </p>
        )}
        {!rescheduling && !planBlocksIndividual && mustCompleteWeek && (
          <p className="rounded-xl border-2 border-dashed border-line p-4" data-testid="need-week">
            {t("calls.needWeekText")}{" "}
            <Link href={`/${locale}/panel/curso`} className="font-semibold text-sea underline underline-offset-4">{t("calls.goToCourse")}</Link>
          </p>
        )}
        {!rescheduling && !mustCompleteWeek && nextIndividual && <p className="text-ink-soft">{t("calls.oneAtATime")}</p>}
        {byDay.size === 0 ? (
          <p className="card p-5 text-ink-soft">{t("calls.noSlots")}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {[...byDay].map(([day, list]) => (
              <div key={day} className="card bg-white p-4" data-testid="slot-day">
                <h3 className="font-semibold first-letter:uppercase">{f.day(list[0].startAt)}</h3>
                <ul className="mt-2 divide-y divide-line">
                  {list.map((slot) => (
                    <li key={slot.id} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid="slot">
                      <span>
                        <span className="font-display text-xl">{f.time(slot.startAt)}</span>{" "}
                        <span className="text-sm text-ink-soft">
                          {t("calls.slotMeta", { name: slot.teacherName, minutes: Math.round((new Date(slot.endAt).getTime() - new Date(slot.startAt).getTime()) / 60_000) })}
                        </span>
                      </span>
                      {canBookIndividual && <BookButton m={m} slotId={slot.id} when={f.full(slot.startAt)} individual rescheduleFrom={rescheduling?.id} />}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Encuentros grupales */}
      {!rescheduling && (
        <section aria-labelledby="groups-title" className="space-y-3">
          <h2 id="groups-title" className="font-display text-2xl">{t("calls.groupsTitle")}</h2>
          <p className="text-ink-soft">{t("calls.groupsText")}</p>
          {groups.length === 0 ? (
            <p className="card p-5 text-ink-soft">{t("calls.noGroups")}</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {groups.map((slot) => {
                const joined = bookedSlots.has(slot.id);
                const left = slot.capacity - slot.booked;
                return (
                  <li key={slot.id} className="card bg-white p-4" data-testid="group-slot">
                    <p className="text-sm font-semibold text-stamp first-letter:uppercase">{f.full(slot.startAt)}</p>
                    <h3 className="font-display text-xl">{slot.title}</h3>
                    <p className="text-sm text-ink-soft">{t("calls.groupMeta", { name: slot.teacherName, left })}</p>
                    <div className="mt-3">
                      {joined ? (
                        <span className="badge bg-sea/15 text-sea-deep">✓ {t("calls.joined")}</span>
                      ) : !entitlements.limits.groupCalls ? (
                        <Link href={`/${locale}/panel/plan`} className="text-sm font-semibold text-sea underline underline-offset-4">{t("plan.groupNotIncluded")}</Link>
                      ) : left > 0 && new Date(slot.startAt).getTime() >= minStart ? (
                        <BookButton m={m} slotId={slot.id} when={`${slot.title} · ${f.full(slot.startAt)}`} individual={false} />
                      ) : (
                        <span className="text-sm text-ink-soft">{t("calls.groupFull")}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Historial */}
      {history.length > 0 && (
        <section aria-labelledby="history-title" className="space-y-3">
          <h2 id="history-title" className="font-display text-2xl">{t("calls.historyTitle")}</h2>
          <ul className="card divide-y divide-line bg-white">
            {history.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-4" data-testid="history-call">
                <span>
                  <span className="block font-semibold first-letter:uppercase">{f.short(b.startAt)} · {b.kind === "group" ? b.title : b.teacherName}</span>
                  {b.status === "cancelled" && b.cancelledBy === "teacher" && (
                    <span className="text-sm text-danger-deep">{t("calls.cancelledByTeacher")}{b.cancelReason ? `: ${b.cancelReason}` : ""}</span>
                  )}
                </span>
                <StatusBadge status={b.status} t={t} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
