import { describe, expect, it } from "vitest";
import { DOOR_RANGE, PLACES, START, STREET, STREET_LENGTH, STREET_ROW, clampX, placeAt, placeNear, startX } from "@/modules/game/places";

describe("la calle", () => {
  it("los lugares van uno al lado del otro, sin superponerse, y entran en la calle", () => {
    for (let i = 1; i < PLACES.length; i++) expect(PLACES[i].x).toBeGreaterThanOrEqual(PLACES[i - 1].x + STREET.facade);
    expect(PLACES.at(-1)!.x + STREET.facade).toBeLessThanOrEqual(STREET_LENGTH);
  });

  it("los primeros lugares de la historia quedan al principio", () => {
    expect(PLACES.slice(0, 2).map((p) => p.id)).toEqual(["casa", "supermercado"]);
  });

  it("se empieza frente a la puerta del propio edificio", () => {
    expect(placeNear(START.x)?.id).toBe("casa");
  });

  it("una puerta está cerca solo dentro del rango", () => {
    const market = PLACES[1];
    expect(placeNear(market.doorX + DOOR_RANGE - 1)?.id).toBe("supermercado");
    expect(placeNear(market.doorX + DOOR_RANGE + 40)).toBeNull();
  });

  it("tocar una fachada indica de qué lugar es", () => {
    expect(placeAt(PLACES[2].x + 10)?.id).toBe(PLACES[2].id);
    expect(placeAt(PLACES[2].x - 10)).toBeNull();
  });

  it("no se puede salir de la calle", () => {
    expect(clampX(-500)).toBeGreaterThan(0);
    expect(clampX(STREET_LENGTH + 500)).toBeLessThan(STREET_LENGTH);
  });

  it("las posiciones del mapa anterior vuelven al inicio; las de la calle se respetan", () => {
    expect(startX({ x: 900, y: 640 })).toBe(START.x);
    expect(startX(null)).toBe(START.x);
    expect(startX({ x: 1500, y: STREET_ROW })).toBe(1500);
  });
});
