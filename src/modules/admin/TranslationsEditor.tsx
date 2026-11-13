"use client";

import { useActionState, useMemo, useState } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import { LOCALES, LOCALE_META, type Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { restoreTranslationAction, saveTranslationAction } from "./actions";

export interface TranslationRow {
  key: string;
  values: Record<Locale, { current: string; edited: boolean }>;
}

const PAGE_SIZE = 25;
const initial: ActionState = { status: "idle" };

function LocaleEditor({ rowKey, locale, value, edited, messages: m }: {
  rowKey: string;
  locale: Locale;
  value: string;
  edited: boolean;
  messages: Messages;
}) {
  const [saveState, save, saving] = useActionState(saveTranslationAction, initial);
  const [restoreState, restore, restoring] = useActionState(restoreTranslationAction, initial);
  const [draft, setDraft] = useState(value);
  const dirty = draft !== value;
  const state = saveState.status !== "idle" ? saveState : restoreState;

  // Cuando el servidor devuelve un texto nuevo (por ejemplo al restaurar), se actualiza el borrador.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  return (
    <div>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-sm font-semibold">{LOCALE_META[locale].label}</span>
        {edited && <span className="badge border-sun text-ink">{m["translations.edited"]}</span>}
      </div>
      <form action={save}>
        <input type="hidden" name="key" value={rowKey} />
        <input type="hidden" name="locale" value={locale} />
        <textarea
          name="value"
          aria-label={`${rowKey} ${LOCALE_META[locale].label}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          dir={LOCALE_META[locale].dir}
          rows={Math.min(5, Math.ceil(draft.length / 48) + 1)}
          className="field-input py-2"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={!dirty || saving} className="btn btn-primary btn-small">{m["common.save"]}</button>
          {saveState.status === "ok" && !dirty && (
            <span role="status" className="text-sm font-medium text-sea-deep">{m["common.saved"]}</span>
          )}
        </div>
      </form>
      {edited && (
        <div className="mt-2">
          <ConfirmForm
            action={restore}
            hidden={{ key: rowKey, locale }}
            triggerLabel={m["translations.restore"]}
            disabled={restoring}
            title={m["translations.confirmRestoreTitle"]}
            text={m["translations.confirmRestoreText"]}
            confirmLabel={m["common.confirm"]}
            cancelLabel={m["common.cancel"]}
          />
        </div>
      )}
      {state.status === "error" && state.error && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger-deep">{m[state.error]}</p>
      )}
    </div>
  );
}

export function TranslationsEditor({ rows, messages: m }: { rows: TranslationRow[]; messages: Messages }) {
  const [query, setQuery] = useState("");
  const [onlyEdited, setOnlyEdited] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const values = LOCALES.map((l) => row.values[l]);
      if (onlyEdited && !values.some((v) => v.edited)) return false;
      if (!q) return true;
      return row.key.toLowerCase().includes(q) || values.some((v) => v.current.toLowerCase().includes(q));
    });
  }, [rows, query, onlyEdited]);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="translation-search" className="field-label">{m["translations.searchLabel"]}</label>
          <input
            id="translation-search"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisible(PAGE_SIZE);
            }}
            className="field-input"
          />
        </div>
        <label className="flex min-h-12 items-center gap-2 font-medium">
          <input type="checkbox" checked={onlyEdited} onChange={(event) => setOnlyEdited(event.target.checked)} className="size-5 accent-sea" />
          {m["translations.onlyEdited"]}
        </label>
      </div>

      {filtered.length === 0 ? (
        <p className="card mt-4 p-6 text-center text-ink-soft">{m["translations.empty"]}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {filtered.slice(0, visible).map((row) => (
            <li key={row.key} className="card bg-white p-4">
              <code className="text-xs text-ink-soft" dir="ltr">{row.key}</code>
              <div className="mt-2 grid gap-4 md:grid-cols-2">
                {LOCALES.map((locale) => (
                  <LocaleEditor
                    key={locale}
                    rowKey={row.key}
                    locale={locale}
                    value={row.values[locale].current}
                    edited={row.values[locale].edited}
                    messages={m}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {visible < filtered.length && (
        <button type="button" onClick={() => setVisible((v) => v + PAGE_SIZE)} className="btn btn-ghost mt-4 w-full">
          {m["common.showMore"]}
        </button>
      )}
    </div>
  );
}
