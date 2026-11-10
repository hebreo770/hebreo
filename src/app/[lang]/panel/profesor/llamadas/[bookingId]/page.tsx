import Link from "next/link";
import { notFound } from "next/navigation";
import { buildStudentReport } from "@/modules/academy/reports";
import { requireRole } from "@/modules/auth/session";
import { bookingFor } from "@/modules/calls/access";
import { CloseCallForm } from "@/modules/calls/forms";
import { activityDescriber, buildSkillReport } from "@/modules/calls/report";
import { studentBookings } from "@/modules/calls/repository";
import { joinState } from "@/modules/calls/rules";
import { requestNow, requestTimeZone, timeFormats } from "@/modules/calls/time";
import { SkillBars, StatusBadge, activityOptions, activityText, skillLabel } from "@/modules/calls/ui";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import type { MessageKey } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";
import { getUser } from "@/modules/users/repository";

export default async function CallPage({ params }: PageProps<"/[lang]/panel/profesor/llamadas/[bookingId]">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["teacher", "admin"]);
  const { bookingId } = await params;
  const booking = await bookingFor(user, bookingId);
  if (!booking) notFound();

  const [messages, tz, student, skills, report, history, describe] = await Promise.all([
    getDictionary(locale),
    requestTimeZone(),
    getUser(booking.studentUid),
    buildSkillReport(booking.studentUid, locale),
    buildStudentReport(booking.studentUid, locale),
    studentBookings(booking.studentUid, 10),
    activityDescriber(locale),
  ]);
  const t = translatorFor(messages);
  const f = timeFormats(locale, tz);
  const now = await requestNow();
  const state = joinState(booking.startAt, booking.endAt, now);
  const started = new Date(booking.startAt).getTime() <= now;
  const previous = history.filter((b) => b.id !== booking.id && (b.status === "done" || b.status === "missed"));
  const goal = booking.goalSkill ?? skills.weakest;

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <Link href={`/${locale}/panel/profesor/agenda`} className="text-sm font-semibold text-sea underline underline-offset-4">{t("calls.backToAgenda")}</Link>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">{t("calls.prepareTitle", { name: booking.studentName })}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-lg text-ink-soft">
          <span className="first-letter:uppercase">{f.full(booking.startAt)}</span>
          {booking.kind === "group" && <span>· {booking.title}</span>}
          <StatusBadge status={booking.status} t={t} />
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {booking.status === "booked" && state === "open" && (
            <a href={`/api/llamadas/${booking.id}/entrar`} target="_blank" rel="noopener" className="btn btn-primary">{t("calls.enter")}</a>
          )}
          {booking.status === "booked" && !started && (
            <a href={`/api/llamadas/${booking.id}/calendario`} className="btn btn-ghost">{t("calls.addToCalendar")}</a>
          )}
          {student && (
            <Link href={`/${locale}/panel/profesor/alumno/${student.uid}`} className="btn btn-ghost">{t("calls.fullReport")}</Link>
          )}
        </div>
      </div>

      {/* Ficha rápida, como pide el proyecto: nivel, dificultades, última misión y resultado */}
      <section className="card bg-ink p-5 text-paper" data-testid="call-brief">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-paper/70">{t("calls.briefLevel")}</dt>
            <dd className="font-display text-2xl">{skills.level ?? "—"}</dd>
            {skills.weekTitle && <dd className="text-sm text-paper/80">{skills.weekTitle}</dd>}
          </div>
          <div>
            <dt className="text-sm text-paper/70">{t("calls.briefGoal")}</dt>
            <dd className="font-display text-2xl">{goal ? skillLabel(t, goal) : t("calls.goalFree")}</dd>
          </div>
          <div>
            <dt className="text-sm text-paper/70">{t("calls.briefLastMission")}</dt>
            <dd className="font-display text-2xl">{skills.lastMission?.title ?? "—"}</dd>
            {skills.lastMission && (
              <dd className="text-sm text-paper/80">
                {skills.lastMission.finished ? `${skills.lastMission.score}%` : t("teacher.gameUnfinished")}
                {Object.entries(skills.lastMission.errors).map(([type, n]) => ` · ${t(`game.error.${type}` as MessageKey)} ${n}`).join("")}
              </dd>
            )}
          </div>
        </dl>
        {booking.studentNote && (
          <p className="mt-4 rounded-xl bg-paper/10 p-3">
            <span className="text-sm text-paper/70">{t("calls.studentWants")}</span>{" "}
            <span dir="auto">«{booking.studentNote}»</span>
          </p>
        )}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("calls.skillsTitle")}</h2>
          <p className="mb-4 text-sm text-ink-soft">{t("calls.skillsText")}</p>
          <SkillBars skills={skills.skills} t={t} weakest={skills.weakest} />
          {skills.strong.length > 0 && (
            <p className="mt-4 text-sm">{t("calls.strongAt", { skills: skills.strong.map((s) => skillLabel(t, s).toLowerCase()).join(", ") })}</p>
          )}
        </section>
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("teacher.needsWork")}</h2>
          {report.frequentErrors.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("teacher.noErrors")}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {report.frequentErrors.slice(0, 5).map((e) => (
                <li key={`${e.lessonTitle}-${e.prompt}`}>
                  <p className="font-medium">{e.prompt}</p>
                  <p className="text-sm text-ink-soft">{e.lessonTitle} · {t("teacher.wrongTimes", { n: e.times })}</p>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-5 font-semibold">{t("calls.suggestedTitle")}</h3>
          <ul className="mt-1 list-inside list-disc space-y-1 text-sm" data-testid="suggestions">
            {skills.suggestions.map((s) => (
              <li key={`${s.kind}-${s.targetId}`}>{activityText(t, describe, s.kind, s.targetId, s.skill)}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("calls.afterTitle")}</h2>
          {booking.status === "booked" ? (
            started ? (
              <div className="mt-3">
                <CloseCallForm m={pickMessages(messages, "calls.", "common.")} bookingId={booking.id} options={activityOptions(t, describe, skills.suggestions)} />
              </div>
            ) : (
              <p className="mt-2 text-ink-soft">{t("calls.afterLater")}</p>
            )
          ) : (
            <div className="mt-2">
              {booking.observations ? <p className="whitespace-pre-line" dir="auto">{booking.observations}</p> : <p className="text-ink-soft">{t("calls.noObservations")}</p>}
              {booking.cancelReason && <p className="mt-2 text-sm text-ink-soft">{t("calls.reason")}: {booking.cancelReason}</p>}
            </div>
          )}
        </section>
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("calls.previousTitle")}</h2>
          {previous.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("calls.noPrevious")}</p>
          ) : (
            <ul className="mt-2 space-y-3">
              {previous.map((b) => (
                <li key={b.id} className="rounded-xl bg-paper p-3">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold"><span className="first-letter:uppercase">{f.short(b.startAt)}</span> <StatusBadge status={b.status} t={t} /></p>
                  {b.observations && <p className="mt-1 whitespace-pre-line text-sm" dir="auto">{b.observations}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
