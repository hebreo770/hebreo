import { TranslationsEditor, type TranslationRow } from "@/modules/admin/TranslationsEditor";
import { requireRole } from "@/modules/auth/session";
import { LOCALES, type Locale } from "@/modules/i18n/config";
import { getDictionary, getOverrides, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { DEFAULT_MESSAGES, MESSAGE_KEYS } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";

export default async function TranslationsPage({ params }: PageProps<"/[lang]/panel/admin/traducciones">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);

  const overrides = Object.fromEntries(
    await Promise.all(LOCALES.map(async (l) => [l, await getOverrides(l)] as const)),
  ) as Record<Locale, Record<string, string>>;

  const rows: TranslationRow[] = MESSAGE_KEYS.map((key) => ({
    key,
    values: Object.fromEntries(
      LOCALES.map((l) => [
        l,
        { current: overrides[l][key] ?? DEFAULT_MESSAGES[l][key], edited: key in overrides[l] },
      ]),
    ) as TranslationRow["values"],
  }));

  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("translations.title")}</h1>
      <p className="mt-1 mb-5 text-lg text-ink-soft">{t("translations.text")}</p>
      <TranslationsEditor rows={rows} messages={pickMessages(messages, "translations.", "common.")} />
    </div>
  );
}
