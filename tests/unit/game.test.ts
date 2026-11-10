import { describe, expect, it } from "vitest";
import { MISSIONS } from "../../scripts/content/missions";
import {
  evaluateTurn,
  extractName,
  extractOrigin,
  findItems,
  grammarTip,
  missionScore,
  totalFor,
  unknownRequest,
  type RunContext,
} from "@/modules/game/engine";
import { levelFor, missionAvailable, nextMission, rewardFor, unlockedPlaces } from "@/modules/game/progression";

const [day1, day2] = MISSIONS;
const empty: RunContext = { items: [] };

describe("detección de respuestas", () => {
  it.each([
    ["Me llamo Dana", "Dana", true],
    ["hola, mi nombre es david cohen", "David Cohen", true],
    ["Soy Noa", "Noa", true],
    ["Dana", "Dana", false],
  ])("nombre en «%s»", (text, name, natural) => {
    expect(extractName(text)).toEqual({ name, natural });
  });

  it("«soy de Israel» no es un nombre", () => {
    expect(extractName("soy de Israel").name).toBeNull();
  });

  it.each(["Bien, gracias", "gracias", "hola", "Buenas tardes", "soy de Israel"])("«%s» no es un nombre", (text) => {
    expect(extractName(text).name).toBeNull();
  });

  it("un saludo más el nombre sí cuenta", () => {
    expect(extractName("Hola, Dana")).toEqual({ name: "Dana", natural: false });
  });

  it.each([
    ["Soy de Israel", "Israel"],
    ["vengo de Tel Aviv", "Tel Aviv"],
    ["de haifa", "Haifa"],
    ["Jerusalén", "Jerusalen"],
    ["Nací en Haifa pero viví en Tel Aviv", "Haifa"],
    ["Soy de Netanya y ahora vivo acá", "Netanya"],
  ])("origen en «%s»", (text, origin) => {
    expect(extractOrigin(text).origin).toBe(origin);
  });

  it("encuentra productos con o sin tilde", () => {
    expect(findItems("Quiero agua, pan y cafe por favor", day2.catalog!)).toEqual(["agua", "pan", "café"]);
  });

  it("detecta un producto que no existe", () => {
    expect(unknownRequest("Quiero una pizza", day2.catalog!)).toBe("pizza");
    expect(unknownRequest("Quiero agua", day2.catalog!)).toBeNull();
  });

  it("calcula el total en pesos", () => {
    expect(totalFor(["agua", "pan"], day2.catalog!)).toBe("2.100");
  });
});

describe("correcciones amables", () => {
  it("yo querer → quiero", () => {
    expect(grammarTip("Yo querer comprar agua")?.es).toContain("«quiero»");
  });
  it("edad con ser → tener", () => {
    expect(grammarTip("soy 25 años")?.es).toContain("tener");
  });
  it("no corrige lo que está bien", () => {
    expect(grammarTip("Quiero comprar agua")).toBeNull();
  });
});

describe("turnos de la misión", () => {
  const pedido = day2.steps[0];

  it("el ejemplo del proyecto: «Yo querer comprar agua»", () => {
    const result = evaluateTurn(day2, pedido, "Yo querer comprar agua", empty, 0);
    expect(result.advanced).toBe(true);
    expect(result.errorType).toBe("grammar");
    expect(result.reply.text).toBe("¡Perfecto! Entonces querés agua. ¿Algo más?");
    expect(result.tip?.he).toContain("quiero");
  });

  it("respuesta correcta y natural", () => {
    const result = evaluateTurn(day2, pedido, "Quiero agua y pan, por favor", empty, 0);
    expect(result.errorType).toBe("ok");
    expect(result.tip).toBeNull();
    expect(result.context.items).toEqual(["agua", "pan"]);
  });

  it("correcta pero poco natural", () => {
    const result = evaluateTurn(day2, pedido, "agua", empty, 0);
    expect(result.advanced).toBe(true);
    expect(result.errorType).toBe("unnatural");
  });

  it("vocabulario: algo que no venden", () => {
    const result = evaluateTurn(day2, pedido, "Quiero una pizza", empty, 0);
    expect(result.advanced).toBe(false);
    expect(result.errorType).toBe("vocabulary");
    expect(result.reply.text).toContain("no tenemos pizza");
  });

  it("comprensión: no responde a lo que se pregunta, y la ayuda aparece al segundo intento", () => {
    const first = evaluateTurn(day2, pedido, "hace calor hoy", empty, 0);
    expect(first.errorType).toBe("comprehension");
    expect(first.autoHint).toBe(false);
    expect(evaluateTurn(day2, pedido, "no sé", empty, 1).autoHint).toBe(true);
  });

  it("si escribe en hebreo, el personaje pide español", () => {
    const result = evaluateTurn(day2, pedido, "אני רוצה מים", empty, 0);
    expect(result.errorType).toBe("language");
    expect(result.reply.text).toContain("español");
  });

  it("«algo más» acepta agregar productos y calcula el total", () => {
    const ctx = { items: ["agua"] };
    const result = evaluateTurn(day2, day2.steps[1], "Sí, también leche", ctx, 0);
    expect(result.advanced).toBe(true);
    expect(result.reply.text).toBe("Perfecto, agrego leche. Son 2.000 pesos. ¿Pagás en efectivo o con tarjeta?");
    const done = evaluateTurn(day2, day2.steps[1], "No, nada más, gracias", ctx, 0);
    expect(done.reply.text).toBe("Bueno. Son 900 pesos. ¿Pagás en efectivo o con tarjeta?");
  });

  it("usa el nombre en la respuesta de Rosa", () => {
    const result = evaluateTurn(day1, day1.steps[0], "Me llamo Dana", empty, 0);
    expect(result.reply.text).toContain("¡Mucho gusto, Dana!");
  });
});

describe("progreso y recompensas", () => {
  it("niveles cada 100 puntos", () => {
    expect(levelFor(0)).toMatchObject({ level: 1, inLevel: 0 });
    expect(levelFor(150)).toMatchObject({ level: 2, inLevel: 50 });
  });

  it("el supermercado se abre al terminar el día 1", () => {
    expect(unlockedPlaces({ completed: {} }, MISSIONS).has("supermercado")).toBe(false);
    expect(missionAvailable(day2, { completed: {} }, MISSIONS)).toBe(false);
    const after = { completed: { [day1.id]: { at: null, bestScore: 100, plays: 1 } } };
    expect(unlockedPlaces(after, MISSIONS).has("supermercado")).toBe(true);
    expect(nextMission(after, MISSIONS)?.id).toBe(day2.id);
  });

  it("solo la primera vez da experiencia y la perfección da un extra", () => {
    expect(rewardFor(day1, true, 100, false)).toEqual({ xp: 70, badges: ["first_conversation", "no_help"] });
    expect(rewardFor(day1, true, 83, true)).toEqual({ xp: 50, badges: ["first_conversation"] });
    expect(rewardFor(day1, false, 100, false)).toEqual({ xp: 0, badges: [] });
  });

  it("puntaje de la misión", () => {
    expect(missionScore([true, true, false, true])).toBe(88);
  });
});
