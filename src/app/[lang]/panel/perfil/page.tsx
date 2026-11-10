import Link from "next/link";
import { requireUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { AccountSection, VerifyEmailNotice } from "@/modules/users/AccountSection";
import { ProfileForm } from "@/modules/users/ProfileForm";
import { syncEmailVerified } from "@/modules/users/repository";

export default async function ProfilePage({ params }: PageProps<"/[lang]/panel/perfil">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const [messages, verified] = await Promise.all([getDictionary(locale), syncEmailVerified(user).catch(() => user.emailVerified)]);
  const t = translatorFor(messages);
  const m = pickMessages(messages, "profile.", "common.");
  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("profile.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("profile.text")}</p>
      </div>
      {!verified && <VerifyEmailNotice m={m} />}
      {user.role === "student" && (
        <Link href={`/${locale}/panel/plan`} className="card flex max-w-lg items-center justify-between gap-3 bg-white p-4 font-semibold transition hover:border-sea">
          {t("panel.navPlan")}
          <span aria-hidden="true" className="text-xl text-ink-soft rtl:rotate-180">›</span>
        </Link>
      )}
      <ProfileForm messages={m} displayName={user.displayName} email={user.email} locale={user.locale} />
      <AccountSection m={m} canDelete={user.role === "student"} />
    </div>
  );
}
