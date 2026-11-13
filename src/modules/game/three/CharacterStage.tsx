"use client";

import { ContactShadows, useGLTF } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { Box3, type Mesh, type PerspectiveCamera } from "three";
import type { CharacterId } from "./assets";
import { Character, type CharacterAction, type CharacterHandle } from "./Character";

/** Encuadra la cámara según la altura real del personaje (de cuerpo entero o, con fondo, un poco más abierta). */
function FrameCharacter({ handle, wide }: { handle: React.RefObject<CharacterHandle | null>; wide: boolean }) {
  const done = useRef(false);
  useFrame((state) => {
    const group = handle.current?.group;
    if (done.current || !group) return;
    // Medida precisa: con los huesos en su pose real (la del modelo sin animar engaña).
    const box = new Box3().setFromObject(group, true);
    const height = box.max.y - box.min.y;
    if (!Number.isFinite(height) || height <= 0) return;
    done.current = true;
    const camera = state.camera as PerspectiveCamera;
    const distance = (height * (wide ? 1.9 : 1.35)) / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, height * (wide ? 0.62 : 0.55), distance * 0.5);
    camera.lookAt(0, height * (wide ? 0.62 : 0.5), 0);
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
          <FrameCharacter key={`marco-${id}`} handle={handle} wide={!!building} />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.35} scale={4} blur={2.2} far={2} />
        </Suspense>
      </Canvas>
    </div>
  );
}
