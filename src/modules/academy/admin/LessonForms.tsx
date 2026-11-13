"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { deleteLessonAction, updateLessonAction } from "../admin-actions";
import type { Lesson } from "../types";
import { BilingualFields, FormMessage } from "./fields";

const initial: ActionState = { status: "idle" };

export function LessonForm(props: {
  lesson: Lesson;
  videos: { id: string; title: string; durationSec: number }[];
  messages: Messages;
}) {
  const { lesson, messages: m } = props;
  const [state, action, pending] = useActionState(updateLessonAction, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lessonId" value={lesson.id} />
      <BilingualFields name="title" labels={{ es: m["field.titleEs"], he: m["field.titleHe"] }} defaults={lesson.title} required />
      <BilingualFields name="description" labels={{ es: m["field.descriptionEs"], he: m["field.descriptionHe"] }} defaults={lesson.description} textarea />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="videoId" className="field-label">{m["lessonEdit.video"]}</label>
          <select id="videoId" name="videoId" defaultValue={lesson.videoId ?? ""} className="field-input">
            <option value="">{m["lessonEdit.noVideo"]}</option>
            {props.videos.map((video) => (
              <option key={video.id} value={video.id}>
                {video.title} ({Math.floor(video.durationSec / 60)}:{String(video.durationSec % 60).padStart(2, "0")})
              </option>
            ))}
          </select>
          <p className="mt-1 text-sm text-ink-soft">{m["lessonEdit.uploadHint"]}</p>
        </div>
        <div>
          <label htmlFor="status" className="field-label">{m["field.status"]}</label>
          <select id="status" name="status" defaultValue={lesson.status} className="field-input">
            <option value="draft">{m["status.draft"]}</option>
            <option value="published">{m["status.published"]}</option>
          </select>
        </div>
      </div>
      <div>
        <label htmlFor="materials" className="field-label">{m["lessonEdit.materials"]}</label>
        <textarea
          id="materials"
          name="materials"
          rows={3}
          dir="ltr"
          defaultValue={lesson.materials.map((x) => `${x.label} | ${x.url}`).join("\n")}
          className="field-input py-2"
        />
        <p className="mt-1 text-sm text-ink-soft">{m["lessonEdit.materialsHint"]}</p>
      </div>
      <FormMessage state={state} messages={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["lessonEdit.save"]}</button>
    </form>
  );
}

export function DeleteLesson({ lessonId, courseHref, messages: m }: { lessonId: string; courseHref: string; messages: Messages }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(deleteLessonAction, initial);
  useEffect(() => {
    if (state.status === "ok") router.push(courseHref);
  }, [state, courseHref, router]);
  return (
    <ConfirmForm
      action={action}
      hidden={{ lessonId }}
      disabled={pending}
      triggerLabel={m["lessonEdit.delete"]}
      triggerClassName="btn btn-ghost btn-small text-danger-deep"
      title={m["lessonEdit.confirmDeleteTitle"]}
      text={m["lessonEdit.confirmDeleteText"]}
      confirmLabel={m["common.confirm"]}
      cancelLabel={m["common.cancel"]}
    />
  );
}
