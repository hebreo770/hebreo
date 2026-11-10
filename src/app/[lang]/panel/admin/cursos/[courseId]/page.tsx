import Link from "next/link";
import { notFound } from "next/navigation";
import { moveLessonAction, moveWeekAction } from "@/modules/academy/admin-actions";
import { AddLessonForm, AddWeekForm, CourseForm, WeekForm } from "@/modules/academy/admin/CourseForms";
import { getCourseTree } from "@/modules/academy/repository";
import { requireRole } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

function MoveButtons(props: { action: (form: FormData) => Promise<void>; hidden: Record<string, string>; up: string; down: string; first: boolean; last: boolean }) {
  return (
    <div className="flex gap-1">
      {(["up", "down"] as const).map((direction) => (
        <form key={direction} action={props.action}>
          {Object.entries(props.hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
          <input type="hidden" name="direction" value={direction} />
          <button
            type="submit"
            disabled={direction === "up" ? props.first : props.last}
            aria-label={direction === "up" ? props.up : props.down}
            title={direction === "up" ? props.up : props.down}
            className="btn btn-ghost btn-small min-w-10 px-2"
          >
            {direction === "up" ? "↑" : "↓"}
          </button>
        </form>
      ))}
    </div>
  );
}

export default async function AdminCoursePage({ params }: PageProps<"/[lang]/panel/admin/cursos/[courseId]">) {
  const locale = await localeFrom(params);
  const { courseId } = await params;
  await requireRole(locale, ["admin"]);
  const tree = await getCourseTree(courseId);
  if (!tree) notFound();
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  const formMessages = pickMessages(messages, "field.", "status.", "unlock.", "courses.", "courseEdit.", "common.", "admin.");

  return (
    <div className="animate-fade-up space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={`/${locale}/panel/admin/cursos`} className="text-sm font-semibold text-sea underline underline-offset-4">{t("courseEdit.back")}</Link>
          <h1 className="mt-1 font-display text-3xl md:text-4xl">{tree.course.level} · {tree.course.title[locale]}</h1>
        </div>
        <Link href={`/${locale}/panel/curso/${courseId}`} className="btn btn-ghost btn-small">{t("courseEdit.preview")}</Link>
      </div>

      <details className="card bg-white p-5">
        <summary className="cursor-pointer font-display text-2xl">{t("courseEdit.settings")}</summary>
        <div className="mt-4"><CourseForm course={tree.course} locale={locale} messages={formMessages} /></div>
      </details>

      <section>
        <h2 className="font-display text-2xl">{t("courseEdit.weeks")}</h2>
        {tree.weeks.length === 0 && <p className="mt-3 text-ink-soft">{t("courseEdit.noWeeks")}</p>}
        <ol className="mt-4 space-y-5">
          {tree.weeks.map((week, weekIndex) => {
            const lessons = tree.lessons.filter((l) => l.weekId === week.id);
            return (
              <li key={week.id} className="card bg-white p-5" data-testid={`admin-week-${weekIndex + 1}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xl">
                    {week.title[locale]} <span className="badge align-middle">{week.status === "published" ? t("status.published") : t("status.draft")}</span>
                  </h3>
                  <MoveButtons action={moveWeekAction} hidden={{ courseId, weekId: week.id }} up={t("courseEdit.moveUp")} down={t("courseEdit.moveDown")} first={weekIndex === 0} last={weekIndex === tree.weeks.length - 1} />
                </div>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-sea">{t("courses.edit")}</summary>
                  <div className="mt-3"><WeekForm week={week} messages={formMessages} /></div>
                </details>

                <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                  {lessons.length === 0 && <li className="p-3 text-ink-soft">{t("courseEdit.noLessons")}</li>}
                  {lessons.map((lesson, i) => (
                    <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <span className="min-w-0">
                        <span className="font-semibold">{i + 1}. {lesson.title[locale]}</span>{" "}
                        <span className="badge">{lesson.status === "published" ? t("status.published") : t("status.draft")}</span>
                        <span className="block text-sm text-ink-soft">
                          {lesson.videoId ? t("courseEdit.hasVideo") : t("courseEdit.noVideo")} · {t("courseEdit.questions", { n: lesson.quiz.questions.length })}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        <MoveButtons action={moveLessonAction} hidden={{ lessonId: lesson.id }} up={t("courseEdit.moveUp")} down={t("courseEdit.moveDown")} first={i === 0} last={i === lessons.length - 1} />
                        <Link href={`/${locale}/panel/admin/lecciones/${lesson.id}`} className="btn btn-primary btn-small">{t("courseEdit.editLesson")}</Link>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3"><AddLessonForm courseId={courseId} weekId={week.id} messages={formMessages} /></div>
              </li>
            );
          })}
        </ol>
        <div className="mt-5"><AddWeekForm courseId={courseId} messages={formMessages} /></div>
      </section>
    </div>
  );
}
