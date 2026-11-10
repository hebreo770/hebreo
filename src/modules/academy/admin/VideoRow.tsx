"use client";

import { useActionState } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { deleteVideoAction, renameVideoAction } from "../admin-actions";
import { FormMessage } from "./fields";

const initial: ActionState = { status: "idle" };

export function VideoRowActions({ videoId, title, messages: m }: { videoId: string; title: string; messages: Messages }) {
  const [renameState, rename, renaming] = useActionState(renameVideoAction, initial);
  const [deleteState, remove, removing] = useActionState(deleteVideoAction, initial);
  return (
    <div className="space-y-2">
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
        triggerClassName="btn btn-ghost btn-small text-stamp-deep"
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
