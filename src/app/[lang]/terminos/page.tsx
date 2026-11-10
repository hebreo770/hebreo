import type { Metadata } from "next";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { LEGAL } from "@/modules/legal/content";
import { LegalView } from "@/modules/legal/LegalView";

export async function generateMetadata({ params }: PageProps<"/[lang]/terminos">): Promise<Metadata> {
  const locale = await localeFrom(params);
  const t = await getTranslator(locale);
  return { title: `${LEGAL["terminos"][locale].title} · ${t("brand.name")}` };
}

export default async function TermsPage({ params }: PageProps<"/[lang]/terminos">) {
  return <LegalView page="terminos" locale={await localeFrom(params)} />;
}