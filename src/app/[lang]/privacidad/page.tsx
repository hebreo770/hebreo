import type { Metadata } from "next";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { LEGAL } from "@/modules/legal/content";
import { LegalView } from "@/modules/legal/LegalView";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacidad">): Promise<Metadata> {
  const locale = await localeFrom(params);
  const t = await getTranslator(locale);
  return { title: `${LEGAL["privacidad"][locale].title} · ${t("brand.name")}` };
}

export default async function PrivacyPage({ params }: PageProps<"/[lang]/privacidad">) {
  return <LegalView page="privacidad" locale={await localeFrom(params)} />;
}