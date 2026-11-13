import Link from "next/link";
import { aiProvider } from "@/modules/ai/llm";
import { LIMITS, usageToday } from "@/modules/ai/usage";
import { configChecks } from "@/modules/admin/config-status";
import { requireRole } from "@/modules/auth/session";
import type { MessageKey } from "@/modules/i18n/messages";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { countUsers, latestErrors } from "@/modules/users/repository";

export default async function AdminPanel({ params }: PageProps<"/[lang]/panel/admin">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const t = await getTranslator(locale);
  const [counts, errors, ai] = await Promise.all([countUsers(), latestErrors(), usageToday()]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" });

  const stats = [
    [t("admin.statTotal"), counts.total],
    [t("admin.statStudents"), counts.student],
    [t("admin.statTeachers"), counts.teacher],
    [t("admin.statAdmins"), counts.admin],
  ] as const;

  const shortcuts = [
    [`/${locale}/panel/admin/cursos`, t("admin.shortcutCourses"), t("admin.shortcutCoursesText")],
    [`/${locale}/panel/admin/videos`, t("admin.shortcutVideos"), t("admin.shortcutVideosText")],
    [`/${locale}/panel/admin/usuarios`, t("admin.shortcutUsers"), t("admin.shortcutUsersText")],
    [`/${locale}/panel/admin/traducciones`, t("admin.shortcutTranslations"), t("admin.shortcutTranslationsText")],
  ] as const;

  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("admin.title")}</h1>
      <p className="mt-1 text-lg text-ink-soft">{t("admin.text")}</p>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="card p-4">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="mt-1 font-display text-4xl">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {shortcuts.map(([href, title, text]) => (
          <Link key={href} href={href} className="card block bg-white p-5 transition hover:-translate-y-0.5 hover:border-sea">
            <h2 className="font-display text-xl">{title}</h2>
            <p className="mt-1 text-ink-soft">{text}</p>
          </Link>
        ))}
      </div>

      <section className="card mt-8 bg-white p-5" data-testid="ai-usage">
        <h2 className="font-display text-2xl">{t("admin.aiTitle")}</h2>
        {aiProvider() === "off" ? (
          <p className="mt-2 text-ink-soft">{t("admin.aiOff")}</p>
        ) : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {[
                [t("admin.aiTurns"), ai.turns],
                [t("admin.aiVoice"), ai.voice],
                [t("admin.aiUsers"), ai.users],
                [t("admin.aiLatency"), `${(ai.avgMs / 1000).toFixed(1)} s`],
                [t("admin.aiFailures"), ai.failures],
                [t("admin.aiCost"), `US$ ${ai.costUsd.toFixed(2)}`],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl bg-paper p-3">
                  <dt className="text-xs text-ink-soft">{label}</dt>
                  <dd className="font-display text-2xl">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-ink-soft">
              {t("admin.aiLimits", { perUser: LIMITS.perUserPerDay, total: LIMITS.totalPerDay })}
              {ai.model && ` · ${t("admin.aiModel", { model: ai.model })}`}
            </p>
          </>
        )}
      </section>

      <section className="card mt-8 bg-white p-5" data-testid="config-status">
        <h2 className="font-display text-2xl">{t("config.title")}</h2>
        <p className="mt-1 text-ink-soft">{t("config.text")}</p>
        <ul className="mt-4 divide-y divide-line">
          {configChecks().map((check) => (
            <li key={check.key} className="flex items-start gap-3 py-2">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  check.level === "ok" ? "bg-sea/15 text-sea-deep" : check.level === "warning" ? "bg-sun/30 text-ink" : "bg-danger/15 text-danger-deep"
                }`}
              >
                {check.level === "ok" ? "✓" : check.level === "warning" ? "!" : "✗"}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">
                  {t(`config.${check.key}` as MessageKey)}
                  <span className="sr-only"> · {t(`config.level_${check.level}` as MessageKey)}</span>
                </span>
                {check.level !== "ok" && <span className="text-sm text-ink-soft">{t(`config.${check.key}Help` as MessageKey)}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-2xl">{t("admin.errorsTitle")}</h2>
        {errors.length === 0 ? (
          <p className="card mt-3 p-5 text-center text-ink-soft">{t("admin.errorsEmpty")}</p>
        ) : (
          <ul className="card mt-3 divide-y divide-line">
            {errors.map((error) => (
              <li key={error.id} className="p-4 text-sm" dir="ltr">
                <p className="font-semibold">{error.scope}</p>
                <p className="break-words text-ink-soft">{error.message}</p>
                {error.at && <p className="text-xs text-ink-soft">{dateFormat.format(new Date(error.at))}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
