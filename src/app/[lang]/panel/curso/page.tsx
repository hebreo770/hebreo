import { redirect } from "next/navigation";
import { listCourses } from "@/modules/academy/repository";
import { requireUser } from "@/modules/auth/session";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { courseAccessFor, isStaff } from "@/modules/academy/service";
import { ContinueCard } from "@/modules/academy/ui";

export default async function CoursesIndex({ params }: PageProps<"/[lang]/panel/curso">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const t = await getTranslator(locale);
  const courses = await listCourses(isStaff(user));
  if (courses.length === 1) redirect(`/${locale}/panel/curso/${courses[0].id}`);

  const access = (await Promise.all(courses.map((c) => courseAccessFor(user, c.id)))).filter((a) => a !== null);
  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("student.coursesTitle")}</h1>
      {access.length === 0 ? (
        <p className="card mt-6 p-6 text-center text-ink-soft">{t("course.none")}</p>
      ) : (
        <div className="mt-6 space-y-4">
          {access.map((a) => <ContinueCard key={a.course.id} access={a} locale={locale} t={t} />)}
        </div>
      )}
    </div>
  );
}
