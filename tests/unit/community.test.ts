import { describe, expect, it } from "vitest";
import {
  AUTO_HIDE_REPORTS,
  LIMITS,
  checkAlias,
  checkText,
  fingerprint,
  isBlockedBetween,
  isMuted,
  nextCounter,
  pairId,
} from "@/modules/community/rules";
import { ALWAYS_OPEN, unlockedPlaces } from "@/modules/game/progression";

describe("texto de publicaciones y mensajes", () => {
  it("acepta español con errores de principiante", () => {
    expect(checkText("Yo querer practicar español con vos", "post")).toEqual({ ok: true, text: "Yo querer practicar español con vos" });
  });

  it("ordena los espacios", () => {
    expect(checkText("  Hola   a todos \n\n\n\n¿Cómo están?  ", "post")).toEqual({ ok: true, text: "Hola a todos\n\n¿Cómo están?" });
  });

  it.each(["Mirá www.ofertas.com", "Entrá a https://algo.io", "visitá promo.ly ya"])("rechaza enlaces: «%s»", (text) => {
    expect(checkText(text, "post")).toEqual({ ok: false, error: "community.errorLink" });
    expect(checkText(text, "message")).toEqual({ ok: false, error: "community.errorLink" });
  });

  it.each(["Escribime a dana@mail.com", "Mi teléfono es 054-123 4567", "+972 54 1234567"])("protege datos de contacto en lo público: «%s»", (text) => {
    expect(checkText(text, "post")).toEqual({ ok: false, error: "community.errorContact" });
    expect(checkText(text, "comment")).toEqual({ ok: false, error: "community.errorContact" });
  });

  it("en un mensaje privado se puede pasar un teléfono o un correo, pero nunca un enlace", () => {
    expect(checkText("Mi número es 054 123 4567", "message").ok).toBe(true);
    expect(checkText("Escribime a dana@mail.com", "message").ok).toBe(true);
  });

  it("los números cortos no son teléfonos", () => {
    expect(checkText("Tengo 25 años y vivo en el piso 3", "post").ok).toBe(true);
  });

  it("en la plaza se escribe en español", () => {
    expect(checkText("שלום לכולם", "post")).toEqual({ ok: false, error: "community.errorSpanish" });
    expect(checkText("Hola, ¿cómo se dice שלום?", "post").ok).toBe(true);
    // En privado, cada uno decide.
    expect(checkText("שלום", "message").ok).toBe(true);
  });

  it("vacío, largo y repetido", () => {
    expect(checkText("  ", "comment")).toEqual({ ok: false, error: "community.errorEmpty" });
    expect(checkText("a".repeat(301), "comment")).toEqual({ ok: false, error: "community.errorTooLong" });
    expect(checkText("Holaaaaaaaaaaaaa", "post")).toEqual({ ok: false, error: "community.errorRepeated" });
  });

  it("la presentación y el mensaje de invitación pueden quedar vacíos", () => {
    expect(checkText("", "bio")).toEqual({ ok: true, text: "" });
    expect(checkText("", "request")).toEqual({ ok: true, text: "" });
  });

  it("detecta el mismo texto aunque cambien tildes y signos", () => {
    expect(fingerprint("¡Hola, cómo estás!")).toBe(fingerprint("hola como estas"));
  });
});

describe("nombre visible", () => {
  it.each([["Dana", "Dana"], ["  Noa   Levi ", "Noa Levi"], ["דנה", "דנה"], ["dani_23", "dani_23"]])("acepta «%s»", (raw, alias) => {
    expect(checkAlias(raw)).toBe(alias);
  });
  it.each(["A", "x".repeat(31), "promo.com", "<script>", "Dana 0541234567"])("rechaza «%s»", (raw) => {
    expect(checkAlias(raw)).toBeNull();
  });
});

describe("límites contra el spam", () => {
  const now = 1_000_000_000;

  it("deja publicar hasta el máximo por hora", () => {
    let state: { windowStart: number; count: number } | undefined;
    for (let i = 0; i < LIMITS.post.max; i++) {
      const result = nextCounter(state, "post", now + i, `texto ${i}`);
      expect(result.ok).toBe(true);
      if (result.ok) state = result.value;
    }
    expect(nextCounter(state, "post", now + 10, "otro texto")).toEqual({ ok: false, error: "limit" });
  });

  it("pasada la hora, vuelve a empezar", () => {
    const full = { windowStart: now, count: LIMITS.post.max };
    expect(nextCounter(full, "post", now + LIMITS.post.windowSec * 1000, "nuevo").ok).toBe(true);
  });

  it("no deja repetir el mismo texto dentro de la ventana", () => {
    const first = nextCounter(undefined, "comment", now, "¡Muy bien!");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(nextCounter(first.value, "comment", now + 5, "muy bien")).toEqual({ ok: false, error: "duplicate" });
    expect(nextCounter(first.value, "comment", now + 5, "¡Excelente!").ok).toBe(true);
  });
});

describe("privacidad y moderación", () => {
  it("la conversación entre dos personas tiene el mismo identificador para las dos", () => {
    expect(pairId("b", "a")).toBe(pairId("a", "b"));
  });

  it("un bloqueo corta el contacto en las dos direcciones", () => {
    const ana = { uid: "ana", blocked: ["beto"] };
    const beto = { uid: "beto", blocked: [] };
    expect(isBlockedBetween(ana, beto)).toBe(true);
    expect(isBlockedBetween(beto, ana)).toBe(true);
    expect(isBlockedBetween(beto, { uid: "caro", blocked: [] })).toBe(false);
  });

  it("un límite temporal vence solo", () => {
    const now = Date.parse("2026-11-10T12:00:00Z");
    expect(isMuted({ status: "muted", mutedUntil: "2026-11-11T12:00:00Z" }, now)).toBe(true);
    expect(isMuted({ status: "muted", mutedUntil: "2026-11-09T12:00:00Z" }, now)).toBe(false);
    expect(isMuted({ status: "muted", mutedUntil: null }, now)).toBe(true);
    expect(isMuted({ status: "active", mutedUntil: null }, now)).toBe(false);
  });

  it("hacen falta varios reportes para ocultar algo solo", () => {
    expect(AUTO_HIDE_REPORTS).toBeGreaterThanOrEqual(3);
  });

  it("la plaza de la ciudad está abierta desde el principio", () => {
    expect(ALWAYS_OPEN).toContain("plaza");
    expect(unlockedPlaces({ completed: {} }, []).has("plaza")).toBe(true);
  });
});
