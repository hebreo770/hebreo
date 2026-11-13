import type { Bilingual } from "@/modules/academy/types";

/**
 * La ciudad es una calle larga vista de costado. Las medidas están en "unidades de calle":
 * la escena mide STREET.height de alto y se escala al tamaño de la pantalla.
 */
export const STREET = {
  /** Alto de la escena. */
  height: 600,
  /** Línea de la vereda: donde apoyan los pies de los personajes. */
  ground: 470,
  /** Ancho de cada fachada y espacio entre fachadas. */
  facade: 360,
  gap: 90,
  /** Margen antes del primer lugar y después del último. */
  margin: 260,
};

export interface Place {
  id: string;
  /** Cartel en español: la ciudad habla español. */
  sign: string;
  name: Bilingual;
  /** Colores de la fachada. */
  color: string;
  accent: string;
  kind: "home" | "shop" | "market" | "cafe" | "park" | "hospital" | "office" | "university";
  /** Borde izquierdo de la fachada, en unidades de calle. */
  x: number;
  /** Centro de la puerta. */
  doorX: number;
}

/** Orden de la calle: los primeros lugares de la historia quedan cerca del inicio. */
const ORDER: Omit<Place, "x" | "doorX">[] = [
  { id: "casa", sign: "MI EDIFICIO", name: { es: "Tu edificio", he: "הבניין שלך" }, color: "#e8d6f2", accent: "#7b4bb7", kind: "home" },
  { id: "supermercado", sign: "SUPERMERCADO", name: { es: "Supermercado", he: "סופרמרקט" }, color: "#d9efe9", accent: "#0f7a74", kind: "market" },
  { id: "cafe", sign: "CAFÉ", name: { es: "Café", he: "בית קפה" }, color: "#f6e1c4", accent: "#a0662f", kind: "cafe" },
  { id: "plaza", sign: "PLAZA", name: { es: "Plaza", he: "כיכר" }, color: "#cfe7bf", accent: "#4f8f3e", kind: "park" },
  { id: "tiendas", sign: "TIENDAS", name: { es: "Tiendas", he: "חנויות" }, color: "#dbe8f7", accent: "#3a86d6", kind: "shop" },
  { id: "hospital", sign: "HOSPITAL", name: { es: "Hospital", he: "בית חולים" }, color: "#ffffff", accent: "#c33a22", kind: "hospital" },
  { id: "empleo", sign: "OFICINA DE EMPLEO", name: { es: "Oficina de empleo", he: "לשכת תעסוקה" }, color: "#e6e9f0", accent: "#15233f", kind: "office" },
  { id: "universidad", sign: "UNIVERSIDAD", name: { es: "Universidad", he: "אוניברסיטה" }, color: "#f2ece0", accent: "#15233f", kind: "university" },
];

export const PLACES: Place[] = ORDER.map((place, i) => {
  const x = STREET.margin + i * (STREET.facade + STREET.gap);
  return { ...place, x, doorX: x + STREET.facade / 2 };
});

/** Largo total de la calle. */
export const STREET_LENGTH = STREET.margin * 2 + PLACES.length * STREET.facade + (PLACES.length - 1) * STREET.gap;

/** Medidas que acepta el servidor al guardar la posición. y = 1 marca una posición de la calle nueva. */
export const WORLD = { width: STREET_LENGTH, height: STREET.height };
export const STREET_ROW = 1;

/** Se empieza frente a la puerta del propio edificio. */
export const START = { x: PLACES[0].doorX, y: STREET_ROW };

/** Distancia a la puerta para poder entrar. */
export const DOOR_RANGE = 80;

export const placeById = (id: string) => PLACES.find((p) => p.id === id) ?? null;

export const clampX = (x: number) => Math.min(Math.max(x, 60), STREET_LENGTH - 60);

/** El lugar cuya puerta está a menos de DOOR_RANGE, o null. */
export function placeNear(x: number): Place | null {
  let best: Place | null = null;
  for (const place of PLACES) {
    const distance = Math.abs(place.doorX - x);
    if (distance <= DOOR_RANGE && (!best || distance < Math.abs(best.doorX - x))) best = place;
  }
  return best;
}

/** Lugar cuya fachada contiene la posición x (para tocar un edificio y caminar hasta él). */
export function placeAt(x: number): Place | null {
  return PLACES.find((p) => x >= p.x && x <= p.x + STREET.facade) ?? null;
}

/** Posición guardada: las del mapa anterior (vista desde arriba) no sirven y se vuelve al inicio. */
export function startX(saved: { x: number; y: number } | null): number {
  return saved && saved.y === STREET_ROW ? clampX(saved.x) : START.x;
}
