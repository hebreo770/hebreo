import Link from "next/link";
import { notFound } from "next/navigation";
import { CityForm } from "@/modules/academy/admin/CityForm";
import { DeleteLesson, LessonForm } from "@/modules/academy/admin/LessonForms";
import { QuizEditor } from "@/modules/academy/admin/QuizEditor";
import { getCourseTree, getLessonCourseId, listVideos } from "@/modules/academy/repository";
import { requireRole } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function AdminLessonPage({ params }: PageProps<"/[lang]/panel/admin/lecciones/[lessonId]">) {
  const locale = await localeFrom(params);
  const { lessonId } = await params;
  await requireRole(locale, ["admin"]);
  const courseId = await getLessonCourseId(lessonId);
  const tree = courseId ? await getCourseTree(courseId) : null;
  const lesson = tree?.lessons.find((l) => l.id === lessonId);
  if (!tree || !lesson) notFound();

  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  const videos = (await listVideos()).filter((v) => v.status === "ready");
  const formMessages = pickMessages(messages, "field.", "status.", "lessonEdit.", "common.", "admin.", "quizEditor.", "cityEdit.");
  const courseHref = `/${locale}/panel/admin/cursos/${tree.course.id}`;
  const week = tree.weeks.find((w) => w.id === lesson.weekId);

  return (
    <div className="animate-fade-up space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={courseHref} className="text-sm font-semibold text-sea underline underline-offset-4">
            {tree.course.level} · {week?.title[locale]}
          </Link>
          <h1 className="mt-1 font-display text-3xl md:text-4xl">{lesson.title[locale]}</h1>
        </div>
        <DeleteLesson lessonId={lesson.id} courseHref={courseHref} messages={formMessages} />
      </div>

      <section className="card bg-white p-5">
        <h2 className="mb-4 font-display text-2xl">{t("lessonEdit.content")}</h2>
        <LessonForm lesson={lesson} videos={videos.map((v) => ({ id: v.id, title: v.title, durationSec: v.durationSec }))} messages={formMessages} />
      </section>

      <section className="card bg-white p-5">
        <h2 className="font-display text-2xl">{t("cityEdit.title")}</h2>
        <p className="mb-4 mt-1 text-ink-soft">{t("cityEdit.text")}</p>
        <CityForm lessonId={lesson.id} city={lesson.city} messages={formMessages} locale={locale} />
      </section>

      <section>
        <h2 className="mb-4 font-display text-2xl">{t("quizEditor.title")}</h2>
        <QuizEditor lessonId={lesson.id} quiz={lesson.quiz} messages={formMessages} />
      </section>
    </div>
  );
}
