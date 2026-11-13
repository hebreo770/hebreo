"use client";

import { useActionState, useState } from "react";
import type { Messages } from "@/modules/i18n/format";
import { assignPlanAction, generateCodesAction, redeemCodeAction, saveWhatsappAction, savePlanAction, type BillingState, type CodesState, type RedeemState } from "./actions";
import { whatsappLink } from "./codes";
import { CURRENCIES, INTERVALS } from "./rules";
import type { Plan } from "./types";

const initial: BillingState = { status: "idle", n: 0 };
const initialCodes: CodesState = { status: "idle", n: 0 };
const initialRedeem: RedeemState = { status: "idle", n: 0 };

function Feedback({ state, m, okText }: { state: BillingState; m: Messages; okText?: string }) {
  if (state.status === "error" && state.error) {
    return <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[state.error] ?? m["common.error"]}</p>;
  }
  if (state.status === "ok" && okText) return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{okText}</p>;
  return null;
}

/** El alumno escribe el código que le mandó la academia y el plan se activa. */
export function RedeemCodeForm({ m }: { m: Messages }) {
  const [state, action, pending] = useActionState(redeemCodeAction, initialRedeem);
  return (
    <form key={state.status === "ok" ? state.n : "redeem"} action={action} className="space-y-3" data-testid="redeem-code">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="redeem-code" className="field-label">{m["plan.codeLabel"]}</label>
          <input
            id="redeem-code"
            name="code"
            required
            maxLength={20}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="XXXX-XXXX-XXXX"
            dir="ltr"
            className="field-input font-mono uppercase tracking-wider"
          />
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary">{m["plan.codeRedeem"]}</button>
      </div>
      <Feedback state={state} m={m} okText={m["plan.codeRedeemed"]} />
    </form>
  );
}

/** Copia un texto al portapapeles y avisa que lo hizo. */
export function CopyButton({ text, label, doneLabel }: { text: string; label: string; doneLabel: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-small"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          window.prompt(label, text);
        }
      }}
    >
      {done ? doneLabel : label}
    </button>
  );
}

/** Genera códigos para un plan y los muestra listos para copiar o mandar por WhatsApp. */
export function GenerateCodesForm({ m, plans }: { m: Messages; plans: { id: string; label: string; days: number }[] }) {
  const [state, action, pending] = useActionState(generateCodesAction, initialCodes);
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const plan = plans.find((p) => p.id === planId);
  return (
    <div className="space-y-4">
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_7rem_7rem] sm:items-end" data-testid="generate-codes">
        <div>
          <label htmlFor="codes-plan" className="field-label">{m["plan.assignPlan"]}</label>
          <select id="codes-plan" name="planId" value={planId} onChange={(event) => setPlanId(event.target.value)} className="field-input">
            {plans.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="codes-days" className="field-label">{m["plan.days"]}</label>
          <input key={planId} id="codes-days" name="days" type="number" min={1} max={3650} defaultValue={plan?.days ?? 30} required className="field-input" />
        </div>
        <div>
          <label htmlFor="codes-quantity" className="field-label">{m["plan.codesQuantity"]}</label>
          <input id="codes-quantity" name="quantity" type="number" min={1} max={20} defaultValue={1} required className="field-input" />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="codes-note" className="field-label">{m["plan.codesNote"]}</label>
          <input id="codes-note" name="note" maxLength={120} placeholder={m["plan.codesNoteHint"]} className="field-input" />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" disabled={pending} className="btn btn-primary">{m["plan.codesGenerate"]}</button>
        </div>
      </form>
      <Feedback state={state} m={m} />
      {state.status === "ok" && state.codes && state.codes.length > 0 && (
        <div className="rounded-xl border-2 border-sea bg-sea/10 p-4" role="status" data-testid="new-codes">
          <p className="font-semibold">{m["plan.codesReady"]}</p>
          <ul className="mt-2 space-y-2">
            {state.codes.map((code) => (
              <li key={code} className="flex flex-wrap items-center gap-2">
                <code dir="ltr" className="rounded-md bg-white px-2 py-1 font-mono text-lg tracking-wider" data-testid="new-code">{code}</code>
                <CopyButton text={code} label={m["plan.copy"]} doneLabel={m["plan.copied"]} />
                <a
                  href={whatsappLink("", m["plan.codeShareText"].replace("{code}", code).replace("{plan}", plan?.label ?? ""))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-small"
                >
                  {m["plan.sendWhatsapp"]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Número de WhatsApp de la academia para consultas y pagos. */
export function WhatsappForm({ m, value }: { m: Messages; value: string }) {
  const [state, action, pending] = useActionState(saveWhatsappAction, initial);
  return (
    <form action={action} className="space-y-2" data-testid="whatsapp-form">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="whatsapp" className="field-label">{m["plan.whatsappLabel"]}</label>
          <input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" defaultValue={value ? `+${value}` : ""} placeholder="+972 50 123 4567" dir="ltr" className="field-input" />
        </div>
        <button type="submit" disabled={pending} className="btn btn-primary">{m["common.save"]}</button>
      </div>
      <p className="text-sm text-ink-soft">{m["plan.whatsappHelp"]}</p>
      <Feedback state={state} m={m} okText={m["common.saved"]} />
    </form>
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
