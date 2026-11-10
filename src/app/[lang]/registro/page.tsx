import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { SignupForm } from "@/modules/auth/AuthForms";
import { getSessionUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function SignupPage({ params }: PageProps<"/[lang]/registro">) {
  const locale = await localeFrom(params);
  if (await getSessionUser()) redirect(`/${locale}/panel`);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  return (
    <AuthShell
      locale={locale}
      t={t}
      title={t("auth.signupTitle")}
      text={t("auth.signupText")}
      footer={
        <>
          {t("auth.haveAccount")}{" "}
          <Link href={`/${locale}/ingresar`} className="font-semibold text-sea underline underline-offset-4">{t("nav.login")}</Link>
        </>
      }
    >
      <SignupForm locale={locale} messages={pickMessages(messages, "auth.")} />
    </AuthShell>
  );
}
