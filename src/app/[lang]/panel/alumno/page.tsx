import Link from "next/link";
import { listCourses } from "@/modules/academy/repository";
import { levelFor, nextMission } from "@/modules/game/progression";
import { getGameState, listMissions } from "@/modules/game/repository";
import { courseAccessFor } from "@/modules/academy/service";
import { ContinueCard } from "@/modules/academy/ui";
import { requireRole } from "@/modules/auth/session";
import { entitlementsFor } from "@/modules/billing/repository";
import { certificatesFor } from "@/modules/certificates/service";
import { activityDescriber, buildSkillReport } from "@/modules/calls/report";
import { studentAssignments, studentBookings } from "@/modules/calls/repository";
import { requestNow, requestTimeZone, timeFormats } from "@/modules/calls/time";
import { activityText } from "@/modules/calls/ui";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";

export default async function StudentPanel({ params }: PageProps<"/[lang]/panel/alumno">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["student", "admin"]);
  const t = await getTranslator(locale);
  const courses = await listCourses(false);
  const access = (await Promise.all(courses.map((c) => courseAccessFor(user, c.id)))).filter((a) => a !== null);
  const [game, missions] = await Promise.all([getGameState(user.uid), listMissions()]);
  const level = levelFor(game.xp);
  const next = nextMission(game, missions);

  // Próxima llamada y actividades: primero las que asignó el profesor, después las automáticas.
  const [bookings, assignments, skills, describe, tz, entitlements, certificates] = await Promise.all([
    studentBookings(user.uid, 10),
    studentAssignments(user.uid, 10),
    buildSkillReport(user.uid, locale),
    activityDescriber(locale),
    requestTimeZone(),
    entitlementsFor(user),
    certificatesFor(user.uid),
  ]);
  const f = timeFormats(locale, tz);
  const now = await requestNow();
  const nextCall = bookings
    .filter((b) => b.status === "booked" && new Date(b.endAt).getTime() > now)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  const recommended = [
    ...assignments
      .filter((a) => a.status === "pending")
      .slice(0, 3)
      .map((a) => ({ key: a.id, text: activityText(t, describe, a.kind, a.targetId, a.skill), href: describe(a.kind, a.targetId).href, fromTeacher: true, teacherName: a.teacherName })),
    ...skills.suggestions.map((s) => ({
      key: `${s.kind}-${s.targetId}`,
      text: activityText(t, describe, s.kind, s.targetId, s.skill),
      href: describe(s.kind, s.targetId).href,
      fromTeacher: false,
      teacherName: "",
    })),
  ].slice(0, 4);

  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("student.greeting", { name: user.displayName })}</h1>
      <p className="mt-1 text-lg text-ink-soft">{t("student.intro")}</p>

      <dl className="mt-6 grid grid-cols-2 gap-3">
        <div className="card p-4">
          <dt className="text-sm text-ink-soft">{t("student.levelLabel")}</dt>
          <dd className="mt-1 font-display text-xl">{access[0]?.course.level ?? t("student.levelNone")}</dd>
        </div>
        <div className="card p-4">
          <dt className="text-sm text-ink-soft">{t("student.planLabel")}</dt>
          <dd className="mt-1 font-display text-xl">
            <Link href={`/${locale}/panel/plan`} className="underline-offset-4 hover:underline" data-testid="plan-name">
              {entitlements.plan?.name[locale] ?? t("student.planFree")}
            </Link>
          </dd>
        </div>
      </dl>

      <section className="mt-6 space-y-4">
        {access.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">{t("course.none")}</p>
        ) : (
          access.map((a) => <ContinueCard key={a.course.id} access={a} locale={locale} t={t} />)
        )}
      </section>

      <section className="card mt-6 flex flex-wrap items-center gap-4 bg-ink p-5 text-paper" data-testid="city-card">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl">{t("game.cityTitle")}</h2>
          <p className="text-paper/80">{t("game.cityCard", { level: level.level, xp: game.xp })}</p>
          {next && <p className="mt-1 font-semibold text-sun">{next.title[locale]}</p>}
        </div>
        <Link href={`/${locale}/panel/juego`} className="btn bg-sun text-ink hover:bg-paper">{t("game.cityEnter")}</Link>
      </section>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <section className="card flex flex-col bg-white p-5" data-testid="next-call-card">
          <h2 className="font-display text-2xl">{t("calls.nextCallTitle")}</h2>
          {nextCall ? (
            <>
              <p className="mt-1 font-semibold first-letter:uppercase">{f.full(nextCall.startAt)}</p>
              <p className="text-ink-soft">{nextCall.kind === "group" ? nextCall.title : t("calls.withTeacher", { name: nextCall.teacherName })}</p>
            </>
          ) : (
            <p className="mt-1 flex-1 text-ink-soft">{t("calls.nextCallNone")}</p>
          )}
          <Link href={`/${locale}/panel/llamadas`} className="btn btn-ghost mt-3 self-start">{t(nextCall ? "calls.seeCalls" : "calls.bookCall")}</Link>
        </section>
        <section className="card bg-white p-5" data-testid="recommended">
          <h2 className="font-display text-2xl">{t("calls.recommendedTitle")}</h2>
          <ul className="mt-2 space-y-2">
            {recommended.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="flex items-start gap-2 font-medium underline-offset-4 hover:underline">
                  <span aria-hidden="true" className={item.fromTeacher ? "text-stamp" : "text-sea"}>{item.fromTeacher ? "●" : "★"}</span>
                  <span>{item.text}{item.fromTeacher && <span className="block text-xs font-normal text-ink-soft">{t("calls.assignedBy", { name: item.teacherName })}</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {certificates.some((c) => c.status === "valid") && (
        <section className="card mt-6 bg-white p-5" data-testid="certificates-card">
          <h2 className="font-display text-2xl">{t("certificate.myTitle")}</h2>
          <ul className="mt-2 space-y-2">
            {certificates.filter((c) => c.status === "valid").map((c) => (
              <li key={c.id}>
                <Link href={`/${locale}/certificado/${c.code}`} className="font-semibold text-sea underline underline-offset-4">
                  {c.courseTitle[locale]} · {c.level}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card mt-6 flex flex-wrap items-center gap-4 bg-white p-5" data-testid="community-card">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl">{t("community.cardTitle")}</h2>
          <p className="text-ink-soft">{t("community.cardText")}</p>
        </div>
        <Link href={`/${locale}/panel/comunidad`} className="btn btn-primary">{t("community.cardEnter")}</Link>
      </section>
    </div>
  );
}
