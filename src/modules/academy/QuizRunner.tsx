"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckIcon } from "@/components/brand";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { speakSpanish as speak } from "@/modules/speech/speak";
import type { Answer } from "./grading";
import type { PublicQuestion } from "./public-quiz";
import {
  answerQuestion,
  finishQuiz,
  startQuiz,
  type QuestionFeedback,
  type QuizSession,
  type QuizSummary,
} from "./student-actions";

type Session = Extract<QuizSession, { ok: true }>;

function formatTime(sec: number) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Arma la respuesta de cada tipo de pregunta. Devuelve null mientras esté incompleta. */
function QuestionInput({
  question,
  m,
  disabled,
  onChange,
}: {
  question: PublicQuestion;
  m: Messages;
  disabled: boolean;
  onChange: (answer: Answer | null) => void;
}) {
  const [option, setOption] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<number[]>([]);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [noVoice, setNoVoice] = useState(false);

  switch (question.type) {
    case "choice":
    case "translate":
    case "listen":
      return (
        <div className="space-y-3">
          {question.type === "listen" && question.speak && (
            <div>
              <button
                type="button"
                onClick={() => setNoVoice(!speak(question.speak!))}
                className="btn btn-ghost"
              >
                <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.500 4.500 0 00-2.500-4v8a4.500 4.500 0 002.500-4z" fill="currentColor" /></svg>
                {m["quiz.listen"]}
              </button>
              {noVoice && <p className="mt-1 text-sm text-ink-soft">{m["quiz.listenUnavailable"]}</p>}
            </div>
          )}
          <div className="grid gap-2" role="radiogroup">
            {question.options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={option === o.id}
                disabled={disabled}
                onClick={() => {
                  setOption(o.id);
                  onChange({ kind: "option", optionId: o.id });
                }}
                dir="auto"
                className={`min-h-14 rounded-xl border-2 px-4 text-start text-lg font-medium transition ${
                  option === o.id ? "border-sea bg-sea/10" : "border-line bg-white hover:border-ink/30"
                }`}
              >
                {o.text}
              </button>
            ))}
          </div>
        </div>
      );

    case "fill": {
      const [before, after] = question.sentence.split("___");
      return (
        <p className="flex flex-wrap items-center gap-2 text-xl" lang="es" dir="ltr">
          <span>{before}</span>
          <input
            aria-label={m["quiz.typeHere"]}
            value={text}
            disabled={disabled}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              onChange(event.target.value.trim() ? { kind: "text", text: event.target.value } : null);
            }}
            className="field-input w-40 text-center text-xl"
          />
          <span>{after}</span>
        </p>
      );
    }

    case "order": {
      const update = (next: number[]) => {
        setChosen(next);
        onChange(next.length === question.tokens.length ? { kind: "order", tokens: next.map((i) => question.tokens[i]) } : null);
      };
      return (
        <div className="space-y-4" lang="es" dir="ltr">
          <p className="text-sm text-ink-soft" dir="auto">{m["quiz.tapWords"]}</p>
          <div className="flex min-h-14 flex-wrap gap-2 rounded-xl border-2 border-dashed border-line bg-white p-2" data-testid="order-answer">
            {chosen.map((i, position) => (
              <button key={`${i}-${position}`} type="button" disabled={disabled} onClick={() => update(chosen.filter((_, p) => p !== position))} className="rounded-lg bg-sea px-3 py-2 text-lg font-medium text-white">
                {question.tokens[i]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2" data-testid="order-bank">
            {question.tokens.map((token, i) =>
              chosen.includes(i) ? null : (
                <button key={i} type="button" disabled={disabled} onClick={() => update([...chosen, i])} className="rounded-lg border-2 border-line bg-white px-3 py-2 text-lg font-medium hover:border-sea">
                  {token}
                </button>
              ),
            )}
          </div>
          {chosen.length > 0 && !disabled && (
            <button type="button" onClick={() => update([])} className="text-sm font-semibold text-ink-soft underline" dir="auto">{m["quiz.clear"]}</button>
          )}
        </div>
      );
    }

    case "match":
      return (
        <div className="space-y-2">
          <p className="text-sm text-ink-soft">{m["quiz.matchHint"]}</p>
          {question.left.map((item) => (
            <label key={item.id} className="grid grid-cols-[1fr_1fr] items-center gap-3 rounded-xl border-2 border-line bg-white p-2 ps-4">
              <span className="text-lg font-medium" lang="es" dir="ltr">{item.text}</span>
              <select
                value={pairs[item.id] ?? ""}
                disabled={disabled}
                onChange={(event) => {
                  const next = { ...pairs, [item.id]: event.target.value };
                  setPairs(next);
                  const complete = question.left.every((l) => next[l.id]);
                  onChange(complete ? { kind: "match", pairs: next } : null);
                }}
                className="field-input min-h-11"
              >
                <option value="">{m["quiz.choose"]}</option>
                {question.right.map((r) => (
                  <option key={r.id} value={r.id}>{r.text}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      );
  }
}

function Feedback({ result, m }: { result: QuestionFeedback; m: Messages }) {
  return (
    <div role="status" className={`rounded-xl p-4 ${result.correct ? "bg-sea/10 text-sea-deep" : "bg-danger/10 text-danger-deep"}`}>
      <p className="flex items-center gap-2 text-lg font-bold">
        {result.correct && <CheckIcon />}
        {result.correct ? (result.accentNote ? m["quiz.accentNote"] : m["quiz.correct"]) : m["quiz.incorrect"]}
      </p>
      {(!result.correct || result.accentNote) && (
        <p className="mt-1 text-ink">
          {m["quiz.correctAnswer"]} <strong lang="es" dir="ltr" className="inline-block">{result.correctAnswer}</strong>
        </p>
      )}
      {!result.correct && result.explanation && <p className="mt-2 leading-relaxed text-ink">{result.explanation}</p>}
    </div>
  );
}

export function QuizRunner({ lessonId, messages: m, lessonHref }: { lessonId: string; messages: Messages; lessonHref: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Answer | null>(null);
  const [answered, setAnswered] = useState<Session["answered"]>({});
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<QuizSummary | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  const apply = useCallback((result: QuizSession) => {
    setSummary(null);
    setError(null);
    if (!result.ok) return setError(result.error);
    setSession(result);
    setAnswered(result.answered);
    setLeft(result.remainingSec);
    const firstOpen = result.questions.findIndex((q) => !result.answered[q.id]);
    setIndex(firstOpen === -1 ? result.questions.length - 1 : firstOpen);
    setDraft(null);
  }, []);

  const open = useCallback(async () => apply(await startQuiz(lessonId)), [apply, lessonId]);

  const finish = useCallback(async () => {
    if (!session) return;
    setBusy(true);
    const result = await finishQuiz(session.attemptId);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setSummary(result);
  }, [session]);

  useEffect(() => {
    // Abrir el intento es sincronizar con el servidor. Si la pantalla se monta dos veces,
    // solo se usa la última respuesta: así no se borra lo que el alumno ya empezó a escribir.
    let active = true;
    void startQuiz(lessonId).then((result) => active && apply(result));
    return () => {
      active = false;
    };
  }, [apply, lessonId]);

  useEffect(() => {
    if (left === null || summary) return;
    if (left <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void finish();
      return;
    }
    const timer = setTimeout(() => setLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [left, summary, finish]);

  if (error) {
    return (
      <div className="card bg-white p-6 text-center">
        <p className="text-lg">{m[error] ?? m["common.error"]}</p>
        <Link href={lessonHref} className="btn btn-primary mt-4">{m["quiz.backToLesson"]}</Link>
      </div>
    );
  }
  if (!session) return <div className="card h-64 animate-pulse bg-white" />;

  if (summary) {
    return (
      <div className="space-y-5">
        <div className={`card p-6 text-center ${summary.passed ? "bg-white" : "bg-white"}`}>
          <span className={`stamp animate-stamp-in text-2xl ${summary.passed ? "" : "border-ink-soft text-ink-soft"}`}>
            {summary.passed ? m["quiz.resultPassed"] : m["quiz.resultFailed"]}
          </span>
          <p className="mt-4 text-xl font-semibold" data-testid="quiz-score">
            {formatMessage(m["quiz.resultScore"], { correct: summary.correct, total: summary.total, percent: summary.percent })}
          </p>
          {!summary.passed && <p className="mt-1 text-ink-soft">{formatMessage(m["lesson.passNeeded"], { percent: summary.passPercent })}</p>}
          {summary.attemptsLeft !== null && !summary.passed && (
            <p className="mt-1 text-ink-soft">{formatMessage(m["quiz.attemptsLeft"], { n: summary.attemptsLeft })}</p>
          )}
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={lessonHref} className="btn btn-primary">{m["quiz.backToLesson"]}</Link>
            {!summary.passed && summary.attemptsLeft !== 0 && (
              <button type="button" onClick={() => void open()} className="btn btn-ghost">{m["lesson.quizRetry"]}</button>
            )}
          </div>
        </div>
        <section>
          <h2 className="font-display text-2xl">{m["quiz.review"]}</h2>
          <ol className="mt-3 space-y-3">
            {summary.review.map((item, i) => (
              <li key={item.questionId} className="card bg-white p-4">
                <p className="mb-2 font-semibold">{i + 1}. {item.prompt}</p>
                <Feedback result={item.feedback} m={m} />
              </li>
            ))}
          </ol>
        </section>
      </div>
    );
  }

  const question = session.questions[index];
  const result = answered[question.id];
  const isLast = index === session.questions.length - 1;
  const total = session.questions.length;

  async function check() {
    if (!draft || !session) return;
    setBusy(true);
    const response = await answerQuestion(session.attemptId, question.id, draft);
    setBusy(false);
    if (!response.ok) return setError(response.error);
    setAnswered((prev) => ({ ...prev, [question.id]: response.result }));
    // Si la corrección se muestra al final, se pasa directo a la siguiente.
    if (!("correct" in response.result) && !isLast) {
      setIndex(index + 1);
      setDraft(null);
    }
  }

  return (
    <div className="card bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink-soft">
        <span>{formatMessage(m["quiz.question"], { n: index + 1, total })}</span>
        <span>
          {session.maxAttempts > 0
            ? formatMessage(m["quiz.attemptOf"], { n: session.attemptNumber, max: session.maxAttempts })
            : formatMessage(m["quiz.attemptN"], { n: session.attemptNumber })}
        </span>
        {left !== null && (
          <span className={left < 30 ? "text-stamp" : ""}>{formatMessage(m["quiz.timeLeft"], { time: formatTime(left) })}</span>
        )}
      </div>
      <div className="mb-5 h-2 overflow-hidden rounded-full bg-paper-deep" aria-hidden="true">
        <div className="h-full bg-sun transition-all" style={{ width: `${(Object.keys(answered).length / total) * 100}%` }} />
      </div>

      <h2 className="mb-4 font-display text-2xl leading-snug">{question.prompt}</h2>
      <QuestionInput key={question.id} question={question} m={m} disabled={!!result || busy} onChange={setDraft} />

      <div className="mt-5 space-y-4">
        {result && "correct" in result && <Feedback result={result} m={m} />}
        {result && !("correct" in result) && <p role="status" className="font-semibold text-sea-deep">{m["quiz.recorded"]}</p>}
        {!result ? (
          <button type="button" onClick={() => void check()} disabled={!draft || busy} className="btn btn-primary w-full sm:w-auto">
            {m["quiz.check"]}
          </button>
        ) : isLast ? (
          <button type="button" onClick={() => void finish()} disabled={busy} className="btn btn-primary w-full sm:w-auto">
            {m["quiz.finish"]}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setIndex(index + 1);
              setDraft(null);
            }}
            className="btn btn-primary w-full sm:w-auto"
          >
            {m["quiz.next"]}
          </button>
        )}
      </div>
    </div>
  );
}
