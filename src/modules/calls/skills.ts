/**
 * Habilidades del alumno a partir de lo que ya hizo: preguntas de las evaluaciones y turnos de las
 * conversaciones del juego. Es la base del informe previo a la llamada y de las actividades recomendadas.
 */

export const SKILLS = ["comprehension", "vocabulary", "construction", "pronunciation"] as const;
export type Skill = (typeof SKILLS)[number];

/** Con menos intentos que esto, el porcentaje todavía no dice mucho. */
export const MIN_SAMPLES = 5;

/** Qué habilidad practica cada tipo de pregunta. */
const QUESTION_SKILL: Record<string, Skill> = {
  choice: "comprehension",
  listen: "comprehension",
  translate: "vocabulary",
  match: "vocabulary",
  fill: "construction",
  order: "construction",
};

/** Qué habilidad muestra cada tipo de error del juego. */
const ERROR_SKILL: Record<string, Skill | null> = {
  comprehension: "comprehension",
  vocabulary: "vocabulary",
  grammar: "construction",
  unnatural: "construction",
  pronunciation: "pronunciation",
  language: null,
  ok: null,
};

export interface QuizAnswer {
  type: string;
  correct: boolean;
}

export interface GameTurn {
  errorType: string;
  voice?: boolean;
}

export interface SkillScore {
  skill: Skill;
  /** Porcentaje de aciertos, o null si todavía no hay datos. */
  percent: number | null;
  samples: number;
}

export function computeSkills(answers: QuizAnswer[], turns: GameTurn[]): SkillScore[] {
  const tally = Object.fromEntries(SKILLS.map((s) => [s, { right: 0, total: 0 }])) as Record<Skill, { right: number; total: number }>;

  for (const answer of answers) {
    const skill = QUESTION_SKILL[answer.type];
    if (!skill) continue;
    tally[skill].total += 1;
    if (answer.correct) tally[skill].right += 1;
  }

  // En el juego, cada turno cuenta para comprensión, vocabulario y construcción;
  // un error resta solo en la habilidad que corresponde. La pronunciación cuenta solo los turnos por voz.
  for (const turn of turns) {
    if (turn.errorType === "language") continue;
    const failed = ERROR_SKILL[turn.errorType] ?? null;
    for (const skill of ["comprehension", "vocabulary", "construction"] as const) {
      tally[skill].total += 1;
      if (failed !== skill) tally[skill].right += 1;
    }
    if (turn.voice || turn.errorType === "pronunciation") {
      tally.pronunciation.total += 1;
      if (failed !== "pronunciation") tally.pronunciation.right += 1;
    }
  }

  return SKILLS.map((skill) => {
    const { right, total } = tally[skill];
    return { skill, percent: total ? Math.round((right / total) * 100) : null, samples: total };
  });
}

/** La habilidad más floja con datos suficientes: el objetivo sugerido para la llamada. */
export function weakestSkill(scores: SkillScore[]): Skill | null {
  const reliable = scores.filter((s) => s.percent !== null && s.samples >= MIN_SAMPLES);
  if (!reliable.length) return null;
  return reliable.reduce((min, s) => (s.percent! < min.percent! ? s : min)).skill;
}

export function strongSkills(scores: SkillScore[], threshold = 85): Skill[] {
  return scores.filter((s) => s.percent !== null && s.samples >= MIN_SAMPLES && s.percent >= threshold).map((s) => s.skill);
}

export type ActivityKind = "lesson" | "mission" | "challenge" | "practice";

export interface Suggestion {
  kind: ActivityKind;
  targetId: string | null;
  skill: Skill | null;
}

/**
 * Actividades de refuerzo según lo que más le cuesta:
 * repetir la lección con la nota más baja, volver a jugar la misión con más errores
 * y, para pronunciación, practicar hablando con un personaje.
 */
export function suggestActivities(input: {
  weakest: Skill | null;
  lessons: { id: string; bestPercent: number | null }[];
  missions: { id: string; errors: number }[];
  challengeId: string | null;
}): Suggestion[] {
  const result: Suggestion[] = [];
  const weakLesson = input.lessons.filter((l) => l.bestPercent !== null && l.bestPercent < 90).sort((a, b) => a.bestPercent! - b.bestPercent!)[0];
  const weakMission = input.missions.filter((m) => m.errors > 0).sort((a, b) => b.errors - a.errors)[0];

  if (input.weakest === "pronunciation") result.push({ kind: "practice", targetId: null, skill: "pronunciation" });
  if (weakLesson) result.push({ kind: "lesson", targetId: weakLesson.id, skill: input.weakest });
  if (weakMission) result.push({ kind: "mission", targetId: weakMission.id, skill: input.weakest });
  if (input.challengeId && (input.weakest === "construction" || input.weakest === null)) {
    result.push({ kind: "challenge", targetId: input.challengeId, skill: "construction" });
  }
  if (!result.length) result.push({ kind: "practice", targetId: null, skill: input.weakest });
  return result.slice(0, 3);
}
