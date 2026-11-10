import type { Question } from "./types";

/** Respuesta del alumno según el tipo de pregunta. */
export type Answer =
  | { kind: "option"; optionId: string }
  | { kind: "text"; text: string }
  | { kind: "order"; tokens: string[] }
  | { kind: "match"; pairs: Record<string, string> };

export interface GradeResult {
  correct: boolean;
  /** El alumno acertó pero le faltó una tilde: cuenta como correcta y se avisa. */
  accentNote: boolean;
}

const PUNCTUATION = /[¿?¡!.,;:"'«»()]/g;

/** Minúsculas, sin signos de puntuación ni espacios de más. */
export function normalize(text: string): string {
  return text.toLowerCase().replace(PUNCTUATION, " ").replace(/\s+/g, " ").trim();
}

export function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function compareText(given: string, expected: string): GradeResult {
  const a = normalize(given);
  const b = normalize(expected);
  if (a === b) return { correct: true, accentNote: false };
  if (stripAccents(a) === stripAccents(b)) return { correct: true, accentNote: true };
  return { correct: false, accentNote: false };
}

export function grade(question: Question, answer: Answer | null | undefined): GradeResult {
  const wrong = { correct: false, accentNote: false };
  if (!answer) return wrong;

  switch (question.type) {
    case "choice":
    case "translate":
    case "listen":
      return answer.kind === "option" && answer.optionId === question.correctOptionId
        ? { correct: true, accentNote: false }
        : wrong;

    case "fill": {
      if (answer.kind !== "text") return wrong;
      let best = wrong;
      for (const accepted of question.accepted) {
        const result = compareText(answer.text, accepted);
        if (result.correct && !result.accentNote) return result;
        if (result.correct) best = result;
      }
      return best;
    }

    case "order":
      return answer.kind === "order" ? compareText(answer.tokens.join(" "), question.answer) : wrong;

    case "match":
      if (answer.kind !== "match") return wrong;
      return question.pairs.every((pair) => answer.pairs[pair.id] === pair.id)
        ? { correct: true, accentNote: false }
        : wrong;
  }
}

/** Texto de la respuesta correcta, para mostrar después de un error. */
export function correctAnswerText(question: Question): string {
  switch (question.type) {
    case "choice":
    case "translate":
    case "listen":
      return question.options.find((o) => o.id === question.correctOptionId)?.text ?? "";
    case "fill":
      return question.sentence.replace("___", question.accepted[0] ?? "");
    case "order":
      return question.answer;
    case "match":
      return question.pairs.map((p) => `${p.left} = ${p.right}`).join(" · ");
  }
}

/** Separa una oración en palabras para la pregunta de ordenar. */
export function orderTokens(sentence: string): string[] {
  return sentence.trim().split(/\s+/);
}

export function percent(correct: number, total: number): number {
  return total === 0 ? 100 : Math.round((correct / total) * 100);
}
