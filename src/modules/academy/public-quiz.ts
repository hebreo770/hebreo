import type { Locale } from "@/modules/i18n/config";
import { orderTokens } from "./grading";
import type { Question } from "./types";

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

export function toPublicQuestion(question: Question, locale: Locale, seed: string, shuffle: boolean): PublicQuestion {
  const mix = <T,>(items: T[], salt: string) => (shuffle ? seededShuffle(items, seed + salt) : items);
  const prompt = question.prompt[locale];

  switch (question.type) {
    case "choice":
    case "translate":
    case "listen":
      return {
        id: question.id,
        type: question.type,
        prompt,
        speak: question.type === "listen" ? question.speak : undefined,
        options: mix(question.options, question.id),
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
        right: seededShuffle(question.pairs.map((p) => ({ id: p.id, text: p.right })), seed + question.id),
      };
  }
}
