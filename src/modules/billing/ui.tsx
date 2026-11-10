import type { ReactNode } from "react";
import type { Locale } from "@/modules/i18n/config";
import type { Translator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import { formatPrice, type PlanLimits } from "./rules";
import type { Plan } from "./types";

export function priceLabel(t: Translator, plan: Plan, locale: Locale): string {
  if (plan.price === null) return t("plan.noPrice");
  if (plan.price === 0) return t("plan.free");
  return `${formatPrice(plan.price, plan.currency, locale)} ${t(`plan.per_${plan.interval}` as MessageKey)}`;
}

/** Los límites del plan en palabras simples. */
export function limitLines(t: Translator, limits: PlanLimits): string[] {
  return [
    limits.courseWeeks === null ? t("plan.limitAllWeeks") : t("plan.limitWeeks", { n: limits.courseWeeks }),
    limits.missionDays === null ? t("plan.limitAllMissions") : t("plan.limitMissions", { n: limits.missionDays }),
    t("plan.limitAi", { n: limits.aiTurnsPerDay }),
    limits.callsPerMonth > 0 ? t("plan.limitCalls", { n: limits.callsPerMonth }) : t("plan.limitNoCalls"),
    limits.groupCalls ? t("plan.limitGroup") : t("plan.limitNoGroup"),
    limits.certificates ? t("plan.limitCertificates") : t("plan.limitNoCertificates"),
  ];
}

export function PlanCard({ plan, t, locale, highlight, children }: { plan: Plan; t: Translator; locale: Locale; highlight?: boolean; children?: ReactNode }) {
  return (
    <article className={`card flex w-full flex-col p-5 ${highlight ? "border-2 border-stamp bg-white" : "bg-white"}`} data-testid={`plan-${plan.id}`}>
      <h3 className="font-display text-2xl">{plan.name[locale]}</h3>
      <p className="mt-1 font-display text-xl text-stamp">{priceLabel(t, plan, locale)}</p>
      {plan.description[locale] && <p className="mt-2 text-ink-soft">{plan.description[locale]}</p>}
      <ul className="mt-3 flex-1 space-y-1.5">
        {plan.benefits[locale].map((benefit) => (
          <li key={benefit} className="flex gap-2">
            <span aria-hidden="true" className="text-sea">✓</span>
            {benefit}
          </li>
        ))}
      </ul>
      {children && <div className="mt-4">{children}</div>}
    </article>
  );
}
