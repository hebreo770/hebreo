import Link from "next/link";
import { requireRole } from "@/modules/auth/session";
import { teacherBookings } from "@/modules/calls/repository";
import { requestNow, requestTimeZone, timeFormats } from "@/modules/calls/time";
import { LOCALE_META } from "@/modules/i18n/config";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";
import { listUsers } from "@/modules/users/repository";

export default async function TeacherPanel({ params }: PageProps<"/[lang]/panel/profesor">) {
  const locale = await localeFrom(params);
  const user = await requireRole(locale, ["teacher", "admin"]);
  const t = await getTranslator(locale);
  const [students, bookings, tz] = await Promise.all([listUsers({ role: "student" }), teacherBookings(user.uid), requestTimeZone()]);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const f = timeFormats(locale, tz);
  const now = await requestNow();
  const active = bookings.filter((b) => b.status === "booked");
  const next = active.filter((b) => new Date(b.endAt).getTime() > now).sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  const toClose = active.filter((b) => new Date(b.startAt).getTime() <= now && new Date(b.endAt).getTime() <= now).length;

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

      <section className="card mt-6 flex flex-wrap items-center gap-4 bg-ink p-5 text-paper" data-testid="agenda-card">
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl">{t("calls.agendaTitle")}</h2>
          {next ? (
            <p className="text-paper/80">{t("calls.teacherNext", { name: next.studentName, when: f.full(next.startAt) })}</p>
          ) : (
            <p className="text-paper/80">{t("calls.teacherNoUpcoming")}</p>
          )}
          {toClose > 0 && <p className="mt-1 font-semibold text-sun">{t("calls.toCloseCount", { n: toClose })}</p>}
        </div>
        <Link href={`/${locale}/panel/profesor/agenda`} className="btn bg-sun text-ink hover:bg-paper">{t("calls.openAgenda")}</Link>
      </section>
    </div>
  );
}
