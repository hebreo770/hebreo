import { ConfirmForm } from "@/components/ConfirmForm";
import { requireRole } from "@/modules/auth/session";
import { approveRequestAction, cancelSubscriptionAction, rejectRequestAction } from "@/modules/billing/actions";
import { AssignPlanForm, PlanEditor } from "@/modules/billing/forms";
import { paymentsConnected } from "@/modules/billing/provider";
import { activeSubscriptions, listPlans, pendingRequests } from "@/modules/billing/repository";
import { INTERVAL_DAYS, isActive } from "@/modules/billing/rules";
import { priceLabel } from "@/modules/billing/ui";
import { adminDb } from "@/modules/firebase/admin";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function AdminPlansPage({ params }: PageProps<"/[lang]/panel/admin/planes">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const [messages, plans, requests, subscriptions] = await Promise.all([getDictionary(locale), listPlans(), pendingRequests(), activeSubscriptions()]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "plan.", "common.");
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const planName = (id: string) => plans.find((p) => p.id === id)?.name[locale] ?? id;
  const current = subscriptions.filter((s) => isActive(s));
  const userDocs = current.length ? await adminDb().getAll(...current.map((s) => adminDb().collection("users").doc(s.uid))) : [];
  const names = new Map(userDocs.map((d) => [d.id, `${d.data()?.displayName ?? ""} · ${d.data()?.email ?? ""}`]));

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("plan.adminTitle")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("plan.adminText")}</p>
        {!paymentsConnected() && <p className="mt-2 rounded-xl bg-sun/20 p-3">{t("plan.adminManual")}</p>}
      </div>

      <section aria-labelledby="requests-title" className="space-y-3">
        <h2 id="requests-title" className="font-display text-2xl">{t("plan.requestsTitle", { n: requests.length })}</h2>
        {requests.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("plan.noRequests")}</p>
        ) : (
          <ul className="space-y-3">
            {requests.map((r) => {
              const plan = plans.find((p) => p.id === r.planId);
              return (
                <li key={r.id} className="card flex flex-wrap items-end gap-4 bg-white p-4" data-testid="plan-request">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {r.userName} <span className="font-normal text-ink-soft" dir="ltr">{r.userEmail}</span>
                      {!r.emailVerified && <span className="ms-2 badge bg-sun/30 text-ink">{t("plan.emailUnverified")}</span>}
                    </p>
                    <p>{planName(r.planId)}{plan ? ` · ${priceLabel(t, plan, locale)}` : ""}</p>
                    {r.message && <p dir="auto" className="text-sm text-ink-soft">«{r.message}»</p>}
                    {r.createdAt && <p className="text-xs text-ink-soft">{dateFormat.format(new Date(r.createdAt))}</p>}
                  </div>
                  <form action={approveRequestAction} className="flex items-end gap-2">
                    <input type="hidden" name="requestId" value={r.id} />
                    <label className="block">
                      <span className="field-label">{t("plan.days")}</span>
                      <input name="days" type="number" min={1} max={3650} defaultValue={INTERVAL_DAYS[plan?.interval ?? "month"]} className="field-input w-24" />
                    </label>
                    <button type="submit" className="btn btn-primary btn-small">{t("plan.approve")}</button>
                  </form>
                  <ConfirmForm
                    action={rejectRequestAction}
                    hidden={{ requestId: r.id }}
                    triggerLabel={t("plan.reject")}
                    title={t("plan.rejectTitle", { name: r.userName })}
                    text={t("plan.rejectText")}
                    confirmLabel={t("plan.reject")}
                    cancelLabel={t("common.back")}
                    dialogFields={
                      <label className="block">
                        <span className="field-label">{t("plan.rejectReason")}</span>
                        <input name="reason" maxLength={200} className="field-input" />
                      </label>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="assign-title" className="card space-y-3 bg-white p-5">
        <h2 id="assign-title" className="font-display text-2xl">{t("plan.assignTitle")}</h2>
        <p className="text-ink-soft">{t("plan.assignText")}</p>
        <AssignPlanForm m={m} plans={plans.filter((p) => !p.isDefault).map((p) => ({ id: p.id, label: p.name[locale], days: INTERVAL_DAYS[p.interval] }))} />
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
