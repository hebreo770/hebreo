"use client";

import { useAnimations, useGLTF } from "@react-three/drei";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { LoopOnce, LoopRepeat, type Group, type Mesh, type Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { CHARACTER_SCALE, characterUrl, type CharacterId } from "./assets";

/** Animaciones que trae cada personaje de Kenney (Mini Characters). */
export type CharacterAction = "idle" | "walk" | "sprint" | "emote-yes" | "emote-no" | "interact-right" | "sit" | "pick-up";

const ONE_SHOT = new Set<CharacterAction>(["emote-yes", "emote-no", "interact-right", "pick-up"]);

export interface CharacterHandle {
  group: Group | null;
  /** Reproduce una animación corta (saludar, asentir) y vuelve a la que estaba. */
  play: (action: CharacterAction) => void;
}

export const Character = forwardRef<CharacterHandle, { id: CharacterId; action?: CharacterAction; scale?: number; position?: Vector3 | [number, number, number]; rotation?: [number, number, number] }>(
  function Character({ id, action = "idle", scale = CHARACTER_SCALE, ...props }, ref) {
    const { scene, animations } = useGLTF(characterUrl(id), false, false);
    // Cada personaje necesita su propio esqueleto para animarse por separado.
    const model = useMemo(() => {
      const copy = clone(scene);
      copy.traverse((child) => {
        if ((child as Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      return copy;
    }, [scene]);
    const group = useRef<Group>(null);
    const { actions, mixer } = useAnimations(animations, group);
    const current = useRef<CharacterAction>(action);

    useEffect(() => {
      current.current = action;
      const next = actions[action];
      if (!next) return;
      next.reset().setLoop(LoopRepeat, Infinity).fadeIn(0.2).play();
      return () => {
        next.fadeOut(0.2);
      };
    }, [action, actions]);

    useImperativeHandle(
      ref,
      () => ({
        get group() {
          return group.current;
        },
        play(name: CharacterAction) {
          const shot = actions[name];
          const back = actions[current.current];
          if (!shot || !ONE_SHOT.has(name)) return;
          shot.reset().setLoop(LoopOnce, 1);
          shot.clampWhenFinished = true;
          back?.fadeOut(0.15);
          shot.fadeIn(0.15).play();
          const done = (event: { action: unknown }) => {
            if (event.action !== shot) return;
            mixer.removeEventListener("finished", done);
            shot.fadeOut(0.2);
            actions[current.current]?.reset().fadeIn(0.2).play();
          };
          mixer.addEventListener("finished", done);
        },
      }),
      [actions, mixer],
    );

    return (
      <group ref={group} {...props} dispose={null}>
        <primitive object={model} scale={scale} />
      </group>
    );
  },
);
