"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas fijas de los personajes */
import { useActionState, useState } from "react";
import { MAX_CITY_STEPS, cityReady, emptyCity, type LessonCity } from "@/modules/game/lessonMissions";
import { PLACES } from "@/modules/game/places";
import { CHARACTERS, characterPreview } from "@/modules/game/three/assets";
import type { Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { saveLessonCityAction } from "../admin-actions";
import { BilingualFields, FormMessage } from "./fields";

const initial: ActionState = { status: "idle" };
/** La plaza es la entrada a la comunidad: no lleva misiones de lecciones. */
const CITY_PLACES = PLACES.filter((p) => p.id !== "plaza");

/**
 * "En la ciudad": con estos datos el juego arma solo una misión de la lección.
 * El alumno la juega después de aprobar la lección.
 */
export function CityForm({ lessonId, city, messages: m, locale }: { lessonId: string; city: LessonCity | null; messages: Messages; locale: Locale }) {
  const [state, action, pending] = useActionState(saveLessonCityAction, initial);
  const value = city ?? emptyCity();
  const [model, setModel] = useState(value.npcModel);
  const ready = cityReady(value);
  return (
    <form action={action} className="space-y-5" data-testid="city-form">
      <input type="hidden" name="lessonId" value={lessonId} />
      <p className={`rounded-xl p-3 text-sm font-semibold ${ready ? "bg-sea/10 text-sea-deep" : "bg-sun/20"}`}>{ready ? m["cityEdit.ready"] : m["cityEdit.notReady"]}</p>

      <label className="flex items-center gap-3 font-semibold">
        <input type="checkbox" name="enabled" defaultChecked={value.enabled} className="size-5 accent-sea" />
        {m["cityEdit.enabled"]}
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="city-place" className="field-label">{m["cityEdit.place"]}</label>
          <select id="city-place" name="placeId" defaultValue={value.placeId} className="field-input">
            <option value="">{m["cityEdit.choose"]}</option>
            {CITY_PLACES.map((p) => <option key={p.id} value={p.id}>{p.name[locale]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="city-npc" className="field-label">{m["cityEdit.npcName"]}</label>
          <input id="city-npc" name="npcName" defaultValue={value.npcName} maxLength={40} className="field-input" placeholder="Lucas" />
        </div>
      </div>
      <BilingualFields name="npcRole" labels={{ es: m["cityEdit.npcRoleEs"], he: m["cityEdit.npcRoleHe"] }} defaults={value.npcRole} />

      <fieldset>
        <legend className="field-label">{m["cityEdit.npcModel"]}</legend>
        <input type="hidden" name="npcModel" value={model} />
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={model === ""} onClick={() => setModel("")} className={`min-h-12 rounded-xl border-2 px-3 text-sm font-semibold ${model === "" ? "border-stamp bg-sun/20" : "border-line"}`}>
            {m["cityEdit.npcModelAuto"]}
          </button>
          {CHARACTERS.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-pressed={model === id}
              aria-label={`${m["cityEdit.character"]} ${i + 1}`}
              onClick={() => setModel(id)}
              className={`flex size-12 items-center justify-center rounded-xl border-2 bg-paper ${model === id ? "border-stamp bg-sun/20" : "border-transparent"}`}
            >
              <img src={characterPreview(id)} alt="" width={64} height={64} className="size-10" />
            </button>
          ))}
        </div>
      </fieldset>

      <BilingualFields name="intro" labels={{ es: m["cityEdit.introEs"], he: m["cityEdit.introHe"] }} defaults={value.intro} textarea />

      <div className="space-y-3">
        <p className="font-semibold">{m["cityEdit.steps"]}</p>
        <p className="text-sm text-ink-soft">{m["cityEdit.stepsHelp"]}</p>
        {Array.from({ length: MAX_CITY_STEPS }, (_, i) => {
          const step = value.steps[i];
          const n = i + 1;
          return (
            <details key={n} open={i < Math.max(2, value.steps.length)} className="rounded-2xl border-2 border-line bg-paper/60 p-4" data-testid={`city-step-${n}`}>
              <summary className="cursor-pointer font-semibold">{m["cityEdit.step"].replace("{n}", String(n))}</summary>
              <div className="mt-3 space-y-3">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label htmlFor={`step${n}_npc`} className="field-label">{m["cityEdit.npcSays"]}</label>
                    <input id={`step${n}_npc`} name={`step${n}_npc`} defaultValue={step?.npc ?? ""} maxLength={200} dir="ltr" className="field-input py-2" placeholder="¡Hola! ¿Qué te sirvo?" />
                  </div>
                  <div>
                    <label htmlFor={`step${n}_npcHe`} className="field-label">{m["cityEdit.npcSaysHe"]}</label>
                    <input id={`step${n}_npcHe`} name={`step${n}_npcHe`} defaultValue={step?.npcHe ?? ""} maxLength={200} dir="rtl" className="field-input py-2" />
                  </div>
                </div>
                <BilingualFields name={`step${n}_goal`} labels={{ es: m["cityEdit.goalEs"], he: m["cityEdit.goalHe"] }} defaults={step?.goal} />
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label htmlFor={`step${n}_answer`} className="field-label">{m["cityEdit.answer"]}</label>
                    <input id={`step${n}_answer`} name={`step${n}_answer`} defaultValue={step?.answer ?? ""} maxLength={200} dir="ltr" className="field-input py-2" placeholder="Quiero un café con leche, por favor" />
                  </div>
                  <div>
                    <label htmlFor={`step${n}_keywords`} className="field-label">{m["cityEdit.keywords"]}</label>
                    <input id={`step${n}_keywords`} name={`step${n}_keywords`} defaultValue={step?.keywords.join(", ") ?? ""} maxLength={200} dir="ltr" className="field-input py-2" placeholder="café, té, agua" />
                    <p className="mt-1 text-xs text-ink-soft">{m["cityEdit.keywordsHelp"]}</p>
                  </div>
                </div>
              </div>
            </details>
          );
        })}
      </div>

      <BilingualFields name="outro" labels={{ es: m["cityEdit.outroEs"], he: m["cityEdit.outroHe"] }} defaults={value.outro} textarea />

      <FormMessage state={state} messages={m} />
      <button type="submit" disabled={pending} className="btn btn-primary">{m["cityEdit.save"]}</button>
    </form>
  );
}
