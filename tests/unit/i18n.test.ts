import { describe, expect, it } from "vitest";
import { negotiateLocale, swapLocaleInPath } from "@/modules/i18n/config";
import { formatMessage, pickMessages, placeholdersOf } from "@/modules/i18n/format";
import { DEFAULT_MESSAGES } from "@/modules/i18n/messages";

describe("archivos de traducción", () => {
  const { es, he } = DEFAULT_MESSAGES;

  it("hebreo y español tienen exactamente las mismas claves", () => {
    expect(Object.keys(he).sort()).toEqual(Object.keys(es).sort());
  });

  it("ningún texto está vacío", () => {
    for (const messages of [es, he]) {
      for (const [key, value] of Object.entries(messages)) expect(value.trim(), key).not.toBe("");
    }
  });

  it("cada traducción conserva los mismos marcadores", () => {
    for (const key of Object.keys(es) as (keyof typeof es)[]) {
      expect(placeholdersOf(he[key]), key).toEqual(placeholdersOf(es[key]));
    }
  });
});

describe("elección de idioma", () => {
  it.each([
    ["he-IL,he;q=0.9,en;q=0.8", "he"],
    ["es-AR,es;q=0.9", "es"],
    ["en-US,es;q=0.5,he;q=0.9", "he"],
    ["iw", "he"],
    ["en-US,en;q=0.9", "he"],
    ["es;q=0,he;q=0", "he"],
  ])("%s elige %s", (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });

  it("sin cabecera usa el idioma por defecto", () => {
    expect(negotiateLocale(null)).toBe("he");
  });

  it("cambia el idioma dentro de la ruta", () => {
    expect(swapLocaleInPath("/es/panel/perfil", "he")).toBe("/he/panel/perfil");
    expect(swapLocaleInPath("/he", "es")).toBe("/es");
    expect(swapLocaleInPath("/", "es")).toBe("/es");
  });
});

describe("formato de textos", () => {
  it("completa marcadores y respeta los desconocidos", () => {
    expect(formatMessage("Hola {name}, {x}", { name: "Dana" })).toBe("Hola Dana, {x}");
  });

  it("filtra por sección", () => {
    expect(pickMessages({ "a.b": "1", "c.d": "2" }, "a.")).toEqual({ "a.b": "1" });
  });
});
