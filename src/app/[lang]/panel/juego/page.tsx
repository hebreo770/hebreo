import { sttEnabled, ttsEnabled } from "@/modules/ai/speech";
import { requireUser } from "@/modules/auth/session";
import { GameScreen } from "@/modules/game/GameScreen";
import type { ClientMission } from "@/modules/game/MissionView";
import { getProgressMap } from "@/modules/academy/repository";
import { getGameState, listMissions } from "@/modules/game/repository";
import { getDictionary } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";

export default async function GamePage({ params }: PageProps<"/[lang]/panel/juego">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const [state, missions, messages, progress] = await Promise.all([getGameState(user.uid), listMissions(), getDictionary(locale), getProgressMap(user.uid)]);

  // El navegador recibe solo lo necesario: sin palabras clave ni respuestas esperadas.
  const clientMissions: ClientMission[] = missions.map((mission) => ({
    id: mission.id,
    order: mission.order,
    day: mission.day,
    placeId: mission.placeId,
    status: mission.status,
    title: mission.title,
    intro: mission.intro,
    outro: mission.outro,
    npc: mission.npc,
    goals: mission.steps.map((step) => step.goal),
    rewards: mission.rewards,
    // Las misiones de las lecciones se juegan después de aprobar la lección.
    lessonId: mission.lessonId,
    lessonDone: mission.lessonId ? !!progress.get(mission.lessonId)?.passed : true,
  }));

  return (
    <GameScreen
      locale={locale}
      messages={pickMessages(messages, "game.", "common.")}
      initial={state}
      missions={clientMissions}
      features={{ voiceInput: sttEnabled(), npcVoice: ttsEnabled() ? "piper" : "browser" }}
    />
  );
}
