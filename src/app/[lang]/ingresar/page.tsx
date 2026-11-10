import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "@/modules/auth/AuthForms";
import { getSessionUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function LoginPage({ params, searchParams }: PageProps<"/[lang]/ingresar">) {
  const locale = await localeFrom(params);
  if (await getSessionUser()) redirect(`/${locale}/panel`);
  const { next } = await searchParams;
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  return (
    <AuthShell
      locale={locale}
      t={t}
      title={t("auth.loginTitle")}
      text={t("auth.loginText")}
      footer={
        <>
          {t("auth.noAccount")}{" "}
          <Link href={`/${locale}/registro`} className="font-semibold text-sea underline underline-offset-4">{t("nav.signup")}</Link>
        </>
      }
    >
      <LoginForm locale={locale} messages={pickMessages(messages, "auth.")} next={typeof next === "string" ? next : undefined} />
    </AuthShell>
  );
}
