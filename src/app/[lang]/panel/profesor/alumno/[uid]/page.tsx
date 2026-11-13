import Link from "next/link";
import { notFound } from "next/navigation";
import { buildStudentReport } from "@/modules/academy/reports";
import { NoteForm, RepeatLesson, WeekControl } from "@/modules/academy/TeacherControls";
import { LessonStateIcon, ProgressBar } from "@/modules/academy/ui";
import { TeacherGameSection } from "@/modules/game/TeacherGameSection";
import { requireRole } from "@/modules/auth/session";
import { AssignForm } from "@/modules/calls/forms";
import { activityDescriber, buildSkillReport } from "@/modules/calls/report";
import { studentAssignments } from "@/modules/calls/repository";
import { SkillBars, activityOptions, activityText } from "@/modules/calls/ui";
import { LOCALE_META } from "@/modules/i18n/config";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { getUser } from "@/modules/users/repository";

export default async function StudentReportPage({ params }: PageProps<"/[lang]/panel/profesor/alumno/[uid]">) {
  const locale = await localeFrom(params);
  const { uid } = await params;
  await requireRole(locale, ["teacher", "admin"]);
  const student = await getUser(uid);
  if (!student || student.role !== "student") notFound();

  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  const [report, skills, assignments, describe] = await Promise.all([
    buildStudentReport(uid, locale),
    buildSkillReport(uid, locale),
    studentAssignments(uid, 10),
    activityDescriber(locale),
  ]);
  const controls = pickMessages(messages, "teacher.", "common.");
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <Link href={`/${locale}/panel/profesor`} className="text-sm font-semibold text-sea underline underline-offset-4">{t("common.back")}</Link>
        <h1 className="mt-1 font-display text-3xl md:text-4xl">{t("teacher.reportTitle", { name: student.displayName })}</h1>
        <p className="text-ink-soft">{LOCALE_META[student.locale].label}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div className="card p-4">
            <dt className="text-sm text-ink-soft">{t("teacher.colProgress")}</dt>
            <dd className="font-display text-3xl">{student.stats?.completedLessons ?? 0}</dd>
          </div>
          <div className="card p-4">
            <dt className="text-sm text-ink-soft">{t("teacher.colAverage")}</dt>
            <dd className="font-display text-3xl">{student.stats?.quizAverage != null ? `${student.stats.quizAverage}%` : "—"}</dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("calls.skillsTitle")}</h2>
          <p className="mb-4 text-sm text-ink-soft">{t("calls.skillsText")}</p>
          <SkillBars skills={skills.skills} t={t} weakest={skills.weakest} />
        </section>
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("calls.tasksTeacherTitle")}</h2>
          <div className="mt-3">
            <AssignForm m={pickMessages(messages, "calls.", "common.")} studentUid={uid} options={activityOptions(t, describe, skills.suggestions)} />
          </div>
          {assignments.length > 0 && (
            <ul className="mt-4 space-y-2" data-testid="teacher-assignments">
              {assignments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-paper p-3 text-sm">
                  <span>{activityText(t, describe, a.kind, a.targetId, a.skill)}{a.note && <span className="block text-ink-soft" dir="auto">{a.note}</span>}</span>
                  <span className={`badge shrink-0 ${a.status === "done" ? "bg-sea/15 text-sea-deep" : ""}`}>{t(a.status === "done" ? "calls.doneLabel" : "calls.pendingLabel")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("teacher.strengths")}</h2>
          {report.strengths.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("teacher.strengthsEmpty")}</p>
          ) : (
            <ul className="mt-2 space-y-1">
              {report.strengths.map((s) => (
                <li key={s.lessonTitle} className="flex justify-between gap-2"><span>{s.lessonTitle}</span><strong>{s.percent}%</strong></li>
              ))}
            </ul>
          )}
        </section>
        <section className="card bg-white p-5" data-testid="frequent-errors">
          <h2 className="font-display text-xl">{t("teacher.needsWork")}</h2>
          {report.frequentErrors.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("teacher.noErrors")}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {report.frequentErrors.map((e) => (
                <li key={`${e.lessonTitle}-${e.prompt}`}>
                  <p className="font-medium">{e.prompt}</p>
                  <p className="text-sm text-ink-soft">{e.lessonTitle} · {t("teacher.wrongTimes", { n: e.times })}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <TeacherGameSection uid={uid} locale={locale} t={t} />

      <section>
        <h2 className="font-display text-2xl">{t("teacher.progressTitle")}</h2>
        {report.courses.map((course) => (
          <div key={course.course.id} className="mt-4">
            <div className="flex items-center gap-3">
              <h3 className="font-semibold">{course.course.level} · {course.course.title[locale]}</h3>
              <div className="flex-1"><ProgressBar done={course.completedLessons} total={course.totalLessons} /></div>
            </div>
            <ol className="mt-3 space-y-3">
              {course.weeks.map((week) => (
                <li key={week.week.id} className="card bg-white p-4" data-testid={`report-week-${week.week.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display text-lg">{week.week.title[locale]}</h4>
                      <p className="text-sm text-ink-soft">
                        {week.override === "unlocked"
                          ? t("teacher.weekForcedOpen")
                          : week.override === "locked"
                            ? t("teacher.weekForcedClosed")
                            : week.unlocked
                              ? t("teacher.weekOpen")
                              : t("teacher.weekClosed")}
                      </p>
                    </div>
                    <WeekControl uid={uid} name={student.displayName} weekId={week.week.id} unlocked={week.unlocked} overridden={!!week.override} messages={controls} />
                  </div>
                  <ul className="mt-3 divide-y divide-line">
                    {week.lessons.map((item, i) => {
                      const p = item.progress;
                      const watchedPercent = p && p.durationSec ? Math.min(100, Math.round((p.watchedSec / p.durationSec) * 100)) : 0;
                      return (
                        <li key={item.lesson.id} className="flex flex-wrap items-center gap-3 py-3">
                          <LessonStateIcon state={item.state} number={i + 1} />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{item.lesson.title[locale]}</p>
                            <p className="text-sm text-ink-soft">
                              {item.lesson.videoId && `${p?.videoDone ? t("lesson.videoDone") : t("teacher.lessonVideo", { percent: watchedPercent })} · `}
                              {p?.bestPercent != null ? t("teacher.lessonQuiz", { percent: p.bestPercent }) : t("teacher.lessonNoQuiz")}
                              {p?.attempts ? ` · ${t("teacher.lessonAttempts", { n: p.attempts })}` : ""}
                            </p>
                          </div>
                          {p && <RepeatLesson uid={uid} name={student.displayName} lessonId={item.lesson.id} messages={controls} />}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("teacher.recentAttempts")}</h2>
          {report.attempts.length === 0 ? (
            <p className="mt-2 text-ink-soft">{t("teacher.noAttempts")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {report.attempts.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="block font-medium">{a.lessonTitle}</span>
                    {a.at && <span className="text-ink-soft">{dateFormat.format(new Date(a.at))}</span>}
                  </span>
                  <strong className={a.passed ? "text-sea-deep" : "text-danger-deep"}>
                    {a.finished ? `${a.percent}%` : t("teacher.attemptOpen")}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card bg-white p-5">
          <h2 className="font-display text-xl">{t("teacher.notesTitle")}</h2>
          <div className="mt-3"><NoteForm uid={uid} messages={controls} /></div>
          {report.notes.length === 0 ? (
            <p className="mt-3 text-ink-soft">{t("teacher.noNotes")}</p>
          ) : (
            <ul className="mt-3 space-y-3" data-testid="notes">
              {report.notes.map((note) => (
                <li key={note.id} className="rounded-xl bg-paper p-3">
                  <p className="whitespace-pre-line">{note.text}</p>
                  <p className="mt-1 text-xs text-ink-soft">{note.author}{note.at && ` · ${dateFormat.format(new Date(note.at))}`}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
