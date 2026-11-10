import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  buildIcs,
  canBook,
  canCancel,
  checkMeetingUrl,
  dayKey,
  joinState,
  weeklyStarts,
  zonedToUtc,
} from "@/modules/calls/rules";
import { computeSkills, suggestActivities, weakestSkill } from "@/modules/calls/skills";

const AR = "America/Argentina/Buenos_Aires";
const IL = "Asia/Jerusalem";

describe("horarios en distintas zonas", () => {
  it("las 10:00 de Buenos Aires son las 13:00 UTC", () => {
    expect(zonedToUtc("2026-11-20", "10:00", AR)?.toISOString()).toBe("2026-11-20T13:00:00.000Z");
  });

  it("Israel tiene horario de verano: en julio es UTC+3 y en noviembre UTC+2", () => {
    expect(zonedToUtc("2026-07-15", "18:00", IL)?.toISOString()).toBe("2026-07-15T15:00:00.000Z");
    expect(zonedToUtc("2026-11-15", "18:00", IL)?.toISOString()).toBe("2026-11-15T16:00:00.000Z");
  });

  it("una hora que no existe por el cambio de horario se rechaza", () => {
    // El 27 de marzo de 2026 Israel pasa de 02:00 a 03:00.
    expect(zonedToUtc("2026-03-27", "02:30", IL)).toBeNull();
  });

  it("rechaza datos inválidos", () => {
    expect(zonedToUtc("2026-13-01", "10:00", AR)).toBeNull();
    expect(zonedToUtc("2026-11-20", "25:00", AR)).toBeNull();
    expect(zonedToUtc("2026-11-20", "10:00", "Marte/Base")).toBeNull();
  });

  it("el mismo instante cae en días distintos según la zona", () => {
    const instant = "2026-11-20T23:30:00.000Z";
    expect(dayKey(instant, AR)).toBe("2026-11-20");
    expect(dayKey(instant, IL)).toBe("2026-11-21");
  });

  it("repite un horario cada semana con la misma hora local", () => {
    const starts = weeklyStarts("2026-10-20", "18:00", IL, 3);
    expect(starts.map((d) => d.toISOString())).toEqual([
      "2026-10-20T15:00:00.000Z",
      "2026-10-27T16:00:00.000Z", // ya terminó el horario de verano
      "2026-11-03T16:00:00.000Z",
    ]);
  });
});

describe("reservas", () => {
  const now = Date.parse("2026-11-10T12:00:00Z");
  const slot = { status: "open" as const, kind: "individual" as const, startAt: "2026-11-12T12:00:00Z", capacity: 1, booked: 0 };
  const base = { slot, now, settings: DEFAULT_SETTINGS, hasUpcomingIndividual: false, completedWeek: true };

  it("se puede reservar un horario libre", () => {
    expect(canBook(base)).toEqual({ ok: true });
  });

  it("no se puede reservar un horario ocupado, cancelado o pasado", () => {
    expect(canBook({ ...base, slot: { ...slot, booked: 1 } })).toEqual({ ok: false, error: "calls.errorFull" });
    expect(canBook({ ...base, slot: { ...slot, status: "cancelled" } })).toEqual({ ok: false, error: "calls.errorUnavailable" });
    expect(canBook({ ...base, slot: { ...slot, startAt: "2026-11-09T12:00:00Z" } })).toEqual({ ok: false, error: "calls.errorUnavailable" });
  });

  it("hace falta anticipación mínima", () => {
    expect(canBook({ ...base, slot: { ...slot, startAt: "2026-11-10T13:00:00Z" } })).toEqual({ ok: false, error: "calls.errorTooSoon" });
  });

  it("una llamada individual pendiente a la vez", () => {
    expect(canBook({ ...base, hasUpcomingIndividual: true })).toEqual({ ok: false, error: "calls.errorHasUpcoming" });
  });

  it("si el administrador lo exige, primero hay que completar una semana", () => {
    expect(canBook({ ...base, completedWeek: false })).toEqual({ ok: false, error: "calls.errorNeedWeek" });
    expect(canBook({ ...base, completedWeek: false, settings: { ...DEFAULT_SETTINGS, requireWeek: false } })).toEqual({ ok: true });
  });

  it("los encuentros grupales no piden esas condiciones", () => {
    const group = { ...slot, kind: "group" as const, capacity: 8, booked: 3 };
    expect(canBook({ ...base, slot: group, completedWeek: false, hasUpcomingIndividual: true })).toEqual({ ok: true });
  });

  it("el alumno cancela hasta 12 horas antes; el profesor, mientras no haya empezado", () => {
    const booking = { startAt: "2026-11-10T20:00:00Z", status: "booked", now, cancelHours: 12 };
    expect(canCancel({ ...booking, by: "student" })).toBe(false);
    expect(canCancel({ ...booking, by: "teacher" })).toBe(true);
    expect(canCancel({ ...booking, startAt: "2026-11-11T08:00:00Z", by: "student" })).toBe(true);
    expect(canCancel({ ...booking, status: "cancelled", by: "teacher" })).toBe(false);
  });

  it("la sala se abre 15 minutos antes y se cierra al terminar", () => {
    const start = "2026-11-10T12:30:00Z";
    const end = "2026-11-10T13:15:00Z";
    expect(joinState(start, end, Date.parse("2026-11-10T12:10:00Z"))).toBe("early");
    expect(joinState(start, end, Date.parse("2026-11-10T12:16:00Z"))).toBe("open");
    expect(joinState(start, end, Date.parse("2026-11-10T13:20:00Z"))).toBe("ended");
  });
});

describe("enlace de la videollamada", () => {
  it.each(["https://meet.google.com/abc-defg-hij", "https://us02web.zoom.us/j/123456789", "https://meet.jit.si/ViviClase"])("acepta %s", (url) => {
    expect(checkMeetingUrl(url)).toBe(new URL(url).toString());
  });
  it.each(["http://meet.google.com/abc", "https://meet.google.com.estafa.com/x", "javascript:alert(1)", "https://example.com"])("rechaza %s", (url) => {
    expect(checkMeetingUrl(url)).toBeNull();
  });
});

describe("calendario", () => {
  it("genera un evento con recordatorios", () => {
    const ics = buildIcs({ uid: "b1", startAt: "2026-11-20T13:00:00Z", endAt: "2026-11-20T13:45:00Z", title: "Clase, con Profe", description: "Objetivo: verbos", url: "https://vivi.test/es/panel/llamadas" });
    expect(ics).toContain("DTSTART:20261120T130000Z");
    expect(ics).toContain("SUMMARY:Clase\\, con Profe");
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
  });
});

describe("habilidades del alumno", () => {
  it("el ejemplo del proyecto: le cuesta construir frases", () => {
    const answers = [
      ...Array.from({ length: 10 }, (_, i) => ({ type: "choice", correct: i < 9 })),
      ...Array.from({ length: 10 }, (_, i) => ({ type: "translate", correct: i < 8 })),
      ...Array.from({ length: 10 }, (_, i) => ({ type: "order", correct: i < 5 })),
    ];
    const scores = computeSkills(answers, []);
    expect(scores.find((s) => s.skill === "comprehension")?.percent).toBe(90);
    expect(scores.find((s) => s.skill === "construction")?.percent).toBe(50);
    expect(scores.find((s) => s.skill === "pronunciation")?.percent).toBeNull();
    expect(weakestSkill(scores)).toBe("construction");
  });

  it("los errores del juego restan en la habilidad que corresponde", () => {
    const turns = [
      { errorType: "ok", voice: true },
      { errorType: "grammar" },
      { errorType: "pronunciation", voice: true },
      { errorType: "ok" },
      { errorType: "language" },
    ];
    const scores = Object.fromEntries(computeSkills([], turns).map((s) => [s.skill, s]));
    expect(scores.construction).toMatchObject({ percent: 75, samples: 4 });
    expect(scores.pronunciation).toMatchObject({ percent: 50, samples: 2 });
  });

  it("sin datos suficientes no sugiere un objetivo", () => {
    expect(weakestSkill(computeSkills([{ type: "order", correct: false }], []))).toBeNull();
  });

  it("recomienda repetir la lección más floja y la misión con más errores", () => {
    const suggestions = suggestActivities({
      weakest: "construction",
      lessons: [{ id: "a", bestPercent: 95 }, { id: "b", bestPercent: 60 }, { id: "c", bestPercent: 75 }],
      missions: [{ id: "dia1", errors: 1 }, { id: "dia2", errors: 4 }],
      challengeId: "presentate",
    });
    expect(suggestions).toEqual([
      { kind: "lesson", targetId: "b", skill: "construction" },
      { kind: "mission", targetId: "dia2", skill: "construction" },
      { kind: "challenge", targetId: "presentate", skill: "construction" },
    ]);
  });

  it("para pronunciación propone hablar con un personaje", () => {
    expect(suggestActivities({ weakest: "pronunciation", lessons: [], missions: [], challengeId: null })[0]).toEqual({ kind: "practice", targetId: null, skill: "pronunciation" });
  });
});
