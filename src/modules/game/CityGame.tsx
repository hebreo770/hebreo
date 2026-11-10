"use client";

import { useEffect, useRef } from "react";
import { OBSTACLES, PLACES, STREETS, WORLD, type Place } from "./places";
import type { Avatar } from "./types";

type PhaserNS = typeof import("phaser");

export interface CityBridge {
  avatar: Avatar;
  unlocked: Set<string>;
  target: string | null;
  onNear: (placeId: string | null) => void;
  onEnter: (placeId: string) => void;
  onMove: (x: number, y: number) => void;
}

const SPEED = 230;
const RADIUS = 14;
const DOOR_RANGE = 70;
const hex = (color: string) => Number.parseInt(color.slice(1), 16);

function blocked(x: number, y: number) {
  if (x < RADIUS || y < RADIUS || x > WORLD.width - RADIUS || y > WORLD.height - RADIUS) return true;
  return OBSTACLES.some((o) => x > o.x - RADIUS && x < o.x + o.width + RADIUS && y > o.y - RADIUS && y < o.y + o.height + RADIUS);
}

/** Dibuja una persona simple con figuras. */
function drawPerson(Phaser: PhaserNS, scene: Phaser.Scene, avatar: Avatar, scale = 1) {
  const container = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.fillStyle(0x15233f, 0.15).fillEllipse(0, 18, 30, 8);
  g.fillStyle(hex(avatar.shirt)).fillRoundedRect(-12, -2, 24, 20, 8);
  g.fillStyle(hex(avatar.skin)).fillCircle(0, -14, 12);
  if (avatar.hair !== "none") {
    g.fillStyle(hex(avatar.hairColor));
    if (avatar.hair === "curly") [-8, 0, 8].forEach((dx) => g.fillCircle(dx, -24, 6));
    else g.fillEllipse(0, -22, 26, 12);
    if (avatar.hair === "long") g.fillRect(-12, -20, 5, 18).fillRect(7, -20, 5, 18);
    if (avatar.hair === "bun") g.fillCircle(0, -30, 6);
  }
  g.fillStyle(0x15233f).fillCircle(-4, -14, 1.8).fillCircle(4, -14, 1.8);
  container.add(g);
  container.setScale(scale);
  return { container, body: g };
}

function createScene(Phaser: PhaserNS, bridge: { current: CityBridge }, start: { x: number; y: number }, font: string) {
  return class City extends Phaser.Scene {
    private player!: Phaser.GameObjects.Container;
    private body!: Phaser.GameObjects.Graphics;
    private keys!: Record<string, Phaser.Input.Keyboard.Key>;
    private tapTarget: { x: number; y: number } | null = null;
    private near: string | null = null;
    private lastReport = 0;
    private walkTime = 0;
    private overlays = new Map<string, Phaser.GameObjects.Container>();
    private marker!: Phaser.GameObjects.Container;

    constructor() {
      super("city");
    }

    create() {
      const { width, height } = WORLD;
      this.cameras.main.setBounds(0, 0, width, height).setBackgroundColor("#e9dcc0");
      const ground = this.add.graphics();

      // Veredas y calles.
      const h = STREETS.horizontal;
      const v = STREETS.vertical;
      ground.fillStyle(0xd8c8a6).fillRect(0, h.y - 60, width, h.height + 120).fillRect(v.x - 60, 0, v.width + 120, height);
      ground.fillStyle(0x3a4560).fillRect(0, h.y, width, h.height).fillRect(v.x, 0, v.width, height);
      ground.fillStyle(0xfbf4e6);
      for (let x = 20; x < width; x += 70) if (x < v.x - 30 || x > v.x + v.width + 10) ground.fillRect(x, h.y + h.height / 2 - 3, 36, 6);
      for (let y = 20; y < height; y += 70) if (y < h.y - 30 || y > h.y + h.height + 10) ground.fillRect(v.x + v.width / 2 - 3, y, 6, 36);
      for (let i = 0; i < 6; i++) {
        ground.fillRect(v.x - 54, h.y + 6 + i * 12, 44, 7).fillRect(v.x + v.width + 10, h.y + 6 + i * 12, 44, 7);
      }

      // Árboles a lo largo de las veredas.
      const trees = this.add.graphics();
      for (let x = 60; x < width; x += 180) {
        if (Math.abs(x - (v.x + v.width / 2)) < 120) continue;
        [h.y - 40, h.y + h.height + 40].forEach((y) => {
          trees.fillStyle(0x15233f, 0.12).fillEllipse(x, y + 14, 34, 10);
          trees.fillStyle(0x4f8f3e).fillCircle(x, y, 18);
          trees.fillStyle(0x6fb257).fillCircle(x - 5, y - 5, 10);
        });
      }

      PLACES.forEach((place) => this.drawPlace(place));

      // Colectivo que pasa por la calle principal.
      const bus = this.add.container(-200, h.y + 22);
      const busBody = this.add.graphics();
      busBody.fillStyle(0xf5b62e).fillRoundedRect(0, 0, 130, 38, 8);
      busBody.fillStyle(0x2a3756);
      for (let i = 0; i < 4; i++) busBody.fillRoundedRect(10 + i * 28, 7, 20, 14, 3);
      busBody.fillStyle(0x15233f).fillCircle(26, 38, 8).fillCircle(104, 38, 8);
      bus.add(busBody);
      this.tweens.add({ targets: bus, x: width + 200, duration: 16000, repeat: -1, repeatDelay: 3000 });

      // Vecinos que caminan.
      const walkers: [number, number, number, Avatar][] = [
        [120, h.y - 30, 700, { skin: "#c98e62", hair: "short", hairColor: "#2b1b12", shirt: "#3a86d6" }],
        [1500, h.y + h.height + 30, 900, { skin: "#f6d7b8", hair: "long", hairColor: "#d9b26a", shirt: "#c33a22" }],
        [900, h.y + h.height + 30, 1460, { skin: "#6b4129", hair: "curly", hairColor: "#2b1b12", shirt: "#f5b62e" }],
      ];
      walkers.forEach(([x, y, toX, look], i) => {
        const person = drawPerson(Phaser, this, look, 0.9).container.setPosition(x, y).setDepth(y);
        this.tweens.add({ targets: person, x: toX, duration: 9000 + i * 2500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      });

      // Marcador de la próxima misión.
      this.marker = this.add.container(0, 0).setDepth(5000);
      const markerShape = this.add.graphics();
      markerShape.fillStyle(0xc33a22).fillCircle(0, 0, 16).fillTriangle(-8, 12, 8, 12, 0, 26);
      markerShape.fillStyle(0xffffff).fillRect(-2.5, -9, 5, 11).fillCircle(0, 7, 2.8);
      this.marker.add(markerShape);
      this.tweens.add({ targets: markerShape, y: -10, duration: 600, yoyo: true, repeat: -1, ease: "Sine.inOut" });

      // Personaje del alumno.
      const person = drawPerson(Phaser, this, bridge.current.avatar, 1.15);
      this.player = person.container.setPosition(start.x, start.y);
      this.body = person.body;
      this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
      if (this.scale.width < 600) this.cameras.main.setZoom(0.8);

      const keyboard = this.input.keyboard!;
      this.keys = keyboard.addKeys("UP,DOWN,LEFT,RIGHT,W,A,S,D,ENTER,SPACE") as Record<string, Phaser.Input.Keyboard.Key>;
      keyboard.on("keydown-ENTER", () => this.enter());
      keyboard.on("keydown-SPACE", () => this.enter());
      this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        this.tapTarget = { x: pointer.worldX, y: pointer.worldY };
      });

      this.game.events.on("refresh", () => this.refresh());
      this.refresh();
    }

    private drawPlace(place: Place) {
      const g = this.add.graphics().setDepth(place.y + place.height);
      const { x, y, width, height } = place;
      const doorAtBottom = place.door.y > y;
      if (place.kind === "park") {
        g.fillStyle(place.wall).fillRoundedRect(x, y, width, height, 18);
        g.fillStyle(0xd8c8a6).fillRect(x + width / 2 - 14, y, 28, height).fillRect(x, y + height / 2 - 14, width, 28);
        g.fillStyle(0x9ad1e6).fillCircle(x + width / 2, y + height / 2, 30);
        g.fillStyle(0xfbf4e6).fillCircle(x + width / 2, y + height / 2, 10);
        [[40, 40], [width - 40, 40], [40, height - 40], [width - 40, height - 40]].forEach(([dx, dy]) => {
          g.fillStyle(0x4f8f3e).fillCircle(x + dx, y + dy, 24);
          g.fillStyle(0x6fb257).fillCircle(x + dx - 6, y + dy - 6, 12);
        });
      } else {
        g.fillStyle(0x15233f, 0.15).fillRect(x + 8, y + 10, width, height);
        g.fillStyle(place.wall).fillRect(x, y, width, height);
        const roofY = doorAtBottom ? y : y + height - 28;
        g.fillStyle(place.roof).fillRect(x - 6, roofY, width + 12, 28);
        g.fillStyle(0x9ad1e6);
        for (let row = 0; row < 3; row++) {
          for (let col = 0; col < 4; col++) {
            const wy = doorAtBottom ? y + 44 + row * 44 : y + 24 + row * 44;
            if ((doorAtBottom && row === 2) || (!doorAtBottom && row === 0)) if (col === 1 || col === 2) continue;
            g.fillRect(x + 22 + col * 50, wy, 30, 26);
          }
        }
        const doorY = doorAtBottom ? y + height - 52 : y;
        g.fillStyle(0x6b4129).fillRect(place.door.x - 22, doorY, 44, 52);
        g.fillStyle(0xf5b62e).fillCircle(place.door.x + 12, doorY + 28, 3);
      }
      const signY = place.door.y > y ? y + height - 72 : y + 34;
      this.add
        .text(place.door.x, place.kind === "park" ? y - 18 : signY, place.sign, {
          fontFamily: font,
          fontSize: "15px",
          fontStyle: "bold",
          color: "#fbf4e6",
          backgroundColor: "#15233f",
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(place.y + place.height + 1);

      const overlay = this.add.container(0, 0).setDepth(place.y + place.height + 2);
      const veil = this.add.graphics();
      veil.fillStyle(0xe9dcc0, 0.62).fillRect(x - 6, y - 4, width + 12, height + 8);
      veil.fillStyle(0x15233f).fillRoundedRect(x + width / 2 - 16, y + height / 2 - 6, 32, 26, 5);
      veil.lineStyle(5, 0x15233f).beginPath().arc(x + width / 2, y + height / 2 - 6, 10, Math.PI, 0).strokePath();
      overlay.add(veil);
      this.overlays.set(place.id, overlay);
    }

    private refresh() {
      const { unlocked, target } = bridge.current;
      this.overlays.forEach((overlay, id) => overlay.setVisible(!unlocked.has(id)));
      const place = target ? PLACES.find((p) => p.id === target) : null;
      this.marker.setVisible(!!place);
      // Sobre el techo del edificio, para no tapar el cartel.
      if (place) this.marker.setPosition(place.door.x, place.y - 34);
    }

    private enter() {
      if (this.near) bridge.current.onEnter(this.near);
    }

    update(time: number, delta: number) {
      const k = this.keys;
      let dx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
      let dy = (k.DOWN.isDown || k.S.isDown ? 1 : 0) - (k.UP.isDown || k.W.isDown ? 1 : 0);
      if (dx || dy) this.tapTarget = null;
      else if (this.tapTarget) {
        const tx = this.tapTarget.x - this.player.x;
        const ty = this.tapTarget.y - this.player.y;
        const distance = Math.hypot(tx, ty);
        if (distance < 6) this.tapTarget = null;
        else {
          dx = tx / distance;
          dy = ty / distance;
        }
      }

      const moving = dx !== 0 || dy !== 0;
      if (moving) {
        const length = Math.hypot(dx, dy) || 1;
        const step = (SPEED * delta) / 1000;
        const nx = this.player.x + (dx / length) * step;
        const ny = this.player.y + (dy / length) * step;
        let moved = false;
        if (!blocked(nx, this.player.y)) {
          this.player.x = nx;
          moved = true;
        }
        if (!blocked(this.player.x, ny)) {
          this.player.y = ny;
          moved = true;
        }
        if (!moved) this.tapTarget = null;
        this.walkTime += delta;
        this.body.y = Math.sin(this.walkTime / 70) * 2;
      } else this.body.y = 0;
      this.player.setDepth(this.player.y);

      let nearest: string | null = null;
      for (const place of PLACES) {
        if (Math.hypot(place.door.x - this.player.x, place.door.y - this.player.y) < DOOR_RANGE) nearest = place.id;
      }
      if (nearest !== this.near) {
        this.near = nearest;
        bridge.current.onNear(nearest);
      }
      if (moving && time - this.lastReport > 500) {
        this.lastReport = time;
        bridge.current.onMove(this.player.x, this.player.y);
      }
    }
  };
}

/** Mapa de la ciudad. Phaser se carga solo en esta pantalla y solo en el navegador. */
export function CityGame(props: CityBridge & { start: { x: number; y: number }; label: string }) {
  const container = useRef<HTMLDivElement>(null);
  const bridge = useRef<CityBridge>(props);
  const game = useRef<Phaser.Game | null>(null);
  const { start, label, ...live } = props;

  useEffect(() => {
    bridge.current = live;
    game.current?.events.emit("refresh");
  });

  useEffect(() => {
    let cancelled = false;
    void import("phaser").then((module) => {
      if (cancelled || !container.current) return;
      const Phaser = ((module as unknown as { default?: PhaserNS }).default ?? module) as PhaserNS;
      const font = getComputedStyle(document.body).fontFamily || "sans-serif";
      game.current = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container.current,
        backgroundColor: "#e9dcc0",
        scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
        scene: [createScene(Phaser, bridge, start, font)],
        banner: false,
      });
    });
    return () => {
      cancelled = true;
      game.current?.destroy(true);
      game.current = null;
    };
    // El juego se crea una sola vez; los cambios llegan por `bridge`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={container} className="size-full touch-none" role="application" aria-label={label} data-testid="city-canvas" />;
}
