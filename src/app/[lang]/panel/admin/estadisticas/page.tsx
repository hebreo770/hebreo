import Link from "next/link";
import { Timestamp, type Query } from "firebase-admin/firestore";
import { ConfirmForm } from "@/components/ConfirmForm";
import { usageHistory } from "@/modules/ai/usage";
import { requireRole } from "@/modules/auth/session";
import { activeSubscriptions, listPlans, pendingRequests } from "@/modules/billing/repository";
import { formatPrice, isActive, monthlyEquivalent } from "@/modules/billing/rules";
import { requestNow } from "@/modules/calls/time";
import { revokeCertificateAction } from "@/modules/certificates/actions";
import { latestCertificates } from "@/modules/certificates/service";
import { adminDb } from "@/modules/firebase/admin";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { countUsers } from "@/modules/users/repository";

const count = (query: Query) => query.count().get().then((r) => r.data().count).catch(() => 0);

export default async function StatsPage({ params }: PageProps<"/[lang]/panel/admin/estadisticas">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const t = await getTranslator(locale);
  const now = await requestNow();
  const db = adminDb();
  const since = (days: number) => Timestamp.fromMillis(now - days * 86_400_000);
  const monthStart = Timestamp.fromDate(new Date(new Date(now).toISOString().slice(0, 7) + "-01T00:00:00Z"));

  const [users, newStudents, active7, active30, lessons30, attempts30, missions30, callsMonth, posts7, plans, subs, requests, ai, certificates] = await Promise.all([
    countUsers(),
    count(db.collection("users").where("role", "==", "student").where("createdAt", ">=", since(30))),
    count(db.collection("users").where("role", "==", "student").where("stats.lastActivityAt", ">=", since(7))),
    count(db.collection("users").where("role", "==", "student").where("stats.lastActivityAt", ">=", since(30))),
    count(db.collection("progress").where("completedAt", ">=", since(30))),
    count(db.collection("attempts").where("startedAt", ">=", since(30))),
    count(db.collection("missionRuns").where("finishedAt", ">=", since(30))),
    count(db.collection("bookings").where("status", "==", "done").where("startAt", ">=", monthStart)),
    count(db.collection("posts").where("status", "==", "visible").where("createdAt", ">=", since(7))),
    listPlans(),
    activeSubscriptions(),
    pendingRequests(),
    usageHistory(7),
    latestCertificates(20),
  ]);

  const current = subs.filter((s) => isActive(s, now));
  const byPlan = plans
    .filter((p) => !p.isDefault)
    .map((p) => ({ plan: p, n: current.filter((s) => s.planId === p.id).length }))
    .filter((row) => row.n > 0);
  // Ingreso mensual estimado: suscripciones vigentes por el precio mensual de su plan, por moneda.
  const revenue = new Map<string, number>();
  for (const { plan, n } of byPlan) {
    if (plan.price) revenue.set(plan.currency, (revenue.get(plan.currency) ?? 0) + monthlyEquivalent(plan.price, plan.interval) * n);
  }
  const maxTurns = Math.max(1, ...ai.map((d) => d.turns));
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", timeZone: "UTC" });

  const tiles: [string, string | number, string?][] = [
    [t("stats.students"), users.student, t("stats.newStudents", { n: newStudents })],
    [t("stats.active7"), active7, t("stats.active30", { n: active30 })],
    [t("stats.paying"), current.length, requests.length ? t("stats.pendingRequests", { n: requests.length }) : undefined],
    [t("stats.revenue"), revenue.size ? [...revenue].map(([c, v]) => formatPrice(Math.round(v), c as never, locale)).join(" + ") : "—", t("stats.revenueHelp")],
    [t("stats.lessons30"), lessons30, t("stats.attempts30", { n: attempts30 })],
    [t("stats.missions30"), missions30],
    [t("stats.callsMonth"), callsMonth],
    [t("stats.posts7"), posts7],
  ];

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("stats.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("stats.text")}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="stats">
        {tiles.map(([label, value, help]) => (
          <div key={label} className="card bg-white p-4">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="mt-1 font-display text-3xl">{value}</dd>
            {help && <dd className="text-xs text-ink-soft">{help}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("stats.byPlan")}</h2>
          {byPlan.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("stats.noPaying")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {byPlan.map(({ plan, n }) => (
                <li key={plan.id} className="flex justify-between gap-2"><span>{plan.name[locale]}</span><strong>{n}</strong></li>
              ))}
            </ul>
          )}
          <Link href={`/${locale}/panel/admin/planes`} className="btn btn-ghost btn-small mt-4">{t("stats.managePlans")}</Link>
        </section>

        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("stats.aiTitle")}</h2>
          <p className="text-sm text-ink-soft">{t("stats.aiText", { cost: ai.reduce((s, d) => s + d.costUsd, 0).toFixed(2) })}</p>
          <ol className="mt-4 flex h-32 items-end gap-2" aria-label={t("stats.aiTitle")}>
            {[...ai].reverse().map((d) => (
              <li key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-xs font-semibold">{d.turns}</span>
                <span className="w-full rounded-t bg-sea" style={{ height: `${Math.max(2, (d.turns / maxTurns) * 100)}%` }} />
                <span className="text-[0.65rem] text-ink-soft">{dayFormat.format(new Date(`${d.day}T12:00:00Z`))}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="space-y-3" aria-labelledby="certs-title">
        <h2 id="certs-title" className="font-display text-2xl">{t("stats.certificatesTitle")}</h2>
        {certificates.length === 0 ? (
          <p className="card p-5 text-ink-soft">{t("stats.noCertificates")}</p>
        ) : (
          <ul className="card divide-y divide-line bg-white">
            {certificates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-4" data-testid="certificate-row">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.studentName} · {c.courseTitle[locale]}</span>
                  <span className="text-sm text-ink-soft" dir="ltr">{c.code}</span>
                  {c.issuedAt && <span className="text-sm text-ink-soft"> · {dateFormat.format(new Date(c.issuedAt))}</span>}
                </span>
                <Link href={`/${locale}/certificado/${c.code}`} className="btn btn-ghost btn-small">{t("stats.view")}</Link>
                {c.status === "valid" ? (
                  <ConfirmForm
                    action={revokeCertificateAction}
                    hidden={{ certificateId: c.id }}
                    triggerLabel={t("stats.revoke")}
                    title={t("stats.revokeTitle")}
                    text={t("stats.revokeText")}
                    confirmLabel={t("stats.revoke")}
                    cancelLabel={t("common.back")}
                  />
                ) : (
                  <span className="badge bg-stamp/10 text-stamp-deep">{t("certificate.revoked")}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
