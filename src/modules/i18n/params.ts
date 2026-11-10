import { notFound } from "next/navigation";
import { hasLocale, type Locale } from "./config";

export async function localeFrom(params: Promise<{ lang: string }>): Promise<Locale> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return lang;
}
