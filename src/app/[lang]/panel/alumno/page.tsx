import Link from "next/link";
import { listCourses } from "@/modules/academy/repository";
import { levelFor, nextMission } from "@/modules/game/progression";
import { getGameState, listMissions } from "@/modules/game/repository";
import { courseAccessFor } from "@/modules/academy/service";
import { ContinueCard } from "@/modules/academy/ui";
import { requireRole } from "@/modules/auth/session";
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
          <dd className="mt-1 font-display text-xl">{t("student.planFree")}</dd>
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
