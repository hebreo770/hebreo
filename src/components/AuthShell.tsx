import type { ReactNode } from "react";
import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import type { Locale } from "@/modules/i18n/config";
import type { Translator } from "@/modules/i18n/dictionary";

export function AuthShell(props: {
  locale: Locale;
  t: Translator;
  title: string;
  text?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex h-16 items-center justify-between px-4">
        <Logo locale={props.locale} name={props.t("brand.name")} />
        <LanguageSwitcher locale={props.locale} label={props.t("common.language")} />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-6 sm:items-center">
        <div className="animate-fade-up w-full max-w-md">
          <div className="card bg-white p-5 sm:p-7">
            <div className="rounded-xl border-2 border-dashed border-line p-4 sm:p-5">
              <h1 className="font-display text-3xl leading-tight">{props.title}</h1>
              {props.text && <p className="mt-1 text-ink-soft">{props.text}</p>}
              <div className="mt-5">{props.children}</div>
            </div>
          </div>
          {props.footer && <div className="mt-4 text-center text-sm">{props.footer}</div>}
        </div>
      </main>
    </div>
  );
}
