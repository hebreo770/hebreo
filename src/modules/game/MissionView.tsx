"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckIcon } from "@/components/brand";
import type { Bilingual } from "@/modules/academy/types";
import type { Locale } from "@/modules/i18n/config";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { speakSpanish } from "@/modules/speech/speak";
import { hintAction, sendMessageAction, startMissionAction, type TurnResponse } from "./actions";
import { microphoneSupported, startRecording, toWav16k } from "./audio";
import { AvatarSvg } from "./AvatarSvg";
import { BADGES } from "./progression";
import { SceneBackdrop } from "./scenes";
import type { Avatar, Tip } from "./types";

export interface ClientMission {
  id: string;
  order: number;
  day: number;
  placeId: string;
  status: "draft" | "published";
  title: Bilingual;
  intro: Bilingual;
  outro: Bilingual;
  npc: { name: string; role: Bilingual; avatar: Avatar };
  goals: Bilingual[];
  rewards: { xp: number; badge?: string; unlocks: string[] };
}

export type MissionDone = NonNullable<Extract<TurnResponse, { ok: true }>["done"]>;

export interface VoiceFeatures {
  /** El servidor puede transcribir la voz del alumno. */
  voiceInput: boolean;
  /** Voz del personaje: generada en el servidor (Piper) o la del navegador. */
  npcVoice: "piper" | "browser";
}

const MAX_RECORDING_MS = 15_000;

type ChatItem =
  | { kind: "notice"; text: string }
  | { kind: "npc"; text: string; he: string }
  | { kind: "me"; text: string }
  | { kind: "tip"; tip: Tip }
  | { kind: "hint"; hint: { he: string; es: string; example: string } };

function NpcBubble({ item, m, locale, onListen }: { item: Extract<ChatItem, { kind: "npc" }>; m: Messages; locale: Locale; onListen: (text: string) => void }) {
  const [showTranslation, setShowTranslation] = useState(false);
  return (
    <div className="max-w-[88%] self-start">
      <div className="rounded-2xl rounded-ss-sm bg-white px-4 py-3 shadow-card">
        <p className="text-lg leading-snug" lang="es" dir="ltr">{item.text}</p>
        {showTranslation && <p className="mt-1 border-t border-line pt-1 text-ink-soft" lang="he" dir="rtl">{item.he}</p>}
      </div>
      <div className="mt-1 flex gap-3 ps-2 text-sm font-semibold text-sea">
        <button type="button" onClick={() => onListen(item.text)}>{m["game.listen"]}</button>
        <button type="button" onClick={() => setShowTranslation((v) => !v)}>
          {showTranslation ? m["game.hideTranslation"] : locale === "he" ? m["game.translate"] : m["game.translateHe"]}
        </button>
      </div>
    </div>
  );
}

export function MissionView(props: {
  mission: ClientMission;
  locale: Locale;
  messages: Messages;
  avatar: Avatar;
  placeName: string;
  unlockNames: Record<string, string>;
  features: VoiceFeatures;
  onExit: () => void;
  onFinished: (done: MissionDone) => void;
}) {
  const { mission, locale, messages: m } = props;
  const [phase, setPhase] = useState<"intro" | "chat" | "done">("intro");
  const [runId, setRunId] = useState<string | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [step, setStep] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<MissionDone | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [recording, setRecording] = useState<"idle" | "recording" | "processing">("idle");
  const [heard, setHeard] = useState(false);
  const recorder = useRef<{ stop: () => Promise<Blob> } | null>(null);
  const noticeShown = useRef(false);
  const canRecord = props.features.voiceInput && microphoneSupported();

  /** Voz del personaje: la del servidor si está disponible; si no, la del navegador. */
  async function playNpc(line: string, run = runId) {
    if (props.features.npcVoice === "piper" && run) {
      try {
        const response = await fetch("/api/ai/speak", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ runId: run, text: line }),
        });
        if (response.ok) {
          const url = URL.createObjectURL(await response.blob());
          const audio = new Audio(url);
          audio.onended = () => URL.revokeObjectURL(url);
          await audio.play();
          return;
        }
      } catch {
        // Si falla, sigue con la voz del navegador.
      }
    }
    speakSpanish(line);
  }

  async function toggleRecording() {
    if (recording === "recording" && recorder.current) {
      setRecording("processing");
      try {
        const wav = await toWav16k(await recorder.current.stop());
        const response = await fetch(`/api/ai/transcribe?runId=${encodeURIComponent(runId ?? "")}`, {
          method: "POST",
          headers: { "content-type": "audio/wav" },
          body: wav,
        });
        const data = (await response.json()) as { text?: string; error?: string };
        if (!response.ok || !data.text) setError(data.error ?? "game.micNothing");
        else {
          setText(data.text);
          setHeard(true);
          inputRef.current?.focus();
        }
      } catch {
        setError("game.micError");
      } finally {
        recorder.current = null;
        setRecording("idle");
      }
      return;
    }
    setError(null);
    try {
      recorder.current = await startRecording(MAX_RECORDING_MS);
      setRecording("recording");
    } catch {
      setError("game.micDenied");
    }
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [items]);

  async function begin() {
    setBusy(true);
    const result = await startMissionAction(mission.id);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setRunId(result.runId);
    setItems([{ kind: "npc", ...result.opening }]);
    setPhase("chat");
    if (voiceOn) void playNpc(result.opening.text, result.runId);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!runId || !text.trim() || busy) return;
    const message = text.trim();
    setText("");
    setHeard(false);
    setBusy(true);
    setError(null);
    setItems((list) => [...list, { kind: "me", text: message }]);
    const result = await sendMessageAction(runId, message);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    const notice = result.aiLimited && !noticeShown.current;
    if (notice) noticeShown.current = true;
    if (voiceOn) void playNpc(result.reply.text);
    setItems((list) => [
      ...list,
      ...(notice ? [{ kind: "notice", text: m["game.aiLimit"] } as ChatItem] : []),
      ...(result.tip ? [{ kind: "tip", tip: result.tip } as ChatItem] : []),
      { kind: "npc", ...result.reply },
      ...(result.autoHint ? [{ kind: "hint", hint: result.autoHint } as ChatItem] : []),
    ]);
    setStep(result.stepIndex);
    if (result.done) {
      const finished = result.done;
      setDone(finished);
      setTimeout(() => setPhase("done"), 1400);
    }
  }

  async function askHint() {
    if (!runId) return;
    const result = await hintAction(runId);
    if (result.ok) setItems((list) => [...list, { kind: "hint", hint: result.hint }]);
  }

  const header = (
    <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-sea">{mission.title[locale]}</p>
        <p className="truncate font-display text-lg">{mission.npc.name} · {mission.npc.role[locale]}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" aria-pressed={voiceOn} onClick={() => setVoiceOn((v) => !v)} className="btn btn-ghost btn-small">
          {voiceOn ? m["game.voiceOn"] : m["game.voiceOff"]}
        </button>
        <button type="button" onClick={props.onExit} className="btn btn-ghost btn-small">{m["game.exit"]}</button>
      </div>
    </div>
  );

  const scene = (compact: boolean) => {
    const box = (
      <div className={`relative overflow-hidden ${compact ? "h-36" : "aspect-[20/13] w-full rounded-xl"}`}>
        <SceneBackdrop placeId={mission.placeId} />
        <div className="absolute inset-x-0 bottom-0 flex h-[88%] justify-center">
          <AvatarSvg avatar={mission.npc.avatar} className="h-full w-auto" title={mission.npc.name} />
        </div>
      </div>
    );
    return compact ? box : <div className="flex h-full items-center p-4">{box}</div>;
  };

  if (phase === "intro") {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-paper-deep/40">
        {header}
        <div className="grid flex-1 overflow-auto md:grid-cols-2">
          {scene(false)}
          <div className="flex flex-col justify-center gap-4 p-6">
            <span className="stamp self-start" style={{ "--tilt": "-4deg" } as React.CSSProperties}>{formatMessage(m["game.day"], { n: mission.day })}</span>
            <p className="text-lg leading-relaxed">{mission.intro[locale]}</p>
            <div>
              <p className="font-semibold">{m["game.goals"]}</p>
              <ul className="mt-1 list-inside list-disc text-ink-soft">
                {mission.goals.map((goal) => <li key={goal.es}>{goal[locale]}</li>)}
              </ul>
            </div>
            <p className="rounded-xl bg-white p-3 text-sm text-ink-soft">{m["game.howToTalk"]}</p>
            {error && <p role="alert" className="rounded-lg bg-stamp/10 p-3 text-sm font-medium text-stamp-deep">{m[error] ?? m["common.error"]}</p>}
            <button type="button" onClick={() => void begin()} disabled={busy} className="btn btn-primary self-start">{m["game.start"]}</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "done" && done) {
    return (
      <div className="flex h-full flex-col overflow-auto rounded-2xl border border-line bg-white p-6 text-center">
        <span className="stamp animate-stamp-in mx-auto text-2xl">{m["game.missionDone"]}</span>
        <p className="mt-5 text-lg">{mission.outro[locale]}</p>
        <div className="mx-auto mt-5 grid w-full max-w-md gap-3 text-start">
          <p className="rounded-xl bg-paper p-3 font-semibold" data-testid="mission-xp">
            {done.firstTime ? formatMessage(m["game.xpGained"], { xp: done.xpGained }) : m["game.practiceDone"]}
          </p>
          <p className="rounded-xl bg-paper p-3">{formatMessage(m["game.score"], { score: done.score })}</p>
          {done.badges.map((badge) => BADGES[badge] && (
            <p key={badge} className="flex items-center gap-2 rounded-xl bg-sun/25 p-3 font-semibold">
              <span aria-hidden="true">★</span> {formatMessage(m["game.newBadge"], { badge: BADGES[badge].title[locale] })}
            </p>
          ))}
          {done.unlocks.map((place) => (
            <p key={place} className="rounded-xl bg-sea/10 p-3 font-semibold text-sea-deep">
              {formatMessage(m["game.unlocked"], { place: props.unlockNames[place] ?? place })}
            </p>
          ))}
        </div>
        <button type="button" onClick={() => props.onFinished(done)} className="btn btn-primary mx-auto mt-6">{m["game.backToCity"]}</button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-paper-deep/40">
      {header}
      <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="hidden border-e border-line md:block">{scene(false)}</div>
        <div className="flex min-h-0 flex-col">
          <div className="md:hidden">{scene(true)}</div>
          <ol className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line bg-white/70 px-4 py-2 text-sm" aria-label={m["game.goals"]}>
            {mission.goals.map((goal, i) => (
              <li key={goal.es} className={`flex items-center gap-1 ${i < step ? "text-sea-deep" : i === step ? "font-semibold" : "text-ink-soft"}`}>
                {i < step ? <CheckIcon className="size-4" /> : <span aria-hidden="true">{i + 1}.</span>} {goal[locale]}
              </li>
            ))}
          </ol>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" data-testid="chat" aria-live="polite">
            {items.map((item, i) => {
              if (item.kind === "npc") return <NpcBubble key={i} item={item} m={m} locale={locale} onListen={(line) => void playNpc(line)} />;
              if (item.kind === "notice") return <p key={i} className="self-center rounded-xl bg-ink/80 px-3 py-2 text-sm text-paper">{item.text}</p>;
              if (item.kind === "me") {
                return (
                  <p key={i} className="max-w-[85%] self-end rounded-2xl rounded-se-sm bg-sea px-4 py-3 text-lg text-white" lang="es" dir="ltr">
                    {item.text}
                  </p>
                );
              }
              if (item.kind === "tip") {
                return (
                  <p key={i} className="self-center rounded-xl border-2 border-dashed border-sun bg-sun/15 px-3 py-2 text-sm" data-testid="tip">
                    <strong>{m["game.tip"]}</strong> {item.tip[locale]}
                  </p>
                );
              }
              return (
                <div key={i} className="self-center rounded-xl bg-white px-3 py-2 text-sm shadow-card" data-testid="hint">
                  <p>{locale === "he" ? item.hint.he : item.hint.es}</p>
                  <p className="font-semibold" lang="es" dir="ltr">{m["game.example"]} {item.hint.example}</p>
                </div>
              );
            })}
            {busy && <p className="self-start text-ink-soft" aria-hidden="true">…</p>}
            <div ref={endRef} />
          </div>
          {error && <p role="alert" className="mx-4 rounded-lg bg-stamp/10 p-2 text-sm font-medium text-stamp-deep">{m[error] ?? m["common.error"]}</p>}
          {heard && <p className="border-t border-line bg-sun/15 px-4 py-1.5 text-sm font-semibold" data-testid="heard">{m["game.heard"]}</p>}
          <form onSubmit={send} className="flex gap-2 border-t border-line bg-white p-3">
            <button type="button" onClick={() => void askHint()} disabled={busy || !!done} className="btn btn-ghost btn-small shrink-0">{m["game.help"]}</button>
            {canRecord && (
              <button
                type="button"
                onClick={() => void toggleRecording()}
                disabled={busy || !!done || recording === "processing"}
                aria-pressed={recording === "recording"}
                aria-label={recording === "recording" ? m["game.micStop"] : m["game.mic"]}
                title={recording === "recording" ? m["game.micStop"] : m["game.mic"]}
                className={`btn btn-small shrink-0 ${recording === "recording" ? "btn-primary animate-pulse" : "btn-ghost"}`}
              >
                <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
                  <path d="M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-2.1A7 7 0 0019 12z" fill="currentColor" />
                </svg>
                <span className="hidden sm:inline">
                  {recording === "recording" ? m["game.micStop"] : recording === "processing" ? m["game.micProcessing"] : m["game.mic"]}
                </span>
              </button>
            )}
            <input
              ref={inputRef}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setHeard(false);
              }}
              maxLength={300}
              disabled={!!done}
              lang="es"
              dir="ltr"
              autoComplete="off"
              aria-label={m["game.writeHere"]}
              placeholder={m["game.writeHere"]}
              className="field-input min-h-11 flex-1"
            />
            <button type="submit" disabled={busy || !text.trim() || !!done} className="btn btn-primary btn-small shrink-0">{m["game.send"]}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
