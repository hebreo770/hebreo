"use client";

import { useState } from "react";
import type { Messages } from "@/modules/i18n/format";
import { saveAvatarAction } from "./actions";
import { AvatarSvg } from "./AvatarSvg";
import { HAIR_COLORS, HAIR_STYLES, SHIRTS, SKINS, type Avatar } from "./types";

function Swatches<T extends string>(props: { legend: string; values: readonly T[]; value: T; onChange: (v: T) => void; label?: (v: T) => string; color?: boolean }) {
  return (
    <fieldset>
      <legend className="field-label">{props.legend}</legend>
      <div className="flex flex-wrap gap-2">
        {props.values.map((value, index) => (
          <button
            key={value}
            type="button"
            aria-pressed={props.value === value}
            // Los colores se nombran «Opción 1, 2...» para los lectores de pantalla, no con su código.
            aria-label={props.label ? props.label(value) : `${props.legend} ${index + 1}`}
            onClick={() => props.onChange(value)}
            className={`flex min-h-11 min-w-11 items-center justify-center rounded-full border-[3px] px-3 text-sm font-semibold transition ${
              props.value === value ? "border-ink" : "border-transparent"
            } ${props.color ? "" : "bg-white"}`}
            style={props.color ? { backgroundColor: value } : undefined}
          >
            {!props.color && props.label?.(value)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function AvatarCreator({ initial, messages: m, onSaved }: { initial: Avatar | null; messages: Messages; onSaved: (avatar: Avatar) => void }) {
  const [avatar, setAvatar] = useState<Avatar>(initial ?? { skin: SKINS[1], hair: "short", hairColor: HAIR_COLORS[0], shirt: SHIRTS[0] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function save() {
    setBusy(true);
    const result = await saveAvatarAction(avatar);
    setBusy(false);
    if (result.ok) onSaved(avatar);
    else setError(true);
  }

  return (
    <div className="card mx-auto max-w-3xl bg-white p-5 md:p-8">
      <h1 className="font-display text-3xl">{m["game.creatorTitle"]}</h1>
      <p className="mt-1 text-ink-soft">{m["game.creatorText"]}</p>
      <div className="mt-6 grid items-center gap-6 md:grid-cols-[220px_1fr]">
        <div className="flex justify-center rounded-2xl bg-paper-deep/70 p-4">
          <AvatarSvg avatar={avatar} className="h-56 w-44" title={m["game.creatorPreview"]} />
        </div>
        <div className="space-y-4">
          <Swatches legend={m["game.skin"]} values={SKINS} value={avatar.skin as (typeof SKINS)[number]} onChange={(skin) => setAvatar({ ...avatar, skin })} color />
          <Swatches legend={m["game.hair"]} values={HAIR_STYLES} value={avatar.hair} onChange={(hair) => setAvatar({ ...avatar, hair })} label={(v) => m[`game.hair.${v}`]} />
          <Swatches legend={m["game.hairColor"]} values={HAIR_COLORS} value={avatar.hairColor as (typeof HAIR_COLORS)[number]} onChange={(hairColor) => setAvatar({ ...avatar, hairColor })} color />
          <Swatches legend={m["game.shirt"]} values={SHIRTS} value={avatar.shirt as (typeof SHIRTS)[number]} onChange={(shirt) => setAvatar({ ...avatar, shirt })} color />
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-stamp/10 p-3 text-sm font-medium text-stamp-deep">{m["common.error"]}</p>}
      <button type="button" onClick={() => void save()} disabled={busy} className="btn btn-primary mt-6 w-full sm:w-auto">{m["game.creatorSave"]}</button>
    </div>
  );
}
