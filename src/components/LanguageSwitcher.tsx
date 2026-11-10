"use client";

import { usePathname } from "next/navigation";
import { LOCALES, LOCALE_META, swapLocaleInPath, type Locale } from "@/modules/i18n/config";

const SHORT: Record<Locale, string> = { he: "עב", es: "ES" };

export function LanguageSwitcher({ locale, label, compact = false }: { locale: Locale; label: string; compact?: boolean }) {
  const pathname = usePathname();

  // En la barra del celular: un solo botón que lleva al otro idioma, para que todo entre en la pantalla.
  if (compact) {
    const other = LOCALES.find((option) => option !== locale) ?? locale;
    const href = swapLocaleInPath(pathname, other);
    return (
      <nav aria-label={label}>
        <a
          href={href}
          lang={other}
          aria-label={LOCALE_META[other].label}
          onClick={(event) => {
            event.preventDefault();
            window.location.assign(href + window.location.search);
          }}
          className="flex size-10 items-center justify-center rounded-lg border border-ink/15 bg-white/60 text-sm font-bold text-ink-soft hover:text-ink"
        >
          {SHORT[other]}
        </a>
      </nav>
    );
  }

  return (
    <nav aria-label={label} className="inline-flex rounded-lg border border-ink/15 bg-white/60 p-0.5">
      {LOCALES.map((option) => {
        const href = swapLocaleInPath(pathname, option);
        return (
          <a
            key={option}
            href={href}
            lang={option}
            aria-current={option === locale ? "true" : undefined}
            // Conserva datos de la dirección, como el código de recuperación de contraseña.
            onClick={(event) => {
              event.preventDefault();
              window.location.assign(href + window.location.search);
            }}
            className={`flex min-h-9 items-center rounded-md px-2.5 text-sm font-semibold transition ${
              option === locale ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            {LOCALE_META[option].label}
          </a>
        );
      })}
    </nav>
  );
}
