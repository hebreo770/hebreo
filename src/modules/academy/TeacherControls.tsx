"use client";

import { useActionState, useEffect, useRef } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { addNoteAction, resetLessonAction, setWeekOverrideAction } from "./teacher-actions";

const initial: ActionState = { status: "idle" };

export function WeekControl(props: {
  uid: string;
  name: string;
  weekId: string;
  unlocked: boolean;
  overridden: boolean;
  messages: Messages;
}) {
  const m = props.messages;
  const [state, action, pending] = useActionState(setWeekOverrideAction, initial);
  const common = {
    action,
    disabled: pending,
    title: m["teacher.confirmWeekTitle"],
    text: formatMessage(m["teacher.confirmWeekText"], { name: props.name }),
    confirmLabel: m["common.confirm"],
    cancelLabel: m["common.cancel"],
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ConfirmForm
        {...common}
        hidden={{ uid: props.uid, weekId: props.weekId, value: props.unlocked ? "locked" : "unlocked" }}
        triggerLabel={props.unlocked ? m["teacher.weekLock"] : m["teacher.weekUnlock"]}
      />
      {props.overridden && (
        <ConfirmForm
          {...common}
          hidden={{ uid: props.uid, weekId: props.weekId, value: "auto" }}
          triggerLabel={m["teacher.weekAuto"]}
        />
      )}
      {state.status === "error" && <span role="alert" className="text-sm text-danger-deep">{m[state.error ?? "common.error"]}</span>}
    </div>
  );
}

export function RepeatLesson(props: { uid: string; name: string; lessonId: string; messages: Messages }) {
  const m = props.messages;
  const [state, action, pending] = useActionState(resetLessonAction, initial);
  return (
    <div>
      <ConfirmForm
        action={action}
        hidden={{ uid: props.uid, lessonId: props.lessonId }}
        triggerLabel={m["teacher.repeat"]}
        disabled={pending}
        title={m["teacher.confirmRepeatTitle"]}
        text={formatMessage(m["teacher.confirmRepeatText"], { name: props.name })}
        confirmLabel={m["common.confirm"]}
        cancelLabel={m["common.cancel"]}
      />
      {state.status === "error" && <span role="alert" className="text-sm text-danger-deep">{m[state.error ?? "common.error"]}</span>}
    </div>
  );
}

export function NoteForm({ uid, messages: m }: { uid: string; messages: Messages }) {
  const [state, action, pending] = useActionState(addNoteAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok") formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="space-y-2">
      <input type="hidden" name="uid" value={uid} />
      <textarea name="text" required maxLength={2000} rows={3} placeholder={m["teacher.notePlaceholder"]} aria-label={m["teacher.notePlaceholder"]} className="field-input py-2" />
      {state.status === "error" && <p role="alert" className="text-sm text-danger-deep">{m[state.error ?? "common.error"]}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["teacher.noteAdd"]}</button>
    </form>
  );
}
