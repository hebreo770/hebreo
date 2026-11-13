import { describe, expect, it } from "vitest";
import { evaluateTurn } from "@/modules/game/engine";
import { assembleMissions, cityReady, emptyCity, keywordsFrom, missionFromLesson, toLessonCity, type LessonCity } from "@/modules/game/lessonMissions";
import { unlockedPlaces } from "@/modules/game/progression";
import type { Mission } from "@/modules/game/types";

const cafe: LessonCity = {
  enabled: true,
  placeId: "cafe",
  npcName: "Lucas",
  npcRole: { es: "Mozo del café", he: "מלצר" },
  npcModel: "",
  intro: { es: "Tenés sed y entrás al café.", he: "" },
  outro: { es: "¡Disfrutá tu café! Volvé cuando quieras.", he: "" },
  steps: [
    { npc: "¡Hola! ¿Qué te sirvo?", npcHe: "שלום! מה להגיש?", goal: { es: "Pedí un café", he: "הזמינו קפה" }, answer: "Quiero un café con leche, por favor", keywords: [] },
    { npc: "¿Algo más?", npcHe: "", goal: { es: "Respondé", he: "" }, answer: "No, gracias", keywords: ["no", "nada"] },
  ],
};

const written: Mission = {
  id: "dia-1", order: 1, day: 1, placeId: "casa", status: "published", title: { es: "Día 1", he: "יום 1" },
  intro: { es: "", he: "" }, outro: { es: "", he: "" }, npc: { name: "Rosa", role: { es: "", he: "" }, avatar: { skin: "", hair: "short", hairColor: "", shirt: "" } },
  steps: [], rewards: { xp: 50, unlocks: ["supermercado"] },
};

describe("misiones que se arman con las lecciones", () => {
  it("toma las palabras importantes de la respuesta de ejemplo", () => {
    expect(keywordsFrom("Quiero un café con leche, por favor")).toEqual(["quiero", "cafe", "leche"]);
  });

  it("solo arma la misión si tiene lugar, personaje y al menos un intercambio completo", () => {
    expect(cityReady(cafe)).toBe(true);
    expect(cityReady({ ...cafe, enabled: false })).toBe(false);
    expect(cityReady({ ...cafe, npcName: " " })).toBe(false);
    expect(cityReady({ ...cafe, steps: [{ ...cafe.steps[0], answer: "" }] })).toBe(false);
    expect(cityReady(emptyCity())).toBe(false);
  });

  it("la conversación encadena lo que dice el personaje y ofrece ayuda con el ejemplo", () => {
    const mission = missionFromLesson({ id: "l7", title: { es: "En el café", he: "בבית הקפה" }, city: cafe, position: 7 });
    expect(mission.id).toBe("leccion-l7");
    expect(mission.lessonId).toBe("l7");
    expect(mission.steps[0].success).toBe("¡Muy bien! ¿Algo más?");
    expect(mission.steps[1].success).toBe("¡Perfecto! ¡Disfrutá tu café!");
    expect(mission.steps[0].hint.example).toBe("Quiero un café con leche, por favor");
    expect(mission.steps[1].npcHe).toBe("¿Algo más?");
    expect(mission.intro.he).toBe("Tenés sed y entrás al café.");
  });

  it("el motor acepta la respuesta y corrige con naturalidad", () => {
    const mission = missionFromLesson({ id: "l7", title: { es: "En el café", he: "" }, city: cafe, position: 7 });
    const ok = evaluateTurn(mission, mission.steps[0], "Un café con leche", { items: [] }, 0);
    expect(ok.advanced).toBe(true);
    const wrong = evaluateTurn(mission, mission.steps[0], "Hola", { items: [] }, 0);
    expect(wrong.advanced).toBe(false);
    expect(wrong.reply.text).toContain("¿Qué te sirvo?");
    const grammar = evaluateTurn(mission, mission.steps[0], "Yo querer café", { items: [] }, 0);
    expect(grammar.tip?.es).toContain("quiero");
  });

  it("numera los días después de la historia y cada misión abre el lugar de la siguiente", () => {
    const lessonMission = missionFromLesson({ id: "l7", title: { es: "En el café", he: "בבית הקפה" }, city: cafe, position: 7 });
    const all = assembleMissions([written], [lessonMission]);
    expect(all.map((m) => m.id)).toEqual(["dia-1", "leccion-l7"]);
    expect(all[1].day).toBe(2);
    expect(all[1].title.es).toBe("Día 2 · En el café");
    expect(all[0].rewards.unlocks).toEqual(["supermercado", "cafe"]);
    // No toca los objetos originales (están en caché).
    expect(written.rewards.unlocks).toEqual(["supermercado"]);
    const open = unlockedPlaces({ completed: { "dia-1": { at: null, bestScore: 100, plays: 1 } } }, all);
    expect(open.has("cafe")).toBe(true);
  });

  it("lee lo guardado en la base aunque falten campos", () => {
    expect(toLessonCity(null)).toBeNull();
    const city = toLessonCity({ enabled: true, placeId: "cafe", steps: [{ npc: "Hola" }] })!;
    expect(city.npcRole).toEqual({ es: "", he: "" });
    expect(city.steps[0]).toEqual({ npc: "Hola", npcHe: "", goal: { es: "", he: "" }, answer: "", keywords: [] });
  });
});
