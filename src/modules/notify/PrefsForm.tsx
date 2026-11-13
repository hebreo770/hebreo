"use client";

import { useActionState } from "react";
import type { Messages } from "@/modules/i18n/format";
import { savePrefsAction, type PrefsState } from "./actions";
import { CATEGORIES, type Prefs } from "./types";

const initial: PrefsState = { status: "idle", n: 0 };

export function PrefsForm({ m, prefs, emailEnabled }: { m: Messages; prefs: Prefs; emailEnabled: boolean }) {
  const [state, action, pending] = useActionState(savePrefsAction, initial);
  return (
    <form action={action} className="card space-y-4 bg-white p-5" data-testid="notify-prefs">
      <table className="w-full text-start">
        <thead>
          <tr className="text-sm text-ink-soft">
            <th className="py-2 text-start font-semibold">{m["notify.prefsWhat"]}</th>
            <th className="w-20 py-2 text-center font-semibold">{m["notify.channelInApp"]}</th>
            <th className="w-20 py-2 text-center font-semibold">{m["notify.channelEmail"]}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {CATEGORIES.map((category) => (
            <tr key={category}>
              <td className="py-3">
                <span className="block font-semibold">{m[`notify.category_${category}`]}</span>
                <span className="text-sm text-ink-soft">{m[`notify.categoryHelp_${category}`]}</span>
              </td>
              {(["inApp", "email"] as const).map((channel) => (
                <td key={channel} className="text-center">
                  <input
                    type="checkbox"
                    name={`${category}.${channel}`}
                    defaultChecked={prefs[category][channel]}
                    aria-label={`${m[`notify.category_${category}`]} · ${m[channel === "inApp" ? "notify.channelInApp" : "notify.channelEmail"]}`}
                    className="size-5 accent-sea"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!emailEnabled && <p className="text-sm text-ink-soft">{m["notify.emailOff"]}</p>}
      {state.status === "ok" && <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{m["common.saved"]}</p>}
      {state.status === "error" && <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m["common.error"]}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary">{m["common.save"]}</button>
    </form>
  );
}
