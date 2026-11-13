import { requireUser } from "@/modules/auth/session";
import { CommunityTabs } from "@/modules/community/CommunityTabs";
import { JoinForm } from "@/modules/community/forms";
import { getMember, inboxCounts } from "@/modules/community/repository";
import { isMuted } from "@/modules/community/rules";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

const RULES = ["community.rule1", "community.rule2", "community.rule3", "community.rule4", "community.rule5"] as const;

export default async function CommunityLayout({ children, params }: LayoutProps<"/[lang]/panel/comunidad">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const [member, messages] = await Promise.all([getMember(user.uid), getDictionary(locale)]);
  const t = translatorFor(messages);

  if (!member) {
    // Antes de entrar: reglas claras, mayoría de edad y privacidad elegida por la persona.
    return (
      <div className="animate-fade-up">
        <h1 className="font-display text-3xl md:text-4xl">{t("community.joinTitle")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("community.joinText")}</p>
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <section className="card bg-ink p-5 text-paper">
            <h2 className="font-display text-2xl">{t("community.rulesTitle")}</h2>
            <ul className="mt-3 space-y-2">
              {RULES.map((key) => (
                <li key={key} className="flex gap-2">
                  <span aria-hidden="true" className="text-sun">✓</span>
                  {t(key)}
                </li>
              ))}
            </ul>
          </section>
          <JoinForm m={pickMessages(messages, "community.", "common.")} defaultAlias={user.displayName.split(" ")[0].slice(0, 30)} />
        </div>
      </div>
    );
  }

  const counts = await inboxCounts(user.uid);
  const base = `/${locale}/panel/comunidad`;
  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("community.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("community.text")}</p>
      </div>
      <CommunityTabs
        label={t("community.title")}
        tabs={[
          { href: base, label: t("community.tabPlaza"), exact: true },
          { href: `${base}/desafios`, label: t("community.tabChallenges") },
          { href: `${base}/companeros`, label: t("community.tabPeople"), count: counts.requests },
          { href: `${base}/mensajes`, label: t("community.tabMessages"), count: counts.unread },
          { href: `${base}/ajustes`, label: t("community.tabSettings") },
        ]}
      />
      {isMuted(member) && (
        <p role="status" className="rounded-xl bg-danger/10 p-4 font-medium text-danger-deep" data-testid="muted-notice">
          {member.mutedUntil
            ? t("community.mutedUntil", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(member.mutedUntil)) })
            : t("community.mutedForever")}
        </p>
      )}
      {children}
    </div>
  );
}
