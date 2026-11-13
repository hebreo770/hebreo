import { describe, expect, it } from "vitest";
import { CITY, CITY_LENGTH, PLACES, START, clampPosition, placeNear, startPosition, toSaved } from "@/modules/game/places";
import { CHARACTERS, isCharacter, npcCharacter, playerCharacter } from "@/modules/game/three/assets";

describe("la ciudad 3D", () => {
  it("los lugares van uno al lado del otro y entran en la avenida", () => {
    for (let i = 1; i < PLACES.length; i++) expect(PLACES[i].x - PLACES[i - 1].x).toBe(CITY.slot);
    expect(PLACES.at(-1)!.x + CITY.slot / 2).toBeLessThanOrEqual(CITY_LENGTH);
  });

  it("los primeros lugares de la historia quedan al principio", () => {
    expect(PLACES.slice(0, 2).map((p) => p.id)).toEqual(["casa", "supermercado"]);
  });

  it("se empieza frente a la puerta del propio edificio", () => {
    expect(placeNear(START.x, START.z)?.id).toBe("casa");
  });

  it("una puerta está cerca solo dentro del rango", () => {
    const market = PLACES[1];
    expect(placeNear(market.door.x + CITY.doorRange - 0.5, market.door.z)?.id).toBe("supermercado");
    expect(placeNear(market.door.x + CITY.doorRange + 2, market.door.z)).toBeNull();
  });

  it("no se puede salir de las veredas ni de la avenida", () => {
    const p = clampPosition(-50, 40);
    expect(p.x).toBeGreaterThan(0);
    expect(p.z).toBe(CITY.walk.maxZ);
    expect(clampPosition(CITY_LENGTH + 50, -40).z).toBe(CITY.walk.minZ);
  });

  it("la posición se guarda y se recupera; las de mapas anteriores vuelven al inicio", () => {
    const saved = toSaved({ x: 120, z: -3 });
    expect(startPosition(saved)).toEqual({ x: 120, z: -3 });
    expect(startPosition({ x: 900, y: 640 })).toEqual(START);
    expect(startPosition({ x: 1500, y: 1 })).toEqual(START);
    expect(startPosition(null)).toEqual(START);
  });
});

describe("personajes 3D", () => {
  it("el alumno usa el personaje que eligió; los avatares viejos reciben uno parecido", () => {
    expect(playerCharacter({ skin: "#fff", hair: "short", hairColor: "#000", shirt: "#000", model: "male-c" })).toBe("male-c");
    expect(playerCharacter({ skin: "#fff", hair: "long", hairColor: "#000", shirt: "#000" })).toBe("female-a");
    expect(playerCharacter({ skin: "#fff", hair: "short", hairColor: "#000", shirt: "#000", model: "dragón" })).toBe("male-a");
  });

  it("cada personaje de misión tiene un modelo válido", () => {
    expect(npcCharacter("casa", "Rosa")).toBe("female-e");
    expect(npcCharacter("casa", "Rosa", "male-b")).toBe("male-b");
    expect(isCharacter(npcCharacter("lugar-nuevo", "Lucía"))).toBe(true);
    expect(npcCharacter("lugar-nuevo", "Lucía")).toBe(npcCharacter("lugar-nuevo", "Lucía"));
    expect(CHARACTERS.length).toBeGreaterThan(10);
  });
});
