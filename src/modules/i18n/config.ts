// Idiomas de la interfaz. Para sumar uno: agregalo acá y creá su archivo en messages/.
export const LOCALES = ["he", "es"] as const;
export type Locale = (typeof LOCALES)[number];

// El público principal habla hebreo: es el idioma por defecto si el navegador no indica otro.
export const DEFAULT_LOCALE: Locale = "he";
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const LOCALE_META: Record<Locale, { label: string; dir: "rtl" | "ltr" }> = {
  he: { label: "עברית", dir: "rtl" },
  es: { label: "Español", dir: "ltr" },
};

export function hasLocale(value: string | null | undefined): value is Locale {
  return !!value && (LOCALES as readonly string[]).includes(value);
}

/** Elige el primer idioma soportado de la cabecera Accept-Language, respetando sus prioridades. */
export function negotiateLocale(acceptLanguage: string | null): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return { tag: tag.toLowerCase(), quality: Number.isNaN(quality) ? 0 : quality, index };
    })
    .filter((entry) => entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);

  for (const { tag } of ranked) {
    const primary = tag.split("-")[0];
    if (primary === "iw") return "he"; // código antiguo del hebreo
    if (hasLocale(primary)) return primary;
  }
  return DEFAULT_LOCALE;
}

/** Reemplaza el idioma al principio de una ruta: /es/panel pasa a /he/panel. */
export function swapLocaleInPath(pathname: string, locale: Locale): string {
  const segments = pathname.split("/");
  if (hasLocale(segments[1])) {
    segments[1] = locale;
    return segments.join("/");
  }
  return `/${locale}${pathname === "/" ? "" : pathname}`;
}
