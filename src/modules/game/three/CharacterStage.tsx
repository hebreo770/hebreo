"use client";

import { ContactShadows, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import type { Mesh, PerspectiveCamera } from "three";
import { CHARACTER_SCALE, type CharacterId } from "./assets";
import { Character, type CharacterAction, type CharacterHandle } from "./Character";

/** Altura con la que se ven los personajes (0,78 unidades del modelo × la escala). */
const HEIGHT = 0.78 * CHARACTER_SCALE;

/** Encuadra la cámara al personaje: de cuerpo entero o, con su edificio detrás, un poco más abierta. */
function FrameCharacter({ wide }: { wide: boolean }) {
  const done = useRef(false);
  useFrame((state) => {
    if (done.current) return;
    done.current = true;
    const camera = state.camera as PerspectiveCamera;
    const visible = HEIGHT * (wide ? 1.9 : 1.3);
    const distance = visible / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const lookY = HEIGHT * (wide ? 0.62 : 0.5);
    camera.position.set(0, lookY + 0.15, distance);
    camera.lookAt(0, lookY, 0);
  });
  return null;
}

/** Edificio de fondo, detrás del personaje (el lugar de la misión). */
function Backdrop({ url }: { url: string }) {
  const { scene } = useGLTF(url, false, false);
  const object = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      if ((child as Mesh).isMesh) child.receiveShadow = true;
    });
    return copy;
  }, [scene]);
  return <primitive object={object} scale={4.2} position={[0.6, 0, -3.2]} />;
}

/**
 * Un personaje 3D solo, de cuerpo entero, como en una vidriera. Se usa al elegir personaje
 * y en las conversaciones (delante de su edificio). `cue` cambia cada vez que el personaje habla:
 * hace un gesto. La cámara se acomoda sola al tamaño del personaje.
 */
export default function CharacterStage({
  id,
  cue = 0,
  gesture = "emote-yes",
  action = "idle",
  building,
  className = "",
}: {
  id: CharacterId;
  cue?: number;
  gesture?: CharacterAction;
  action?: CharacterAction;
  building?: string;
  className?: string;
}) {
  const handle = useRef<CharacterHandle>(null);
  useEffect(() => {
    if (cue) handle.current?.play(gesture);
  }, [cue, gesture]);
  return (
    <div className={className} aria-hidden="true">
      <Canvas flat dpr={[1, 2]} camera={{ position: [0, 1.4, 6], fov: 32 }} gl={{ antialias: true, alpha: true }}>
        <hemisphereLight args={["#ffffff", "#c9b98f", 1.4]} />
        <directionalLight position={[2.5, 4, 3]} intensity={1.8} />
        <Suspense fallback={null}>
          {building && <Backdrop url={building} />}
          <Character ref={handle} key={id} id={id} action={action} position={[0, 0, 0]} rotation={[0, -0.25, 0]} />
          <FrameCharacter key={`marco-${id}`} wide={!!building} />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.35} scale={4} blur={2.2} far={2} />
        </Suspense>
      </Canvas>
    </div>
  );
}
