"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import {
  addLessonAction,
  addWeekAction,
  createCourseAction,
  deleteWeekAction,
  updateCourseAction,
  updateWeekAction,
} from "../admin-actions";
import { LEVELS, type Course, type Week } from "../types";
import { BilingualFields, FormMessage } from "./fields";

const initial: ActionState = { status: "idle" };

export function CourseForm({ course, messages: m, locale }: { course?: Course; messages: Messages; locale: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(course ? updateCourseAction : createCourseAction, initial);

  useEffect(() => {
    const created = state as ActionState & { id?: string };
    if (!course && created.status === "ok" && created.id) router.push(`/${locale}/panel/admin/cursos/${created.id}`);
  }, [state, course, locale, router]);

  return (
    <form action={action} className="space-y-4">
      {course && <input type="hidden" name="courseId" value={course.id} />}
      <BilingualFields name="title" labels={{ es: m["field.titleEs"], he: m["field.titleHe"] }} defaults={course?.title} required />
      <BilingualFields name="description" labels={{ es: m["field.descriptionEs"], he: m["field.descriptionHe"] }} defaults={course?.description} textarea />
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="level" className="field-label">{m["field.level"]}</label>
          <select id="level" name="level" defaultValue={course?.level ?? "A1"} className="field-input">
            {LEVELS.map((level) => <option key={level}>{level}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="status" className="field-label">{m["field.status"]}</label>
          <select id="status" name="status" defaultValue={course?.status ?? "draft"} className="field-input">
            <option value="draft">{m["status.draft"]}</option>
            <option value="published">{m["status.published"]}</option>
          </select>
        </div>
        <div>
          <label htmlFor="unlockMode" className="field-label">{m["field.unlockMode"]}</label>
          <select id="unlockMode" name="unlockMode" defaultValue={course?.unlockMode ?? "auto"} className="field-input">
            <option value="auto">{m["unlock.auto"]}</option>
            <option value="manual">{m["unlock.manual"]}</option>
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-2 font-medium">
          <input type="checkbox" name="requireVideo" defaultChecked={course?.requireVideo ?? true} className="size-5 accent-sea" />
          {m["field.requireVideo"]}
        </label>
        <label className="flex min-h-11 items-center gap-2 font-medium">
          <input type="checkbox" name="requirePass" defaultChecked={course?.requirePass ?? true} className="size-5 accent-sea" />
          {m["field.requirePass"]}
        </label>
      </div>
      <FormMessage state={state} messages={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{course ? m["common.save"] : m["courses.create"]}</button>
    </form>
  );
}

/** Formulario corto de título en dos idiomas, para crear semanas y lecciones. */
function TitleForm(props: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  hidden: Record<string, string>;
  submitLabel: string;
  messages: Messages;
  name: string;
}) {
  const m = props.messages;
  const [state, action, pending] = useActionState(props.action, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "ok") formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="space-y-3 rounded-xl border-2 border-dashed border-line p-3" data-testid={props.name}>
      {Object.entries(props.hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <BilingualFields name="title" labels={{ es: m["field.titleEs"], he: m["field.titleHe"] }} required />
      {state.status === "error" && <FormMessage state={state} messages={m} />}
      <button type="submit" disabled={pending} className="btn btn-ghost btn-small">{props.submitLabel}</button>
    </form>
  );
}

export function AddWeekForm({ courseId, messages }: { courseId: string; messages: Messages }) {
  return <TitleForm name="add-week" action={addWeekAction} hidden={{ courseId }} submitLabel={messages["courseEdit.addWeek"]} messages={messages} />;
}

export function AddLessonForm({ courseId, weekId, messages }: { courseId: string; weekId: string; messages: Messages }) {
  return <TitleForm name={`add-lesson-${weekId}`} action={addLessonAction} hidden={{ courseId, weekId }} submitLabel={messages["courseEdit.addLesson"]} messages={messages} />;
}

export function WeekForm({ week, messages: m }: { week: Week; messages: Messages }) {
  const [state, action, pending] = useActionState(updateWeekAction, initial);
  const [deleteState, deleteAction] = useActionState(deleteWeekAction, initial);
  return (
    <div className="space-y-2">
      <form action={action} className="space-y-3">
        <input type="hidden" name="courseId" value={week.courseId} />
        <input type="hidden" name="weekId" value={week.id} />
        <BilingualFields name="title" labels={{ es: m["field.titleEs"], he: m["field.titleHe"] }} defaults={week.title} required />
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor={`status-${week.id}`} className="field-label">{m["field.status"]}</label>
            <select id={`status-${week.id}`} name="status" defaultValue={week.status} className="field-input min-h-10 py-1">
              <option value="draft">{m["status.draft"]}</option>
              <option value="published">{m["status.published"]}</option>
            </select>
          </div>
          <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["courseEdit.saveWeek"]}</button>
        </div>
        <FormMessage state={state} messages={m} />
      </form>
      <ConfirmForm
        action={deleteAction}
        hidden={{ courseId: week.courseId, weekId: week.id }}
        triggerLabel={m["courseEdit.deleteWeek"]}
        triggerClassName="btn btn-ghost btn-small text-danger-deep"
        title={m["courseEdit.confirmDeleteWeekTitle"]}
        text={m["courseEdit.confirmDeleteWeekText"]}
        confirmLabel={m["common.confirm"]}
        cancelLabel={m["common.cancel"]}
      />
      {deleteState.status === "error" && <FormMessage state={deleteState} messages={m} />}
    </div>
  );
}
