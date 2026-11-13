import { ConfirmForm } from "@/components/ConfirmForm";
import { requireRole } from "@/modules/auth/session";
import { moderateAction, setMutedAction } from "@/modules/community/actions";
import { listMuted, openReports, postsCol, publicMembers } from "@/modules/community/repository";
import { isMuted } from "@/modules/community/rules";
import type { Report } from "@/modules/community/types";
import { getTranslator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";

interface Group {
  key: string;
  type: Report["type"];
  targetId: string;
  postId: string | null;
  targetUid: string;
  reports: Report[];
}

/** Texto y estado del contenido reportado. */
async function contentOf(group: Group): Promise<{ text: string; status: string; hiddenReason: string | null } | null> {
  if (group.type === "user") return null;
  const ref =
    group.type === "post" ? postsCol().doc(group.targetId) : group.postId ? postsCol().doc(group.postId).collection("comments").doc(group.targetId) : null;
  const data = ref ? (await ref.get()).data() : undefined;
  if (!data) return { text: "", status: "deleted", hiddenReason: null };
  return { text: String(data.text ?? ""), status: String(data.status), hiddenReason: data.hiddenReason ?? null };
}

export default async function ModerationPage({ params }: PageProps<"/[lang]/panel/moderacion">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["teacher", "admin"]);
  const t = await getTranslator(locale);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  const [reports, mutedList] = await Promise.all([openReports(), listMuted()]);
  const muted = mutedList.filter((member) => isMuted(member));
  const groups = new Map<string, Group>();
  for (const report of reports) {
    const key = `${report.type}:${report.targetId}`;
    const group = groups.get(key) ?? { key, type: report.type, targetId: report.targetId, postId: report.postId, targetUid: report.targetUid, reports: [] };
    group.reports.push(report);
    groups.set(key, group);
  }
  const list = [...groups.values()].sort((a, b) => b.reports.length - a.reports.length);
  const [contents, people] = await Promise.all([
    Promise.all(list.map(contentOf)),
    publicMembers([...list.map((g) => g.targetUid), ...muted.map((m) => m.uid)]),
  ]);

  const TYPE: Record<Report["type"], MessageKey> = { post: "moderation.typePost", comment: "moderation.typeComment", user: "moderation.typeUser" };

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("moderation.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("moderation.text")}</p>
      </div>

      <section className="space-y-3" aria-labelledby="reports-title">
        <h2 id="reports-title" className="font-display text-2xl">{t("moderation.reportsTitle", { n: list.length })}</h2>
        {list.length === 0 && <p className="card p-6 text-center text-ink-soft">{t("moderation.empty")}</p>}
        <ul className="space-y-3">
          {list.map((group, i) => {
            const content = contents[i];
            const reasons = new Map<string, number>();
            group.reports.forEach((r) => reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1));
            const hidden = { type: group.type, targetId: group.targetId, ...(group.postId ? { postId: group.postId } : {}) };
            return (
              <li key={group.key} className="card bg-white p-5" data-testid="report-group">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge">{t(TYPE[group.type])}</span>
                  <span className="font-semibold">{people.get(group.targetUid)?.alias ?? t("community.someone")}</span>
                  <span className="text-sm text-ink-soft">{t("moderation.reportCount", { n: group.reports.length })}</span>
                  {content?.status === "hidden" && (
                    <span className="badge bg-danger/15 text-danger-deep">
                      {t(content.hiddenReason === "reports" ? "moderation.autoHidden" : "moderation.hidden")}
                    </span>
                  )}
                  {content?.status === "deleted" && <span className="badge">{t("moderation.deleted")}</span>}
                </div>
                {content?.text && <blockquote dir="auto" className="mt-3 rounded-xl bg-paper-deep p-3 whitespace-pre-wrap break-words">{content.text}</blockquote>}
                <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                  {[...reasons].map(([reason, n]) => (
                    <li key={reason} className="badge">{t(`community.reason_${reason}` as MessageKey)} · {n}</li>
                  ))}
                </ul>
                {group.reports.some((r) => r.note) && (
                  <ul className="mt-2 space-y-1 text-sm text-ink-soft">
                    {group.reports.filter((r) => r.note).map((r) => (
                      <li key={r.id} dir="auto">«{r.note}» · {r.createdAt ? dateFormat.format(new Date(r.createdAt)) : ""}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  {group.type === "user" ? (
                    <>
                      <ConfirmForm
                        action={moderateAction}
                        hidden={{ ...hidden, decision: "mute" }}
                        triggerLabel={t("moderation.mute")}
                        triggerClassName="btn btn-primary btn-small"
                        title={t("moderation.mute")}
                        text={t("moderation.muteText")}
                        confirmLabel={t("common.confirm")}
                        cancelLabel={t("common.cancel")}
                      />
                      <form action={moderateAction}>
                        {Object.entries({ ...hidden, decision: "dismiss" }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                        <button type="submit" className="btn btn-ghost btn-small">{t("moderation.dismiss")}</button>
                      </form>
                    </>
                  ) : (
                    <>
                      <ConfirmForm
                        action={moderateAction}
                        hidden={{ ...hidden, decision: "hide" }}
                        triggerLabel={t("community.hide")}
                        triggerClassName="btn btn-primary btn-small"
                        title={t("community.hideTitle")}
                        text={t("community.hideText")}
                        confirmLabel={t("community.hide")}
                        cancelLabel={t("common.cancel")}
                      />
                      <form action={moderateAction}>
                        {Object.entries({ ...hidden, decision: "keep" }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                        <button type="submit" className="btn btn-ghost btn-small">{t("moderation.keep")}</button>
                      </form>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-3" aria-labelledby="muted-title">
        <h2 id="muted-title" className="font-display text-2xl">{t("moderation.mutedTitle")}</h2>
        {muted.length === 0 ? (
          <p className="text-ink-soft">{t("moderation.mutedEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {muted.map((member) => (
              <li key={member.uid} className="card flex flex-wrap items-center gap-3 p-3" data-testid="muted-member">
                <span className="min-w-0 flex-1 font-semibold">{member.alias}</span>
                <span className="text-sm text-ink-soft">
                  {member.mutedUntil ? t("moderation.until", { date: dateFormat.format(new Date(member.mutedUntil)) }) : t("moderation.forever")}
                </span>
                <form action={setMutedAction}>
                  <input type="hidden" name="uid" value={member.uid} />
                  <input type="hidden" name="mode" value="lift" />
                  <button type="submit" className="btn btn-ghost btn-small">{t("moderation.lift")}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
