import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckIcon } from "@/components/brand";
import { getLessonCourseId } from "@/modules/academy/repository";
import { lessonAccessFor } from "@/modules/academy/service";
import { VideoPlayer } from "@/modules/academy/VideoPlayer";
import { requireUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function LessonPage({ params }: PageProps<"/[lang]/panel/leccion/[lessonId]">) {
  const locale = await localeFrom(params);
  const { lessonId } = await params;
  const user = await requireUser(locale);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);

  const found = await lessonAccessFor(user, lessonId);
  if (!found) {
    const courseId = await getLessonCourseId(lessonId);
    if (!courseId) notFound();
    return (
      <div className="card mx-auto max-w-lg bg-white p-6 text-center">
        <p className="text-lg">{t("lesson.locked")}</p>
        <Link href={`/${locale}/panel/curso/${courseId}`} className="btn btn-primary mt-4">{t("lesson.backToCourse")}</Link>
      </div>
    );
  }

  const { access, lesson: item } = found;
  const { lesson, progress } = item;
  const quiz = lesson.quiz;
  const allLessons = access.weeks.flatMap((w) => w.lessons);
  const position = allLessons.findIndex((l) => l.lesson.id === lesson.id);
  const nextLesson = allLessons[position + 1];
  const attempts = progress?.attempts ?? 0;
  const noAttemptsLeft = quiz.maxAttempts > 0 && attempts >= quiz.maxAttempts && !progress?.passed;
  const courseHref = `/${locale}/panel/curso/${lesson.courseId}`;

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <Link href={courseHref} className="text-sm font-semibold text-sea underline underline-offset-4">
          {access.course.level} · {found.week.week.title[locale]}
        </Link>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">{lesson.title[locale]}</h1>
        {lesson.description[locale] && <p className="mt-2 text-lg leading-relaxed text-ink-soft">{lesson.description[locale]}</p>}
      </div>

      {lesson.videoId ? (
        <VideoPlayer lessonId={lesson.id} messages={pickMessages(messages, "lesson.")} />
      ) : (
        <p className="rounded-2xl border-2 border-dashed border-line bg-paper-deep/50 p-6 text-center text-ink-soft">{t("lesson.videoMissing")}</p>
      )}

      {lesson.materials.length > 0 && (
        <section>
          <h2 className="font-display text-xl">{t("lesson.materials")}</h2>
          <ul className="mt-2 space-y-1">
            {lesson.materials.map((material) => (
              <li key={material.url}>
                <a href={material.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-sea underline underline-offset-4">{material.label}</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card bg-white p-5" data-testid="quiz-card">
        <h2 className="font-display text-2xl">{t("lesson.quizTitle")}</h2>
        {quiz.questions.length === 0 ? (
          <p className="mt-2 text-ink-soft">{t("quiz.empty")}</p>
        ) : (
          <>
            <div className="mt-2 space-y-1 text-ink-soft">
              {progress?.passed ? (
                <p className="flex items-center gap-2 font-semibold text-sea-deep"><CheckIcon /> {t("lesson.quizPassed", { percent: progress.bestPercent ?? 0 })}</p>
              ) : (
                <p>{t("lesson.passNeeded", { percent: quiz.passPercent })}</p>
              )}
              {progress?.bestPercent !== null && progress?.bestPercent !== undefined && !progress.passed && (
                <p>{t("lesson.quizBest", { percent: progress.bestPercent })}</p>
              )}
              <p>
                {quiz.maxAttempts > 0
                  ? t("lesson.attempts", { used: attempts, max: quiz.maxAttempts })
                  : t("lesson.attemptsUnlimited", { used: attempts })}
              </p>
            </div>
            <div className="mt-4">
              {!item.quizOpen ? (
                <p className="rounded-xl bg-paper-deep/60 p-3 font-medium">{t("lesson.quizLocked")}</p>
              ) : noAttemptsLeft ? (
                <p className="rounded-xl bg-danger/10 p-3 font-medium text-danger-deep">{t("quiz.noAttempts")}</p>
              ) : (
                <Link href={`/${locale}/panel/leccion/${lesson.id}/evaluacion`} className="btn btn-primary">
                  {attempts > 0 ? t("lesson.quizRetry") : t("lesson.quizStart")}
                </Link>
              )}
            </div>
          </>
        )}
      </section>

      {item.state === "completed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sea/10 p-4">
          <p className="flex items-center gap-2 font-semibold text-sea-deep"><CheckIcon /> {t("lesson.completed")}</p>
          {nextLesson && nextLesson.state !== "locked" ? (
            <Link href={`/${locale}/panel/leccion/${nextLesson.lesson.id}`} className="btn btn-primary">{t("lesson.next")}</Link>
          ) : (
            <Link href={courseHref} className="btn btn-ghost">{t("lesson.backToCourse")}</Link>
          )}
        </div>
      )}
    </div>
  );
}
