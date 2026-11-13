"use client";

import { useActionState, useRef } from "react";
import type { Messages } from "@/modules/i18n/format";
import { deleteAccountAction, resendVerificationAction, type ActionState } from "./actions";

const initial: ActionState = { status: "idle" };

function Status({ state, m, okKey }: { state: ActionState; m: Messages; okKey?: string }) {
  if (state.status === "error" && state.error) return <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[state.error] ?? m["common.error"]}</p>;
  if (state.status === "ok" && okKey) return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{m[okKey]}</p>;
  return null;
}

export function VerifyEmailNotice({ m }: { m: Messages }) {
  const [state, action, pending] = useActionState(resendVerificationAction, initial);
  return (
    <form action={action} className="card max-w-lg space-y-3 border-2 border-sun bg-sun/10 p-5" data-testid="verify-email">
      <p className="font-semibold">{m["profile.verifyTitle"]}</p>
      <p className="text-sm">{m["profile.verifyText"]}</p>
      <Status state={state} m={m} okKey="profile.verifySent" />
      <button type="submit" disabled={pending} className="btn btn-ghost btn-small">{m["profile.verifyResend"]}</button>
    </form>
  );
}

/** Descargar los datos y borrar la cuenta (con una palabra de confirmación, porque no se puede deshacer). */
export function AccountSection({ m, canDelete }: { m: Messages; canDelete: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(deleteAccountAction, initial);
  return (
    <section className="card max-w-lg space-y-4 bg-white p-5" data-testid="account-section">
      <div>
        <h2 className="font-display text-2xl">{m["profile.dataTitle"]}</h2>
        <p className="text-ink-soft">{m["profile.dataText"]}</p>
      </div>
      <a href="/api/mis-datos" className="btn btn-ghost" download>{m["profile.download"]}</a>
      {canDelete ? (
        <div className="border-t border-line pt-4">
          <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-ghost text-danger-deep">{m["profile.delete"]}</button>
          <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
            <form action={action} className="space-y-3">
              <h2 className="font-display text-2xl">{m["profile.deleteTitle"]}</h2>
              <p className="text-ink-soft">{m["profile.deleteText"]}</p>
              <label className="block">
                <span className="field-label">{m["profile.deleteConfirm"].replace("{word}", m["profile.deleteWord"])}</span>
                <input name="confirm" required autoComplete="off" className="field-input" />
              </label>
              <Status state={state} m={m} />
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.close()}>{m["common.cancel"]}</button>
                <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["profile.deleteButton"]}</button>
              </div>
            </form>
          </dialog>
        </div>
      ) : (
        <p className="border-t border-line pt-4 text-sm text-ink-soft">{m["profile.deleteStaff"]}</p>
      )}
    </section>
  );
}
