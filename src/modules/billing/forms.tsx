"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import type { Messages } from "@/modules/i18n/format";
import { assignPlanAction, demoPurchaseAction, requestPlanAction, savePlanAction, type BillingState } from "./actions";
import { CURRENCIES, INTERVALS } from "./rules";
import type { Plan } from "./types";

const initial: BillingState = { status: "idle", n: 0 };

function Feedback({ state, m, okText }: { state: BillingState; m: Messages; okText?: string }) {
  if (state.status === "error" && state.error) {
    return <p role="alert" className="rounded-lg bg-stamp/10 p-3 text-sm font-medium text-stamp-deep">{m[state.error] ?? m["common.error"]}</p>;
  }
  if (state.status === "ok" && okText) return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{okText}</p>;
  return null;
}

export function RequestPlanButton({ m, planId, planName }: { m: Messages; planId: string; planName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(requestPlanAction, initial);
  useEffect(() => {
    if (state.status === "ok") dialog.current?.close();
  }, [state]);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-primary w-full">{m["plan.request"]}</button>
      <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
        <form action={action} className="space-y-3">
          <h2 className="font-display text-2xl">{m["plan.requestTitle"].replace("{plan}", planName)}</h2>
          <p className="text-ink-soft">{m["plan.requestText"]}</p>
          <input type="hidden" name="planId" value={planId} />
          <div>
            <label htmlFor={`msg-${planId}`} className="field-label">{m["plan.requestMessage"]}</label>
            <textarea id={`msg-${planId}`} name="message" rows={2} maxLength={300} className="field-input" />
          </div>
          <Feedback state={state} m={m} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.close()}>{m["common.cancel"]}</button>
            <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["plan.sendRequest"]}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

/**
 * Compra de prueba. Los campos de la tarjeta NO tienen "name": el navegador no los envía y el
 * servidor nunca los recibe. Solo viaja el plan elegido. Sirve cualquier número.
 */
export function DemoCheckoutButton({ m, planId, planName, priceText }: { m: Messages; planId: string; planName: string; priceText: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(demoPurchaseAction, initial);
  const router = useRouter();
  const id = `demo-${planId}`;
  // Después de comprar, al cerrar el mensaje se actualiza la página con el plan nuevo.
  const onClose = () => {
    if (state.status === "ok") router.refresh();
  };
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-primary w-full">{m["plan.buy"]}</button>
      <dialog ref={dialog} onClose={onClose} aria-labelledby={`${id}-title`} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
        {state.status === "ok" ? (
          <div className="space-y-3 text-center" role="status">
            <p className="text-4xl" aria-hidden="true">🎉</p>
            <h2 id={`${id}-title`} className="font-display text-2xl">{m["plan.demoDoneTitle"]}</h2>
            <p className="text-ink-soft">{m["plan.demoDoneText"].replace("{plan}", planName)}</p>
            <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>{m["plan.demoDoneButton"]}</button>
          </div>
        ) : (
          <form action={action} className="space-y-3" autoComplete="off">
            <h2 id={`${id}-title`} className="font-display text-2xl">{m["plan.buyTitle"].replace("{plan}", planName)}</h2>
            <p className="rounded-lg border-2 border-sun bg-sun/15 p-3 text-sm font-semibold">{m["plan.demoWarning"]}</p>
            <input type="hidden" name="planId" value={planId} />
            <div>
              <label htmlFor={`${id}-holder`} className="field-label">{m["plan.cardHolder"]}</label>
              <input id={`${id}-holder`} required maxLength={60} autoComplete="off" className="field-input" />
            </div>
            <div>
              <label htmlFor={`${id}-number`} className="field-label">{m["plan.cardNumber"]}</label>
              <input id={`${id}-number`} required inputMode="numeric" pattern="[0-9 ]{12,23}" maxLength={23} placeholder="4242 4242 4242 4242" dir="ltr" autoComplete="off" className="field-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-expiry`} className="field-label">{m["plan.cardExpiry"]}</label>
                <input id={`${id}-expiry`} required inputMode="numeric" pattern="[0-9]{2}/?[0-9]{2}" maxLength={5} placeholder="12/30" dir="ltr" autoComplete="off" className="field-input" />
              </div>
              <div>
                <label htmlFor={`${id}-cvc`} className="field-label">{m["plan.cardCvc"]}</label>
                <input id={`${id}-cvc`} required inputMode="numeric" pattern="[0-9]{3,4}" maxLength={4} placeholder="123" dir="ltr" autoComplete="off" className="field-input" />
              </div>
            </div>
            <Feedback state={state} m={m} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.close()}>{m["common.cancel"]}</button>
              <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["plan.payButton"].replace("{price}", priceText)}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

export function AssignPlanForm({ m, plans }: { m: Messages; plans: { id: string; label: string; days: number }[] }) {
  const [state, action, pending] = useActionState(assignPlanAction, initial);
  return (
    <form key={state.status === "ok" ? state.n : "assign"} action={action} className="grid gap-3 sm:grid-cols-[1fr_12rem_7rem_auto] sm:items-end" data-testid="assign-plan">
      <div>
        <label htmlFor="assign-email" className="field-label">{m["plan.assignEmail"]}</label>
        <input id="assign-email" name="email" type="email" required dir="ltr" className="field-input" />
      </div>
      <div>
        <label htmlFor="assign-plan" className="field-label">{m["plan.assignPlan"]}</label>
        <select id="assign-plan" name="planId" className="field-input">
          {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="assign-days" className="field-label">{m["plan.days"]}</label>
        <input id="assign-days" name="days" type="number" min={1} max={3650} defaultValue={plans[0]?.days ?? 30} required className="field-input" />
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary">{m["plan.assign"]}</button>
      <div className="sm:col-span-4"><Feedback state={state} m={m} okText={m["plan.assigned"]} /></div>
    </form>
  );
}

function NumberField({ id, name, label, value, help, nullable }: { id: string; name: string; label: string; value: number | null; help?: string; nullable?: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <input id={id} name={name} type="number" min={0} step={name === "price" ? "0.01" : 1} defaultValue={value ?? ""} required={!nullable} className="field-input" />
      {help && <p className="mt-1 text-xs text-ink-soft">{help}</p>}
    </div>
  );
}

export function PlanEditor({ m, plan }: { m: Messages; plan: Plan }) {
  const [state, action, pending] = useActionState(savePlanAction, initial);
  const id = (field: string) => `${plan.id}-${field}`;
  return (
    <form action={action} className="space-y-4" data-testid={`plan-editor-${plan.id}`}>
      <input type="hidden" name="planId" value={plan.id} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={id("nameEs")} className="field-label">{m["plan.nameEs"]}</label>
          <input id={id("nameEs")} name="nameEs" defaultValue={plan.name.es} required minLength={2} maxLength={60} dir="ltr" className="field-input" />
        </div>
        <div>
          <label htmlFor={id("nameHe")} className="field-label">{m["plan.nameHe"]}</label>
          <input id={id("nameHe")} name="nameHe" defaultValue={plan.name.he} required minLength={2} maxLength={60} dir="rtl" className="field-input" />
        </div>
        <div>
          <label htmlFor={id("descEs")} className="field-label">{m["plan.descEs"]}</label>
          <textarea id={id("descEs")} name="descEs" defaultValue={plan.description.es} rows={2} maxLength={300} dir="ltr" className="field-input" />
        </div>
        <div>
          <label htmlFor={id("descHe")} className="field-label">{m["plan.descHe"]}</label>
          <textarea id={id("descHe")} name="descHe" defaultValue={plan.description.he} rows={2} maxLength={300} dir="rtl" className="field-input" />
        </div>
        <div>
          <label htmlFor={id("benefitsEs")} className="field-label">{m["plan.benefitsEs"]}</label>
          <textarea id={id("benefitsEs")} name="benefitsEs" defaultValue={plan.benefits.es.join("\n")} rows={4} dir="ltr" className="field-input" />
        </div>
        <div>
          <label htmlFor={id("benefitsHe")} className="field-label">{m["plan.benefitsHe"]}</label>
          <textarea id={id("benefitsHe")} name="benefitsHe" defaultValue={plan.benefits.he.join("\n")} rows={4} dir="rtl" className="field-input" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <NumberField id={id("price")} name="price" label={m["plan.price"]} value={plan.price} help={m["plan.priceHelp"]} nullable />
        <div>
          <label htmlFor={id("currency")} className="field-label">{m["plan.currency"]}</label>
          <select id={id("currency")} name="currency" defaultValue={plan.currency} className="field-input">
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id("interval")} className="field-label">{m["plan.interval"]}</label>
          <select id={id("interval")} name="interval" defaultValue={plan.interval} className="field-input">
            {INTERVALS.map((i) => <option key={i} value={i}>{m[`plan.interval_${i}`]}</option>)}
          </select>
        </div>
        <NumberField id={id("order")} name="order" label={m["plan.order"]} value={plan.order} />
      </div>

      <fieldset className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-3">
        <legend className="px-1 font-semibold">{m["plan.limits"]}</legend>
        <NumberField id={id("courseWeeks")} name="courseWeeks" label={m["plan.courseWeeks"]} value={plan.limits.courseWeeks} help={m["plan.emptyAll"]} nullable />
        <NumberField id={id("missionDays")} name="missionDays" label={m["plan.missionDays"]} value={plan.limits.missionDays} help={m["plan.emptyAll"]} nullable />
        <NumberField id={id("callsPerMonth")} name="callsPerMonth" label={m["plan.callsPerMonth"]} value={plan.limits.callsPerMonth} />
        <NumberField id={id("aiTurnsPerDay")} name="aiTurnsPerDay" label={m["plan.aiTurnsPerDay"]} value={plan.limits.aiTurnsPerDay} />
        <NumberField id={id("voicePerDay")} name="voicePerDay" label={m["plan.voicePerDay"]} value={plan.limits.voicePerDay} />
        <div className="space-y-1 self-center">
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="groupCalls" defaultChecked={plan.limits.groupCalls} className="size-5 accent-sea" />
            {m["plan.groupCalls"]}
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" name="certificates" defaultChecked={plan.limits.certificates} className="size-5 accent-sea" />
            {m["plan.certificates"]}
          </label>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor={id("status")} className="field-label">{m["plan.status"]}</label>
          <select id={id("status")} name="status" defaultValue={plan.status} disabled={plan.isDefault} className="field-input">
            <option value="draft">{m["plan.statusDraft"]}</option>
            <option value="published">{m["plan.statusPublished"]}</option>
          </select>
          {plan.isDefault && <input type="hidden" name="status" value="published" />}
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary">{m["common.save"]}</button>
      </div>
      <Feedback state={state} m={m} okText={m["common.saved"]} />
    </form>
  );
}
