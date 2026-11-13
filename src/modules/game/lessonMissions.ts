import type { Bilingual } from "@/modules/academy/types";
import { simplify } from "./engine";
import type { Mission, MissionStep } from "./types";

/**
 * "En la ciudad": lo que el administrador completa en cada lección para que el juego arme
 * solo una misión con lo que se acaba de estudiar. Con esto alcanza: la conversación, los
 * reintentos, las ayudas y las correcciones se generan acá.
 */
export interface LessonCityStep {
  /** Lo que dice el personaje (en español) y su traducción. */
  npc: string;
  npcHe: string;
  /** Objetivo que ve el alumno ("Pedí un café"). */
  goal: Bilingual;
  /** Una respuesta posible del alumno: sirve de ejemplo y de ayuda. */
  answer: string;
  /** Palabras que muestran que cumplió el objetivo (alcanza con una). Si faltan, salen de la respuesta. */
  keywords: string[];
}

export interface LessonCity {
  enabled: boolean;
  placeId: string;
  npcName: string;
  npcRole: Bilingual;
  /** Personaje 3D (por ejemplo "male-c"). Vacío = el del lugar. */
  npcModel: string;
  /** La situación que se cuenta antes de empezar. */
  intro: Bilingual;
  /** Lo que se cuenta al terminar. */
  outro: Bilingual;
  steps: LessonCityStep[];
}

export const MAX_CITY_STEPS = 4;
const LESSON_MISSION_XP = 30;
/** Las misiones de las lecciones van después de las misiones escritas a mano. */
const LESSON_ORDER_BASE = 1000;

/** Palabras muy comunes que no prueban nada (artículos, preposiciones, saludos sueltos). */
const STOPWORDS = new Set(
  "el la los las un una unos unas de del al a en con por para y o que me te se le lo mi tu su es soy son esta este esto eso muy mas pero si no yo vos usted hola buenas bueno favor".split(" "),
);

/** Palabras importantes de una respuesta de ejemplo (las que el alumno debería usar). */
export function keywordsFrom(answer: string): string[] {
  const words = simplify(answer)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
  return [...new Set(words)].slice(0, 6);
}

/** Paso de la conversación generado: el éxito encadena con lo que el personaje dice después. */
function buildStep(city: LessonCity, index: number): MissionStep {
  const step = city.steps[index];
  const next = city.steps[index + 1];
  const keywords = step.keywords.map((k) => k.trim()).filter(Boolean);
  const closing = { es: city.outro.es.split(/(?<=[.!?])\s/)[0] || "¡Perfecto!", he: city.outro.he.split(/(?<=[.!?])\s/)[0] || "מצוין!" };
  return {
    id: `paso-${index + 1}`,
    kind: "keywords",
    keywords: keywords.length ? keywords : keywordsFrom(step.answer),
    npc: step.npc,
    npcHe: step.npcHe || step.npc,
    goal: { es: step.goal.es, he: step.goal.he || step.goal.es },
    success: next ? `¡Muy bien! ${next.npc}` : `¡Perfecto! ${closing.es}`,
    successHe: next ? `מצוין! ${next.npcHe || next.npc}` : `מצוין! ${closing.he}`,
    retry: `Perdón, no te entendí. ${step.npc}`,
    retryHe: `סליחה, לא הבנתי. ${step.npcHe || step.npc}`,
    hint: {
      es: `Podés decir algo como: «${step.answer}»`,
      he: `אפשר להגיד משהו כמו: «${step.answer}»`,
      example: step.answer,
    },
  };
}

export interface LessonSource {
  id: string;
  title: Bilingual;
  city: LessonCity;
  /** Orden global de la lección en el curso (curso, semana y lección). */
  position: number;
}

/** ¿Tiene lo mínimo para jugarse? Lugar, personaje y al menos un paso con lo que dice y una respuesta. */
export function cityReady(city: LessonCity | null | undefined): city is LessonCity {
  return !!city && city.enabled && !!city.placeId && !!city.npcName.trim() && city.steps.some((s) => s.npc.trim() && s.answer.trim());
}

/** La misión que arma el juego a partir de una lección. El día se asigna al juntar todas. */
export function missionFromLesson(source: LessonSource): Mission {
  const city = { ...source.city, steps: source.city.steps.filter((s) => s.npc.trim() && s.answer.trim()).slice(0, MAX_CITY_STEPS) };
  return {
    id: `leccion-${source.id}`,
    order: LESSON_ORDER_BASE + source.position,
    day: 0,
    placeId: city.placeId,
    status: "published",
    level: "A1",
    title: source.title,
    intro: { es: city.intro.es, he: city.intro.he || city.intro.es },
    outro: { es: city.outro.es, he: city.outro.he || city.outro.es },
    npc: {
      name: city.npcName.trim(),
      role: { es: city.npcRole.es, he: city.npcRole.he || city.npcRole.es },
      avatar: { skin: "#e8b98f", hair: "short", hairColor: "#2b1b12", shirt: "#0f7a74" },
      model: city.npcModel || undefined,
    },
    steps: city.steps.map((_, i) => buildStep(city, i)),
    rewards: { xp: LESSON_MISSION_XP, unlocks: [] },
    lessonId: source.id,
  };
}

/**
 * Junta las misiones escritas a mano con las de las lecciones, en orden:
 * - numera los días seguidos (las de lecciones llevan "Día N · título de la lección"),
 * - cada misión abre el lugar de la siguiente, así nunca queda una misión en un lugar cerrado.
 * No modifica los objetos que recibe.
 */
export function assembleMissions(written: Mission[], fromLessons: Mission[]): Mission[] {
  const all = [...written, ...fromLessons].sort((a, b) => a.order - b.order);
  let lastDay = 0;
  const numbered = all.map((mission) => {
    if (mission.lessonId) {
      lastDay += 1;
      return {
        ...mission,
        day: lastDay,
        title: { es: `Día ${lastDay} · ${mission.title.es}`, he: `יום ${lastDay} · ${mission.title.he || mission.title.es}` },
      };
    }
    lastDay = Math.max(lastDay, mission.day);
    return mission;
  });
  return numbered.map((mission, i) => {
    const next = numbered[i + 1];
    if (!next || mission.rewards.unlocks.includes(next.placeId)) return mission;
    return { ...mission, rewards: { ...mission.rewards, unlocks: [...mission.rewards.unlocks, next.placeId] } };
  });
}

export function emptyCity(): LessonCity {
  return {
    enabled: false,
    placeId: "",
    npcName: "",
    npcRole: { es: "", he: "" },
    npcModel: "",
    intro: { es: "", he: "" },
    outro: { es: "", he: "" },
    steps: [],
  };
}

/** Lo guardado en la base → LessonCity con todos los campos. */
export function toLessonCity(raw: unknown): LessonCity | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<LessonCity>;
  const bi = (v: unknown): Bilingual => ({ es: String((v as Bilingual | undefined)?.es ?? ""), he: String((v as Bilingual | undefined)?.he ?? "") });
  return {
    enabled: d.enabled === true,
    placeId: String(d.placeId ?? ""),
    npcName: String(d.npcName ?? ""),
    npcRole: bi(d.npcRole),
    npcModel: String(d.npcModel ?? ""),
    intro: bi(d.intro),
    outro: bi(d.outro),
    steps: Array.isArray(d.steps)
      ? d.steps.slice(0, MAX_CITY_STEPS).map((s) => ({
          npc: String(s?.npc ?? ""),
          npcHe: String(s?.npcHe ?? ""),
          goal: bi(s?.goal),
          answer: String(s?.answer ?? ""),
          keywords: Array.isArray(s?.keywords) ? s.keywords.map(String) : [],
        }))
      : [],
  };
}
