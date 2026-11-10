import { ConfirmForm } from "@/components/ConfirmForm";
import { userUsageToday } from "@/modules/ai/usage";
import { requireRole } from "@/modules/auth/session";
import { cancelRequestAction } from "@/modules/billing/actions";
import { DemoCheckoutButton, RequestPlanButton } from "@/modules/billing/forms";
import { demoPayments, paymentsConnected } from "@/modules/billing/provider";
import { entitlementsFor, listPlans, myPendingRequest } from "@/modules/billing/repository";
import { callsLeft, monthKey } from "@/modules/billing/rules";
import { PlanCard, limitLines, priceLabel } from "@/modules/billing/ui";
import { individualCallsInMonth, studentBookings } from "@/modules/calls/repository";
import { requestNow } from "@/modules/calls/time";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function PlanPage({ params }: PageProps<"/[lang]/panel/plan">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["student"]);
  const [messages, entitlements, plans, pending, usage, bookings, now] = await Promise.all([
    getDictionary(locale),
    entitlementsFor(user),
    listPlans(),
    myPendingRequest(user.uid),
    userUsageToday(user.uid),
    studentBookings(user.uid, 60),
    requestNow(),
  ]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "plan.", "common.");
  const { plan, limits, subscription, paid } = entitlements;
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "long" });
  const usedCalls = individualCallsInMonth(bookings, monthKey(now));
  const available = plans.filter((p) => p.status === "published" && !p.isDefault && p.price !== null);
  const pendingPlan = pending ? plans.find((p) => p.id === pending.planId) : null;
  const demo = demoPayments();

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("plan.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("plan.text")}</p>
      </div>

      <section className="card bg-ink p-5 text-paper" data-testid="current-plan">
        <p className="text-sm font-semibold text-sun">{t("plan.current")}</p>
        <h2 className="font-display text-3xl">{plan?.name[locale] ?? t("plan.free")}</h2>
        {paid && subscription?.endsAt && <p className="text-paper/80">{t("plan.until", { date: dateFormat.format(new Date(subscription.endsAt)) })}</p>}
        {paid && subscription?.source === "demo" && <p className="mt-1 inline-block rounded-md bg-sun px-2 py-0.5 text-sm font-bold text-ink">{t("plan.demoBadge")}</p>}
        {!paid && plan && <p className="text-paper/80">{priceLabel(t, plan, locale)}</p>}
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {limitLines(t, limits).map((line) => (
            <li key={line} className="flex gap-2"><span aria-hidden="true" className="text-sun">•</span>{line}</li>
          ))}
        </ul>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-paper/20 pt-4 text-sm">
          <div>
            <dt className="text-paper/70">{t("plan.usageAi")}</dt>
            <dd className="font-display text-2xl">{usage.turns} / {limits.aiTurnsPerDay}</dd>
          </div>
          <div>
            <dt className="text-paper/70">{t("plan.usageCalls")}</dt>
            <dd className="font-display text-2xl">{limits.callsPerMonth > 0 ? t("plan.callsLeft", { n: callsLeft(limits, usedCalls) }) : "—"}</dd>
          </div>
        </dl>
      </section>

      {pending && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-sun bg-sun/10 p-4" data-testid="pending-request">
          <p className="min-w-0 flex-1">{t("plan.pendingText", { plan: pendingPlan?.name[locale] ?? pending.planId })}</p>
          <ConfirmForm
            action={cancelRequestAction}
            hidden={{ requestId: pending.id }}
            triggerLabel={t("plan.cancelRequest")}
            title={t("plan.cancelRequest")}
            text={t("plan.cancelRequestText")}
            confirmLabel={t("common.confirm")}
            cancelLabel={t("common.back")}
          />
        </section>
      )}

      <section aria-labelledby="plans-title" className="space-y-4">
        <h2 id="plans-title" className="font-display text-2xl">{t("plan.othersTitle")}</h2>
        {demo ? (
          <p className="rounded-xl border-2 border-sun bg-sun/15 p-3 font-semibold" data-testid="demo-notice">{t("plan.demoNotice")}</p>
        ) : (
          !paymentsConnected() && <p className="text-ink-soft">{t("plan.manualPayment")}</p>
        )}
        {available.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">{t("plan.noneYet")}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {available.map((p) => (
              <PlanCard key={p.id} plan={p} t={t} locale={locale} highlight={p.id === plan?.id}>
                {p.id === plan?.id && paid ? (
                  <span className="badge bg-sea/15 text-sea-deep">✓ {t("plan.yourPlan")}</span>
                ) : demo ? (
                  <DemoCheckoutButton m={m} planId={p.id} planName={p.name[locale]} priceText={priceLabel(t, p, locale)} />
                ) : pending ? null : (
                  <RequestPlanButton m={m} planId={p.id} planName={p.name[locale]} />
                )}
              </PlanCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
