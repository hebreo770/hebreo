import type { Bilingual } from "@/modules/academy/types";

/**
 * La ciudad 3D: una avenida a lo largo del eje X, con los lugares de la historia de un lado
 * (vereda norte) y casas del otro. Medidas en metros.
 *
 *   z = -9 ......... frente de los edificios (lugares)
 *   z = -9 a -5 .... vereda norte
 *   z = -5 a  5 .... calle
 *   z =  5 a  9 .... vereda sur
 *   z =  9 ......... frente de las casas
 */
export const CITY = {
  /** Ancho que ocupa cada lugar sobre la avenida. */
  slot: 24,
  /** Espacio antes del primer lugar y después del último. */
  margin: 30,
  road: { half: 5 },
  sidewalk: { inner: 5, outer: 9 },
  /** Zona por donde se puede caminar (de vereda a vereda). */
  walk: { minZ: -8.4, maxZ: 8.4 },
  /** Distancia a la puerta para poder entrar. */
  doorRange: 3.6,
};

export type PlaceKind = "home" | "market" | "cafe" | "park" | "shop" | "hospital" | "office" | "university";

export interface Place {
  id: string;
  /** Cartel en español: la ciudad habla español. */
  sign: string;
  name: Bilingual;
  /** Color del cartel. */
  color: string;
  kind: PlaceKind;
  /** Centro del lugar sobre la avenida. */
  x: number;
  /** Punto frente a la puerta, en la vereda. */
  door: { x: number; z: number };
}

const ORDER: Omit<Place, "x" | "door">[] = [
  { id: "casa", sign: "MI EDIFICIO", name: { es: "Tu edificio", he: "הבניין שלך" }, color: "#7b4bb7", kind: "home" },
  { id: "supermercado", sign: "SUPERMERCADO", name: { es: "Supermercado", he: "סופרמרקט" }, color: "#0f7a74", kind: "market" },
  { id: "cafe", sign: "CAFÉ", name: { es: "Café", he: "בית קפה" }, color: "#a0662f", kind: "cafe" },
  { id: "plaza", sign: "PLAZA", name: { es: "Plaza", he: "כיכר" }, color: "#4f8f3e", kind: "park" },
  { id: "tiendas", sign: "TIENDAS", name: { es: "Tiendas", he: "חנויות" }, color: "#3a86d6", kind: "shop" },
  { id: "hospital", sign: "HOSPITAL", name: { es: "Hospital", he: "בית חולים" }, color: "#c33a22", kind: "hospital" },
  { id: "empleo", sign: "EMPLEO", name: { es: "Oficina de empleo", he: "לשכת תעסוקה" }, color: "#15233f", kind: "office" },
  { id: "universidad", sign: "UNIVERSIDAD", name: { es: "Universidad", he: "אוניברסיטה" }, color: "#15233f", kind: "university" },
];

export const PLACES: Place[] = ORDER.map((place, i) => {
  const x = CITY.margin + i * CITY.slot + CITY.slot / 2;
  return { ...place, x, door: { x, z: -CITY.sidewalk.outer + 0.9 } };
});

/** Largo total de la avenida. */
export const CITY_LENGTH = CITY.margin * 2 + PLACES.length * CITY.slot;

/**
 * La posición se guarda como { x, y }. En la ciudad 3D, y = z + Z_OFFSET (siempre entre 90 y 110),
 * así se distinguen de las posiciones de mapas anteriores, que vuelven al inicio.
 */
const Z_OFFSET = 100;
export const WORLD = { width: CITY_LENGTH, height: 200 };

/** Se empieza frente a la puerta del propio edificio. */
export const START = { x: PLACES[0].door.x, z: PLACES[0].door.z + 2 };

export const placeById = (id: string) => PLACES.find((p) => p.id === id) ?? null;

export const clampPosition = (x: number, z: number) => ({
  x: Math.min(Math.max(x, 4), CITY_LENGTH - 4),
  z: Math.min(Math.max(z, CITY.walk.minZ), CITY.walk.maxZ),
});

/** El lugar cuya puerta está más cerca (dentro de doorRange), o null. */
export function placeNear(x: number, z: number): Place | null {
  let best: Place | null = null;
  let bestDistance = Infinity;
  for (const place of PLACES) {
    const distance = Math.hypot(place.door.x - x, place.door.z - z);
    if (distance <= CITY.doorRange && distance < bestDistance) {
      best = place;
      bestDistance = distance;
    }
  }
  return best;
}

export const toSaved = (p: { x: number; z: number }) => ({ x: p.x, y: p.z + Z_OFFSET });

/** Posición guardada → posición en la ciudad. Las de mapas anteriores vuelven al inicio. */
export function startPosition(saved: { x: number; y: number } | null): { x: number; z: number } {
  if (!saved || saved.y < Z_OFFSET - 10 || saved.y > Z_OFFSET + 10) return START;
  return clampPosition(saved.x, saved.y - Z_OFFSET);
}
