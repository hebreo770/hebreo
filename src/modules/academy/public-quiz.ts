import { createHmac } from "node:crypto";
import type { Locale } from "@/modules/i18n/config";
import { appSecret } from "@/modules/security/secret";
import { orderTokens, type Answer } from "./grading";
import type { Question } from "./types";

/**
 * Código que ve el navegador en lugar del identificador real de una opción.
 * Cambia en cada intento y está firmado: no deja adivinar cuál es la correcta.
 */
export function opaqueId(seed: string, questionId: string, id: string, secret = appSecret()): string {
  return createHmac("sha256", secret).update(`${seed}:${questionId}:${id}`).digest("base64url").slice(0, 16);
}

/** Traduce la respuesta del navegador (con códigos) a los identificadores reales, para corregirla. */
export function fromPublicAnswer(question: Question, answer: Answer, seed: string, secret = appSecret()): Answer {
  if (answer.kind === "option" && "options" in question) {
    const real = question.options.find((o) => opaqueId(seed, question.id, o.id, secret) === answer.optionId);
    return { kind: "option", optionId: real?.id ?? "" };
  }
  if (answer.kind === "match" && question.type === "match") {
    const pairs: Record<string, string> = {};
    for (const [left, code] of Object.entries(answer.pairs)) {
      const real = question.pairs.find((p) => opaqueId(seed, question.id, `r:${p.id}`, secret) === code);
      if (real) pairs[left] = real.id;
    }
    return { kind: "match", pairs };
  }
  return answer;
}

/** Lo que el navegador recibe de una pregunta: nunca incluye la respuesta correcta. */
export type PublicQuestion =
  | { id: string; type: "choice" | "translate" | "listen"; prompt: string; speak?: string; options: { id: string; text: string }[] }
  | { id: string; type: "fill"; prompt: string; sentence: string }
  | { id: string; type: "order"; prompt: string; tokens: string[] }
  | { id: string; type: "match"; prompt: string; left: { id: string; text: string }[]; right: { id: string; text: string }[] };

/** Mezcla con una semilla, para que el mismo intento siempre muestre el mismo orden. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let state = 0;
  for (const char of seed) state = (state * 31 + char.charCodeAt(0)) >>> 0;
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function toPublicQuestion(question: Question, locale: Locale, seed: string, shuffle: boolean, secret = appSecret()): PublicQuestion {
  const mix = <T,>(items: T[], salt: string) => (shuffle ? seededShuffle(items, seed + salt) : items);
  const prompt = question.prompt[locale];
  const code = (id: string) => opaqueId(seed, question.id, id, secret);

  switch (question.type) {
    case "choice":
    case "translate":
    case "listen":
      return {
        id: question.id,
        type: question.type,
        prompt,
        speak: question.type === "listen" ? question.speak : undefined,
        options: mix(question.options, question.id).map((o) => ({ id: code(o.id), text: o.text })),
      };
    case "fill":
      return { id: question.id, type: "fill", prompt, sentence: question.sentence };
    case "order": {
      const tokens = orderTokens(question.answer);
      // Siempre se mezclan: si quedaran en orden, la respuesta estaría a la vista.
      let shuffled = seededShuffle(tokens, seed + question.id);
      if (shuffled.join(" ") === tokens.join(" ") && tokens.length > 1) shuffled = [...tokens].reverse();
      return { id: question.id, type: "order", prompt, tokens: shuffled };
    }
    case "match":
      return {
        id: question.id,
        type: "match",
        prompt,
        left: question.pairs.map((p) => ({ id: p.id, text: p.left })),
        // Los de la derecha llevan otro código: el par correcto no se deduce comparando identificadores.
        right: seededShuffle(question.pairs.map((p) => ({ id: code(`r:${p.id}`), text: p.right })), seed + question.id),
      };
  }
}
