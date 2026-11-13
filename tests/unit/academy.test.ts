import { describe, expect, it } from "vitest";
import { computeCourseAccess, type CourseTree } from "@/modules/academy/access";
import { correctAnswerText, grade, normalize } from "@/modules/academy/grading";
import { fromPublicAnswer, seededShuffle, toPublicQuestion } from "@/modules/academy/public-quiz";
import { DEFAULT_QUIZ, type Course, type Lesson, type LessonProgress, type Question } from "@/modules/academy/types";

const both = (text: string) => ({ es: text, he: text });

const course: Course = {
  id: "c", level: "A1", title: both("A1"), description: both(""), status: "published", order: 0,
  unlockMode: "auto", requireVideo: true, requirePass: true,
};

const question: Question = {
  id: "q1", type: "choice", prompt: both("?"), explanation: both("!"),
  options: [{ id: "a", text: "Hola" }, { id: "b", text: "Chau" }], correctOptionId: "a",
};

function lesson(id: string, weekId: string, order: number, withVideo = true): Lesson {
  return {
    id, courseId: "c", weekId, order, title: both(id), description: both(""), videoId: withVideo ? `v-${id}` : null,
    materials: [], status: "published", quiz: { ...DEFAULT_QUIZ, questions: [question] }, city: null,
  };
}

const tree: CourseTree = {
  course,
  weeks: [
    { id: "w1", courseId: "c", title: both("1"), order: 0, status: "published" },
    { id: "w2", courseId: "c", title: both("2"), order: 1, status: "published" },
    { id: "w3", courseId: "c", title: both("3"), order: 2, status: "draft" },
  ],
  lessons: [lesson("l1", "w1", 0), lesson("l2", "w1", 1), lesson("l3", "w2", 0), lesson("hidden", "w1", 2)],
};
tree.lessons[3].status = "draft";

function done(lessonId: string, overrides: Partial<LessonProgress> = {}): [string, LessonProgress] {
  return [lessonId, {
    lessonId, courseId: "c", weekId: "", watchedSec: 100, durationSec: 100, positionSec: 0, videoDone: true, attempts: 1,
    bestPercent: 100, passed: true, completedAt: null, updatedAt: null, ...overrides,
  }];
}

describe("desbloqueo de contenido", () => {
  it("al empezar solo está abierta la primera lección", () => {
    const access = computeCourseAccess(tree, new Map(), {});
    expect(access.weeks).toHaveLength(2);
    expect(access.weeks[0].unlocked).toBe(true);
    expect(access.weeks[0].lessons.map((l) => l.state)).toEqual(["available", "locked"]);
    expect(access.weeks[1].unlocked).toBe(false);
    expect(access.next?.lesson.id).toBe("l1");
    expect(access.totalLessons).toBe(3);
  });

  it("el examen se abre recién con el video visto", () => {
    const watching = computeCourseAccess(tree, new Map([done("l1", { videoDone: false, passed: false })]), {});
    expect(watching.weeks[0].lessons[0].quizOpen).toBe(false);
    const watched = computeCourseAccess(tree, new Map([done("l1", { passed: false })]), {});
    expect(watched.weeks[0].lessons[0].quizOpen).toBe(true);
    expect(watched.weeks[0].lessons[0].state).toBe("available");
  });

  it("sin aprobar no se completa la lección", () => {
    const access = computeCourseAccess(tree, new Map([done("l1", { passed: false })]), {});
    expect(access.weeks[0].lessons[1].state).toBe("locked");
  });

  it("completar la semana abre la siguiente en modo automático", () => {
    const access = computeCourseAccess(tree, new Map([done("l1"), done("l2")]), {});
    expect(access.weeks[0].completed).toBe(true);
    expect(access.weeks[1].unlocked).toBe(true);
    expect(access.next?.lesson.id).toBe("l3");
    expect(access.completedLessons).toBe(2);
  });

  it("en modo manual la semana siguiente espera al profesor", () => {
    const manual = { ...tree, course: { ...course, unlockMode: "manual" as const } };
    const access = computeCourseAccess(manual, new Map([done("l1"), done("l2")]), {});
    expect(access.weeks[1].unlocked).toBe(false);
    const opened = computeCourseAccess(manual, new Map(), { w2: "unlocked" });
    expect(opened.weeks[1].unlocked).toBe(true);
  });

  it("el profesor puede bloquear una semana aunque esté completa la anterior", () => {
    const access = computeCourseAccess(tree, new Map([done("l1"), done("l2")]), { w2: "locked" });
    expect(access.weeks[1].unlocked).toBe(false);
  });

  it("si el curso no exige video, el examen está disponible de entrada", () => {
    const noVideo = { ...tree, course: { ...course, requireVideo: false } };
    expect(computeCourseAccess(noVideo, new Map(), {}).weeks[0].lessons[0].quizOpen).toBe(true);
  });

  it("el equipo ve todo abierto", () => {
    const access = computeCourseAccess(tree, new Map(), {}, true);
    expect(access.weeks.every((w) => w.unlocked)).toBe(true);
    expect(access.weeks[0].lessons[1].state).toBe("available");
  });
});

describe("corrección de respuestas", () => {
  it("normaliza mayúsculas, signos y espacios", () => {
    expect(normalize("  ¡Hola,   Señor! ")).toBe("hola señor");
  });

  it("opción múltiple", () => {
    expect(grade(question, { kind: "option", optionId: "a" }).correct).toBe(true);
    expect(grade(question, { kind: "option", optionId: "b" }).correct).toBe(false);
    expect(grade(question, null).correct).toBe(false);
    expect(grade(question, { kind: "text", text: "a" }).correct).toBe(false);
  });

  it("completar: acepta variantes y avisa la tilde faltante", () => {
    const fill: Question = { id: "f", type: "fill", prompt: both(""), explanation: both(""), sentence: "Me ___ Dana", accepted: ["llamo"] };
    expect(grade(fill, { kind: "text", text: "Llamo" })).toEqual({ correct: true, accentNote: false });
    expect(grade(fill, { kind: "text", text: "llama" }).correct).toBe(false);
    const accent: Question = { ...fill, accepted: ["está"] };
    expect(grade(accent, { kind: "text", text: "esta" })).toEqual({ correct: true, accentNote: true });
    expect(correctAnswerText(fill)).toBe("Me llamo Dana");
  });

  it("ordenar palabras", () => {
    const order: Question = { id: "o", type: "order", prompt: both(""), explanation: both(""), answer: "Yo soy de Israel." };
    expect(grade(order, { kind: "order", tokens: ["Yo", "soy", "de", "Israel."] }).correct).toBe(true);
    expect(grade(order, { kind: "order", tokens: ["Soy", "yo", "de", "Israel."] }).correct).toBe(false);
  });

  it("relacionar exige todos los pares", () => {
    const match: Question = {
      id: "m", type: "match", prompt: both(""), explanation: both(""),
      pairs: [{ id: "1", left: "uno", right: "אחת" }, { id: "2", left: "dos", right: "שתיים" }],
    };
    expect(grade(match, { kind: "match", pairs: { "1": "1", "2": "2" } }).correct).toBe(true);
    expect(grade(match, { kind: "match", pairs: { "1": "2", "2": "1" } }).correct).toBe(false);
    expect(grade(match, { kind: "match", pairs: { "1": "1" } }).correct).toBe(false);
  });
});

describe("preguntas que recibe el navegador", () => {
  const SECRET = "clave-de-prueba-larga";

  it("nunca incluyen la respuesta", () => {
    const pub = toPublicQuestion(question, "es", "seed", true, SECRET);
    expect(JSON.stringify(pub)).not.toContain("correctOptionId");
    const fill: Question = { id: "f", type: "fill", prompt: both(""), explanation: both(""), sentence: "Me ___", accepted: ["llamo"] };
    expect(JSON.stringify(toPublicQuestion(fill, "es", "s", false, SECRET))).not.toContain("llamo");
  });

  it("las opciones llevan códigos que cambian en cada intento y no revelan cuál es la correcta", () => {
    const one = toPublicQuestion(question, "es", "intento-1", false, SECRET);
    const two = toPublicQuestion(question, "es", "intento-2", false, SECRET);
    if (one.type !== "choice" || two.type !== "choice") throw new Error("tipo");
    const realIds = question.type === "choice" ? question.options.map((o) => o.id) : [];
    expect(one.options.map((o) => o.id).some((id) => realIds.includes(id))).toBe(false);
    expect(one.options[0].id).not.toBe(two.options[0].id);
    // El servidor traduce el código a la opción real y la corrige bien.
    const chosen = one.options.find((o) => o.text === (question.type === "choice" ? question.options.find((x) => x.id === question.correctOptionId)!.text : ""))!;
    const real = fromPublicAnswer(question, { kind: "option", optionId: chosen.id }, "intento-1", SECRET);
    expect(grade(question, real).correct).toBe(true);
    // Un código de otro intento no sirve.
    expect(grade(question, fromPublicAnswer(question, { kind: "option", optionId: chosen.id }, "intento-2", SECRET)).correct).toBe(false);
  });

  it("en unir pares, la derecha no comparte identificadores con la izquierda", () => {
    const match: Question = {
      id: "m", type: "match", prompt: both(""), explanation: both(""),
      pairs: [{ id: "1", left: "uno", right: "אחת" }, { id: "2", left: "dos", right: "שתיים" }],
    };
    const pub = toPublicQuestion(match, "es", "intento", true, SECRET);
    if (pub.type !== "match") throw new Error("tipo");
    const leftIds = pub.left.map((l) => l.id);
    expect(pub.right.some((r) => leftIds.includes(r.id))).toBe(false);
    const pairs = Object.fromEntries(pub.left.map((l) => [l.id, pub.right.find((r) => r.text === (l.text === "uno" ? "אחת" : "שתיים"))!.id]));
    expect(grade(match, fromPublicAnswer(match, { kind: "match", pairs }, "intento", SECRET)).correct).toBe(true);
  });

  it("ordenar nunca muestra la oración ya armada", () => {
    const order: Question = { id: "o", type: "order", prompt: both(""), explanation: both(""), answer: "Me llamo Dana" };
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const pub = toPublicQuestion(order, "es", seed, false, SECRET);
      expect(pub.type === "order" && pub.tokens.join(" ")).not.toBe("Me llamo Dana");
    }
  });

  it("la mezcla es estable para la misma semilla", () => {
    expect(seededShuffle([1, 2, 3, 4, 5], "x")).toEqual(seededShuffle([1, 2, 3, 4, 5], "x"));
  });
});
