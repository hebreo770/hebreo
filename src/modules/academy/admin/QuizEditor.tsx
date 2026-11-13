"use client";

import { useState } from "react";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { saveQuizAction } from "../admin-actions";
import { QUESTION_TYPES, type Question, type QuestionType, type Quiz } from "../types";
import { FormMessage } from "./fields";

/** Versión "de formulario" de una pregunta: todo en texto, fácil de editar. */
interface Draft {
  id: string;
  type: QuestionType;
  promptEs: string;
  promptHe: string;
  explanationEs: string;
  explanationHe: string;
  speak: string;
  options: string;
  correctIndex: number;
  sentence: string;
  accepted: string;
  answer: string;
  pairs: string;
}

const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const newId = () => Math.random().toString(36).slice(2, 10);

function toDraft(q: Question): Draft {
  const base: Draft = {
    id: q.id, type: q.type, promptEs: q.prompt.es, promptHe: q.prompt.he,
    explanationEs: q.explanation.es, explanationHe: q.explanation.he,
    speak: "", options: "", correctIndex: 0, sentence: "", accepted: "", answer: "", pairs: "",
  };
  switch (q.type) {
    case "choice":
    case "translate":
    case "listen":
      return {
        ...base,
        speak: q.speak ?? "",
        options: q.options.map((o) => o.text).join("\n"),
        correctIndex: Math.max(0, q.options.findIndex((o) => o.id === q.correctOptionId)),
      };
    case "fill":
      return { ...base, sentence: q.sentence, accepted: q.accepted.join(", ") };
    case "order":
      return { ...base, answer: q.answer };
    case "match":
      return { ...base, pairs: q.pairs.map((p) => `${p.left} = ${p.right}`).join("\n") };
  }
}

function fromDraft(d: Draft): Question {
  const base = {
    id: d.id,
    prompt: { es: d.promptEs.trim(), he: d.promptHe.trim() },
    explanation: { es: d.explanationEs.trim(), he: d.explanationHe.trim() },
  };
  switch (d.type) {
    case "choice":
    case "translate":
    case "listen": {
      const options = lines(d.options).map((text, i) => ({ id: `${d.id}-o${i}`, text }));
      return {
        ...base,
        type: d.type,
        ...(d.type === "listen" ? { speak: d.speak.trim() } : {}),
        options,
        correctOptionId: options[d.correctIndex]?.id ?? "",
      };
    }
    case "fill":
      return { ...base, type: "fill", sentence: d.sentence.trim(), accepted: d.accepted.split(",").map((a) => a.trim()).filter(Boolean) };
    case "order":
      return { ...base, type: "order", answer: d.answer.trim() };
    case "match":
      return {
        ...base,
        type: "match",
        pairs: lines(d.pairs).map((line, i) => {
          const [left, right] = line.split("=").map((part) => part.trim());
          return { id: `${d.id}-p${i}`, left: left ?? "", right: right ?? "" };
        }),
      };
  }
}

function Field({ label, value, onChange, dir, area, testId }: {
  label: string; value: string; onChange: (v: string) => void; dir?: "ltr" | "rtl"; area?: boolean; testId?: string;
}) {
  const props = { value, dir, "aria-label": label, "data-testid": testId, onChange: (e: { target: { value: string } }) => onChange(e.target.value), className: "field-input py-2" };
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {area ? <textarea rows={3} {...props} /> : <input {...props} />}
    </label>
  );
}

export function QuizEditor({ lessonId, quiz, messages: m }: { lessonId: string; quiz: Quiz; messages: Messages }) {
  const [config, setConfig] = useState({
    passPercent: quiz.passPercent,
    maxAttempts: quiz.maxAttempts,
    timeLimitMin: quiz.timeLimitSec ? String(Math.round(quiz.timeLimitSec / 60)) : "",
    shuffle: quiz.shuffle,
    feedback: quiz.feedback,
  });
  const [drafts, setDrafts] = useState<Draft[]>(quiz.questions.map(toDraft));
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const change = (i: number, patch: Partial<Draft>) => {
    setDrafts((list) => list.map((d, j) => (j === i ? { ...d, ...patch } : d)));
    setDirty(true);
    setState({ status: "idle" });
  };

  async function save() {
    setSaving(true);
    const minutes = Number(config.timeLimitMin);
    const result = await saveQuizAction(lessonId, {
      passPercent: Number(config.passPercent),
      maxAttempts: Number(config.maxAttempts),
      timeLimitSec: config.timeLimitMin && minutes > 0 ? Math.round(minutes * 60) : null,
      shuffle: config.shuffle,
      feedback: config.feedback,
      questions: drafts.map(fromDraft),
    });
    setSaving(false);
    setState(result);
    if (result.status === "ok") setDirty(false);
  }

  const typeLabel = (type: QuestionType) => m[`quizEditor.type.${type}`];

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="field-label">{m["quizEditor.passPercent"]}</span>
          <input type="number" min={0} max={100} value={config.passPercent} onChange={(e) => { setConfig({ ...config, passPercent: Number(e.target.value) }); setDirty(true); }} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{m["quizEditor.maxAttempts"]}</span>
          <input type="number" min={0} max={50} value={config.maxAttempts} onChange={(e) => { setConfig({ ...config, maxAttempts: Number(e.target.value) }); setDirty(true); }} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{m["quizEditor.timeLimit"]}</span>
          <input type="number" min={1} max={120} value={config.timeLimitMin} onChange={(e) => { setConfig({ ...config, timeLimitMin: e.target.value }); setDirty(true); }} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{m["quizEditor.feedback"]}</span>
          <select value={config.feedback} onChange={(e) => { setConfig({ ...config, feedback: e.target.value as "immediate" | "end" }); setDirty(true); }} className="field-input">
            <option value="immediate">{m["quizEditor.feedbackImmediate"]}</option>
            <option value="end">{m["quizEditor.feedbackEnd"]}</option>
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2 font-medium">
        <input type="checkbox" checked={config.shuffle} onChange={(e) => { setConfig({ ...config, shuffle: e.target.checked }); setDirty(true); }} className="size-5 accent-sea" />
        {m["quizEditor.shuffle"]}
      </label>

      {drafts.length === 0 && <p className="rounded-xl border-2 border-dashed border-line p-4 text-center text-ink-soft">{m["quizEditor.empty"]}</p>}

      <ol className="space-y-4">
        {drafts.map((d, i) => (
          <li key={d.id} className="rounded-2xl border-2 border-line bg-white p-4" data-testid={`question-${i + 1}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg">{formatMessage(m["quizEditor.questionN"], { n: i + 1 })}</h3>
              <div className="flex items-center gap-2">
                <select aria-label={m["quizEditor.questionType"]} value={d.type} onChange={(e) => change(i, { type: e.target.value as QuestionType })} className="field-input min-h-10 w-auto py-1 text-sm">
                  {QUESTION_TYPES.map((type) => <option key={type} value={type}>{typeLabel(type)}</option>)}
                </select>
                <button type="button" onClick={() => { setDrafts(drafts.filter((_, j) => j !== i)); setDirty(true); }} className="btn btn-ghost btn-small text-danger-deep">{m["quizEditor.remove"]}</button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={m["quizEditor.promptEs"]} value={d.promptEs} onChange={(v) => change(i, { promptEs: v })} dir="ltr" testId="prompt-es" />
              <Field label={m["quizEditor.promptHe"]} value={d.promptHe} onChange={(v) => change(i, { promptHe: v })} dir="rtl" testId="prompt-he" />
            </div>

            <div className="mt-3 space-y-3">
              {d.type === "listen" && <Field label={m["quizEditor.speak"]} value={d.speak} onChange={(v) => change(i, { speak: v })} dir="ltr" />}
              {(d.type === "choice" || d.type === "translate" || d.type === "listen") && (
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label={m["quizEditor.options"]} value={d.options} onChange={(v) => change(i, { options: v })} dir="ltr" area testId="options" />
                  <fieldset>
                    <legend className="field-label">{m["quizEditor.correct"]}</legend>
                    <div className="space-y-1">
                      {lines(d.options).map((option, j) => (
                        <label key={j} className="flex items-center gap-2" dir="ltr">
                          <input type="radio" name={`correct-${d.id}`} checked={d.correctIndex === j} onChange={() => change(i, { correctIndex: j })} className="size-4 accent-sea" />
                          {option}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
              )}
              {d.type === "fill" && (
                <div className="grid gap-3 md:grid-cols-2">
                  <Field label={m["quizEditor.sentence"]} value={d.sentence} onChange={(v) => change(i, { sentence: v })} dir="ltr" />
                  <Field label={m["quizEditor.accepted"]} value={d.accepted} onChange={(v) => change(i, { accepted: v })} dir="ltr" />
                </div>
              )}
              {d.type === "order" && <Field label={m["quizEditor.answer"]} value={d.answer} onChange={(v) => change(i, { answer: v })} dir="ltr" />}
              {d.type === "match" && <Field label={m["quizEditor.pairs"]} value={d.pairs} onChange={(v) => change(i, { pairs: v })} area />}
              <div className="grid gap-3 md:grid-cols-2">
                <Field label={m["quizEditor.explanationEs"]} value={d.explanationEs} onChange={(v) => change(i, { explanationEs: v })} dir="ltr" area />
                <Field label={m["quizEditor.explanationHe"]} value={d.explanationHe} onChange={(v) => change(i, { explanationHe: v })} dir="rtl" area />
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-paper/95 p-3 backdrop-blur md:bottom-4">
        <button
          type="button"
          onClick={() => {
            setDrafts([...drafts, toDraft({ id: newId(), type: "choice", prompt: { es: "", he: "" }, explanation: { es: "", he: "" }, options: [], correctOptionId: "" })]);
            setDirty(true);
          }}
          className="btn btn-ghost btn-small"
        >
          {m["quizEditor.addQuestion"]}
        </button>
        <button type="button" onClick={() => void save()} disabled={saving} className="btn btn-primary btn-small">{m["quizEditor.save"]}</button>
        {dirty && <span className="text-sm font-medium text-ink-soft">{m["quizEditor.unsaved"]}</span>}
        <div className="w-full sm:w-auto sm:flex-1"><FormMessage state={state} messages={m} /></div>
      </div>
    </div>
  );
}
