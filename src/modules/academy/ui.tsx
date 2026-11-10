import Link from "next/link";
import { CheckIcon } from "@/components/brand";
import type { Locale } from "@/modules/i18n/config";
import type { Translator } from "@/modules/i18n/dictionary";
import type { CourseAccess, LessonAccess } from "./access";

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-paper-deep" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-sea transition-all" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function LessonStateIcon({ state, number }: { state: LessonAccess["state"]; number: number }) {
  if (state === "completed") {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sea text-white">
        <CheckIcon />
      </span>
    );
  }
  if (state === "locked") {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-line text-ink-soft">
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true"><path d="M7 11V8a5 5 0 0110 0v3m-11 0h12v9H6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
      </span>
    );
  }
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-[3px] border-stamp font-display text-lg text-stamp">
      {number}
    </span>
  );
}

/** Tarjeta "Seguir": el próximo paso del alumno en un curso. */
export function ContinueCard({ access, locale, t }: { access: CourseAccess; locale: Locale; t: Translator }) {
  const next = access.next;
  return (
    <div className="card bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl">{access.course.title[locale]}</h2>
        <span className="text-sm font-semibold text-ink-soft">
          {t("course.progress", { done: access.completedLessons, total: access.totalLessons })}
        </span>
      </div>
      <div className="mt-3"><ProgressBar done={access.completedLessons} total={access.totalLessons} /></div>
      {next ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-ink-soft">{t("student.continueTitle")}</p>
            <p className="font-semibold">{next.lesson.title[locale]}</p>
          </div>
          <Link href={`/${locale}/panel/leccion/${next.lesson.id}`} className="btn btn-primary">{t("course.continue")}</Link>
        </div>
      ) : (
        <p className="mt-4 font-semibold text-sea-deep">{t("course.allDone")}</p>
      )}
      <Link href={`/${locale}/panel/curso/${access.course.id}`} className="mt-3 inline-block text-sm font-semibold text-sea underline underline-offset-4">
        {access.course.level} · {t("panel.navLearn")}
      </Link>
    </div>
  );
}
