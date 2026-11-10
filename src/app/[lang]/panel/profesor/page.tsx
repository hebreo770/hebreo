import Link from "next/link";
import { requireRole } from "@/modules/auth/session";
import { LOCALE_META } from "@/modules/i18n/config";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { listUsers } from "@/modules/users/repository";

export default async function TeacherPanel({ params }: PageProps<"/[lang]/panel/profesor">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["teacher", "admin"]);
  const t = await getTranslator(locale);
  const students = await listUsers({ role: "student" });
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("teacher.panelTitle")}</h1>
      <p className="mt-1 text-lg text-ink-soft">{t("teacher.panelText")}</p>

      <section className="mt-6">
        <h2 className="font-display text-2xl">{t("teacher.studentsTitle")}</h2>
        {students.length === 0 ? (
          <p className="card mt-3 p-6 text-center text-ink-soft">{t("teacher.studentsEmpty")}</p>
        ) : (
          <ul className="card mt-3 divide-y divide-line bg-white">
            {students.map((student) => (
              <li key={student.uid}>
                <Link
                  href={`/${locale}/panel/profesor/alumno/${student.uid}`}
                  data-testid={`student-${student.email}`}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4 transition hover:bg-paper/60"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">{student.displayName}</span>
                    <span className="text-sm text-ink-soft">
                      {LOCALE_META[student.locale].label} ·{" "}
                      {student.stats?.lastActivityAt
                        ? `${t("teacher.colActivity")}: ${dateFormat.format(new Date(student.stats.lastActivityAt))}`
                        : t("teacher.never")}
                    </span>
                  </span>
                  <span className="flex items-center gap-4 text-sm">
                    <span>
                      <span className="block text-ink-soft">{t("teacher.colProgress")}</span>
                      <strong className="text-lg">{student.stats?.completedLessons ?? 0}</strong>
                    </span>
                    <span>
                      <span className="block text-ink-soft">{t("teacher.colAverage")}</span>
                      <strong className="text-lg">{student.stats?.quizAverage != null ? `${student.stats.quizAverage}%` : "—"}</strong>
                    </span>
                    <span className="font-semibold text-sea underline underline-offset-4">{t("teacher.viewReport")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-5 rounded-xl border-2 border-dashed border-line p-4 text-ink-soft">{t("teacher.nextUp")}</p>
    </div>
  );
}
