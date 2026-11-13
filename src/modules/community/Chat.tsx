"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import { pollMessagesAction, sendChatMessageAction } from "./actions";
import { MAX_LENGTH } from "./rules";
import type { ChatMessage } from "./types";

const POLL_MS = 5_000;

/** Conversación privada. Sin conexión en tiempo real: pregunta por mensajes nuevos cada 5 segundos. */
export function Chat(props: { m: Messages; locale: Locale; conversationId: string; me: string; otherAlias: string; initial: ChatMessage[]; canWrite: boolean }) {
  const { m } = props;
  const [messages, setMessages] = useState(props.initial);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const last = useRef<string | null>(props.initial.at(-1)?.createdAt ?? null);
  const time = new Intl.DateTimeFormat(props.locale, { hour: "2-digit", minute: "2-digit" });

  const merge = useCallback((incoming: ChatMessage[]) => {
    if (!incoming.length) return;
    setMessages((current) => {
      const known = new Set(current.map((x) => x.id));
      const added = incoming.filter((x) => !known.has(x.id));
      return added.length ? [...current, ...added] : current;
    });
    last.current = incoming.at(-1)?.createdAt ?? last.current;
  }, []);

  useEffect(() => {
    let active = true;
    const tick = async () => {
      if (document.hidden) return;
      const result = await pollMessagesAction(props.conversationId, last.current);
      if (active && result.ok) merge(result.messages);
    };
    void tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [props.conversationId, merge]);

  useEffect(() => {
    list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    const result = await sendChatMessageAction(props.conversationId, text);
    setSending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    merge([result.message]);
    setText("");
  }

  return (
    <div className="card flex flex-col bg-white">
      <ol ref={list} className="max-h-[55dvh] min-h-48 space-y-2 overflow-y-auto p-4" data-testid="private-chat" aria-live="polite">
        {messages.length === 0 && <li className="text-center text-ink-soft">{m["community.chatEmpty"].replace("{alias}", props.otherAlias)}</li>}
        {messages.map((msg) => {
          const mine = msg.from === props.me;
          return (
            <li key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? "bg-sea text-paper" : "bg-paper-deep"}`}>
                <p dir="auto" className="whitespace-pre-wrap break-words">{msg.text}</p>
                {msg.createdAt && <p className={`mt-1 text-xs ${mine ? "text-paper/70" : "text-ink-soft"}`}>{time.format(new Date(msg.createdAt))}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {props.canWrite ? (
        <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
          <label htmlFor="chat-text" className="sr-only">{m["community.chatLabel"]}</label>
          <textarea
            id="chat-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            maxLength={MAX_LENGTH.message}
            rows={1}
            placeholder={m["community.chatLabel"]}
            dir="auto"
            className="field-input min-h-11 flex-1 resize-none"
          />
          <button type="submit" disabled={sending || !text.trim()} className="btn btn-primary">{m["community.send"]}</button>
        </form>
      ) : (
        <p className="border-t border-line p-4 text-center text-ink-soft">{m["community.chatClosed"]}</p>
      )}
      {error && <p role="alert" className="mx-3 mb-3 rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m[error] ?? m["common.error"]}</p>}
    </div>
  );
}
