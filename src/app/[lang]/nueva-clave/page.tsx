import { AuthShell } from "@/components/AuthShell";
import { ResetForm } from "@/modules/auth/AuthForms";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function NewPasswordPage({ params, searchParams }: PageProps<"/[lang]/nueva-clave">) {
  const locale = await localeFrom(params);
  const { oobCode } = await searchParams;
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  return (
    <AuthShell locale={locale} t={t} title={t("auth.resetTitle")}>
      <ResetForm locale={locale} messages={pickMessages(messages, "auth.")} oobCode={typeof oobCode === "string" ? oobCode : ""} />
    </AuthShell>
  );
}
