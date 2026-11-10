import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "@/modules/auth/AuthForms";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function ForgotPage({ params }: PageProps<"/[lang]/recuperar">) {
  const locale = await localeFrom(params);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  return (
    <AuthShell
      locale={locale}
      t={t}
      title={t("auth.forgotTitle")}
      text={t("auth.forgotText")}
      footer={<Link href={`/${locale}/ingresar`} className="font-semibold text-sea underline underline-offset-4">{t("common.back")}</Link>}
    >
      <ForgotForm locale={locale} messages={pickMessages(messages, "auth.")} />
    </AuthShell>
  );
}
