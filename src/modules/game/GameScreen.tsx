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
import { PLACES, placeById, startPosition, toSaved } from "./places";
import { BADGES, levelFor, nextMission, unlockedPlaces } from "./progression";
import { npcCharacter, playerCharacter } from "./three/assets";
import { Joystick, type Stick } from "./three/Joystick";
import type { Avatar, GameState } from "./types";

/** La ciudad 3D se carga solo en el navegador. */
const City3D = dynamic(() => import("./three/City3D"), { ssr: false, loading: () => <div className="size-full animate-pulse bg-[#bfe6f7]" /> });

const SAVE_EVERY_MS = 30_000;
/** La plaza de la ciudad lleva a la comunidad. */
const COMMUNITY_PLACE = "plaza";

/**
 * En el celular el juego ocupa toda la pantalla (sin la barra de la academia) y tiene su propio
 * botón para volver. En la computadora queda dentro del panel.
 */
const SHELL = "fixed inset-0 z-[60] flex flex-col bg-paper md:relative md:inset-auto md:z-auto md:h-[calc(100dvh-4rem)] md:overflow-hidden md:rounded-2xl md:border md:border-line";

function IconButton({ label, onClick, href, children }: { label: string; onClick?: () => void; href?: string; children: React.ReactNode }) {
  const className = "flex size-11 shrink-0 items-center justify-center rounded-full bg-paper/95 text-ink shadow-card transition active:scale-95";
  return href ? (
    <Link href={href} aria-label={label} title={label} className={className}>{children}</Link>
  ) : (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={className}>{children}</button>
  );
}

function Sheet({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-end justify-center bg-ink/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="sheet-up max-h-[80%] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-card sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-display text-2xl">{title}</p>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex size-10 items-center justify-center rounded-full bg-paper-deep text-xl">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function GameScreen(props: { locale: Locale; messages: Messages; initial: GameState; missions: ClientMission[]; features: VoiceFeatures }) {
  const { locale, messages: m, missions } = props;
  const [avatar, setAvatar] = useState<Avatar | null>(props.initial.avatar);
  const [editing, setEditing] = useState(false);
  const [xp, setXp] = useState(props.initial.xp);
  const [badges, setBadges] = useState(props.initial.badges);
  const [completed, setCompleted] = useState(props.initial.completed);
  const [near, setNear] = useState<string | null>(null);
  const [mission, setMission] = useState<ClientMission | null>(null);
  const [sheet, setSheet] = useState<"badges" | "places" | null>(null);
  const [goTo, setGoTo] = useState<{ placeId: string; n: number } | null>(null);
  const initialPosition = startPosition(props.initial.position);
  const position = useRef(initialPosition);
  const saved = useRef(initialPosition);
  // Al volver de una misión, el personaje aparece donde estaba.
  const [start, setStart] = useState(initialPosition);
  const stick = useRef<Stick>({ x: 0, y: 0 });
  const missionInHistory = useRef(false);

  const unlocked = useMemo(() => unlockedPlaces({ completed }, missions), [completed, missions]);
  const next = useMemo(() => nextMission({ completed }, missions), [completed, missions]);
  const target = next && unlocked.has(next.placeId) ? next.placeId : null;
  const level = levelFor(xp);
  const router = useRouter();
  const placeName = (id: string) => placeById(id)?.name[locale] ?? id;

  const savePosition = useCallback(() => {
    const { x, z } = position.current;
    if (Math.hypot(x - saved.current.x, z - saved.current.z) < 3) return;
    saved.current = { x, z };
    const point = toSaved({ x, z });
    void savePositionAction(point.x, point.y);
  }, []);

  useEffect(() => {
    const timer = setInterval(savePosition, SAVE_EVERY_MS);
    window.addEventListener("pagehide", savePosition);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", savePosition);
    };
  }, [savePosition]);

  // La flecha "atrás" del celular cierra la conversación y vuelve a la calle.
  useEffect(() => {
    const onPop = () => {
      if (!missionInHistory.current) return;
      missionInHistory.current = false;
      setMission(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const closeMission = useCallback(() => {
    if (missionInHistory.current) {
      missionInHistory.current = false;
      window.history.back();
    }
    setMission(null);
  }, []);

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
      window.history.pushState({ ...window.history.state, viviMission: found.id }, "");
      missionInHistory.current = true;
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
    closeMission();
  }

  const walkTo = (placeId: string) => {
    setSheet(null);
    setGoTo((current) => ({ placeId, n: (current?.n ?? 0) + 1 }));
  };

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
      <div className={SHELL}>
        <MissionView
          mission={mission}
          locale={locale}
          messages={m}
          avatar={avatar}
          placeName={placeName(mission.placeId)}
          unlockNames={Object.fromEntries(PLACES.map((p) => [p.id, p.name[locale]]))}
          features={props.features}
          onExit={closeMission}
          onFinished={finished}
        />
      </div>
    );
  }

  const nearPlace = near ? placeById(near) : null;
  const nearMission = near ? missionAt(near) : null;

  const dock = nearPlace ? (
    <div className="pop-in w-full rounded-2xl bg-white/95 p-3 text-center shadow-card" data-testid="door-panel" key={nearPlace.id}>
      <p className="truncate font-display text-lg leading-tight">{nearPlace.name[locale]}</p>
      {!unlocked.has(nearPlace.id) ? (
        <p className="text-sm text-ink-soft">{m["game.placeLocked"]}</p>
      ) : nearPlace.id === COMMUNITY_PLACE ? (
        <Link href={`/${locale}/panel/comunidad`} className="btn btn-primary mt-1 min-h-11 w-full">{m["game.plazaEnter"]}</Link>
      ) : nearMission && !nearMission.lessonDone ? (
        <>
          <p className="text-sm text-ink-soft">{m["game.lessonFirst"]}</p>
          <Link href={`/${locale}/panel/leccion/${nearMission.lessonId}`} className="btn btn-primary mt-1 min-h-11 w-full">{m["game.goToLesson"]}</Link>
        </>
      ) : nearMission ? (
        <button type="button" onClick={() => enter(nearPlace.id)} className="btn btn-primary mt-1 min-h-11 w-full">
          {completed[nearMission.id] ? m["game.practice"] : formatMessage(m["game.enter"], { npc: nearMission.npc.name })}
        </button>
      ) : (
        <p className="text-sm text-ink-soft">{m["game.placeSoon"]}</p>
      )}
    </div>
  ) : (
    <p className="rounded-2xl bg-ink/70 px-3 py-2 text-center text-sm leading-snug text-paper backdrop-blur-sm">{m["game.controls"]}</p>
  );
  // Personaje de cada lugar abierto que tiene misión: espera en la puerta.
  const npcs = PLACES.filter((p) => unlocked.has(p.id) && p.id !== COMMUNITY_PLACE)
    .map((p) => ({ place: p, mission: missionAt(p.id) }))
    .filter((row): row is { place: (typeof PLACES)[number]; mission: ClientMission } => row.mission !== null)
    .map(({ place, mission: found }) => ({ placeId: place.id, character: npcCharacter(place.id, found.npc.name, found.npc.model) }));

  return (
    <div className={SHELL}>
      <div className="relative min-h-0 flex-1">
        <City3D
          player={playerCharacter(avatar)}
          start={start}
          unlocked={unlocked}
          target={target}
          npcs={npcs}
          goTo={goTo}
          stickRef={stick}
          label={m["game.mapLabel"]}
          loadingLabel={m["game.loading"]}
          lockedLabel={m["game.closedPlace"]}
          onNear={setNear}
          onEnter={enter}
          onMove={(x, z) => (position.current = { x, z })}
        />

        {/* Abajo: joystick para el pulgar y, al lado, el lugar cercano con su botón para entrar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto">
            <Joystick valueRef={stick} label={m["game.joystick"]} />
          </div>
          <div className="pointer-events-auto min-w-0 flex-1 md:max-w-sm">{dock}</div>
        </div>

        {/* Barra superior: volver, nivel, lugares y personaje */}
        <div className="pointer-events-none absolute inset-x-0 top-0 space-y-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <div className="pointer-events-auto">
              <IconButton label={m["game.back"]} href={`/${locale}/panel`}>
                <svg viewBox="0 0 24 24" className="size-6 rtl:-scale-x-100" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </IconButton>
            </div>
            <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 rounded-full bg-paper/95 py-1 ps-1 pe-3 shadow-card" data-testid="hud">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink font-display text-paper" title={m["game.level"]}>{level.level}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink-soft">{formatMessage(m["game.xp"], { xp })}</p>
                <div className="mt-0.5 h-2 overflow-hidden rounded-full bg-paper-deep">
                  <div className="h-full rounded-full bg-sun transition-[width] duration-700" style={{ width: `${(level.inLevel / level.needed) * 100}%` }} />
                </div>
              </div>
              <button type="button" onClick={() => setSheet("badges")} className="shrink-0 rounded-full bg-sun/25 px-2.5 py-1 text-xs font-bold">
                <span className="sm:hidden" aria-hidden="true">★ {badges.length}</span>
                <span className="sr-only sm:not-sr-only">★ {formatMessage(m["game.badgesCount"], { n: badges.length })}</span>
              </button>
            </div>
            <div className="pointer-events-auto">
              <IconButton label={m["game.places"]} onClick={() => setSheet("places")}>
                <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
              </IconButton>
            </div>
            <div className="pointer-events-auto">
              <IconButton label={m["game.editAvatar"]} onClick={() => setEditing(true)}>
                <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M4 21c1-4 4-6 8-6s7 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </IconButton>
            </div>
          </div>

          {/* Misión que sigue: tocándola, el personaje camina hasta ahí (o, si falta estudiar, va a la lección) */}
          <button
            type="button"
            onClick={() => {
              if (next && !next.lessonDone) router.push(`/${locale}/panel/leccion/${next.lessonId}`);
              else if (next && target) walkTo(next.placeId);
            }}
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-white/95 px-3 py-2 text-start shadow-card"
            data-testid="current-mission"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-stamp text-lg text-white" aria-hidden="true">!</span>
            <span className="min-w-0 flex-1">
              {next ? (
                <>
                  <span className="block truncate text-xs font-bold text-stamp">{next.title[locale]}</span>
                  <span className="block text-sm leading-snug">
                    {next.lessonDone === false ? m["game.lessonFirst"] : formatMessage(m["game.goTo"], { place: placeName(next.placeId), npc: next.npc.name })}
                  </span>
                </>
              ) : (
                <span className="block text-sm">{m["game.seasonDone"]}</span>
              )}
            </span>
            {next && (target || next.lessonDone === false) && (
              <span className="shrink-0 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-bold text-paper">{next.lessonDone === false ? m["game.study"] : m["game.goNow"]}</span>
            )}
          </button>
        </div>

        {sheet === "badges" && (
          <Sheet title={m["game.badges"]} onClose={() => setSheet(null)} closeLabel={m["game.close"]}>
            {badges.length === 0 ? (
              <p className="text-ink-soft">{m["game.noBadges"]}</p>
            ) : (
              <ul className="space-y-3">
                {badges.filter((b) => BADGES[b]).map((b) => (
                  <li key={b} className="flex gap-3 rounded-2xl bg-sun/15 p-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sun text-lg" aria-hidden="true">★</span>
                    <span>
                      <span className="block font-semibold">{BADGES[b].title[locale]}</span>
                      <span className="block text-sm text-ink-soft">{BADGES[b].text[locale]}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Sheet>
        )}

        {sheet === "places" && (
          <Sheet title={m["game.placesTitle"]} onClose={() => setSheet(null)} closeLabel={m["game.close"]}>
            <ul className="space-y-2">
              {PLACES.map((place) => {
                const open = unlocked.has(place.id);
                return (
                  <li key={place.id}>
                    <button
                      type="button"
                      disabled={!open}
                      onClick={() => walkTo(place.id)}
                      className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 border-line bg-white px-3 text-start transition enabled:hover:border-ink/30 disabled:opacity-60"
                    >
                      <span className="size-4 shrink-0 rounded-full" style={{ background: place.color }} aria-hidden="true" />
                      <span className="min-w-0 flex-1 font-semibold">{place.name[locale]}</span>
                      {place.id === target && <span className="badge border-stamp text-stamp">{m["game.nextBadge"]}</span>}
                      <span className="shrink-0 text-sm font-bold text-sea">{open ? m["game.goHere"] : `🔒 ${m["game.closedPlace"]}`}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Sheet>
        )}
      </div>
    </div>
  );
}
