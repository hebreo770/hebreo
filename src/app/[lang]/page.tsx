import { cookies } from "next/headers";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CheckIcon, CityMap, CityScene, Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { whatsappLink } from "@/modules/billing/codes";
import { billingSettings, publishedPlans } from "@/modules/billing/repository";
import { PlanCard, priceLabel } from "@/modules/billing/ui";
import { getTranslator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";

const tilt = (deg: number) => ({ "--tilt": `${deg}deg` }) as CSSProperties;
const steps = [1, 2, 3, 4, 5] as const;
const levels = ["a1", "a2", "b1", "b2", "c1"] as const;
const faqs = [1, 2, 3, 4, 5, 6] as const;

export default async function HomePage({ params, searchParams }: PageProps<"/[lang]">) {
  const locale = await localeFrom(params);
  const t = await getTranslator(locale);
  const accountDeleted = (await searchParams).cuenta === "eliminada";
  const hasSession = (await cookies()).has("session");
  const signupHref = hasSession ? `/${locale}/panel` : `/${locale}/registro`;
  const signupLabel = hasSession ? t("nav.panel") : t("hero.cta");
  const [plans, billing] = await Promise.all([publishedPlans().catch(() => []), billingSettings().catch(() => ({ whatsapp: "" }))]);

  const navLinks: [string, MessageKey][] = [
    ["#como", "nav.how"],
    ["#juego", "nav.game"],
    ["#cursos", "nav.courses"],
    ["#planes", "nav.plans"],
    ["#preguntas", "nav.faq"],
  ];

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Logo locale={locale} name={t("brand.name")} />
          <nav className="hidden items-center gap-6 lg:flex">
            {navLinks.map(([href, key]) => (
              <a key={href} href={href} className="font-medium text-ink-soft hover:text-ink">{t(key)}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher locale={locale} label={t("common.language")} />
            {!hasSession && (
              <Link href={`/${locale}/ingresar`} className="btn btn-ghost btn-small hidden sm:inline-flex">{t("nav.login")}</Link>
            )}
            <Link href={signupHref} className="btn btn-primary btn-small hidden sm:inline-flex">{hasSession ? t("nav.panel") : t("nav.signup")}</Link>
            {!hasSession && (
              <Link href={`/${locale}/ingresar`} className="px-1 text-sm font-semibold underline underline-offset-4 sm:hidden">{t("nav.login")}</Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-clip pb-20 sm:pb-0">
        {accountDeleted && (
          <p role="status" className="mx-auto mt-4 max-w-6xl rounded-xl bg-sea/10 p-4 font-medium text-sea-deep" data-testid="account-deleted">
            {t("profile.deletedNotice")}
          </p>
        )}
        {/* Portada */}
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-14 md:grid-cols-[1.05fr_1fr] md:pt-16 md:pb-24">
          <div className="animate-fade-up">
            <p className="font-semibold text-sea">{t("hero.kicker")}</p>
            <h1 className="mt-3 font-display text-[2.7rem] leading-[1.08] text-balance md:text-7xl">{t("hero.title")}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-soft">{t("hero.text")}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={signupHref} className="btn btn-primary text-lg">{signupLabel}</Link>
              <a href="#como" className="btn btn-ghost text-lg">{t("hero.secondary")}</a>
            </div>
            <p className="mt-5 inline-flex items-start gap-2 text-sm text-ink-soft">
              <span className="badge shrink-0 border-sea/40 text-sea">{t("common.inProgress")}</span>
              {t("hero.status")}
            </p>
          </div>

          {/* Página del pasaporte: presentación animada */}
          <div className="relative mx-auto w-full max-w-md md:max-w-none">
            <div className="card overflow-hidden bg-white p-3 md:rotate-1">
              <div className="flex items-center justify-between px-1 pb-2">
                <span className="font-display text-lg">{t("hero.passport")}</span>
                <span className="text-xs font-semibold text-ink-soft">{t("hero.example")}</span>
              </div>
              <div className="overflow-hidden rounded-xl"><CityScene /></div>
              <div className="space-y-2 pt-3 pb-1" dir="ltr">
                <div className="animate-fade-up max-w-[85%] rounded-2xl rounded-bl-sm bg-paper-deep px-3.5 py-2" style={{ animationDelay: "0.5s" }}>
                  <p className="font-semibold" lang="es">{t("hero.line1")}</p>
                  <p className="text-sm text-ink-soft" dir="rtl" lang="he">{t("hero.line1Hint")}</p>
                </div>
                <div className="animate-fade-up ms-auto max-w-[85%] rounded-2xl rounded-br-sm bg-sea px-3.5 py-2 text-white" style={{ animationDelay: "1.1s" }}>
                  <p className="font-semibold" lang="es">{t("hero.line2")}</p>
                  <p className="text-sm text-white/85" dir="rtl" lang="he">{t("hero.line2Hint")}</p>
                </div>
              </div>
            </div>
            <span className="stamp animate-stamp-in absolute -top-3 end-3 bg-paper/90" style={{ ...tilt(7), animationDelay: "1.6s" }}>{t("hero.stamp2")}</span>
            <span className="stamp animate-stamp-in absolute -bottom-3 start-3 hidden border-sea bg-paper/90 text-sea sm:inline-flex" style={{ ...tilt(-5), animationDelay: "2s" }}>{t("hero.stamp1")}</span>
          </div>
        </section>

        {/* Método */}
        <section id="como" className="border-y border-line bg-paper-deep/60 py-14 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="reveal max-w-2xl">
              <h2 className="section-title">{t("how.title")}</h2>
              <p className="mt-4 text-lg text-ink-soft">{t("how.text")}</p>
            </div>
            <ol className="relative mt-10 grid gap-5 md:grid-cols-5 md:gap-4">
              <div className="absolute inset-x-8 top-6 hidden border-t-[3px] border-dashed border-stamp/40 md:block" aria-hidden="true" />
              {steps.map((n) => (
                <li key={n} className="reveal relative flex gap-4 md:block">
                  <span className="relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full border-[3px] border-stamp bg-paper font-display text-xl text-stamp">{n}</span>
                  <div className="md:mt-4">
                    <h3 className="font-display text-xl">{t(`how.step${n}Title`)}</h3>
                    <p className="mt-1 leading-relaxed text-ink-soft">{t(`how.step${n}Text`)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Juego */}
        <section id="juego" className="bg-ink py-14 text-paper md:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
            <div className="reveal">
              <span className="badge border-sun/50 text-sun">{t("common.inProgress")}</span>
              <h2 className="section-title mt-3">{t("game.title")}</h2>
              <p className="mt-4 text-lg text-paper/80">{t("game.text")}</p>
              <ul className="mt-6 space-y-3">
                {([1, 2, 3, 4] as const).map((n) => (
                  <li key={n} className="flex gap-3">
                    <CheckIcon className="mt-0.5 size-5 shrink-0 text-sun" />
                    <span className="leading-relaxed">{t(`game.point${n}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="reveal"><CityMap /></div>
          </div>
        </section>

        {/* Cursos */}
        <section id="cursos" className="py-14 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="reveal max-w-2xl">
              <h2 className="section-title">{t("courses.title")}</h2>
              <p className="mt-4 text-lg text-ink-soft">{t("courses.text")}</p>
            </div>
          </div>
          <ul className="mx-auto mt-8 flex max-w-6xl snap-x gap-4 overflow-x-auto px-4 pb-3 md:grid md:grid-cols-5 md:overflow-visible">
            {levels.map((level) => (
              <li key={level} className="card w-56 shrink-0 snap-start bg-white md:w-auto">
                <div className="p-4">
                  <span className="font-display text-4xl text-sea" dir="ltr">{level.toUpperCase()}</span>
                </div>
                <div className="perforated h-1.5" aria-hidden="true" />
                <p className="p-4 leading-relaxed text-ink-soft">{t(`courses.${level}`)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Profesor y videollamadas */}
        <section className="border-y border-line bg-paper-deep/60 py-14 md:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
            <div className="reveal order-2 md:order-1">
              <div className="card bg-white p-4">
                <div className="grid grid-cols-2 gap-3" aria-hidden="true">
                  <div className="flex aspect-[4/3] items-end justify-center overflow-hidden rounded-xl bg-sea">
                    <svg viewBox="0 0 100 80" className="w-3/4"><circle cx="50" cy="32" r="18" fill="#fbf4e6" /><path d="M16 80c2-24 18-32 34-32s32 8 34 32z" fill="#fbf4e6" /></svg>
                  </div>
                  <div className="flex aspect-[4/3] items-end justify-center overflow-hidden rounded-xl bg-ink">
                    <svg viewBox="0 0 100 80" className="w-3/4"><circle cx="50" cy="32" r="18" fill="#f5b62e" /><path d="M16 80c2-24 18-32 34-32s32 8 34 32z" fill="#f5b62e" /></svg>
                  </div>
                </div>
                <div className="mt-4 space-y-2.5" aria-hidden="true">
                  <div className="h-2.5 w-4/5 rounded-full bg-paper-deep" />
                  <div className="h-2.5 w-3/5 rounded-full bg-paper-deep" />
                  <div className="h-2.5 w-2/3 rounded-full bg-sun/60" />
                </div>
              </div>
            </div>
            <div className="reveal order-1 md:order-2">
              <span className="badge">{t("common.inProgress")}</span>
              <h2 className="section-title mt-3">{t("teacher.title")}</h2>
              <p className="mt-4 text-lg text-ink-soft">{t("teacher.text")}</p>
              <ul className="mt-6 space-y-3">
                {([1, 2, 3] as const).map((n) => (
                  <li key={n} className="flex gap-3">
                    <CheckIcon className="mt-0.5 size-5 shrink-0 text-sea" />
                    <span className="leading-relaxed">{t(`teacher.point${n}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Planes */}
        <section id="planes" className="py-14 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="reveal max-w-2xl">
              <h2 className="section-title">{t("plans.title")}</h2>
              <p className="mt-4 text-lg text-ink-soft">{t("plans.text")}</p>
            </div>
            {/* Los planes, precios y beneficios se editan desde el panel del administrador. */}
            <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {plans.map((plan) => (
                <li key={plan.id} className="flex">
                  <PlanCard plan={plan} t={t} locale={locale} highlight={plan.isDefault}>
                    {plan.isDefault ? (
                      <Link href={signupHref} className="btn btn-primary w-full">{signupLabel}</Link>
                    ) : (
                      billing.whatsapp ? (
                        <a
                          href={whatsappLink(billing.whatsapp, t("plan.whatsappVisitorText", { plan: plan.name[locale], price: priceLabel(t, plan, locale) }))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost w-full"
                        >
                          {t("plan.askWhatsapp")}
                        </a>
                      ) : (
                        <Link href={hasSession ? `/${locale}/panel/plan` : `/${locale}/registro`} className="btn btn-ghost w-full">{t("plan.choose")}</Link>
                      )
                    )}
                  </PlanCard>
                </li>
              ))}
            </ul>
            {plans.every((p) => p.isDefault) ? (
              <p className="mt-4 text-ink-soft">{t("plan.paidSoon")}</p>
            ) : (
              <p className="mt-4 text-ink-soft" data-testid="landing-how-to-buy">
                {t("plan.landingHowToBuy")}{" "}
                <Link href={hasSession ? `/${locale}/panel/plan` : `/${locale}/registro`} className="font-semibold text-stamp underline">{t("plan.landingRedeem")}</Link>
              </p>
            )}
          </div>
        </section>

        {/* Preguntas frecuentes */}
        <section id="preguntas" className="border-t border-line bg-paper-deep/60 py-14 md:py-24">
          <div className="mx-auto max-w-3xl px-4">
            <h2 className="section-title">{t("faq.title")}</h2>
            <div className="mt-8 space-y-3">
              {faqs.map((n) => (
                <details key={n} className="card group bg-white">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 p-4 font-semibold">
                    {t(`faq.q${n}`)}
                    <span className="text-2xl leading-none text-stamp transition group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <p className="px-4 pb-4 leading-relaxed text-ink-soft">{t(`faq.a${n}`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Cierre */}
        <section className="bg-stamp py-14 text-center text-white md:py-20">
          <div className="mx-auto max-w-2xl px-4">
            <h2 className="section-title">{t("cta.title")}</h2>
            <p className="mt-3 text-lg text-white/85">{t("cta.text")}</p>
            <Link href={signupHref} className="btn mt-6 bg-paper text-lg text-ink hover:bg-white">{signupLabel}</Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-6 pb-24 text-center text-sm text-ink-soft sm:pb-6">
        <p>{t("brand.name")} · {t("brand.tagline")}</p>
        <p className="mt-1">{t("footer.note")}</p>
        <nav className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1" aria-label={t("legal.footerLabel")}>
          <Link href={`/${locale}/terminos`} className="underline-offset-4 hover:underline">{t("auth.terms")}</Link>
          <Link href={`/${locale}/privacidad`} className="underline-offset-4 hover:underline">{t("auth.privacy")}</Link>
          <Link href={`/${locale}/creditos`} className="underline-offset-4 hover:underline">{t("legal.credits")}</Link>
        </nav>
      </footer>

      {/* Acceso permanente en el celular, al alcance del pulgar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 p-3 backdrop-blur sm:hidden">
        <Link href={signupHref} className="btn btn-primary w-full text-lg">{signupLabel}</Link>
      </div>
    </>
  );
}
