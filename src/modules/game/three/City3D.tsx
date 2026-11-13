"use client";

import { useGLTF, useProgress } from "@react-three/drei";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Box3, CanvasTexture, SRGBColorSpace, Vector3, type DirectionalLight, type Group, type Mesh, type PerspectiveCamera } from "three";
import { CITY, CITY_LENGTH, PLACES, clampPosition, placeNear, type Place } from "../places";
import {
  CITY_SCALE,
  FILLERS,
  HOUSES,
  PLACE_BUILDING,
  characterUrl,
  cityProp,
  props as suburbProp,
  roads,
  type CharacterId,
} from "./assets";
import { Character, type CharacterAction, type CharacterHandle } from "./Character";
import type { Stick } from "./Joystick";

const WALK = 4.2;
const SPRINT = 7.2;
const UP = new Vector3(0, 1, 0);

export interface CityNpc {
  placeId: string;
  character: CharacterId;
}

export interface City3DProps {
  player: CharacterId;
  start: { x: number; z: number };
  unlocked: Set<string>;
  /** Lugar de la misión que sigue: se marca con un indicador que rebota. */
  target: string | null;
  npcs: CityNpc[];
  goTo: { placeId: string; n: number } | null;
  stickRef: MutableRefObject<Stick>;
  label: string;
  loadingLabel: string;
  lockedLabel: string;
  onNear: (placeId: string | null) => void;
  onEnter: (placeId: string) => void;
  onMove: (x: number, z: number) => void;
}

/** Modelo fijo (edificio, árbol, farol...) con sombras. */
function Model({ url, scale = CITY_SCALE, ...props }: { url: string; scale?: number; position?: [number, number, number]; rotation?: [number, number, number] }) {
  const { scene } = useGLTF(url, false, false);
  const object = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if ((child as Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return copy;
  }, [scene]);
  return (
    <group {...props}>
      <primitive object={object} scale={scale} />
    </group>
  );
}

/** Profundidad del modelo ya escalado, para apoyar el frente sobre la vereda. */
function useDepth(url: string, scale: number) {
  const { scene } = useGLTF(url, false, false);
  return useMemo(() => {
    const box = new Box3().setFromObject(scene);
    return { depth: (box.max.z - box.min.z) * scale, front: box.max.z * scale, height: (box.max.y - box.min.y) * scale };
  }, [scene, scale]);
}

/** Dibuja el cartel en un lienzo 2D y lo usa como textura: queda pegado a la fachada, nítido y sin descargar fuentes. */
function useSignTexture(text: string, color: string, locked: boolean, lockedLabel: string) {
  const [texture, setTexture] = useState<CanvasTexture | null>(null);
  useEffect(() => {
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      const styles = getComputedStyle(document.body);
      const display = styles.getPropertyValue("--font-suez").trim() || "serif";
      const sans = styles.getPropertyValue("--font-rubik").trim() || "sans-serif";
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      const height = 128;
      ctx.font = `64px ${display}`;
      const label = locked ? `🔒 ${text}` : text;
      const textWidth = ctx.measureText(label).width;
      const extra = locked ? 40 + ctx.measureText(lockedLabel).width * 0.55 : 0;
      canvas.width = Math.ceil(textWidth + extra + 80);
      canvas.height = height;
      ctx.fillStyle = locked ? "#5b6478" : color;
      ctx.beginPath();
      ctx.roundRect(4, 4, canvas.width - 8, height - 8, 28);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `64px ${display}`;
      ctx.textBaseline = "middle";
      ctx.fillText(label, 40, height / 2 + 4);
      if (locked) {
        ctx.font = `bold 34px ${sans}`;
        ctx.globalAlpha = 0.9;
        ctx.fillText(lockedLabel, 40 + textWidth + 24, height / 2 + 4);
      }
      const made = new CanvasTexture(canvas);
      made.colorSpace = SRGBColorSpace;
      made.anisotropy = 4;
      setTexture(made);
    });
    return () => {
      cancelled = true;
    };
  }, [text, color, locked, lockedLabel]);
  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

/** Cartel del lugar, pegado al frente del edificio (o en un poste, en la plaza). */
function SignBoard({ place, locked, lockedLabel, y, z }: { place: Place; locked: boolean; lockedLabel: string; y: number; z: number }) {
  const texture = useSignTexture(place.sign, place.color, locked, lockedLabel);
  if (!texture) return null;
  const image = texture.image as HTMLCanvasElement;
  const height = 1.05;
  const width = (image.width / image.height) * height;
  return (
    <mesh position={[place.x, y, z]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

function Building({ place, locked, lockedLabel, onPick }: { place: Place; locked: boolean; lockedLabel: string; onPick: (place: Place) => void }) {
  const model = PLACE_BUILDING[place.kind as Exclude<Place["kind"], "park">];
  const scale = model.scale ?? CITY_SCALE;
  const { front, height } = useDepth(model.url, scale);
  const z = -CITY.sidewalk.outer - front;
  return (
    <group
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 12) return;
        event.stopPropagation();
        onPick(place);
      }}
    >
      <Model url={model.url} scale={scale} position={[place.x, 0, z]} />
      <SignBoard place={place} locked={locked} lockedLabel={lockedLabel} y={Math.min(height * 0.36, 3.5)} z={-CITY.sidewalk.outer + 0.08} />
      {locked && (
        <group position={[place.door.x, 0.18, place.door.z - 0.2]}>
          <Model url={roads("construction-barrier")} scale={6} position={[0, 0, 0]} />
          <Model url={roads("construction-cone")} scale={3} position={[-2.2, 0, 0.6]} />
          <Model url={roads("construction-cone")} scale={3} position={[2.2, 0, 0.6]} />
        </group>
      )}
    </group>
  );
}

function Plaza({ place, locked, lockedLabel, onPick }: { place: Place; locked: boolean; lockedLabel: string; onPick: (place: Place) => void }) {
  const x = place.x;
  return (
    <group
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (event.delta > 12) return;
        event.stopPropagation();
        onPick(place);
      }}
    >
      <mesh position={[x, 0.05, -15]} receiveShadow>
        <boxGeometry args={[20, 0.1, 12]} />
        <meshStandardMaterial color="#9fd17f" />
      </mesh>
      <mesh position={[x, 0.08, -13]} receiveShadow>
        <cylinderGeometry args={[2.4, 2.4, 0.15, 32]} />
        <meshStandardMaterial color="#e6dcc8" />
      </mesh>
      <mesh position={[x, 0.5, -13]} castShadow>
        <cylinderGeometry args={[1.4, 1.6, 0.8, 32]} />
        <meshStandardMaterial color="#cfc5b0" />
      </mesh>
      <mesh position={[x, 0.88, -13]}>
        <cylinderGeometry args={[1.25, 1.25, 0.05, 32]} />
        <meshStandardMaterial color="#7cc6e8" />
      </mesh>
      {[-7, 7].map((dx) => <Model key={dx} url={suburbProp("tree-large")} scale={7} position={[x + dx, 0, -17]} />)}
      {[-4.5, 4.5].map((dx) => <Model key={dx} url={suburbProp("planter")} scale={6} position={[x + dx, 0, -10.5]} />)}
      {[-6, 6].map((dx) => <Model key={dx} url={cityProp("detail-parasol-a")} scale={6} position={[x + dx, 0, -13]} />)}
      <Model url={suburbProp("tree-small")} scale={7} position={[x - 9, 0, -12]} />
      <Model url={suburbProp("tree-small")} scale={7} position={[x + 9, 0, -12]} />
      {[-4.2, 4.2].map((dx) => (
        <mesh key={dx} position={[x + dx, 1.6, -9.2]} castShadow>
          <boxGeometry args={[0.18, 3.2, 0.18]} />
          <meshStandardMaterial color="#3a4560" />
        </mesh>
      ))}
      <mesh position={[x, 3.15, -9.25]} castShadow>
        <boxGeometry args={[8.6, 0.16, 0.16]} />
        <meshStandardMaterial color="#3a4560" />
      </mesh>
      <SignBoard place={place} locked={locked} lockedLabel={lockedLabel} y={3.15} z={-9.1} />
    </group>
  );
}

/** Avenida, veredas y pasto. */
function Ground({ onTap }: { onTap: (point: Vector3) => void }) {
  const dashes = useMemo(() => Array.from({ length: Math.floor((CITY_LENGTH + 80) / 7) }, (_, i) => -40 + i * 7), []);
  const tap = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 12) return;
    event.stopPropagation();
    onTap(event.point);
  };
  const length = CITY_LENGTH + 120;
  const center = CITY_LENGTH / 2;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[center, -0.01, 0]} receiveShadow onClick={tap}>
        <planeGeometry args={[length + 200, 220]} />
        <meshStandardMaterial color="#a8d58a" />
      </mesh>
      <mesh position={[center, 0.02, 0]} receiveShadow onClick={tap}>
        <boxGeometry args={[length, 0.04, CITY.road.half * 2]} />
        <meshStandardMaterial color="#4a5368" />
      </mesh>
      {dashes.map((x) => (
        <mesh key={x} position={[x, 0.05, 0]}>
          <boxGeometry args={[3, 0.01, 0.25]} />
          <meshStandardMaterial color="#f4efe2" />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[center, 0.09, side * (CITY.sidewalk.inner + CITY.sidewalk.outer) / 2]} receiveShadow onClick={tap}>
            <boxGeometry args={[length, 0.18, CITY.sidewalk.outer - CITY.sidewalk.inner]} />
            <meshStandardMaterial color="#e3dccd" />
          </mesh>
          <mesh position={[center, 0.1, side * (CITY.sidewalk.inner + 0.12)]} receiveShadow>
            <boxGeometry args={[length, 0.2, 0.24]} />
            <meshStandardMaterial color="#b9b2a3" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Faroles, árboles, semáforos, casas enfrente y la ciudad de fondo. */
function Decor() {
  // Faroles en el límite entre lugares, nunca delante de una puerta.
  const lamps = useMemo(() => Array.from({ length: PLACES.length + 1 }, (_, i) => CITY.margin + i * CITY.slot), []);
  const houses = useMemo(() => Array.from({ length: Math.floor(CITY_LENGTH / 17) + 1 }, (_, i) => ({ x: 6 + i * 17, model: HOUSES[i % HOUSES.length] })), []);
  const skyline = useMemo(() => Array.from({ length: Math.floor((CITY_LENGTH + 60) / 15) }, (_, i) => ({ x: -30 + i * 15, model: FILLERS[i % FILLERS.length] })), []);
  const plaza = PLACES.find((p) => p.kind === "park");
  return (
    <group>
      {lamps.map((x) => (
        <group key={x}>
          <Model url={roads("light-curved")} scale={7} position={[x, 0.18, -CITY.sidewalk.inner - 0.6]} rotation={[0, Math.PI, 0]} />
          <Model url={roads("light-curved")} scale={7} position={[x + 12, 0.18, CITY.sidewalk.inner + 0.6]} />
          <Model url={suburbProp("tree-large")} scale={6.5} position={[x, 0.18, CITY.sidewalk.inner + 2.4]} />
        </group>
      ))}
      {houses.map(({ x, model }) => (
        <Model key={x} url={model.url} scale={8} position={[x, 0, CITY.sidewalk.outer + 5.5]} rotation={[0, Math.PI, 0]} />
      ))}
      {skyline.map(({ x, model }) => (
        <Model key={x} url={model.url} scale={11} position={[x, 0, -42 - (x % 3) * 4]} />
      ))}
      {plaza && (
        <>
          {Array.from({ length: 7 }, (_, k) => (
            <mesh key={k} position={[plaza.x - 3 + k, 0.045, 0]} receiveShadow>
              <boxGeometry args={[0.55, 0.012, CITY.road.half * 2 - 0.6]} />
              <meshStandardMaterial color="#f4efe2" />
            </mesh>
          ))}
          <Model url={roads("traffic-light")} scale={6} position={[plaza.x - 5, 0.18, -CITY.sidewalk.inner - 0.5]} rotation={[0, Math.PI, 0]} />
          <Model url={roads("traffic-light")} scale={6} position={[plaza.x + 5, 0.18, CITY.sidewalk.inner + 0.5]} />
        </>
      )}
    </group>
  );
}

/** Indicador que rebota encima de la puerta de la misión que sigue, con un círculo en el piso. */
function Marker({ place }: { place: Place }) {
  const pin = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (pin.current) {
      pin.current.position.y = 5.6 + Math.sin(t * 3) * 0.35;
      pin.current.rotation.y = t * 1.5;
    }
    if (ring.current) {
      const s = 1 + ((t * 0.8) % 1) * 0.6;
      ring.current.scale.set(s, s, s);
      (ring.current.material as { opacity: number }).opacity = 0.75 - ((t * 0.8) % 1) * 0.6;
    }
  });
  return (
    <group position={[place.door.x, 0, place.door.z]}>
      <group ref={pin}>
        <mesh position={[0, 0.55, 0]} castShadow>
          <sphereGeometry args={[0.55, 24, 16]} />
          <meshStandardMaterial color="#c33a22" emissive="#c33a22" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[0, -0.25, 0]} rotation={[Math.PI, 0, 0]} castShadow>
          <coneGeometry args={[0.42, 0.9, 24]} />
          <meshStandardMaterial color="#c33a22" />
        </mesh>
        <mesh position={[0, 0.55, 0.5]}>
          <sphereGeometry args={[0.2, 16, 12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.22, 0]}>
        <ringGeometry args={[1.1, 1.4, 40]} />
        <meshBasicMaterial color="#f5b62e" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

/** Personaje de la misión, esperando junto a la puerta. Cuando te acercás, te mira y saluda. */
function Npc({ npc, playerRef }: { npc: CityNpc; playerRef: MutableRefObject<Vector3> }) {
  const place = PLACES.find((p) => p.id === npc.placeId)!;
  const handle = useRef<CharacterHandle>(null);
  const greeted = useRef(false);
  const home = useMemo(() => new Vector3(place.door.x + 2.4, 0.18, place.door.z + 0.2), [place]);
  useFrame((_, dt) => {
    const group = handle.current?.group;
    if (!group) return;
    const distance = home.distanceTo(playerRef.current);
    const wanted = distance < 9 ? Math.atan2(playerRef.current.x - home.x, playerRef.current.z - home.z) : 0;
    group.rotation.y += (wanted - group.rotation.y) * Math.min(1, dt * 5);
    if (distance < 6 && !greeted.current) {
      greeted.current = true;
      handle.current?.play("emote-yes");
    }
    if (distance > 12) greeted.current = false;
  });
  return <Character ref={handle} id={npc.character} position={home} />;
}

/** Vecino que camina de un lado al otro por la vereda de enfrente. */
function Walker({ id, from, to, z, speed }: { id: CharacterId; from: number; to: number; z: number; speed: number }) {
  const handle = useRef<CharacterHandle>(null);
  const state = useRef({ x: from + (to - from) * 0.3, dir: 1 });
  useFrame((_, dt) => {
    const group = handle.current?.group;
    if (!group) return;
    const s = state.current;
    s.x += s.dir * speed * dt;
    if (s.x > to) s.dir = -1;
    if (s.x < from) s.dir = 1;
    group.position.set(s.x, 0.18, z);
    group.rotation.y = s.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  });
  return <Character ref={handle} id={id} action="walk" />;
}

/** Tu personaje: se mueve con el joystick, el teclado o tocando la ciudad. La cámara lo sigue. */
function Player(props: {
  id: CharacterId;
  start: { x: number; z: number };
  stickRef: MutableRefObject<Stick>;
  keysRef: MutableRefObject<Record<string, boolean>>;
  targetRef: MutableRefObject<Vector3 | null>;
  positionRef: MutableRefObject<Vector3>;
  onNear: (id: string | null) => void;
  onMove: (x: number, z: number) => void;
}) {
  const { stickRef, keysRef, targetRef, positionRef, onNear, onMove, start } = props;
  const handle = useRef<CharacterHandle>(null);
  const [action, setAction] = useState<CharacterAction>("idle");
  const actionRef = useRef<CharacterAction>("idle");
  const nearRef = useRef<string | null>(null);
  const headingRef = useRef(0);
  const sun = useRef<DirectionalLight>(null);
  const lookRef = useRef(new Vector3(start.x, 1.5, start.z - 4));
  const readyRef = useRef(false);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const camera = state.camera as PerspectiveCamera;
    const portrait = state.size.width / state.size.height < 0.9;
    const offset = portrait ? new Vector3(0, 21, 26) : new Vector3(0, 14, 20);
    const fov = portrait ? 50 : 40;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const pos = positionRef.current;
    if (!readyRef.current) {
      // La cámara arranca ya en su lugar, sin un viaje desde el origen.
      readyRef.current = true;
      pos.set(start.x, 0.18, start.z);
      camera.position.set(start.x, 0, Math.max(start.z, -3)).add(offset);
      camera.lookAt(lookRef.current);
    }
    const k = keysRef.current;
    let dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    let dz = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    let speed = WALK;
    const stick = stickRef.current;
    const push = Math.hypot(stick.x, stick.y);
    if (push > 0.12) {
      dx = stick.x;
      dz = -stick.y;
      speed = push > 0.85 ? SPRINT : WALK * Math.max(0.5, push);
      targetRef.current = null;
    } else if (dx || dz) {
      targetRef.current = null;
    } else if (targetRef.current) {
      const t = targetRef.current;
      const ox = t.x - pos.x;
      const oz = t.z - pos.z;
      const distance = Math.hypot(ox, oz);
      if (distance < 0.25) targetRef.current = null;
      else {
        dx = ox / distance;
        dz = oz / distance;
        speed = distance > 10 ? SPRINT : WALK;
      }
    }
    const length = Math.hypot(dx, dz);
    let moving = false;
    if (length > 0.01) {
      const nx = dx / Math.max(1, length);
      const nz = dz / Math.max(1, length);
      const next = clampPosition(pos.x + nx * speed * dt, pos.z + nz * speed * dt);
      moving = Math.hypot(next.x - pos.x, next.z - pos.z) > 0.0005;
      pos.set(next.x, 0.18, next.z);
      headingRef.current = Math.atan2(nx, nz);
    }
    const group = handle.current?.group;
    if (group) {
      group.position.copy(pos);
      let diff = headingRef.current - group.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      group.rotation.y += diff * Math.min(1, dt * 12);
    }
    const nextAction: CharacterAction = moving ? (speed >= SPRINT ? "sprint" : "walk") : "idle";
    if (nextAction !== actionRef.current) {
      actionRef.current = nextAction;
      setAction(nextAction);
    }

    // Cámara: detrás y arriba, con un poco de retraso para que se sienta suave.
    const wanted = new Vector3(pos.x, 0, Math.max(pos.z, -3)).add(offset);
    camera.position.lerp(wanted, Math.min(1, dt * 4));
    lookRef.current.lerp(new Vector3(pos.x, 2, pos.z - (portrait ? 11 : 9)), Math.min(1, dt * 5));
    camera.lookAt(lookRef.current);
    camera.up.copy(UP);

    if (sun.current) {
      sun.current.position.set(pos.x + 18, 30, pos.z + 22);
      sun.current.target.position.set(pos.x, 0, pos.z - 4);
      sun.current.target.updateMatrixWorld();
    }

    const nearby = placeNear(pos.x, pos.z)?.id ?? null;
    if (nearby !== nearRef.current) {
      nearRef.current = nearby;
      onNear(nearby);
    }
    if (moving) onMove(pos.x, pos.z);
  });

  return (
    <>
      <directionalLight
        ref={sun}
        intensity={1.6}
        color="#fff4e0"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
      />
      <Character ref={handle} id={props.id} action={action} />
    </>
  );
}

function LoadingOverlay({ label }: { label: string }) {
  const { active, progress } = useProgress();
  if (!active && progress >= 100) return null;
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#bfe6f7]" data-testid="city-loading">
      <p className="font-display text-xl text-ink">{label}</p>
      <div className="h-3 w-56 overflow-hidden rounded-full bg-white/70">
        <div className="h-full rounded-full bg-stamp transition-[width]" style={{ width: `${Math.round(progress)}%` }} />
      </div>
    </div>
  );
}

const PASSERSBY: { id: CharacterId; from: number; to: number; z: number; speed: number }[] = [
  { id: "male-b", from: 10, to: 120, z: 7.2, speed: 1.6 },
  { id: "female-c", from: 60, to: 200, z: 6.4, speed: 1.3 },
  { id: "male-g", from: 120, to: CITY_LENGTH - 10, z: 7.6, speed: 1.5 },
  { id: "female-a", from: 20, to: 90, z: 6.2, speed: 1.2 },
];

export default function City3D(props: City3DProps) {
  const keys = useRef<Record<string, boolean>>({});
  const target = useRef<Vector3 | null>(null);
  const position = useRef(new Vector3(props.start.x, 0.18, props.start.z));
  const nearRef = useRef<string | null>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });

  // Caminar hasta un lugar pedido desde la lista de lugares o la tarjeta de la misión.
  useEffect(() => {
    if (!props.goTo) return;
    const place = PLACES.find((p) => p.id === props.goTo!.placeId);
    if (place) target.current = new Vector3(place.door.x, 0, place.door.z + 0.6);
  }, [props.goTo]);

  // Teclado: flechas o WASD para caminar, Enter para entrar.
  useEffect(() => {
    const map: Record<string, string> = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
    const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
    const down = (event: KeyboardEvent) => {
      if (typing(event)) return;
      if (event.key === "Enter" && nearRef.current && latest.current.unlocked.has(nearRef.current)) {
        latest.current.onEnter(nearRef.current);
        return;
      }
      const key = map[event.key];
      if (!key) return;
      keys.current[key] = true;
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      const key = map[event.key];
      if (key) keys.current[key] = false;
    };
    const blur = () => (keys.current = {});
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const pick = (place: Place) => {
    target.current = new Vector3(place.door.x, 0, place.door.z + 0.6);
  };
  const tap = (point: Vector3) => {
    const p = clampPosition(point.x, point.z);
    target.current = new Vector3(p.x, 0, p.z);
  };
  const targetPlace = props.target ? PLACES.find((p) => p.id === props.target) ?? null : null;

  return (
    <div className="relative size-full" role="application" aria-label={props.label} data-testid="city-canvas">
      <Canvas shadows flat dpr={[1, 1.75]} camera={{ fov: 42, near: 0.5, far: 260 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={["#bfe6f7"]} />
        <fog attach="fog" args={["#d4effa", 55, 150]} />
        <hemisphereLight args={["#f2f9ff", "#a6c98c", 1.05]} />
        <ambientLight intensity={0.2} />
        <Suspense fallback={null}>
          <Ground onTap={tap} />
          <Decor />
          {PLACES.map((place) =>
            place.kind === "park" ? (
              <Plaza key={place.id} place={place} locked={!props.unlocked.has(place.id)} lockedLabel={props.lockedLabel} onPick={pick} />
            ) : (
              <Building key={place.id} place={place} locked={!props.unlocked.has(place.id)} lockedLabel={props.lockedLabel} onPick={pick} />
            ),
          )}
          {targetPlace && <Marker place={targetPlace} />}
          {props.npcs.map((npc) => <Npc key={npc.placeId} npc={npc} playerRef={position} />)}
          {PASSERSBY.map((walker) => <Walker key={walker.id + walker.from} {...walker} />)}
          <Player
            id={props.player}
            start={props.start}
            stickRef={props.stickRef}
            keysRef={keys}
            targetRef={target}
            positionRef={position}
            onNear={(id) => {
              nearRef.current = id;
              latest.current.onNear(id);
            }}
            onMove={(x, z) => latest.current.onMove(x, z)}
          />
        </Suspense>
      </Canvas>
      <LoadingOverlay label={props.loadingLabel} />
    </div>
  );
}

// Se cargan antes los modelos de la escena para que la ciudad aparezca completa.
const PRELOAD = [
  ...Object.values(PLACE_BUILDING).map((m) => m.url),
  ...HOUSES.map((m) => m.url),
  ...FILLERS.map((m) => m.url),
  roads("light-curved"),
  roads("traffic-light"),
  roads("construction-barrier"),
  roads("construction-cone"),
  suburbProp("tree-large"),
  suburbProp("tree-small"),
  suburbProp("planter"),
  cityProp("detail-parasol-a"),
];
for (const url of PRELOAD) useGLTF.preload(url, false, false);
export const preloadCharacter = (id: CharacterId) => useGLTF.preload(characterUrl(id), false, false);
