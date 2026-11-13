"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BADGES } from "@/modules/game/progression";
import type { Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import {
  addCommentAction,
  createChallengeAction,
  createPostAction,
  joinCommunityAction,
  reportAction,
  sendRequestAction,
  toggleReactionAction,
  updateCommunityProfileAction,
  type CommunityState,
} from "./actions";
import { MAX_LENGTH, REPORT_REASONS } from "./rules";
import type { ReportType } from "./types";

const initial: CommunityState = { status: "idle", n: 0 };

function Feedback({ state, m, okKey }: { state: CommunityState; m: Messages; okKey?: string }) {
  if (state.status === "error" && state.error) {
    return <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[state.error] ?? m["common.error"]}</p>;
  }
  if (state.status === "ok" && okKey) {
    return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{m[okKey]}</p>;
  }
  return null;
}

/** Contador de caracteres para que nadie se pase del límite sin darse cuenta. */
function TextArea(props: { name: string; id: string; label: string; max: number; draft?: string; rows?: number; required?: boolean; placeholder?: string }) {
  const [length, setLength] = useState(props.draft?.length ?? 0);
  return (
    <div>
      <label htmlFor={props.id} className="field-label">{props.label}</label>
      <textarea
        id={props.id}
        name={props.name}
        defaultValue={props.draft}
        rows={props.rows ?? 3}
        maxLength={props.max}
        required={props.required}
        placeholder={props.placeholder}
        onChange={(e) => setLength(e.target.value.length)}
        // Se escribe en español aunque la pantalla esté en hebreo: la dirección sigue al texto.
        dir="auto"
        className="field-input min-h-24 resize-y"
      />
      <p className="mt-1 text-end text-xs text-ink-soft" aria-live="polite">{length}/{props.max}</p>
    </div>
  );
}

function Check({ name, label, defaultChecked, required }: { name: string; label: string; defaultChecked?: boolean; required?: boolean }) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} required={required} className="mt-1 size-5 shrink-0 accent-sea" />
      <span>{label}</span>
    </label>
  );
}

// ---------- Sumarse y perfil ----------

export function JoinForm({ m, defaultAlias }: { m: Messages; defaultAlias: string }) {
  const [state, action, pending] = useActionState(joinCommunityAction, initial);
  return (
    <form action={action} className="card space-y-4 bg-white p-5">
      <div>
        <label htmlFor="alias" className="field-label">{m["community.alias"]}</label>
        <input id="alias" name="alias" defaultValue={defaultAlias} required minLength={2} maxLength={30} className="field-input" />
        <p className="mt-1 text-sm text-ink-soft">{m["community.aliasHelp"]}</p>
      </div>
      <TextArea id="bio" name="bio" label={m["community.bio"]} max={MAX_LENGTH.bio} rows={2} placeholder={m["community.bioPlaceholder"]} />
      <fieldset className="space-y-1">
        <legend className="field-label">{m["community.privacy"]}</legend>
        <Check name="visible" label={m["community.visible"]} defaultChecked />
        <Check name="acceptsRequests" label={m["community.acceptsRequests"]} defaultChecked />
      </fieldset>
      <fieldset className="space-y-1 border-t border-line pt-4">
        <Check name="adult" label={m["community.adult"]} required />
        <Check name="rules" label={m["community.acceptRules"]} required />
      </fieldset>
      <Feedback state={state} m={m} />
      <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">{m["community.join"]}</button>
    </form>
  );
}

export function SettingsForm({ m, alias, bio, visible, acceptsRequests }: { m: Messages; alias: string; bio: string; visible: boolean; acceptsRequests: boolean }) {
  const [state, action, pending] = useActionState(updateCommunityProfileAction, initial);
  return (
    <form action={action} className="card space-y-4 bg-white p-5">
      <div>
        <label htmlFor="alias" className="field-label">{m["community.alias"]}</label>
        <input id="alias" name="alias" defaultValue={alias} required minLength={2} maxLength={30} className="field-input" />
      </div>
      <TextArea id="bio" name="bio" label={m["community.bio"]} max={MAX_LENGTH.bio} rows={2} draft={bio} />
      <fieldset className="space-y-1">
        <legend className="field-label">{m["community.privacy"]}</legend>
        <Check name="visible" label={m["community.visible"]} defaultChecked={visible} />
        <Check name="acceptsRequests" label={m["community.acceptsRequests"]} defaultChecked={acceptsRequests} />
      </fieldset>
      <Feedback state={state} m={m} okKey="common.saved" />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["common.save"]}</button>
    </form>
  );
}

// ---------- Publicar ----------

/** Publicación libre o un logro del juego para compartir. */
export function PostComposer({ m, locale, badges }: { m: Messages; locale: Locale; badges: string[] }) {
  const [state, action, pending] = useActionState(createPostAction, initial);
  const [kind, setKind] = useState<"post" | "achievement">("post");
  const shareable = badges.filter((b) => BADGES[b]);
  return (
    <form action={action} className="card space-y-3 bg-white p-4" data-testid="composer">
      <input type="hidden" name="kind" value={kind} />
      {shareable.length > 0 && (
        <div className="flex gap-2" role="group" aria-label={m["community.composerKind"]}>
          {(["post", "achievement"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`btn btn-small ${kind === k ? "btn-primary" : "btn-ghost"}`}
            >
              {m[k === "post" ? "community.kindPost" : "community.kindAchievement"]}
            </button>
          ))}
        </div>
      )}
      {kind === "achievement" && (
        <div>
          <label htmlFor="badge" className="field-label">{m["community.chooseBadge"]}</label>
          <select id="badge" name="badge" className="field-input">
            {shareable.map((b) => (
              <option key={b} value={b}>★ {BADGES[b].title[locale]}</option>
            ))}
          </select>
        </div>
      )}
      <TextArea
        key={state.n}
        id="post-text"
        name="text"
        label={m[kind === "post" ? "community.composerLabel" : "community.composerAchievementLabel"]}
        placeholder={m["community.composerPlaceholder"]}
        max={MAX_LENGTH.post}
        draft={state.status === "error" ? state.draft : ""}
        required={kind === "post"}
      />
      <Feedback state={state} m={m} okKey="community.published" />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["community.publish"]}</button>
    </form>
  );
}

export function ChallengeAnswerForm({ m, challengeId }: { m: Messages; challengeId: string }) {
  const [state, action, pending] = useActionState(createPostAction, initial);
  if (state.status === "ok") return <p role="status" className="rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{m["community.answerSent"]}</p>;
  return (
    <form action={action} className="space-y-3" data-testid="challenge-answer">
      <input type="hidden" name="kind" value="challenge" />
      <input type="hidden" name="challengeId" value={challengeId} />
      <TextArea key={state.n} id={`answer-${challengeId}`} name="text" label={m["community.yourAnswer"]} max={MAX_LENGTH.post} draft={state.draft} required />
      <Feedback state={state} m={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["community.sendAnswer"]}</button>
    </form>
  );
}

export function CommentForm({ m, postId }: { m: Messages; postId: string }) {
  const [state, action, pending] = useActionState(addCommentAction, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="postId" value={postId} />
      <TextArea
        key={state.n}
        id="comment-text"
        name="text"
        label={m["community.commentLabel"]}
        max={MAX_LENGTH.comment}
        rows={2}
        draft={state.status === "error" ? state.draft : ""}
        required
      />
      <Feedback state={state} m={m} />
      <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["community.comment"]}</button>
    </form>
  );
}

// ---------- Reacciones ----------

export function ReactionButton({ m, postId, count, reacted, disabled }: { m: Messages; postId: string; count: number; reacted: boolean; disabled?: boolean }) {
  const [value, setValue] = useState({ count, reacted });
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={disabled || pending}
      aria-pressed={value.reacted}
      title={m["community.applaud"]}
      onClick={async () => {
        setPending(true);
        const result = await toggleReactionAction(postId);
        if (result.ok) setValue({ count: result.count, reacted: result.reacted });
        setPending(false);
      }}
      className={`btn btn-small ${value.reacted ? "bg-sun text-ink" : "btn-ghost"}`}
    >
      <span aria-hidden="true">👏</span> {m["community.applaud"]} · {value.count}
    </button>
  );
}

// ---------- Reportar ----------

export function ReportButton(props: { m: Messages; type: ReportType; targetId: string; postId?: string; label?: string }) {
  const { m } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(reportAction, initial);
  useEffect(() => {
    if (state.status === "ok") dialog.current?.close();
  }, [state]);
  return (
    <>
      <button type="button" onClick={() => dialog.current?.showModal()} className="btn btn-ghost btn-small text-ink-soft">
        {props.label ?? m["community.report"]}
      </button>
      {state.status === "ok" && <span role="status" className="text-sm font-medium text-sea-deep">{m["community.reported"]}</span>}
      <dialog ref={dialog} className="m-auto w-[min(92vw,28rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
        <form action={action} className="space-y-3">
          <h2 className="font-display text-2xl">{m["community.reportTitle"]}</h2>
          <p className="text-ink-soft">{m["community.reportText"]}</p>
          <input type="hidden" name="type" value={props.type} />
          <input type="hidden" name="targetId" value={props.targetId} />
          {props.postId && <input type="hidden" name="postId" value={props.postId} />}
          <fieldset className="space-y-1">
            <legend className="field-label">{m["community.reportReason"]}</legend>
            {REPORT_REASONS.map((reason) => (
              <label key={reason} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="reason" value={reason} required className="size-5 accent-stamp" />
                {m[`community.reason_${reason}`]}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor={`note-${props.targetId}`} className="field-label">{m["community.reportNote"]}</label>
            <input id={`note-${props.targetId}`} name="note" maxLength={300} className="field-input" />
          </div>
          <Feedback state={state} m={m} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => dialog.current?.close()}>{m["common.cancel"]}</button>
            <button type="submit" disabled={pending} className="btn btn-primary btn-small">{m["community.sendReport"]}</button>
          </div>
        </form>
      </dialog>
    </>
  );
}

// ---------- Invitar a practicar ----------

export function RequestForm({ m, to, alias }: { m: Messages; to: string; alias: string }) {
  const [state, action, pending] = useActionState(sendRequestAction, initial);
  if (state.status === "ok") return <p role="status" className="rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{m["community.requestSent"]}</p>;
  return (
    <form action={action} className="space-y-3" data-testid="request-form">
      <input type="hidden" name="to" value={to} />
      <TextArea
        key={state.n}
        id={`request-${to}`}
        name="message"
        label={m["community.requestMessage"].replace("{alias}", alias)}
        placeholder={m["community.requestPlaceholder"]}
        max={MAX_LENGTH.request}
        rows={2}
        draft={state.draft}
      />
      <Feedback state={state} m={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["community.invite"]}</button>
    </form>
  );
}

// ---------- Desafíos (profesor y administrador) ----------

export function ChallengeForm({ m }: { m: Messages }) {
  const [state, action, pending] = useActionState(createChallengeAction, initial);
  return (
    <form key={state.status === "ok" ? state.n : "form"} action={action} className="card space-y-3 bg-white p-5" data-testid="challenge-form">
      <h2 className="font-display text-2xl">{m["community.newChallenge"]}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="titleEs" className="field-label">{m["community.challengeTitleEs"]}</label>
          <input id="titleEs" name="titleEs" required minLength={3} maxLength={80} className="field-input" dir="ltr" />
        </div>
        <div>
          <label htmlFor="titleHe" className="field-label">{m["community.challengeTitleHe"]}</label>
          <input id="titleHe" name="titleHe" required minLength={2} maxLength={80} className="field-input" dir="rtl" />
        </div>
        <div>
          <label htmlFor="promptEs" className="field-label">{m["community.challengePromptEs"]}</label>
          <textarea id="promptEs" name="promptEs" required minLength={10} maxLength={400} rows={3} className="field-input" dir="ltr" />
        </div>
        <div>
          <label htmlFor="promptHe" className="field-label">{m["community.challengePromptHe"]}</label>
          <textarea id="promptHe" name="promptHe" required minLength={5} maxLength={400} rows={3} className="field-input" dir="rtl" />
        </div>
      </div>
      <div>
        <label htmlFor="example" className="field-label">{m["community.challengeExample"]}</label>
        <input id="example" name="example" maxLength={200} className="field-input" dir="ltr" />
      </div>
      <Feedback state={state} m={m} okKey="community.challengeCreated" />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["community.createChallenge"]}</button>
    </form>
  );
}
