import type { Bilingual } from "@/modules/academy/types";

export const SKINS = ["#f6d7b8", "#e8b98f", "#c98e62", "#9a6440", "#6b4129"] as const;
export const HAIR_COLORS = ["#2b1b12", "#5a3a22", "#a0662f", "#d9b26a", "#8c8c8c", "#c2412d"] as const;
export const HAIR_STYLES = ["short", "long", "curly", "bun", "none"] as const;
export const SHIRTS = ["#c33a22", "#0f7a74", "#f5b62e", "#15233f", "#7b4bb7", "#3a86d6"] as const;

export interface Avatar {
  skin: string;
  hair: (typeof HAIR_STYLES)[number];
  hairColor: string;
  shirt: string;
  /** Personaje 3D elegido (Kenney Mini Characters). Los avatares anteriores no lo tienen. */
  model?: string;
}

export interface GameState {
  avatar: Avatar | null;
  xp: number;
  badges: string[];
  completed: Record<string, { at: string | null; bestScore: number; plays: number }>;
  position: { x: number; y: number } | null;
}

/** Tipos de error que distingue el juego (y que después ve el profesor). */
export type ErrorType = "ok" | "grammar" | "vocabulary" | "comprehension" | "language" | "unnatural" | "pronunciation";

export type StepKind = "name" | "origin" | "keywords" | "items" | "more";

export interface MissionStep {
  id: string;
  kind: StepKind;
  /** Pregunta del personaje para este paso (la primera abre la conversación). */
  npc: string;
  npcHe: string;
  goal: Bilingual;
  keywords?: string[];
  /** Respuesta si se cumple el objetivo. Admite {name}, {origin}, {items}, {total}. */
  success: string;
  successHe: string;
  retry: string;
  retryHe: string;
  hint: { he: string; es: string; example: string };
}

export interface CatalogItem {
  name: string;
  words: string[];
  price: number;
}

export interface Mission {
  id: string;
  order: number;
  day: number;
  placeId: string;
  status: "draft" | "published";
  /** Nivel del alumno al que apunta la misión: cambia cómo habla el personaje. */
  level?: "A1" | "A2" | "B1" | "B2" | "C1";
  title: Bilingual;
  intro: Bilingual;
  outro: Bilingual;
  /** model: personaje 3D (por ejemplo "female-e"); si falta, se usa el del lugar. */
  npc: { name: string; role: Bilingual; avatar: Avatar; model?: string };
  steps: MissionStep[];
  catalog?: CatalogItem[];
  rewards: { xp: number; badge?: string; unlocks: string[] };
  /** Si la misión la armó el juego a partir de una lección: se juega después de aprobarla. */
  lessonId?: string;
}

export interface NpcMessage {
  text: string;
  he: string;
}

export interface Tip {
  es: string;
  he: string;
}
