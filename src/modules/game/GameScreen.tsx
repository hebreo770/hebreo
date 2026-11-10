"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/modules/i18n/config";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { savePositionAction } from "./actions";
import { AvatarCreator } from "./AvatarCreator";
import { MissionView, type ClientMission, type MissionDone, type VoiceFeatures } from "./MissionView";
import { PLACES, START, placeById } from "./places";
import { BADGES, levelFor, nextMission, unlockedPlaces } from "./progression";
import type { Avatar, GameState } from "./types";

const CityGame = dynamic(() => import("./CityGame").then((m) => m.CityGame), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-paper-deep" />,
});

const SAVE_EVERY_MS = 30_000;
/** La plaza de la ciudad lleva a la comunidad. */
const COMMUNITY_PLACE = "plaza";

export function GameScreen(props: { locale: Locale; messages: Messages; initial: GameState; missions: ClientMission[]; features: VoiceFeatures }) {
  const { locale, messages: m, missions } = props;
  const [avatar, setAvatar] = useState<Avatar | null>(props.initial.avatar);
  const [editing, setEditing] = useState(false);
  const [xp, setXp] = useState(props.initial.xp);
  const [badges, setBadges] = useState(props.initial.badges);
  const [completed, setCompleted] = useState(props.initial.completed);
  const [near, setNear] = useState<string | null>(null);
  const [mission, setMission] = useState<ClientMission | null>(null);
  const [showBadges, setShowBadges] = useState(false);
  const initialPosition = props.initial.position ?? START;
  const position = useRef(initialPosition);
  const saved = useRef(initialPosition);
  // Punto de partida del mapa: se actualiza al volver de una misión.
  const [start, setStart] = useState(initialPosition);

  const unlocked = useMemo(() => unlockedPlaces({ completed }, missions), [completed, missions]);
  const next = useMemo(() => nextMission({ completed }, missions), [completed, missions]);
  const target = next && unlocked.has(next.placeId) ? next.placeId : null;
  const level = levelFor(xp);
  const router = useRouter();
  const placeName = (id: string) => placeById(id)?.name[locale] ?? id;

  const savePosition = useCallback(() => {
    const { x, y } = position.current;
    if (Math.abs(x - saved.current.x) < 4 && Math.abs(y - saved.current.y) < 4) return;
    saved.current = { x, y };
    void savePositionAction(x, y);
  }, []);

  useEffect(() => {
    const timer = setInterval(savePosition, SAVE_EVERY_MS);
    return () => clearInterval(timer);
  }, [savePosition]);

  /** Misión que se juega en un lugar: la pendiente o, si ya se hizo, la última para practicar. */
  const missionAt = useCallback(
    (placeId: string) => {
      const here = missions.filter((x) => x.placeId === placeId);
      return here.find((x) => !completed[x.id]) ?? here.at(-1) ?? null;
    },
    [missions, completed],
  );

  const enter = useCallback(
    (placeId: string) => {
      if (!unlocked.has(placeId)) return;
      if (placeId === COMMUNITY_PLACE) {
        savePosition();
        router.push(`/${locale}/panel/comunidad`);
        return;
      }
      const found = missionAt(placeId);
      if (!found) return;
      savePosition();
      setStart(position.current);
      setNear(null);
      setMission(found);
    },
    [unlocked, missionAt, savePosition, router, locale],
  );

  function finished(done: MissionDone) {
    if (!mission) return;
    setXp((value) => value + done.xpGained);
    setBadges((list) => [...new Set([...list, ...done.badges])]);
    setCompleted((map) => ({
      ...map,
      [mission.id]: { at: map[mission.id]?.at ?? new Date().toISOString(), bestScore: Math.max(map[mission.id]?.bestScore ?? 0, done.score), plays: (map[mission.id]?.plays ?? 0) + 1 },
    }));
    setMission(null);
  }

  const frame = "relative h-[calc(100dvh-11rem)] min-h-[26rem] md:h-[calc(100dvh-5rem)]";

  if (!avatar || editing) {
    return (
      <AvatarCreator
        initial={avatar}
        messages={m}
        onSaved={(value) => {
          setAvatar(value);
          setEditing(false);
        }}
      />
    );
  }

  if (mission) {
    return (
      <div className={frame}>
        <MissionView
          mission={mission}
          locale={locale}
          messages={m}
          avatar={avatar}
          placeName={placeName(mission.placeId)}
          unlockNames={Object.fromEntries(PLACES.map((p) => [p.id, p.name[locale]]))}
          features={props.features}
          onExit={() => setMission(null)}
          onFinished={finished}
        />
      </div>
    );
  }

  const nearPlace = near ? placeById(near) : null;
  const nearMission = near ? missionAt(near) : null;

  return (
    <div className={`${frame} overflow-hidden rounded-2xl border border-line`}>
      <CityGame
        avatar={avatar}
        start={start}
        unlocked={unlocked}
        target={target}
        label={m["game.mapLabel"]}
        onNear={setNear}
        onEnter={enter}
        onMove={(x, y) => (position.current = { x, y })}
      />

      {/* Estado del jugador */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-paper/95 px-3 py-2 shadow-card" data-testid="hud">
          <span className="flex size-11 items-center justify-center rounded-full bg-ink font-display text-lg text-paper" title={m["game.level"]}>
            {level.level}
          </span>
          <div className="w-28 sm:w-40">
            <p className="text-xs font-semibold text-ink-soft">{formatMessage(m["game.xp"], { xp })}</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper-deep">
              <div className="h-full rounded-full bg-sun" style={{ width: `${(level.inLevel / level.needed) * 100}%` }} />
            </div>
          </div>
          <button type="button" onClick={() => setShowBadges((v) => !v)} className="text-sm font-semibold text-sea underline underline-offset-4">
            {formatMessage(m["game.badgesCount"], { n: badges.length })}
          </button>
          <button type="button" onClick={() => setEditing(true)} className="hidden text-sm font-semibold text-sea underline underline-offset-4 sm:inline">
            {m["game.editAvatar"]}
          </button>
        </div>
        <div className="pointer-events-auto max-w-xs rounded-2xl bg-paper/95 px-4 py-2 shadow-card" data-testid="current-mission">
          {next ? (
            <>
              <p className="text-xs font-semibold text-stamp">{next.title[locale]}</p>
              <p className="text-sm">{formatMessage(m["game.goTo"], { place: placeName(next.placeId), npc: next.npc.name })}</p>
            </>
          ) : (
            <p className="text-sm">{m["game.seasonDone"]}</p>
          )}
        </div>
      </div>

      {showBadges && (
        <div className="absolute inset-x-3 top-20 z-10 max-w-sm rounded-2xl bg-white p-4 shadow-card">
          <p className="font-display text-xl">{m["game.badges"]}</p>
          {badges.length === 0 ? (
            <p className="mt-1 text-ink-soft">{m["game.noBadges"]}</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {badges.filter((b) => BADGES[b]).map((b) => (
                <li key={b}>
                  <p className="font-semibold">★ {BADGES[b].title[locale]}</p>
                  <p className="text-sm text-ink-soft">{BADGES[b].text[locale]}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Puerta cercana */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3">
        {nearPlace ? (
          <div className="pointer-events-auto w-full max-w-md rounded-2xl bg-white p-4 text-center shadow-card" data-testid="door-panel">
            <p className="font-display text-xl">{nearPlace.name[locale]}</p>
            {!unlocked.has(nearPlace.id) ? (
              <p className="mt-1 text-ink-soft">{m["game.placeLocked"]}</p>
            ) : nearPlace.id === COMMUNITY_PLACE ? (
              <>
                <p className="mt-1 text-ink-soft">{m["game.plazaText"]}</p>
                <Link href={`/${locale}/panel/comunidad`} className="btn btn-primary mt-2 w-full">{m["game.plazaEnter"]}</Link>
              </>
            ) : nearMission ? (
              <button type="button" onClick={() => enter(nearPlace.id)} className="btn btn-primary mt-2 w-full">
                {completed[nearMission.id] ? m["game.practice"] : formatMessage(m["game.enter"], { npc: nearMission.npc.name })}
              </button>
            ) : (
              <p className="mt-1 text-ink-soft">{m["game.placeSoon"]}</p>
            )}
          </div>
        ) : (
          <p className="rounded-full bg-ink/80 px-4 py-2 text-sm text-paper">{m["game.controls"]}</p>
        )}
      </div>
    </div>
  );
}
