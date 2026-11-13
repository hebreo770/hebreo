import { ConfirmForm } from "@/components/ConfirmForm";
import { requireRole } from "@/modules/auth/session";
import { cancelSubscriptionAction, voidCodeAction } from "@/modules/billing/actions";
import { AssignPlanForm, CopyButton, GenerateCodesForm, PlanEditor, WhatsappForm } from "@/modules/billing/forms";
import { activeSubscriptions, billingSettings, latestCodes, listPlans } from "@/modules/billing/repository";
import { INTERVAL_DAYS, isActive } from "@/modules/billing/rules";
import { priceLabel } from "@/modules/billing/ui";
import { adminDb } from "@/modules/firebase/admin";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

const STATUS_CLASS = { available: "bg-sea/15 text-sea-deep", used: "bg-ink/10 text-ink", void: "bg-danger/10 text-danger-deep" } as const;

export default async function AdminPlansPage({ params }: PageProps<"/[lang]/panel/admin/planes">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const [messages, plans, settings, codes, subscriptions] = await Promise.all([getDictionary(locale), listPlans(), billingSettings(), latestCodes(), activeSubscriptions()]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "plan.", "common.");
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const planName = (id: string) => plans.find((p) => p.id === id)?.name[locale] ?? id;
  const current = subscriptions.filter((s) => isActive(s));
  const paidPlans = plans.filter((p) => !p.isDefault).map((p) => ({ id: p.id, label: p.name[locale], days: INTERVAL_DAYS[p.interval] }));
  const userDocs = current.length ? await adminDb().getAll(...current.map((s) => adminDb().collection("users").doc(s.uid))) : [];
  const names = new Map(userDocs.map((d) => [d.id, `${d.data()?.displayName ?? ""} · ${d.data()?.email ?? ""}`]));

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("plan.adminTitle")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("plan.adminText")}</p>
        <p className="mt-2 rounded-xl bg-sun/20 p-3">{t("plan.adminFlow")}</p>
      </div>

      <section aria-labelledby="whatsapp-title" className="card space-y-3 bg-white p-5">
        <h2 id="whatsapp-title" className="font-display text-2xl">{t("plan.whatsappTitle")}</h2>
        <WhatsappForm m={m} value={settings.whatsapp} />
      </section>

      <section aria-labelledby="codes-title" className="card space-y-4 bg-white p-5">
        <h2 id="codes-title" className="font-display text-2xl">{t("plan.codesTitle")}</h2>
        <p className="text-ink-soft">{t("plan.codesText")}</p>
        <GenerateCodesForm m={m} plans={paidPlans} />
        <h3 className="font-display text-xl">{t("plan.codesListTitle")}</h3>
        {codes.length === 0 ? (
          <p className="text-ink-soft">{t("plan.codesNone")}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {codes.map((c) => (
              <li key={c.code} className="flex flex-wrap items-center gap-3 p-3" data-testid="plan-code">
                <span className="min-w-0 flex-1">
                  <code dir="ltr" className="font-mono font-semibold tracking-wider">{c.code}</code>
                  <span className={`badge ms-2 ${STATUS_CLASS[c.status]}`}>{t(`plan.codeStatus_${c.status}`)}</span>
                  <span className="block text-sm text-ink-soft">
                    {planName(c.planId)} · {t("plan.codeDays", { n: c.days })}
                    {c.note && <> · <span dir="auto">{c.note}</span></>}
                    {c.createdAt && <> · {dateFormat.format(new Date(c.createdAt))}</>}
                  </span>
                  {c.status === "used" && (
                    <span className="block text-sm">
                      {t("plan.codeUsedBy", { name: c.usedByName ?? "—", date: c.usedAt ? dateFormat.format(new Date(c.usedAt)) : "" })}
                      {c.usedByEmail && <span dir="ltr" className="text-ink-soft"> · {c.usedByEmail}</span>}
                    </span>
                  )}
                </span>
                {c.status === "available" && (
                  <>
                    <CopyButton text={c.code} label={t("plan.copy")} doneLabel={t("plan.copied")} />
                    <ConfirmForm
                      action={voidCodeAction}
                      hidden={{ code: c.code }}
                      triggerLabel={t("plan.codeVoid")}
                      title={t("plan.codeVoidTitle", { code: c.code })}
                      text={t("plan.codeVoidText")}
                      confirmLabel={t("plan.codeVoid")}
                      cancelLabel={t("common.back")}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="assign-title" className="card space-y-3 bg-white p-5">
        <h2 id="assign-title" className="font-display text-2xl">{t("plan.assignTitle")}</h2>
        <p className="text-ink-soft">{t("plan.assignText")}</p>
        <AssignPlanForm m={m} plans={paidPlans} />
      </section>

      <section aria-labelledby="subs-title" className="space-y-3">
        <h2 id="subs-title" className="font-display text-2xl">{t("plan.activeTitle", { n: current.length })}</h2>
        {current.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("plan.noActive")}</p>
        ) : (
          <ul className="card divide-y divide-line bg-white">
            {current.map((s) => (
              <li key={s.uid} className="flex flex-wrap items-center gap-3 p-4" data-testid="subscription">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{names.get(s.uid)}</span>
                  <span className="text-sm text-ink-soft">
                    {planName(s.planId)} · {s.endsAt ? t("plan.until", { date: dateFormat.format(new Date(s.endsAt)) }) : t("plan.noEnd")}
                  </span>
                  {s.source === "demo" && <span className="badge mt-1 bg-sun/30 text-ink">{t("plan.demoBadge")}</span>}
                  {s.source === "code" && <span className="badge mt-1 bg-sea/15 text-sea-deep">{t("plan.sourceCode")}</span>}
                </span>
                <ConfirmForm
                  action={cancelSubscriptionAction}
                  hidden={{ uid: s.uid }}
                  triggerLabel={t("plan.cancelSubscription")}
                  title={t("plan.cancelSubscription")}
                  text={t("plan.cancelSubscriptionText")}
                  confirmLabel={t("common.confirm")}
                  cancelLabel={t("common.back")}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="edit-title" className="space-y-4">
        <h2 id="edit-title" className="font-display text-2xl">{t("plan.editTitle")}</h2>
        <p className="text-ink-soft">{t("plan.editText")}</p>
        {plans.map((plan) => (
          <details key={plan.id} className="card bg-white p-5" data-testid={`plan-admin-${plan.id}`}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-3 font-display text-xl">
              {plan.name[locale]}
              <span className={`badge text-sm ${plan.status === "published" ? "bg-sea/15 text-sea-deep" : ""}`}>
                {t(plan.status === "published" ? "plan.statusPublished" : "plan.statusDraft")}
              </span>
              <span className="text-base text-ink-soft">{priceLabel(t, plan, locale)}</span>
            </summary>
            <div className="mt-4"><PlanEditor m={m} plan={plan} /></div>
          </details>
        ))}
      </section>
    </div>
  );
}
