"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { Messages } from "@/modules/i18n/format";
import {
  assignActivityAction,
  bookSlotAction,
  closeBookingAction,
  createSlotsAction,
  rescheduleAction,
  saveCallSettingsAction,
  saveMeetingLinkAction,
  type CallState,
} from "./actions";
import { DURATIONS, MAX_GROUP_CAPACITY, MAX_REPEAT_WEEKS, type CallSettings } from "./rules";

const initial: CallState = { status: "idle", n: 0 };

function Feedback({ state, m, okText }: { state: CallState; m: Messages; okText?: string }) {
  if (state.status === "error" && state.error) {
    return <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[state.error] ?? m["common.error"]}</p>;
  }
  if (state.status === "ok" && okText) return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{okText}</p>;
  return null;
}

export interface ActivityOption {
  value: string;
  label: string;
}

// ---------- Profesor ----------

export function MeetingLinkForm({ m, current }: { m: Messages; current: string | null }) {
  const [state, action, pending] = useActionState(saveMeetingLinkAction, initial);
  return (
    <form action={action} className="space-y-3" data-testid="meeting-link-form">
      <div>
        <label htmlFor="meetUrl" className="field-label">{m["calls.meetLink"]}</label>
        <input id="meetUrl" name="meetUrl" type="url" required defaultValue={current ?? ""} placeholder="https://meet.google.com/abc-defg-hij" dir="ltr" className="field-input" />
        <p className="mt-1 text-sm text-ink-soft">{m["calls.meetLinkHelp"]}</p>
      </div>
      <Feedback state={state} m={m} okText={m["common.saved"]} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["common.save"]}</button>
    </form>
  );
}

export function SlotForm({ m, today, zoneLabel }: { m: Messages; today: string; zoneLabel: string }) {
  const [state, action, pending] = useActionState(createSlotsAction, initial);
  const [kind, setKind] = useState<"individual" | "group">("individual");
  return (
    <form key={state.status === "ok" ? state.n : "slot"} action={action} className="space-y-3" data-testid="slot-form">
      <fieldset className="flex gap-2">
        <legend className="field-label">{m["calls.slotKind"]}</legend>
        {(["individual", "group"] as const).map((k) => (
          <label key={k} className={`btn btn-small cursor-pointer ${kind === k ? "btn-primary" : "btn-ghost"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
            {m[k === "individual" ? "calls.kindIndividual" : "calls.kindGroup"]}
          </label>
        ))}
      </fieldset>
      {kind === "group" && (
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <div>
            <label htmlFor="slot-title" className="field-label">{m["calls.groupTitle"]}</label>
            <input id="slot-title" name="title" required minLength={3} maxLength={80} placeholder={m["calls.groupTitlePlaceholder"]} className="field-input" />
          </div>
          <div>
            <label htmlFor="slot-capacity" className="field-label">{m["calls.capacity"]}</label>
            <input id="slot-capacity" name="capacity" type="number" min={2} max={MAX_GROUP_CAPACITY} defaultValue={6} required className="field-input" />
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="slot-date" className="field-label">{m["calls.date"]}</label>
          <input id="slot-date" name="date" type="date" min={today} defaultValue={today} required className="field-input" />
        </div>
        <div>
          <label htmlFor="slot-time" className="field-label">{m["calls.time"].replace("{zone}", zoneLabel)}</label>
          <input id="slot-time" name="time" type="time" step={300} defaultValue="18:00" required className="field-input" />
        </div>
        <div>
          <label htmlFor="slot-duration" className="field-label">{m["calls.duration"]}</label>
          <select id="slot-duration" name="duration" defaultValue="45" className="field-input">
            {DURATIONS.map((d) => (
              <option key={d} value={d}>{m["calls.minutes"].replace("{n}", String(d))}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="slot-repeat" className="field-label">{m["calls.repeat"]}</label>
          <select id="slot-repeat" name="repeat" defaultValue="1" className="field-input">
            {Array.from({ length: MAX_REPEAT_WEEKS }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n === 1 ? m["calls.repeatOnce"] : m["calls.repeatWeeks"].replace("{n}", String(n))}</option>
            ))}
          </select>
        </div>
      </div>
      <Feedback state={state} m={m} okText={m["calls.slotsCreated"].replace("{n}", state.info ?? "")} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["calls.addSlots"]}</button>
    </form>
  );
}

export function CloseCallForm({ m, bookingId, options }: { m: Messages; bookingId: string; options: ActivityOption[] }) {
  const [state, action, pending] = useActionState(closeBookingAction, initial);
  return (
    <form action={action} className="space-y-4" data-testid="close-call">
      <input type="hidden" name="bookingId" value={bookingId} />
      <fieldset className="flex flex-wrap gap-4">
        <legend className="field-label">{m["calls.attendance"]}</legend>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="attended" value="yes" defaultChecked className="size-5 accent-sea" />{m["calls.attended"]}</label>
        <label className="flex min-h-11 items-center gap-2"><input type="radio" name="attended" value="no" className="size-5 accent-stamp" />{m["calls.missed"]}</label>
      </fieldset>
      <div>
        <label htmlFor="observations" className="field-label">{m["calls.observations"]}</label>
        <textarea id="observations" name="observations" rows={4} maxLength={2000} placeholder={m["calls.observationsPlaceholder"]} className="field-input" />
      </div>
      <div>
        <label htmlFor="activity" className="field-label">{m["calls.recommend"]}</label>
        <select id="activity" name="activity" defaultValue={options[0]?.value ?? "none"} className="field-input">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          <option value="none">{m["calls.noActivity"]}</option>
        </select>
      </div>
      <div>
        <label htmlFor="activityNote" className="field-label">{m["calls.activityNote"]}</label>
        <input id="activityNote" name="activityNote" maxLength={300} className="field-input" />
      </div>
      <Feedback state={state} m={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["calls.closeCall"]}</button>
    </form>
  );
}

export function AssignForm({ m, studentUid, options }: { m: Messages; studentUid: string; options: ActivityOption[] }) {
  const [state, action, pending] = useActionState(assignActivityAction, initial);
  return (
    <form key={state.status === "ok" ? state.n : "assign"} action={action} className="space-y-3" data-testid="assign-form">
      <input type="hidden" name="studentUid" value={studentUid} />
      <div>
        <label htmlFor="assign-activity" className="field-label">{m["calls.assignActivity"]}</label>
        <select id="assign-activity" name="activity" className="field-input">
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="assign-note" className="field-label">{m["calls.activityNote"]}</label>
        <input id="assign-note" name="note" maxLength={300} className="field-input" />
      </div>
      <Feedback state={state} m={m} okText={m["calls.assigned"]} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["calls.assign"]}</button>
    </form>
  );
}

export function CallSettingsForm({ m, settings }: { m: Messages; settings: CallSettings }) {
  const [state, action, pending] = useActionState(saveCallSettingsAction, initial);
  return (
    <form action={action} className="space-y-3" data-testid="call-settings">
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" name="requireWeek" defaultChecked={settings.requireWeek} className="mt-1 size-5 accent-sea" />
        <span>{m["calls.settingRequireWeek"]}</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="cancelHours" className="field-label">{m["calls.settingCancelHours"]}</label>
          <input id="cancelHours" name="cancelHours" type="number" min={0} max={72} defaultValue={settings.cancelHours} className="field-input" />
        </div>
        <div>
          <label htmlFor="minNoticeHours" className="field-label">{m["calls.settingNotice"]}</label>
          <input id="minNoticeHours" name="minNoticeHours" type="number" min={0} max={48} defaultValue={settings.minNoticeHours} className="field-input" />
        </div>
      </div>
      <Feedback state={state} m={m} okText={m["common.saved"]} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["common.save"]}</button>
    </form>
  );
}

// ---------- Alumno ----------

/** Reservar (o cambiar a) un horario: pide confirmación y, en llamadas individuales, qué quiere practicar. */
export function BookButton(props: { m: Messages; slotId: string; when: string; individual: boolean; rescheduleFrom?: string }) {
  const { m } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(props.rescheduleFrom ? rescheduleAction : bookSlotAction, initial);
  useEffect(() => {
    if (state.status === "ok") dialog.current?.close();
  }, [state]);
  const label = props.rescheduleFrom ? m["calls.moveHere"] : props.individual ? m["calls.book"] : m["calls.join"];
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-primary btn-small">{label}</button>
      <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
        <form action={action} className="space-y-3">
          <h2 className="font-display text-2xl">{label}</h2>
          <p className="font-semibold">{props.when}</p>
          <input type="hidden" name="slotId" value={props.slotId} />
          {props.rescheduleFrom && <input type="hidden" name="bookingId" value={props.rescheduleFrom} />}
          {props.individual && !props.rescheduleFrom && (
            <div>
              <label htmlFor={`note-${props.slotId}`} className="field-label">{m["calls.whatToPractice"]}</label>
              <textarea id={`note-${props.slotId}`} name="note" rows={2} maxLength={300} placeholder={m["calls.whatToPracticePlaceholder"]} className="field-input" />
            </div>
          )}
          <Feedback state={state} m={m} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.close()}>{m["common.cancel"]}</button>
            <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["common.confirm"]}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
