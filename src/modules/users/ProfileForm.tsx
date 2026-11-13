"use client";

import { useActionState } from "react";
import { LOCALES, LOCALE_META, type Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import { updateProfileAction, type ActionState } from "./actions";

const initial: ActionState = { status: "idle" };

export function ProfileForm(props: {
  messages: Messages;
  displayName: string;
  email: string;
  locale: Locale;
}) {
  const m = props.messages;
  const [state, action, pending] = useActionState(updateProfileAction, initial);
  return (
    <form action={action} className="card max-w-lg space-y-4 bg-white p-5">
      <div>
        <label htmlFor="displayName" className="field-label">{m["profile.name"]}</label>
        <input id="displayName" name="displayName" defaultValue={props.displayName} required minLength={2} maxLength={60} className="field-input" />
      </div>
      <div>
        <label htmlFor="email" className="field-label">{m["profile.email"]}</label>
        <input id="email" value={props.email} readOnly disabled dir="ltr" className="field-input bg-paper text-ink-soft" />
      </div>
      <div>
        <label htmlFor="locale" className="field-label">{m["profile.language"]}</label>
        <select id="locale" name="locale" defaultValue={props.locale} className="field-input">
          {LOCALES.map((option) => (
            <option key={option} value={option}>{LOCALE_META[option].label}</option>
          ))}
        </select>
      </div>
      {state.status === "error" && state.error && (
        <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[state.error]}</p>
      )}
      {state.status === "ok" && (
        <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{m["common.saved"]}</p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary">{m["common.save"]}</button>
    </form>
  );
}
