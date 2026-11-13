import { describe, expect, it } from "vitest";
import { computeCourseAccess, type CourseTree } from "@/modules/academy/access";
import { DEFAULT_QUIZ } from "@/modules/academy/types";
import { callsLeft, extendEnd, formatPrice, isActive, missionAllowed, monthKey, monthlyEquivalent, weekAllowed, FREE_FALLBACK } from "@/modules/billing/rules";
import { isCertificateCode, newCertificateCode } from "@/modules/certificates/code";
import { DEFAULT_PREFS, mergePrefs, wants } from "@/modules/notify/types";
import { PLANS } from "../../scripts/content/plans";

const now = Date.parse("2026-11-10T12:00:00Z");

describe("suscripciones", () => {
  it("vigente hasta la fecha de fin", () => {
    expect(isActive({ planId: "a", status: "active", endsAt: "2026-12-01T00:00:00Z" }, now)).toBe(true);
    expect(isActive({ planId: "a", status: "active", endsAt: "2026-11-01T00:00:00Z" }, now)).toBe(false);
    expect(isActive({ planId: "a", status: "cancelled", endsAt: null }, now)).toBe(false);
    expect(isActive(null, now)).toBe(false);
  });

  it("renovar suma los días al final si todavía estaba vigente", () => {
    expect(extendEnd("2026-11-20T12:00:00.000Z", 30, now)).toBe("2026-12-20T12:00:00.000Z");
    expect(extendEnd("2026-11-01T12:00:00.000Z", 30, now)).toBe("2026-12-10T12:00:00.000Z");
    expect(extendEnd(null, 1, now)).toBe("2026-11-11T12:00:00.000Z");
  });

  it("precio mensual para comparar e informar ingresos", () => {
    expect(monthlyEquivalent(30, "month")).toBe(30);
    expect(monthlyEquivalent(90, "quarter")).toBe(30);
    expect(monthlyEquivalent(240, "year")).toBe(20);
    expect(monthlyEquivalent(100, "once")).toBe(0);
  });

  it("formatea precios en cada moneda", () => {
    expect(formatPrice(25, "USD", "es")).toMatch(/25/);
    expect(formatPrice(99.5, "ILS", "he")).toMatch(/99[.,]5/);
  });
});

describe("límites del plan", () => {
  it("el plan gratuito abre la primera semana y los dos primeros días", () => {
    expect(weekAllowed(0, FREE_FALLBACK)).toBe(true);
    expect(weekAllowed(1, FREE_FALLBACK)).toBe(false);
    expect(missionAllowed(2, FREE_FALLBACK)).toBe(true);
    expect(missionAllowed(3, FREE_FALLBACK)).toBe(false);
    expect(weekAllowed(20, { ...FREE_FALLBACK, courseWeeks: null })).toBe(true);
  });

  it("cuenta las llamadas del mes", () => {
    expect(callsLeft({ ...FREE_FALLBACK, callsPerMonth: 4 }, 3)).toBe(1);
    expect(callsLeft({ ...FREE_FALLBACK, callsPerMonth: 4 }, 6)).toBe(0);
    expect(monthKey("2026-11-30T23:00:00Z")).toBe("2026-11");
  });

  it("la semana fuera del plan queda cerrada, pero el profesor puede abrirla", () => {
    const lesson = (id: string, weekId: string) => ({
      id, courseId: "c", weekId, order: 1, title: { es: id, he: id }, description: { es: "", he: "" },
      videoId: null, materials: [], status: "published" as const, quiz: DEFAULT_QUIZ, city: null,
    });
    const tree: CourseTree = {
      course: { id: "c", level: "A1", title: { es: "C", he: "C" }, description: { es: "", he: "" }, status: "published", unlockMode: "auto", requireVideo: false, requirePass: false, order: 1 } as CourseTree["course"],
      weeks: [
        { id: "w1", courseId: "c", order: 1, title: { es: "1", he: "1" }, status: "published" },
        { id: "w2", courseId: "c", order: 2, title: { es: "2", he: "2" }, status: "published" },
      ] as CourseTree["weeks"],
      lessons: [lesson("l1", "w1"), lesson("l2", "w2")],
    };
    const free = computeCourseAccess(tree, new Map(), {}, false, 1);
    expect(free.weeks[1]).toMatchObject({ unlocked: false, planLocked: true });
    const paid = computeCourseAccess(tree, new Map(), {}, false, null);
    expect(paid.weeks[1].planLocked).toBe(false);
    const teacherOpened = computeCourseAccess(tree, new Map(), { w2: "unlocked" }, false, 1);
    expect(teacherOpened.weeks[1]).toMatchObject({ unlocked: true, planLocked: false });
  });

  it("los planes iniciales no traen precios inventados", () => {
    for (const plan of PLANS) {
      if (plan.isDefault) expect(plan).toMatchObject({ price: 0, status: "published" });
      else expect(plan).toMatchObject({ price: null, status: "draft" });
    }
    expect(PLANS.filter((p) => p.isDefault)).toHaveLength(1);
  });
});

describe("preferencias de avisos", () => {
  it("por defecto todo llega al sitio y lo importante también por correo", () => {
    expect(wants(DEFAULT_PREFS, "call_reminder", "email")).toBe(true);
    expect(wants(DEFAULT_PREFS, "badge_earned", "email")).toBe(false);
    expect(wants(DEFAULT_PREFS, "badge_earned", "inApp")).toBe(true);
  });

  it("respeta lo que eligió la persona e ignora valores raros", () => {
    const prefs = mergePrefs({ calls: { email: false }, achievements: { inApp: "sí" }, otra: { inApp: false } });
    expect(wants(prefs, "call_booked", "email")).toBe(false);
    expect(wants(prefs, "call_booked", "inApp")).toBe(true);
    expect(wants(prefs, "badge_earned", "inApp")).toBe(true);
  });
});

describe("código de certificado", () => {
  it("tiene un formato fácil de dictar y verificar", () => {
    const code = newCertificateCode();
    expect(isCertificateCode(code)).toBe(true);
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{2}$/);
  });

  it("no repite códigos", () => {
    const codes = new Set(Array.from({ length: 500 }, () => newCertificateCode()));
    expect(codes.size).toBe(500);
  });

  it("rechaza códigos mal escritos", () => {
    expect(isCertificateCode("ABCD-EFGH-I1")).toBe(false);
    expect(isCertificateCode("ABCDEFGHJK")).toBe(false);
  });
});
