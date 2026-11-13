import type { LessonCity } from "@/modules/game/lessonMissions";
import type { Locale } from "@/modules/i18n/config";

/** Texto en los dos idiomas de la interfaz. */
export type Bilingual = Record<Locale, string>;

export const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
export type Level = (typeof LEVELS)[number];

export type PublishStatus = "draft" | "published";

export interface Course {
  id: string;
  level: Level;
  title: Bilingual;
  description: Bilingual;
  status: PublishStatus;
  order: number;
  /** auto: la semana siguiente se abre sola al completar la anterior. manual: la abre el profesor. */
  unlockMode: "auto" | "manual";
  /** Condiciones obligatorias para completar una lección. */
  requireVideo: boolean;
  requirePass: boolean;
}

export interface Week {
  id: string;
  courseId: string;
  title: Bilingual;
  order: number;
  status: PublishStatus;
}

export interface Material {
  label: string;
  url: string;
}

interface QuestionBase {
  id: string;
  prompt: Bilingual;
  /** Se muestra cuando el alumno se equivoca, en el idioma de la interfaz. */
  explanation: Bilingual;
}

export interface Option {
  id: string;
  text: string;
}

/** Elegir una opción. "translate" y "listen" son variantes con otra consigna. */
export interface ChoiceQuestion extends QuestionBase {
  type: "choice" | "translate" | "listen";
  /** Solo "listen": frase en español que el navegador lee en voz alta. */
  speak?: string;
  options: Option[];
  correctOptionId: string;
}

/** Completar una frase. La oración usa ___ donde va la respuesta. */
export interface FillQuestion extends QuestionBase {
  type: "fill";
  sentence: string;
  accepted: string[];
}

/** Ordenar palabras para formar la oración correcta. */
export interface OrderQuestion extends QuestionBase {
  type: "order";
  answer: string;
}

/** Relacionar cada elemento de la izquierda con uno de la derecha. */
export interface MatchQuestion extends QuestionBase {
  type: "match";
  pairs: { id: string; left: string; right: string }[];
}

export type Question = ChoiceQuestion | FillQuestion | OrderQuestion | MatchQuestion;
export type QuestionType = Question["type"];
export const QUESTION_TYPES: QuestionType[] = ["choice", "translate", "listen", "fill", "order", "match"];

export interface QuizConfig {
  passPercent: number;
  /** 0 significa intentos ilimitados. */
  maxAttempts: number;
  /** null significa sin límite de tiempo. */
  timeLimitSec: number | null;
  shuffle: boolean;
  feedback: "immediate" | "end";
}

export interface Quiz extends QuizConfig {
  questions: Question[];
}

export interface Lesson {
  id: string;
  courseId: string;
  weekId: string;
  order: number;
  title: Bilingual;
  description: Bilingual;
  videoId: string | null;
  materials: Material[];
  status: PublishStatus;
  quiz: Quiz;
  /** "En la ciudad": con esto el juego arma solo una misión de la lección. */
  city: LessonCity | null;
}

export interface Video {
  id: string;
  title: string;
  key: string;
  thumbKey: string | null;
  contentType: string;
  durationSec: number;
  sizeBytes: number;
  status: "uploading" | "ready";
  createdAt: string | null;
}

export interface LessonProgress {
  lessonId: string;
  courseId: string;
  weekId: string;
  watchedSec: number;
  durationSec: number;
  positionSec: number;
  videoDone: boolean;
  attempts: number;
  bestPercent: number | null;
  passed: boolean;
  completedAt: string | null;
  updatedAt: string | null;
}

export type WeekOverride = "unlocked" | "locked";

export const DEFAULT_QUIZ: Quiz = {
  passPercent: 80,
  maxAttempts: 3,
  timeLimitSec: null,
  shuffle: true,
  feedback: "immediate",
  questions: [],
};

/** Porcentaje del video que hay que mirar para darlo por visto. */
export const WATCH_THRESHOLD = 0.9;
