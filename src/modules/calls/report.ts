import "server-only";
import { computeCourseAccess } from "@/modules/academy/access";
import { attemptsCol, getCourseTree, getProgressMap, getWeekOverrides, listCourses } from "@/modules/academy/repository";
import type { Lesson } from "@/modules/academy/types";
import { listChallenges } from "@/modules/community/repository";
import { listMissions, recentRuns } from "@/modules/game/repository";
import type { Locale } from "@/modules/i18n/config";
import { computeSkills, strongSkills, suggestActivities, weakestSkill, type ActivityKind, type QuizAnswer, type Skill, type SkillScore, type Suggestion } from "./skills";

export interface SkillReport {
  level: string | null;
  courseTitle: string | null;
  weekTitle: string | null;
  completedWeek: boolean;
  skills: SkillScore[];
  weakest: Skill | null;
  strong: Skill[];
  lastMission: { title: string; score: number | null; finished: boolean; errors: Record<string, number> } | null;
  suggestions: Suggestion[];
}

/** Lecciones de todos los cursos publicados, por id. */
async function lessonIndex() {
  const courses = await listCourses(false);
  const trees = (await Promise.all(courses.map((c) => getCourseTree(c.id)))).filter((t) => t !== null);
  const lessons = new Map<string, Lesson>();
  trees.forEach((tree) => tree.lessons.forEach((l) => lessons.set(l.id, l)));
  return { trees, lessons };
}

/** ¿Completó al menos una semana de algún curso? Es la condición para la primera reserva. */
export async function hasCompletedWeek(uid: string): Promise<boolean> {
  const [{ trees }, progress, overrides] = await Promise.all([lessonIndex(), getProgressMap(uid), getWeekOverrides(uid)]);
  return trees.some((tree) => computeCourseAccess(tree, progress, overrides).weeks.some((w) => w.completed));
}

/**
 * Informe de habilidades para preparar la llamada: qué sabe hacer, qué le cuesta,
 * cómo le fue en la última misión y qué actividades de refuerzo convienen.
 */
export async function buildSkillReport(uid: string, locale: Locale): Promise<SkillReport> {
  const [{ trees, lessons }, progress, overrides, attemptsSnap, runs, missions, challenges] = await Promise.all([
    lessonIndex(),
    getProgressMap(uid),
    getWeekOverrides(uid),
    attemptsCol().where("uid", "==", uid).orderBy("startedAt", "desc").limit(40).get(),
    recentRuns(uid, 20),
    listMissions(),
    listChallenges(),
  ]);

  const answers: QuizAnswer[] = [];
  for (const doc of attemptsSnap.docs) {
    const data = doc.data();
    const lesson = lessons.get(data.lessonId);
    if (!lesson) continue;
    for (const [questionId, answer] of Object.entries((data.answers ?? {}) as Record<string, { correct: boolean }>)) {
      const question = lesson.quiz.questions.find((q) => q.id === questionId);
      if (question) answers.push({ type: question.type, correct: !!answer.correct });
    }
  }
  const turns = runs.flatMap((run) => run.turns);
  const skills = computeSkills(answers, turns);
  const weakest = weakestSkill(skills);

  // Curso y semana actuales: la primera semana abierta que todavía no terminó.
  let level: string | null = null;
  let courseTitle: string | null = null;
  let weekTitle: string | null = null;
  let completedWeek = false;
  for (const tree of trees) {
    const access = computeCourseAccess(tree, progress, overrides);
    if (access.weeks.some((w) => w.completed)) completedWeek = true;
    if (!level && access.completedLessons > 0) {
      level = tree.course.level;
      courseTitle = tree.course.title[locale];
      const current = access.weeks.find((w) => w.unlocked && !w.completed) ?? access.weeks.at(-1);
      weekTitle = current?.week.title[locale] ?? null;
    }
  }
  if (!level && trees[0]) {
    level = trees[0].course.level;
    courseTitle = trees[0].course.title[locale];
  }

  const missionErrors = new Map<string, number>();
  for (const run of runs) {
    const errors = run.turns.filter((t) => t.errorType !== "ok").length;
    missionErrors.set(run.missionId, (missionErrors.get(run.missionId) ?? 0) + errors);
  }
  const last = runs[0];
  const lastMission = last
    ? {
        title: missions.find((m) => m.id === last.missionId)?.title[locale] ?? last.missionId,
        score: last.score,
        finished: last.finished,
        errors: last.turns.reduce<Record<string, number>>((acc, t) => {
          if (t.errorType !== "ok") acc[t.errorType] = (acc[t.errorType] ?? 0) + 1;
          return acc;
        }, {}),
      }
    : null;

  const suggestions = suggestActivities({
    weakest,
    lessons: [...progress.values()].filter((p) => lessons.has(p.lessonId)).map((p) => ({ id: p.lessonId, bestPercent: p.bestPercent })),
    missions: [...missionErrors].filter(([id]) => missions.some((m) => m.id === id)).map(([id, errors]) => ({ id, errors })),
    challengeId: challenges.find((c) => c.status === "active")?.id ?? null,
  });

  return { level, courseTitle, weekTitle, completedWeek, skills, weakest, strong: strongSkills(skills), lastMission, suggestions };
}

/** Título y enlace de una actividad, en el idioma de quien la mira. */
export async function activityDescriber(locale: Locale) {
  const [{ lessons }, missions, challenges] = await Promise.all([lessonIndex(), listMissions(), listChallenges()]);
  return (kind: ActivityKind, targetId: string | null): { title: string | null; href: string } => {
    const base = `/${locale}/panel`;
    if (kind === "lesson" && targetId) return { title: lessons.get(targetId)?.title[locale] ?? null, href: `${base}/leccion/${targetId}` };
    if (kind === "mission" && targetId) return { title: missions.find((m) => m.id === targetId)?.title[locale] ?? null, href: `${base}/juego` };
    if (kind === "challenge" && targetId) {
      return { title: challenges.find((c) => c.id === targetId)?.title[locale] ?? null, href: `${base}/comunidad/desafios/${targetId}` };
    }
    return { title: null, href: `${base}/juego` };
  };
}
