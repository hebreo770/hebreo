import type { Translator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import type { ActivityOption } from "./forms";
import { MIN_SAMPLES, type ActivityKind, type Skill, type SkillScore, type Suggestion } from "./skills";
import type { BookingStatus } from "./types";

export const skillLabel = (t: Translator, skill: Skill) => t(`calls.skill_${skill}` as MessageKey);

export function SkillBars({ skills, t, weakest }: { skills: SkillScore[]; t: Translator; weakest: Skill | null }) {
  return (
    <ul className="space-y-3" data-testid="skills">
      {skills.map((s) => (
        <li key={s.skill}>
          <div className="flex justify-between gap-2 text-sm">
            <span className="font-semibold">
              {skillLabel(t, s.skill)}
              {s.skill === weakest && <span className="ms-2 badge bg-danger/15 text-danger-deep">{t("calls.toWork")}</span>}
            </span>
            <span className={s.samples < MIN_SAMPLES ? "text-ink-soft" : ""}>
              {s.percent === null ? t("calls.noData") : s.samples < MIN_SAMPLES ? t("calls.fewData", { percent: s.percent }) : `${s.percent}%`}
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-paper-deep">
            <div
              className={`h-full rounded-full ${s.skill === weakest ? "bg-stamp" : "bg-sea"}`}
              style={{ width: `${s.percent ?? 0}%`, opacity: s.samples < MIN_SAMPLES ? 0.45 : 1 }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

type Describer = (kind: ActivityKind, targetId: string | null) => { title: string | null; href: string };

export function activityText(t: Translator, describe: Describer, kind: ActivityKind, targetId: string | null, skill: Skill | null): string {
  const { title } = describe(kind, targetId);
  if (kind === "lesson" && title) return t("calls.activityLesson", { title });
  if (kind === "mission" && title) return t("calls.activityMission", { title });
  if (kind === "challenge" && title) return t("calls.activityChallenge", { title });
  if (skill === "pronunciation") return t("calls.activityPronunciation");
  return skill ? t("calls.activityPractice", { skill: skillLabel(t, skill).toLowerCase() }) : t("calls.activityPracticeGeneral");
}

/** Opciones para elegir la actividad: primero las sugeridas, después prácticas por habilidad. */
export function activityOptions(t: Translator, describe: Describer, suggestions: Suggestion[]): ActivityOption[] {
  const options: ActivityOption[] = suggestions.map((s) => ({
    value: `${s.kind}:${s.targetId ?? ""}:${s.skill ?? ""}`,
    label: `★ ${activityText(t, describe, s.kind, s.targetId, s.skill)}`,
  }));
  for (const skill of ["comprehension", "vocabulary", "construction", "pronunciation"] as const) {
    const value = `practice::${skill}`;
    if (!options.some((o) => o.value === value)) options.push({ value, label: activityText(t, describe, "practice", null, skill) });
  }
  return options;
}

const STATUS: Record<BookingStatus, MessageKey> = {
  booked: "calls.statusBooked",
  cancelled: "calls.statusCancelled",
  done: "calls.statusDone",
  missed: "calls.statusMissed",
};

export function StatusBadge({ status, t }: { status: BookingStatus; t: Translator }) {
  const tone = status === "done" ? "bg-sea/15 text-sea-deep" : status === "booked" ? "bg-sun/30 text-ink" : "bg-danger/10 text-danger-deep";
  return <span className={`badge ${tone}`}>{t(STATUS[status])}</span>;
}
