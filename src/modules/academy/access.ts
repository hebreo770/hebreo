import type { Course, Lesson, LessonProgress, Week, WeekOverride } from "./types";

export interface CourseTree {
  course: Course;
  weeks: Week[];
  lessons: Lesson[];
}

export type LessonState = "locked" | "available" | "completed";

export interface LessonAccess {
  lesson: Lesson;
  state: LessonState;
  /** El examen se habilita cuando el video ya cuenta como visto. */
  quizOpen: boolean;
  progress: LessonProgress | null;
}

export interface WeekAccess {
  week: Week;
  unlocked: boolean;
  completed: boolean;
  override: WeekOverride | null;
  /** Cerrada porque el plan del alumno no la incluye (el profesor puede abrirla igual). */
  planLocked: boolean;
  lessons: LessonAccess[];
}

export interface CourseAccess {
  course: Course;
  weeks: WeekAccess[];
  completedLessons: number;
  totalLessons: number;
  /** Próxima lección pendiente, para el botón "Seguir". */
  next: LessonAccess | null;
}

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

export function lessonVideoSatisfied(course: Course, lesson: Lesson, progress: LessonProgress | null) {
  return !course.requireVideo || !lesson.videoId || !!progress?.videoDone;
}

export function lessonCompleted(course: Course, lesson: Lesson, progress: LessonProgress | null) {
  const quizSatisfied = !course.requirePass || lesson.quiz.questions.length === 0 || !!progress?.passed;
  return lessonVideoSatisfied(course, lesson, progress) && quizSatisfied;
}

/**
 * Calcula qué puede ver un alumno. Reglas:
 * - La primera semana publicada está abierta.
 * - En modo automático, una semana se abre cuando la anterior está completa.
 * - En modo manual, solo el profesor abre semanas.
 * - El profesor puede forzar una semana abierta o cerrada.
 * - Dentro de una semana, las lecciones se hacen en orden.
 * - El equipo (profesor y administrador) ve todo abierto.
 * - El plan puede limitar cuántas semanas se abren (maxWeeks); el profesor puede abrir una igual.
 */
export function computeCourseAccess(
  tree: CourseTree,
  progress: Map<string, LessonProgress>,
  overrides: Record<string, WeekOverride>,
  staff = false,
  maxWeeks: number | null = null,
): CourseAccess {
  const { course } = tree;
  const weeks = tree.weeks.filter((w) => w.status === "published").sort(byOrder);

  let previousComplete = true;
  let completedLessons = 0;
  let totalLessons = 0;
  let next: LessonAccess | null = null;

  const result: WeekAccess[] = weeks.map((week, index) => {
    const override = overrides[week.id] ?? null;
    const automatic = index === 0 || (course.unlockMode === "auto" && previousComplete);
    const planLocked = !staff && !override && maxWeeks !== null && index >= maxWeeks;
    const unlocked = staff || (override ? override === "unlocked" : automatic && !planLocked);

    const lessons = tree.lessons
      .filter((l) => l.weekId === week.id && l.status === "published")
      .sort(byOrder);

    let previousLessonDone = true;
    const lessonAccess: LessonAccess[] = lessons.map((lesson) => {
      const p = progress.get(lesson.id) ?? null;
      const done = lessonCompleted(course, lesson, p);
      const open = unlocked && (staff || previousLessonDone);
      previousLessonDone = done;
      totalLessons += 1;
      if (done) completedLessons += 1;
      const access: LessonAccess = {
        lesson,
        state: done ? "completed" : open ? "available" : "locked",
        quizOpen: (open || done) && lessonVideoSatisfied(course, lesson, p),
        progress: p,
      };
      if (!next && access.state === "available") next = access;
      return access;
    });

    const completed = lessons.length > 0 && lessonAccess.every((l) => l.state === "completed");
    previousComplete = completed;
    return { week, unlocked, completed, override, planLocked, lessons: lessonAccess };
  });

  return { course, weeks: result, completedLessons, totalLessons, next };
}

export function findLesson(access: CourseAccess, lessonId: string) {
  for (const week of access.weeks) {
    const lesson = week.lessons.find((l) => l.lesson.id === lessonId);
    if (lesson) return { week, lesson };
  }
  return null;
}
