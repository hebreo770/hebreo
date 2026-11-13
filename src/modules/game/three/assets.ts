import type { PlaceKind } from "../places";
import type { Avatar } from "../types";

/**
 * Modelos 3D de Kenney (www.kenney.nl), licencia CC0: libres para usar, también para cobrar.
 * Están en public/game3d. Cada paquete tiene su propia textura (Textures/colormap.png).
 * Escala: 1 unidad del modelo de ciudad = 10 m.
 */
export const BASE = "/game3d";
export const CITY_SCALE = 10;
/** Los personajes miden 0,78 unidades: así quedan de 1,9 m. */
export const CHARACTER_SCALE = 2.4;

export const CHARACTERS = [
  "female-a", "female-b", "female-c", "female-d", "female-e", "female-f",
  "male-a", "male-b", "male-c", "male-d", "male-e", "male-f", "male-g",
] as const;
export type CharacterId = (typeof CHARACTERS)[number];

export const isCharacter = (value: unknown): value is CharacterId => typeof value === "string" && (CHARACTERS as readonly string[]).includes(value);

export const characterUrl = (id: CharacterId) => `${BASE}/characters/character-${id}.glb`;
export const characterPreview = (id: CharacterId) => `${BASE}/characters/previews/character-${id}.png`;

/** Personaje del alumno: el elegido o, en avatares anteriores, uno parecido según el peinado. */
export function playerCharacter(avatar: Avatar): CharacterId {
  if (isCharacter(avatar.model)) return avatar.model;
  return avatar.hair === "long" || avatar.hair === "bun" ? "female-a" : "male-a";
}

/** Personaje de cada lugar cuando la misión no elige uno. */
const PLACE_NPC: Record<string, CharacterId> = {
  casa: "female-e",
  supermercado: "female-b",
  cafe: "male-c",
  plaza: "male-f",
  tiendas: "female-d",
  hospital: "male-d",
  empleo: "male-e",
  universidad: "female-f",
};

/** Personaje elegido para un personaje de misión: el indicado, el del lugar, o uno fijo según el nombre. */
export function npcCharacter(placeId: string, name: string, chosen?: string): CharacterId {
  if (isCharacter(chosen)) return chosen;
  if (PLACE_NPC[placeId]) return PLACE_NPC[placeId];
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return CHARACTERS[hash % CHARACTERS.length];
}

export interface BuildingModel {
  url: string;
  /** Rotación en Y (radianes): el frente de los modelos mira a +Z, hacia la calle. */
  rotation?: number;
  /** Escala propia si el modelo es muy ancho para su lugar. */
  scale?: number;
}

const city = (name: string, scale?: number): BuildingModel => ({ url: `${BASE}/city/${name}.glb`, scale });
const suburb = (name: string): BuildingModel => ({ url: `${BASE}/suburb/${name}.glb` });
export const roads = (name: string) => `${BASE}/roads/${name}.glb`;
export const props = (name: string) => `${BASE}/suburb/${name}.glb`;
export const cityProp = (name: string) => `${BASE}/city/${name}.glb`;

/** Edificio de cada tipo de lugar. La plaza no tiene edificio: se arma con canteros y árboles. */
export const PLACE_BUILDING: Record<Exclude<PlaceKind, "park">, BuildingModel> = {
  home: city("building-c", 11),
  market: city("building-e", 11),
  cafe: city("building-g", 10),
  shop: city("building-k", 9.5),
  hospital: city("building-n", 8.5),
  office: city("building-skyscraper-a", 10),
  university: city("building-j", 9.5),
};

/** Casas del otro lado de la avenida, y edificios de relleno entre lugares. */
export const HOUSES = ["building-type-a", "building-type-c", "building-type-f", "building-type-k", "building-type-m", "building-type-t"].map(suburb);
export const FILLERS = ["building-a", "building-f", "building-h", "building-skyscraper-c"].map((name) => city(name));
