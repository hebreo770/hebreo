import Link from "next/link";
import { lang } from "next/root-params";
import { DEFAULT_LOCALE, hasLocale } from "@/modules/i18n/config";
import { getTranslator } from "@/modules/i18n/dictionary";

export default async function NotFound() {
  const value = await lang();
  const locale = hasLocale(value) ? value : DEFAULT_LOCALE;
  const t = await getTranslator(locale);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="stamp" style={{ "--tilt": "-4deg" } as React.CSSProperties}>404</span>
      <h1 className="font-display text-3xl">{t("common.notFoundTitle")}</h1>
      <p className="text-ink-soft">{t("common.notFoundText")}</p>
      <Link href={`/${locale}`} className="btn btn-primary">{t("common.backHome")}</Link>
    </main>
  );
}
