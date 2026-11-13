"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas fijas de 64 px de los personajes */
import dynamic from "next/dynamic";
import { useState } from "react";
import type { Messages } from "@/modules/i18n/format";
import { saveAvatarAction } from "./actions";
import { CHARACTERS, characterPreview, playerCharacter, type CharacterId } from "./three/assets";
import { HAIR_COLORS, SHIRTS, SKINS, type Avatar } from "./types";

const CharacterStage = dynamic(() => import("./three/CharacterStage"), { ssr: false, loading: () => <div className="size-full animate-pulse rounded-2xl bg-paper-deep" /> });

/** Datos 2D que acompañan al personaje 3D (los usa el retrato de la comunidad si falta el 3D). */
function portraitFor(id: CharacterId, previous: Avatar | null): Avatar {
  const female = id.startsWith("female");
  return {
    skin: previous?.skin ?? SKINS[1],
    hair: previous?.hair ?? (female ? "long" : "short"),
    hairColor: previous?.hairColor ?? HAIR_COLORS[0],
    shirt: previous?.shirt ?? SHIRTS[0],
    model: id,
  };
}

export function AvatarCreator({ initial, messages: m, onSaved }: { initial: Avatar | null; messages: Messages; onSaved: (avatar: Avatar) => void }) {
  const [chosen, setChosen] = useState<CharacterId>(initial ? playerCharacter(initial) : "female-a");
  const [cue, setCue] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function save() {
    setBusy(true);
    const avatar = portraitFor(chosen, initial);
    const result = await saveAvatarAction(avatar);
    setBusy(false);
    if (result.ok) onSaved(avatar);
    else setError(true);
  }

  return (
    <div className="card mx-auto max-w-4xl overflow-hidden bg-white">
      <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="relative h-72 bg-gradient-to-b from-[#bfe6f7] to-[#f2e6cf] md:h-auto md:min-h-[28rem]">
          <CharacterStage id={chosen} cue={cue} className="absolute inset-0" />
          <p className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold text-ink-soft">{m["game.creatorPreview"]}</p>
        </div>
        <div className="p-5 md:p-8">
          <h1 className="font-display text-3xl">{m["game.creatorTitle"]}</h1>
          <p className="mt-1 text-ink-soft">{m["game.creatorText"]}</p>
          <fieldset className="mt-5">
            <legend className="field-label">{m["game.creatorPick"]}</legend>
            <div className="grid grid-cols-5 gap-2 sm:grid-cols-7 md:grid-cols-5">
              {CHARACTERS.map((id, i) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={chosen === id}
                  aria-label={`${m["game.creatorCharacter"]} ${i + 1}`}
                  onClick={() => {
                    setChosen(id);
                    setCue((n) => n + 1);
                  }}
                  className={`flex aspect-square items-center justify-center rounded-2xl border-[3px] bg-paper transition active:scale-95 ${chosen === id ? "border-stamp bg-sun/20" : "border-transparent hover:border-line"}`}
                >
                  <img src={characterPreview(id)} alt="" width={64} height={64} className="size-14" />
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="mt-4 rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{m["common.error"]}</p>}
          <button type="button" onClick={() => void save()} disabled={busy} className="btn btn-primary mt-6 min-h-14 w-full text-lg">{m["game.creatorSave"]}</button>
        </div>
      </div>
    </div>
  );
}
