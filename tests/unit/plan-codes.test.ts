import { describe, expect, it } from "vitest";
import { newPlanCode, normalizePlanCode, normalizeWhatsapp, whatsappLink } from "@/modules/billing/codes";

describe("códigos de canje", () => {
  it("genera códigos XXXX-XXXX-XXXX sin letras que se confunden", () => {
    for (let i = 0; i < 200; i++) {
      const code = newPlanCode();
      expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
    }
  });

  it("dos códigos seguidos no se repiten", () => {
    const codes = new Set(Array.from({ length: 500 }, () => newPlanCode()));
    expect(codes.size).toBe(500);
  });

  it("acepta minúsculas, espacios y guiones de más", () => {
    expect(normalizePlanCode(" abcd efgh jkmn ")).toBe("ABCD-EFGH-JKMN");
    expect(normalizePlanCode("abcd--efgh-jkmn")).toBe("ABCD-EFGH-JKMN");
  });

  it("rechaza largos incorrectos y letras que no existen (0, O, 1, I)", () => {
    expect(normalizePlanCode("ABCD-EFGH-JKM")).toBeNull();
    expect(normalizePlanCode("ABCD-EFGH-JKM0")).toBeNull();
    expect(normalizePlanCode("ABCD-EFGH-JKMI")).toBeNull();
    expect(normalizePlanCode("")).toBeNull();
  });
});

describe("WhatsApp", () => {
  it("deja solo los dígitos del número", () => {
    expect(normalizeWhatsapp("+972 (50) 123-4567")).toBe("972501234567");
    expect(normalizeWhatsapp("")).toBe("");
    expect(normalizeWhatsapp("123")).toBeNull();
    expect(normalizeWhatsapp("+54 9 11 abc")).toBeNull();
  });

  it("arma el enlace con el mensaje codificado", () => {
    expect(whatsappLink("972501234567", "Hola, quiero el plan Academia (US$ 25)")).toBe(
      "https://wa.me/972501234567?text=Hola%2C%20quiero%20el%20plan%20Academia%20(US%24%2025)",
    );
  });
});
