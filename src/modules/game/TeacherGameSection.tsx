import type { Locale } from "@/modules/i18n/config";
import type { Translator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import { BADGES, levelFor } from "./progression";
import { getGameState, listMissions, recentRuns } from "./repository";

const ERROR_TYPES = ["grammar", "vocabulary", "comprehension", "pronunciation", "language", "unnatural"] as const;

/** Lo que el profesor necesita saber del juego antes de una clase. */
export async function TeacherGameSection({ uid, locale, t }: { uid: string; locale: Locale; t: Translator }) {
  const [state, missions, runs] = await Promise.all([getGameState(uid), listMissions(), recentRuns(uid)]);
  const title = (id: string) => missions.find((m) => m.id === id)?.title[locale] ?? id;
  const level = levelFor(state.xp);

  const counts = Object.fromEntries(ERROR_TYPES.map((type) => [type, 0])) as Record<(typeof ERROR_TYPES)[number], number>;
  const examples: { text: string; type: string }[] = [];
  for (const run of runs) {
    for (const turn of run.turns) {
      if (turn.errorType in counts) {
        counts[turn.errorType as keyof typeof counts] += 1;
        if (examples.length < 6) examples.push({ text: turn.text, type: turn.errorType });
      }
    }
  }
  const hasErrors = Object.values(counts).some((n) => n > 0);

  return (
    <section className="card bg-white p-5" data-testid="teacher-game">
      <h2 className="font-display text-xl">{t("teacher.gameTitle")}</h2>
      {!state.avatar && runs.length === 0 ? (
        <p className="mt-2 text-ink-soft">{t("teacher.gameNone")}</p>
      ) : (
        <div className="mt-2 grid gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <p className="font-semibold">{t("teacher.gameLevel", { level: level.level, xp: state.xp })}</p>
            {state.badges.filter((b) => BADGES[b]).length > 0 && (
              <p className="text-sm">★ {state.badges.filter((b) => BADGES[b]).map((b) => BADGES[b].title[locale]).join(" · ")}</p>
            )}
            <div>
              <p className="text-sm font-semibold text-ink-soft">{t("teacher.gameRuns")}</p>
              <ul className="mt-1 divide-y divide-line text-sm">
                {runs.slice(0, 5).map((run) => (
                  <li key={run.id} className="flex justify-between gap-3 py-1.5">
                    <span>{title(run.missionId)}</span>
                    <span className="shrink-0 font-semibold">
                      {run.finished ? `${run.score}%` : t("teacher.gameUnfinished")}
                      {run.hintsUsed > 0 && ` · ${t("teacher.gameHints", { n: run.hintsUsed })}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-soft">{t("teacher.gameErrors")}</p>
            {!hasErrors ? (
              <p className="mt-1 text-ink-soft">{t("teacher.noErrors")}</p>
            ) : (
              <>
                <ul className="mt-1 space-y-1 text-sm">
                  {ERROR_TYPES.filter((type) => counts[type] > 0).map((type) => (
                    <li key={type} className="flex justify-between gap-2">
                      <span>{t(`game.error.${type}` as MessageKey)}</span>
                      <strong>{counts[type]}</strong>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm font-semibold text-ink-soft">{t("teacher.gameExamples")}</p>
                <ul className="mt-1 space-y-1 text-sm">
                  {examples.map((example, i) => (
                    <li key={i} className="rounded-lg bg-paper px-2 py-1">
                      <span lang="es" dir="ltr">«{example.text}»</span>{" "}
                      <span className="text-ink-soft">· {t(`game.error.${example.type}` as MessageKey)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
