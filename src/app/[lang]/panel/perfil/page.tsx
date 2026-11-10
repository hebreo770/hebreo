import { requireUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { ProfileForm } from "@/modules/users/ProfileForm";

export default async function ProfilePage({ params }: PageProps<"/[lang]/panel/perfil">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("profile.title")}</h1>
      <p className="mt-1 mb-6 text-lg text-ink-soft">{t("profile.text")}</p>
      <ProfileForm
        messages={pickMessages(messages, "profile.", "common.")}
        displayName={user.displayName}
        email={user.email}
        locale={user.locale}
      />
    </div>
  );
}
