"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PLACES, STREET, STREET_LENGTH, clampX, placeAt, placeNear } from "./places";
import { Car, Ground, Person, ROOF_Y, Skyline, StreetFacade, StreetProps } from "./StreetArt";
import type { Avatar } from "./types";

/** Velocidad al caminar, en unidades de calle por segundo. */
const SPEED = 340;
/** Ancho mínimo visible: una fachada con sus costados, para que en el celular no quede todo enorme. */
const MIN_VIEW = STREET.facade + STREET.gap + 40;
const TAP_SLOP = 8;

const PASSERSBY: { avatar: Avatar; from: number; to: number; speed: number }[] = [
  { avatar: { skin: "#8d5a3b", hair: "short", hairColor: "#1f1a17", shirt: "#3a86d6" }, from: 200, to: 1700, speed: 70 },
  { avatar: { skin: "#f1c7a3", hair: "bun", hairColor: "#a0662f", shirt: "#f5b62e" }, from: 1300, to: 3000, speed: 55 },
  { avatar: { skin: "#c68b5e", hair: "curly", hairColor: "#2b211c", shirt: "#7b4bb7" }, from: 2400, to: STREET_LENGTH - 200, speed: 62 },
];

const CARS = [
  { color: "#f5b62e", lane: 0, duration: 22, delay: 0 },
  { color: "#c33a22", lane: 1, duration: 26, delay: -9 },
  { color: "#0f7a74", lane: 0, duration: 24, delay: -14 },
  { color: "#ffffff", lane: 1, duration: 30, delay: -21 },
];

const CLOUDS = [
  { top: 8, size: 140, duration: 70, delay: 0 },
  { top: 22, size: 90, duration: 55, delay: -30 },
  { top: 4, size: 110, duration: 85, delay: -60 },
];

export interface StreetGameProps {
  avatar: Avatar;
  startX: number;
  unlocked: Set<string>;
  /** Lugar de la misión que sigue: se marca con una flecha. */
  target: string | null;
  /** Pedido de caminar hasta un lugar (desde la lista de lugares). n cambia para repetir el pedido. */
  goTo: { placeId: string; n: number } | null;
  label: string;
  /** Dirección del texto de la interfaz (la calle siempre va de izquierda a derecha). */
  dir: "ltr" | "rtl";
  walkLeft: string;
  walkRight: string;
  /** Contenido del centro de la barra de control (el lugar cercano y el botón para entrar). */
  dock: ReactNode;
  onNear: (placeId: string | null) => void;
  onEnter: (placeId: string) => void;
  onMove: (x: number) => void;
}

export function StreetGame(props: StreetGameProps) {
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const far = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLDivElement>(null);
  const facing = useRef<HTMLDivElement>(null);
  const walkers = useRef<(HTMLDivElement | null)[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Estado del movimiento (fuera de React: se actualiza 60 veces por segundo).
  const x = useRef(clampX(props.startX));
  const keys = useRef({ left: false, right: false });
  const held = useRef(0);
  const auto = useRef<number | null>(null);
  const glide = useRef(0);
  const drag = useRef<{ id: number; startClient: number; startX: number; moved: boolean; lastClient: number; lastT: number; v: number } | null>(null);
  const near = useRef<string | null>(null);
  const passers = useRef(PASSERSBY.map((p, i) => ({ x: p.from + i * 120, dir: i % 2 ? -1 : 1 })));

  // Se guardan las funciones más recientes para usarlas dentro del bucle sin reiniciarlo.
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  const scale = size.h > 0 ? Math.min(size.h / STREET.height, size.w / MIN_VIEW) : 1;
  const viewUnits = size.w / scale;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Caminar hasta un lugar pedido desde afuera (lista de lugares).
  useEffect(() => {
    if (!props.goTo) return;
    const place = PLACES.find((p) => p.id === props.goTo!.placeId);
    if (place) {
      auto.current = place.doorX;
      glide.current = 0;
    }
  }, [props.goTo]);

  // Teclado: flechas o A/D para caminar, Enter para entrar.
  useEffect(() => {
    const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
    const down = (event: KeyboardEvent) => {
      if (typing(event)) return;
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") keys.current.left = true;
      else if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") keys.current.right = true;
      else if (event.key === "Enter" && near.current && latest.current.unlocked.has(near.current)) latest.current.onEnter(near.current);
      else return;
      auto.current = null;
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") keys.current.left = false;
      if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") keys.current.right = false;
    };
    const blur = () => (keys.current = { left: false, right: false });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // Bucle de animación.
  useEffect(() => {
    if (!size.w) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const before = x.current;
      const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0) || held.current;

      if (drag.current) {
        // Mientras se desliza, la posición la marca el dedo.
      } else if (dir) {
        x.current += dir * SPEED * dt;
      } else if (auto.current !== null) {
        const delta = auto.current - x.current;
        const step = Math.sign(delta) * Math.min(Math.abs(delta), SPEED * 1.15 * dt);
        x.current += step;
        if (Math.abs(delta) < 2) auto.current = null;
      } else if (Math.abs(glide.current) > 5) {
        x.current += glide.current * dt;
        glide.current *= Math.pow(0.04, dt);
      } else glide.current = 0;
      x.current = clampX(x.current);

      const moved = x.current - before;
      const camera = Math.min(Math.max(x.current - viewUnits / 2, 0), Math.max(0, STREET_LENGTH - viewUnits));
      if (world.current) world.current.style.transform = `translate3d(${-camera * scale}px,0,0)`;
      if (far.current) far.current.style.transform = `translate3d(${-camera * scale * 0.3}px,0,0)`;
      if (player.current) {
        player.current.style.transform = `translate3d(${x.current * scale}px,0,0)`;
        player.current.classList.toggle("walking", Math.abs(moved) > 0.05);
      }
      if (facing.current && Math.abs(moved) > 0.05) facing.current.style.transform = `scaleX(${moved < 0 ? -1 : 1})`;

      passers.current.forEach((p, i) => {
        const route = PASSERSBY[i];
        p.x += p.dir * route.speed * dt;
        if (p.x > route.to) p.dir = -1;
        if (p.x < route.from) p.dir = 1;
        const element = walkers.current[i];
        if (element) {
          element.style.transform = `translate3d(${p.x * scale}px,0,0)`;
          (element.firstElementChild as HTMLElement | null)?.style.setProperty("transform", `scaleX(${p.dir})`);
        }
      });

      const nearby = placeNear(x.current)?.id ?? null;
      if (nearby !== near.current) {
        near.current = nearby;
        latest.current.onNear(nearby);
      }
      if (moved) latest.current.onMove(x.current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [size.w, scale, viewUnits]);

  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, startClient: event.clientX, startX: x.current, moved: false, lastClient: event.clientX, lastT: performance.now(), v: 0 };
    glide.current = 0;
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.startClient;
    if (!d.moved && Math.abs(dx) < TAP_SLOP) return;
    d.moved = true;
    auto.current = null;
    // Deslizar la calle: el mundo sigue al dedo y el personaje camina hacia el otro lado.
    x.current = clampX(d.startX - dx / scale);
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT) / 1000;
    d.v = 0.7 * d.v + 0.3 * (-(event.clientX - d.lastClient) / scale / dt);
    d.lastClient = event.clientX;
    d.lastT = now;
  }

  function pointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    if (d.moved) {
      glide.current = Math.max(-900, Math.min(900, d.v));
      return;
    }
    // Toque: caminar hasta el lugar tocado (o hasta ese punto de la vereda).
    const rect = event.currentTarget.getBoundingClientRect();
    const camera = Math.min(Math.max(x.current - viewUnits / 2, 0), Math.max(0, STREET_LENGTH - viewUnits));
    const tapped = camera + (event.clientX - rect.left) / scale;
    const place = placeAt(tapped);
    auto.current = place ? place.doorX : clampX(tapped);
  }

  // Flechas: mientras el dedo está apoyado, el personaje camina.
  function startWalk(event: React.PointerEvent<HTMLButtonElement>) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    held.current = Number(event.currentTarget.dataset.dir);
    auto.current = null;
    glide.current = 0;
  }
  function stopWalk() {
    held.current = 0;
  }
  const walkButton = {
    onPointerDown: startWalk,
    onPointerUp: stopWalk,
    onPointerCancel: stopWalk,
    onLostPointerCapture: stopWalk,
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  };

  const sceneHeight = STREET.height * scale;
  const targetPlace = props.target ? PLACES.find((p) => p.id === props.target) : null;

  return (
    <div className="flex size-full flex-col">
      <div
        ref={stage}
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
        style={{ background: "linear-gradient(#8fd0ef 0%, #c9ecf7 55%, #f7ead0 100%)" }}
        dir="ltr"
        role="application"
        aria-label={props.label}
        data-testid="city-canvas"
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={() => (drag.current = null)}
      >
        {/* Sol y nubes */}
        <div className="pointer-events-none absolute end-[12%] top-[10%] size-16 rounded-full bg-sun shadow-[0_0_60px_20px_rgb(245_182_46/0.45)] sm:size-20" aria-hidden="true" />
        {CLOUDS.map((cloud, i) => (
          <div
            key={i}
            className="cloud pointer-events-none absolute start-0"
            style={{ top: `${cloud.top}%`, animationDuration: `${cloud.duration}s`, animationDelay: `${cloud.delay}s` }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 140 60" width={cloud.size} height={cloud.size * 0.43}>
              <path d="M20 50a18 18 0 010-36 26 26 0 0148-6 22 22 0 0138 12 16 16 0 0114 30z" fill="#ffffff" opacity="0.9" />
            </svg>
          </div>
        ))}

        {size.w > 0 && (
          <div className="absolute inset-x-0 bottom-0" style={{ height: sceneHeight }}>
            {/* Ciudad lejana: se mueve más lento (profundidad) */}
            <div ref={far} className="pointer-events-none absolute bottom-[22%] start-0 will-change-transform" style={{ width: STREET_LENGTH * scale * 0.3 + size.w, height: sceneHeight * 0.55 }} aria-hidden="true">
              <Skyline width={1600} height={300} />
            </div>

            {/* La calle */}
            <div ref={world} className="absolute bottom-0 start-0 will-change-transform" style={{ width: STREET_LENGTH * scale, height: sceneHeight }}>
              <svg viewBox={`0 0 ${STREET_LENGTH} ${STREET.height}`} width={STREET_LENGTH * scale} height={sceneHeight} className="absolute inset-0" aria-hidden="true">
                <Ground length={STREET_LENGTH} />
                <StreetProps places={PLACES} />
                {PLACES.map((place) => <StreetFacade key={place.id} place={place} locked={!props.unlocked.has(place.id)} />)}
              </svg>

              {/* Puerta de la misión que sigue: brilla y tiene una flecha encima */}
              {targetPlace && (
                <>
                  <div
                    className="door-glow pointer-events-none absolute rounded-lg border-4 border-sun"
                    style={{ left: (targetPlace.doorX - 44) * scale, top: (STREET.ground - 128) * scale, width: 88 * scale, height: 128 * scale }}
                    aria-hidden="true"
                  />
                  <div className="marker-bounce pointer-events-none absolute" style={{ left: targetPlace.doorX * scale, top: (ROOF_Y[targetPlace.kind] - 64) * scale }} aria-hidden="true">
                    <svg viewBox="0 0 40 52" width={Math.max(28, 40 * scale)} height={Math.max(36, 52 * scale)}>
                      <path d="M20 50 4 26a20 20 0 1132 0z" fill="#c33a22" stroke="#ffffff" strokeWidth="3" />
                      <circle cx="20" cy="19" r="7" fill="#ffffff" />
                    </svg>
                  </div>
                </>
              )}

              {/* Autos */}
              {CARS.map((car, i) => (
                <div
                  key={i}
                  className={`${car.lane === 0 ? "car-right" : "car-left"} pointer-events-none absolute`}
                  style={{
                    top: (STREET.ground + 64 + car.lane * 20) * scale,
                    width: 120 * scale,
                    animationDuration: `${car.duration}s`,
                    animationDelay: `${car.delay}s`,
                    transform: car.lane === 1 ? "scaleX(-1)" : undefined,
                  }}
                  aria-hidden="true"
                >
                  <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>
                    <Car color={car.color} />
                  </div>
                </div>
              ))}

              {/* Vecinos que pasean */}
              {PASSERSBY.map((p, i) => (
                <div key={i} ref={(element) => { walkers.current[i] = element; }} className="walking pointer-events-none absolute start-0 will-change-transform" style={{ bottom: (STREET.height - STREET.ground + 6) * scale }} aria-hidden="true">
                  <div className="-translate-x-1/2 opacity-90">
                    <Person avatar={p.avatar} scale={scale * 0.82} />
                  </div>
                </div>
              ))}

              {/* Tu personaje */}
              <div ref={player} className="pointer-events-none absolute start-0 will-change-transform" style={{ bottom: (STREET.height - STREET.ground - 14) * scale }} data-testid="player">
                <div className="-translate-x-1/2">
                  <div ref={facing}>
                    <Person avatar={props.avatar} scale={scale * 1.05} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Barra de control: flechas grandes para el pulgar y, en el medio, el lugar cercano.
          La calle va siempre de izquierda a derecha, también en hebreo. */}
      <div dir="ltr" className="flex items-center gap-2 border-t border-line bg-paper px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-3">
        <button type="button" aria-label={props.walkLeft} className="flex size-14 shrink-0 touch-none items-center justify-center rounded-2xl bg-ink text-paper shadow-card active:scale-95" data-dir="-1" {...walkButton}>
          <svg viewBox="0 0 24 24" className="size-8" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="min-w-0 flex-1" dir={props.dir}>{props.dock}</div>
        <button type="button" aria-label={props.walkRight} className="flex size-14 shrink-0 touch-none items-center justify-center rounded-2xl bg-ink text-paper shadow-card active:scale-95" data-dir="1" {...walkButton}>
          <svg viewBox="0 0 24 24" className="size-8" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
    </div>
  );
}
