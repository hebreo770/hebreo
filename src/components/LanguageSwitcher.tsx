"use client";

import { usePathname } from "next/navigation";
import { LOCALES, LOCALE_META, swapLocaleInPath, type Locale } from "@/modules/i18n/config";

export function LanguageSwitcher({ locale, label }: { locale: Locale; label: string }) {
  const pathname = usePathname();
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
