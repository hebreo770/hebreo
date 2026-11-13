"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas fijas de los personajes */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckIcon } from "@/components/brand";
import type { Bilingual } from "@/modules/academy/types";
import type { Locale } from "@/modules/i18n/config";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { speakSpanish } from "@/modules/speech/speak";
import { hintAction, sendMessageAction, startMissionAction, type TurnResponse } from "./actions";
import { microphoneSupported, startRecording, toWav16k } from "./audio";
import dynamic from "next/dynamic";
import { PLACE_BUILDING, characterPreview, npcCharacter, playerCharacter, type CharacterId } from "./three/assets";
import { BADGES } from "./progression";
import { placeById } from "./places";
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
  npc: { name: string; role: Bilingual; avatar: Avatar; model?: string };
  goals: Bilingual[];
  rewards: { xp: number; badge?: string; unlocks: string[] };
  /** Misión armada con una lección: se habilita al aprobarla. */
  lessonId?: string;
  lessonDone?: boolean;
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

const CharacterStage = dynamic(() => import("./three/CharacterStage"), { ssr: false });

function NpcFace({ id, className }: { id: CharacterId; className: string }) {
  return <img src={characterPreview(id)} alt="" width={64} height={64} className={`rounded-full bg-sun/20 ${className}`} />;
}

function NpcBubble({ item, m, locale, npc, onListen }: { item: Extract<ChatItem, { kind: "npc" }>; m: Messages; locale: Locale; npc: CharacterId; onListen: (text: string) => void }) {
  const [showTranslation, setShowTranslation] = useState(false);
  return (
    <div className="pop-in flex max-w-[92%] items-end gap-2 self-start">
      <NpcFace id={npc} className="size-9 shrink-0" />
      <div className="min-w-0">
        <div className="rounded-3xl rounded-es-md bg-white px-4 py-3 shadow-card">
          <p className="text-lg leading-snug" lang="es" dir="ltr">{item.text}</p>
          {showTranslation && <p className="mt-1 border-t border-line pt-1 text-ink-soft" lang="he" dir="rtl">{item.he}</p>}
        </div>
        <div className="mt-1 flex gap-2 ps-1 text-sm font-semibold">
          <button type="button" onClick={() => onListen(item.text)} className="rounded-full bg-sea/10 px-3 py-1 text-sea-deep">🔊 {m["game.listen"]}</button>
          <button type="button" onClick={() => setShowTranslation((v) => !v)} className="rounded-full bg-sea/10 px-3 py-1 text-sea-deep">
            {showTranslation ? m["game.hideTranslation"] : locale === "he" ? m["game.translate"] : m["game.translateHe"]}
          </button>
        </div>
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
  /** Cambia cada vez que el personaje habla: dispara su pequeña animación. */
  const [talk, setTalk] = useState(0);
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
    setTalk((n) => n + 1);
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
    setTalk((n) => n + 1);
    if (result.done) {
      const finished = result.done;
      setDone(finished);
      navigator.vibrate?.([30, 60, 30]);
      setTimeout(() => setPhase("done"), 1400);
    }
  }

  async function askHint() {
    if (!runId) return;
    const result = await hintAction(runId);
    if (result.ok) setItems((list) => [...list, { kind: "hint", hint: result.hint }]);
  }

  const goalsDone = Math.min(step, mission.goals.length);
  const npcId = npcCharacter(mission.placeId, mission.npc.name, mission.npc.model);
  const playerId = playerCharacter(props.avatar);
  const kind = placeById(mission.placeId)?.kind;
  const buildingUrl = kind && kind !== "park" ? PLACE_BUILDING[kind].url : undefined;

  const header = (
    <div className="flex items-center gap-2 border-b border-line bg-paper px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-3">
      <button
        type="button"
        onClick={props.onExit}
        aria-label={m["game.exit"]}
        title={m["game.exit"]}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white shadow-card active:scale-95"
      >
        <svg viewBox="0 0 24 24" className="size-6 rtl:-scale-x-100" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-sea">{mission.title[locale]}</p>
        <p className="truncate font-display text-lg leading-tight">{mission.npc.name} · {mission.npc.role[locale]}</p>
      </div>
      <button
        type="button"
        aria-pressed={voiceOn}
        onClick={() => setVoiceOn((v) => !v)}
        aria-label={voiceOn ? m["game.voiceOn"] : m["game.voiceOff"]}
        title={voiceOn ? m["game.voiceOn"] : m["game.voiceOff"]}
        className={`flex size-11 shrink-0 items-center justify-center rounded-full shadow-card active:scale-95 ${voiceOn ? "bg-sea text-white" : "bg-white text-ink-soft"}`}
      >
        <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
          {voiceOn ? (
            <path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
      </button>
    </div>
  );

  /** El personaje en su lugar. Se mueve un poco cada vez que habla. */
  const scene = (className: string) => (
    <div className={`relative overflow-hidden bg-gradient-to-b from-[#bfe6f7] to-[#eef6e6] ${className}`}>
      <CharacterStage id={npcId} cue={talk} building={buildingUrl} className="absolute inset-0" />
      <span className="absolute bottom-3 start-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold shadow-card">{props.placeName}</span>
    </div>
  );

  if (phase === "intro") {
    return (
      <div className="flex h-full flex-col bg-paper">
        {header}
        <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-2 md:items-center">
          {scene("h-56 sm:h-72 md:m-6 md:aspect-[20/13] md:h-auto md:rounded-2xl md:shadow-card")}
          <div className="space-y-4 p-5 md:flex md:flex-col md:justify-center md:p-8">
            <span className="stamp self-start" style={{ "--tilt": "-4deg" } as React.CSSProperties}>{formatMessage(m["game.day"], { n: mission.day })}</span>
            <p className="text-lg leading-relaxed">{mission.intro[locale]}</p>
            <div className="rounded-2xl bg-white p-4 shadow-card">
              <p className="font-semibold">{m["game.goals"]}</p>
              <ol className="mt-2 space-y-2">
                {mission.goals.map((goal, i) => (
                  <li key={goal.es} className="flex items-center gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sea/15 text-sm font-bold text-sea-deep">{i + 1}</span>
                    {goal[locale]}
                  </li>
                ))}
              </ol>
            </div>
            <p className="flex gap-2 rounded-2xl bg-sun/15 p-3 text-sm"><span aria-hidden="true">💡</span>{m["game.howToTalk"]}</p>
            {error && <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[error] ?? m["common.error"]}</p>}
          </div>
        </div>
        <div className="border-t border-line bg-paper p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => void begin()} disabled={busy} className="btn btn-primary min-h-14 w-full text-lg md:mx-auto md:flex md:w-auto md:min-w-64">
            {m["game.start"]}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "done" && done) {
    return (
      <div className="relative flex h-full flex-col overflow-hidden bg-white">
        {/* Papelitos de festejo */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => (
            <span
              key={i}
              className="confetti absolute top-0 block h-3 w-2 rounded-sm"
              style={{
                left: `${(i * 37) % 100}%`,
                background: ["#c33a22", "#f5b62e", "#0f7a74", "#3a86d6", "#7b4bb7"][i % 5],
                animationDuration: `${2.2 + (i % 5) * 0.35}s`,
                animationDelay: `${(i % 7) * 0.12}s`,
              }}
            />
          ))}
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto p-6 text-center">
          <div className="pop-in mx-auto mt-2 flex size-24 items-center justify-center rounded-full bg-sun/30">
            <CharacterStage id={playerId} cue={1} className="size-24" />
          </div>
          <span className="stamp animate-stamp-in mx-auto mt-4 text-2xl">{m["game.missionDone"]}</span>
          <p className="mx-auto mt-5 max-w-md text-lg">{mission.outro[locale]}</p>
          <div className="mx-auto mt-5 grid w-full max-w-md gap-3 text-start">
            <p className="pop-in flex items-center gap-3 rounded-2xl bg-sun/25 p-4 text-lg font-bold" data-testid="mission-xp">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sun text-white" aria-hidden="true">+</span>
              {done.firstTime ? formatMessage(m["game.xpGained"], { xp: done.xpGained }) : m["game.practiceDone"]}
            </p>
            <div className="rounded-2xl bg-paper p-4">
              <p className="flex justify-between font-semibold"><span>{formatMessage(m["game.score"], { score: done.score })}</span></p>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-paper-deep">
                <div className="h-full rounded-full bg-sea transition-[width] duration-1000" style={{ width: `${done.score}%` }} />
              </div>
            </div>
            {done.badges.map((badge) => BADGES[badge] && (
              <p key={badge} className="pop-in flex items-center gap-3 rounded-2xl bg-sun/15 p-4 font-semibold">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sun text-lg" aria-hidden="true">★</span>
                {formatMessage(m["game.newBadge"], { badge: BADGES[badge].title[locale] })}
              </p>
            ))}
            {done.unlocks.map((place) => (
              <p key={place} className="pop-in flex items-center gap-3 rounded-2xl bg-sea/10 p-4 font-semibold text-sea-deep">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sea text-white" aria-hidden="true">🔓</span>
                {formatMessage(m["game.unlocked"], { place: props.unlockNames[place] ?? place })}
              </p>
            ))}
          </div>
        </div>
        <div className="relative border-t border-line bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => props.onFinished(done)} className="btn btn-primary min-h-14 w-full text-lg md:mx-auto md:flex md:w-auto md:min-w-64">
            {m["game.backToCity"]}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-paper">
      {header}
      <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="hidden items-center border-e border-line md:flex">{scene("m-4 aspect-[20/13] w-full rounded-2xl shadow-card")}</div>
        <div className="flex min-h-0 flex-col">
          <div className="md:hidden">{scene("h-36")}</div>

          {/* Objetivos: barra de progreso y el paso actual */}
          <div className="border-b border-line bg-white px-4 py-2">
            <div className="flex gap-1.5" aria-hidden="true">
              {mission.goals.map((goal, i) => (
                <span key={goal.es} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i < goalsDone ? "bg-sea" : i === goalsDone ? "bg-sun" : "bg-paper-deep"}`} />
              ))}
            </div>
            <ol className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm" aria-label={m["game.goals"]}>
              {mission.goals.map((goal, i) => (
                <li key={goal.es} className={`flex items-center gap-1 ${i < goalsDone ? "text-sea-deep" : i === goalsDone ? "font-semibold" : "hidden text-ink-soft sm:flex"}`}>
                  {i < goalsDone ? <CheckIcon className="size-4" /> : <span aria-hidden="true">{i + 1}.</span>} {goal[locale]}
                </li>
              ))}
            </ol>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4" data-testid="chat" aria-live="polite">
            {items.map((item, i) => {
              if (item.kind === "npc") return <NpcBubble key={i} item={item} m={m} locale={locale} npc={npcId} onListen={(line) => void playNpc(line)} />;
              if (item.kind === "notice") return <p key={i} className="self-center rounded-xl bg-ink/80 px-3 py-2 text-sm text-paper">{item.text}</p>;
              if (item.kind === "me") {
                return (
                  <p key={i} className="pop-in max-w-[85%] self-end rounded-3xl rounded-ee-md bg-sea px-4 py-3 text-lg text-white shadow-card" lang="es" dir="ltr">
                    {item.text}
                  </p>
                );
              }
              if (item.kind === "tip") {
                return (
                  <p key={i} className="pop-in flex gap-2 self-center rounded-2xl border-2 border-dashed border-sun bg-sun/15 px-3 py-2 text-sm" data-testid="tip">
                    <span aria-hidden="true">✏️</span>
                    <span><strong>{m["game.tip"]}</strong> {item.tip[locale]}</span>
                  </p>
                );
              }
              return (
                <div key={i} className="pop-in self-center rounded-2xl bg-white px-4 py-3 text-sm shadow-card" data-testid="hint">
                  <p>{locale === "he" ? item.hint.he : item.hint.es}</p>
                  <p className="mt-1 font-semibold" lang="es" dir="ltr">{m["game.example"]} {item.hint.example}</p>
                </div>
              );
            })}
            {busy && (
              <div className="flex items-center gap-2 self-start" aria-hidden="true">
                <NpcFace id={npcId} className="size-8" />
                <span className="flex gap-1 rounded-full bg-white px-3 py-2.5 shadow-card">
                  {[0, 1, 2].map((d) => <span key={d} className="typing-dot block size-2 rounded-full bg-ink-soft" style={{ animationDelay: `${d * 0.15}s` }} />)}
                </span>
              </div>
            )}
            <div ref={endRef} />
          </div>
          {error && <p role="alert" className="mx-4 mb-2 rounded-lg bg-danger/10 p-2 text-sm font-medium text-danger-deep">{m[error] ?? m["common.error"]}</p>}
          {heard && <p className="border-t border-line bg-sun/15 px-4 py-1.5 text-sm font-semibold" data-testid="heard">{m["game.heard"]}</p>}

          <form onSubmit={send} className="border-t border-line bg-white p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void askHint()}
                disabled={busy || !!done}
                aria-label={m["game.help"]}
                className="flex min-h-12 shrink-0 items-center gap-1 rounded-full bg-sun/25 px-3 text-sm font-bold disabled:opacity-50"
              >
                <span aria-hidden="true">💡</span>
                <span className="hidden sm:inline">{m["game.help"]}</span>
              </button>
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
                enterKeyHint="send"
                aria-label={m["game.writeHere"]}
                placeholder={m["game.writeHere"]}
                className="min-h-12 min-w-0 flex-1 rounded-full border-2 border-line bg-paper px-4 text-base outline-none transition focus:border-sea"
              />
              {canRecord && !text.trim() ? (
                <button
                  type="button"
                  onClick={() => void toggleRecording()}
                  disabled={busy || !!done || recording === "processing"}
                  aria-pressed={recording === "recording"}
                  aria-label={recording === "recording" ? m["game.micStop"] : m["game.mic"]}
                  title={recording === "recording" ? m["game.micStop"] : m["game.mic"]}
                  className={`flex size-12 shrink-0 items-center justify-center rounded-full text-white shadow-card disabled:opacity-50 ${recording === "recording" ? "animate-pulse bg-stamp" : "bg-sea"}`}
                >
                  <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
                    <path d="M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.9V21h2v-2.1A7 7 0 0019 12z" fill="currentColor" />
                  </svg>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={busy || !text.trim() || !!done}
                  aria-label={m["game.send"]}
                  className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-full bg-stamp px-4 font-bold text-white shadow-card disabled:opacity-50"
                >
                  <span className="hidden sm:inline">{m["game.send"]}</span>
                  <svg viewBox="0 0 24 24" className="size-5 rtl:-scale-x-100" aria-hidden="true"><path d="M4 12h14M12 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              )}
            </div>
            {recording !== "idle" && (
              <p className="mt-1 text-center text-sm font-semibold text-stamp">{recording === "recording" ? m["game.micStop"] : m["game.micProcessing"]}</p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
