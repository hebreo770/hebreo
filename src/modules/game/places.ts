import type { Bilingual } from "@/modules/academy/types";

/** Plano de la ciudad. Coordenadas en píxeles del mundo del juego. */
export const WORLD = { width: 1600, height: 1100 };

export const STREETS = {
  horizontal: { y: 520, height: 80 },
  vertical: { x: 760, width: 80 },
};

export interface Place {
  id: string;
  /** Cartel en español: la ciudad habla español. */
  sign: string;
  name: Bilingual;
  x: number;
  y: number;
  width: number;
  height: number;
  /** La puerta da a la vereda de la calle principal. */
  door: { x: number; y: number };
  roof: number;
  wall: number;
  kind: "building" | "park";
}

const TOP = 200;
const BOTTOM = 680;

function building(id: string, sign: string, name: Bilingual, x: number, row: "top" | "bottom", roof: number, wall: number, kind: Place["kind"] = "building"): Place {
  const width = 220;
  const height = 240;
  const y = row === "top" ? TOP : BOTTOM;
  return {
    id, sign, name, x, y, width, height, roof, wall, kind,
    door: { x: x + width / 2, y: row === "top" ? y + height + 20 : y - 20 },
  };
}

export const PLACES: Place[] = [
  building("casa", "MI EDIFICIO", { es: "Tu edificio", he: "הבניין שלך" }, 140, "top", 0x7b4bb7, 0xf3e7d3),
  building("tiendas", "TIENDAS", { es: "Tiendas", he: "חנויות" }, 440, "top", 0x3a86d6, 0xf7efe0),
  building("supermercado", "SUPERMERCADO", { es: "Supermercado", he: "סופרמרקט" }, 900, "top", 0x0f7a74, 0xf3ead8),
  building("hospital", "HOSPITAL", { es: "Hospital", he: "בית חולים" }, 1240, "top", 0xc33a22, 0xffffff),
  building("empleo", "OFICINA DE EMPLEO", { es: "Oficina de empleo", he: "לשכת תעסוקה" }, 140, "bottom", 0x15233f, 0xeee4d0),
  building("cafe", "CAFÉ", { es: "Café", he: "בית קפה" }, 440, "bottom", 0xa0662f, 0xf7e6c9),
  building("plaza", "PLAZA", { es: "Plaza", he: "כיכר" }, 900, "bottom", 0x5c9e4a, 0x8cc26e, "park"),
  building("universidad", "UNIVERSIDAD", { es: "Universidad", he: "אוניברסיטה" }, 1240, "bottom", 0x15233f, 0xf2ece0),
];

export const START = { x: PLACES[0].door.x, y: PLACES[0].door.y + 30 };

export const placeById = (id: string) => PLACES.find((p) => p.id === id) ?? null;

/** Rectángulos que el personaje no puede atravesar. */
export const OBSTACLES = PLACES.map((p) => ({ x: p.x, y: p.y, width: p.width, height: p.height }));
