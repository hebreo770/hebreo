import { redirect } from "next/navigation";
import { lessonAccessFor } from "@/modules/academy/service";
import { QuizRunner } from "@/modules/academy/QuizRunner";
import { requireUser } from "@/modules/auth/session";
import { getDictionary } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function QuizPage({ params }: PageProps<"/[lang]/panel/leccion/[lessonId]/evaluacion">) {
  const locale = await localeFrom(params);
  const { lessonId } = await params;
  const user = await requireUser(locale);
  const lessonHref = `/${locale}/panel/leccion/${lessonId}`;
  const found = await lessonAccessFor(user, lessonId);
  if (!found || !found.lesson.quizOpen) redirect(lessonHref);
  const messages = await getDictionary(locale);

  return (
    <div className="mx-auto max-w-2xl animate-fade-up">
      <p className="text-sm font-semibold text-sea">{messages["lesson.quizTitle"]}</p>
      <h1 className="mb-5 font-display text-3xl">{found.lesson.lesson.title[locale]}</h1>
      <QuizRunner lessonId={lessonId} lessonHref={lessonHref} messages={pickMessages(messages, "quiz.", "lesson.", "common.")} />
    </div>
  );
}
