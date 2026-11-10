import Link from "next/link";
import { notFound } from "next/navigation";
import { courseAccessFor } from "@/modules/academy/service";
import { LessonStateIcon, ProgressBar } from "@/modules/academy/ui";
import { requireUser } from "@/modules/auth/session";
import { entitlementsFor } from "@/modules/billing/repository";
import { ClaimButton } from "@/modules/certificates/ClaimButton";
import { certificatesFor } from "@/modules/certificates/service";
import { getTranslator } from "@/modules/i18n/dictionary";
import { localeFrom } from "@/modules/i18n/params";

export default async function CoursePage({ params }: PageProps<"/[lang]/panel/curso/[courseId]">) {
  const locale = await localeFrom(params);
  const { courseId } = await params;
  const user = await requireUser(locale);
  const t = await getTranslator(locale);
  const access = await courseAccessFor(user, courseId);
  if (!access) notFound();
  const finished = user.role === "student" && access.totalLessons > 0 && access.completedLessons === access.totalLessons;
  const [certificates, entitlements] = finished ? await Promise.all([certificatesFor(user.uid), entitlementsFor(user)]) : [[], null];
  const certificate = certificates.find((c) => c.courseId === courseId && c.status === "valid");
  const canCertify = !!entitlements?.limits.certificates;

  const stateLabel = { completed: t("course.stateCompleted"), available: t("course.stateAvailable"), locked: t("course.stateLocked") };

  return (
    <div className="animate-fade-up">
      <p className="font-semibold text-sea">{access.course.level}</p>
      <h1 className="font-display text-3xl md:text-4xl">{access.course.title[locale]}</h1>
      {access.course.description[locale] && <p className="mt-2 text-lg text-ink-soft">{access.course.description[locale]}</p>}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex-1"><ProgressBar done={access.completedLessons} total={access.totalLessons} /></div>
        <span className="text-sm font-semibold text-ink-soft">{t("course.progress", { done: access.completedLessons, total: access.totalLessons })}</span>
      </div>

      {finished && (
        <section className="card mt-6 flex flex-wrap items-center gap-4 bg-ink p-5 text-paper" data-testid="course-certificate">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl">{t("certificate.courseDone")}</h2>
            <p className="text-paper/80">
              {certificate ? t("certificate.ready") : canCertify ? t("certificate.claimText") : t("certificate.planText")}
            </p>
          </div>
          {certificate ? (
            <Link href={`/${locale}/certificado/${certificate.code}`} className="btn bg-sun text-ink hover:bg-paper">{t("certificate.see")}</Link>
          ) : canCertify ? (
            <ClaimButton
              courseId={courseId}
              defaultName={user.displayName}
              labels={{
                name: t("certificate.nameLabel"),
                help: t("certificate.nameHelp"),
                submit: t("certificate.claim"),
                error: t("certificate.claimError"),
                nameError: t("certificate.nameError"),
              }}
            />
          ) : (
            <Link href={`/${locale}/panel/plan`} className="btn bg-sun text-ink hover:bg-paper">{t("plan.seePlans")}</Link>
          )}
        </section>
      )}

      <ol className="mt-8 space-y-6">
        {access.weeks.map((week) => (
          <li key={week.week.id} data-testid={`week-${week.week.id}`}>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl">{week.week.title[locale]}</h2>
              {week.completed && <span className="stamp text-xs" style={{ "--tilt": "-4deg" } as React.CSSProperties}>{t("course.weekCompleted")}</span>}
            </div>
            {!week.unlocked && week.planLocked ? (
              <p className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed border-stamp/40 p-4" data-testid="week-plan-locked">
                <LessonStateIcon state="locked" number={0} />
                <span className="min-w-0 flex-1">{t("plan.weekLocked")}</span>
                <Link href={`/${locale}/panel/plan`} className="btn btn-primary btn-small">{t("plan.seePlans")}</Link>
              </p>
            ) : !week.unlocked ? (
              <p className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-line p-4 text-ink-soft">
                <LessonStateIcon state="locked" number={0} />
                {access.course.unlockMode === "manual" ? t("course.weekLockedManual") : t("course.weekLocked")}
              </p>
            ) : (
              <ul className="card divide-y divide-line bg-white">
                {week.lessons.map((item, i) => {
                  const body = (
                    <>
                      <LessonStateIcon state={item.state} number={i + 1} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{item.lesson.title[locale]}</span>
                        <span className="text-sm text-ink-soft">{stateLabel[item.state]}</span>
                      </span>
                    </>
                  );
                  return (
                    <li key={item.lesson.id}>
                      {item.state === "locked" ? (
                        <div className="flex items-center gap-3 p-4 opacity-60">{body}</div>
                      ) : (
                        <Link href={`/${locale}/panel/leccion/${item.lesson.id}`} className="flex items-center gap-3 p-4 transition hover:bg-paper/60">
                          {body}
                          <span aria-hidden="true" className="text-xl text-ink-soft rtl:rotate-180">›</span>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
