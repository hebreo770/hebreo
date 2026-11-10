import Link from "next/link";
import { CourseForm } from "@/modules/academy/admin/CourseForms";
import { listCourses } from "@/modules/academy/repository";
import { requireRole } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function AdminCoursesPage({ params }: PageProps<"/[lang]/panel/admin/cursos">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  const courses = await listCourses(true);

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("courses.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("courses.text")}</p>
      </div>
      {courses.length === 0 ? (
        <p className="card p-6 text-center text-ink-soft">{t("courses.empty")}</p>
      ) : (
        <ul className="card divide-y divide-line bg-white">
          {courses.map((course) => (
            <li key={course.id}>
              <Link href={`/${locale}/panel/admin/cursos/${course.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-paper/60">
                <span>
                  <span className="font-display text-xl text-sea">{course.level}</span>{" "}
                  <span className="font-semibold">{course.title[locale]}</span>
                </span>
                <span className="badge">{course.status === "published" ? t("status.published") : t("status.draft")}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <section className="card bg-white p-5">
        <h2 className="mb-4 font-display text-2xl">{t("courses.new")}</h2>
        <CourseForm locale={locale} messages={pickMessages(messages, "field.", "status.", "unlock.", "courses.", "common.", "admin.")} />
      </section>
    </div>
  );
}
