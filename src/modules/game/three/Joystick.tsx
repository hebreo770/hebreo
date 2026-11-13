"use client";

import { useRef, useState, type MutableRefObject } from "react";

/** Dirección del joystick: x a la derecha, y hacia arriba de la pantalla. Largo entre 0 y 1. */
export type Stick = { x: number; y: number };

const RADIUS = 46;

/** Joystick para el pulgar: se apoya, se arrastra y el personaje camina hacia ese lado. */
export function Joystick({ valueRef, label }: { valueRef: MutableRefObject<Stick>; label: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  function update(clientX: number, clientY: number) {
    const rect = base.current!.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy);
    if (length > RADIUS) {
      dx = (dx / length) * RADIUS;
      dy = (dy / length) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    valueRef.current = { x: dx / RADIUS, y: -dy / RADIUS };
  }

  function release() {
    setActive(false);
    setKnob({ x: 0, y: 0 });
    valueRef.current = { x: 0, y: 0 };
  }

  return (
    <div
      ref={base}
      role="application"
      aria-label={label}
      className={`relative size-32 shrink-0 touch-none rounded-full border-4 border-white/70 bg-ink/25 shadow-card backdrop-blur-sm transition-colors select-none ${active ? "bg-ink/35" : ""}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setActive(true);
        update(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => active && update(event.clientX, event.clientY)}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
      data-testid="joystick"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 size-14 rounded-full border-4 border-white bg-white/90 shadow-card"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}
