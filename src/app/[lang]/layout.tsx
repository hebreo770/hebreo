import type { Metadata, Viewport } from "next";
import { Rubik, Suez_One } from "next/font/google";
import "../globals.css";
import { TimeZoneSync } from "@/components/TimeZoneSync";
import { siteUrl } from "@/modules/seo/site";
import { DEFAULT_LOCALE, hasLocale, LOCALE_META } from "@/modules/i18n/config";
import { getTranslator } from "@/modules/i18n/dictionary";

const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin", "hebrew"] });
const suez = Suez_One({ variable: "--font-suez", weight: "400", subsets: ["latin", "hebrew"] });

export const viewport: Viewport = { themeColor: "#fbf4e6" };

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const locale = hasLocale(lang) ? lang : DEFAULT_LOCALE;
  const t = await getTranslator(locale);
  const title = `${t("brand.name")} · ${t("brand.tagline")}`;
  return {
    metadataBase: new URL(siteUrl()),
    title,
    description: t("hero.text"),
    // Cada página existe en hebreo y en español: los buscadores muestran la del idioma de cada persona.
    alternates: { canonical: `/${locale}`, languages: { he: "/he", es: "/es", "x-default": "/he" } },
    openGraph: { title, description: t("hero.text"), siteName: t("brand.name"), locale: locale === "he" ? "he_IL" : "es_AR", type: "website" },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  const locale = hasLocale(lang) ? lang : DEFAULT_LOCALE;
  return (
    <html
      lang={locale}
      dir={LOCALE_META[locale].dir}
      data-scroll-behavior="smooth"
      className={`${rubik.variable} ${suez.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <TimeZoneSync />
        {children}
      </body>
    </html>
  );
}
