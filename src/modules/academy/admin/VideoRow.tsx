"use client";

import { useActionState } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { assignVideoToLessonAction, deleteVideoAction, renameVideoAction } from "../admin-actions";
import { FormMessage } from "./fields";

const initial: ActionState = { status: "idle" };

export type LessonOption = { id: string; label: string };

export function VideoRowActions({
  videoId,
  title,
  messages: m,
  lessons,
  lessonId,
  ready,
}: {
  videoId: string;
  title: string;
  messages: Messages;
  lessons: LessonOption[];
  lessonId: string | null;
  ready: boolean;
}) {
  const [assignState, assign, assigning] = useActionState(assignVideoToLessonAction, initial);
  const [renameState, rename, renaming] = useActionState(renameVideoAction, initial);
  const [deleteState, remove, removing] = useActionState(deleteVideoAction, initial);
  return (
    <div className="space-y-2">
      {ready && (
        <form action={assign} className="flex flex-wrap items-end gap-2" data-testid="assign-video">
          <input type="hidden" name="videoId" value={videoId} />
          <label className="min-w-0 flex-1">
            <span className="field-label">{m["videos.lesson"]}</span>
            <select name="lessonId" defaultValue={lessonId ?? ""} className="field-input min-h-10 py-1">
              <option value="">{m["videos.noLesson"]}</option>
              {lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={assigning} className="btn btn-primary btn-small">{m["common.save"]}</button>
        </form>
      )}
      {assignState.status === "ok" && <p role="status" className="text-sm font-semibold text-sea-deep">{m["common.saved"]}</p>}
      {assignState.status === "error" && <FormMessage state={assignState} messages={m} />}
      <form action={rename} className="flex flex-wrap gap-2">
        <input type="hidden" name="videoId" value={videoId} />
        <input name="title" defaultValue={title} maxLength={120} aria-label={m["videos.videoTitle"]} className="field-input min-h-10 flex-1 py-1" />
        <button type="submit" disabled={renaming} className="btn btn-ghost btn-small">{m["videos.rename"]}</button>
      </form>
      <ConfirmForm
        action={remove}
        hidden={{ videoId }}
        disabled={removing}
        triggerLabel={m["videos.delete"]}
        triggerClassName="btn btn-ghost btn-small text-danger-deep"
        title={m["videos.confirmDeleteTitle"]}
        text={m["videos.confirmDeleteText"]}
        confirmLabel={m["common.confirm"]}
        cancelLabel={m["common.cancel"]}
      />
      {renameState.status === "error" && <FormMessage state={renameState} messages={m} />}
      {deleteState.status === "error" && <FormMessage state={deleteState} messages={m} />}
    </div>
  );
}
