import Link from "next/link";
import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import type { Locale } from "@/modules/i18n/config";
import { getTranslator } from "@/modules/i18n/dictionary";
import { LEGAL, type LegalPage } from "./content";
import { LEGAL_REVIEWED } from "./version";

export async function LegalView({ page, locale }: { page: LegalPage; locale: Locale }) {
  const t = await getTranslator(locale);
  const doc = LEGAL[page][locale];
  const contact = process.env.CONTACT_EMAIL || t("legal.contactPending");
  const fill = (text: string) => text.replaceAll("{contact}", contact);

  return (
    <>
      <header className="border-b border-line bg-paper/90">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4">
          <Logo locale={locale} name={t("brand.name")} />
          <LanguageSwitcher locale={locale} label={t("common.language")} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10" data-testid={`legal-${page}`}>
        <h1 className="font-display text-4xl">{doc.title}</h1>
        <p className="mt-3 text-lg text-ink-soft">{doc.intro}</p>
        {page !== "creditos" && !LEGAL_REVIEWED && (
          <p role="note" className="mt-4 rounded-xl border-2 border-dashed border-danger/50 p-3 text-sm">{t("legal.draftNotice")}</p>
        )}
        <div className="mt-8 space-y-8">
          {doc.sections.map((section) => (
            <section key={section.title}>
              <h2 className="font-display text-2xl">{section.title}</h2>
              {section.paragraphs.map((p) => (
                <p key={p} className="mt-2 leading-relaxed">{fill(p)}</p>
              ))}
            </section>
          ))}
        </div>
        <Link href={`/${locale}`} className="btn btn-ghost mt-10">{t("common.backHome")}</Link>
      </main>
    </>
  );
}
