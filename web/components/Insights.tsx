"use client";
import { useEffect, useState } from "react";
import type { Prediction } from "@/lib/api";
import { ESTIMATE_NOTE, FRUIT_DATA, FRUIT_KEYS, STORAGE_NOTE, storagePlan, type Ripeness } from "@/lib/insights";

const RIPENESS: { key: Ripeness; label: string }[] = [{ key: "unripe", label: "Unripe" }, { key: "ripe", label: "Ripe" }, { key: "overripe", label: "Overripe" }];

function Stat({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div className="rounded-xl bg-neutral-800 p-3 text-center">
      <div className="text-2xl font-bold">{value}<span className="ml-0.5 text-sm font-normal text-neutral-400">{unit}</span></div>
      <div className="text-xs text-neutral-400">{label}</div>
    </div>
  );
}

export default function Insights({ prediction }: { prediction: Prediction }) {
  const detected = prediction.fruit && FRUIT_DATA.fruits[prediction.fruit.name] ? prediction.fruit.name : null;
  const [fruit, setFruit] = useState<string | null>(detected);
  const [ripeness, setRipeness] = useState<Ripeness>("ripe");
  useEffect(() => setFruit(detected), [detected, prediction]);

  const entry = fruit ? FRUIT_DATA.fruits[fruit] : null;
  const plan = fruit && prediction.label === "Fresh" ? storagePlan(fruit, ripeness) : null;

  return (
    <section className="mt-6 w-full space-y-4" aria-label="Nutrition and storage">
      <div className="rounded-2xl bg-neutral-900 p-4">
        <h3 className="mb-1 text-lg font-semibold">Which fruit is this?</h3>
        <p className="mb-3 text-xs text-neutral-400">
          {detected ? `Detected: ${FRUIT_DATA.fruits[detected].label} (${Math.round(prediction.fruit!.confidence)}%). Tap to change.` : "The scanner can't tell the fruit yet - pick it to see nutrition and storage info."}
        </p>
        <div className="flex flex-wrap gap-2">
          {FRUIT_KEYS.map((k) => (
            <button key={k} onClick={() => setFruit(k)} aria-pressed={fruit === k}
              className={`rounded-full px-3 py-1.5 text-sm ${fruit === k ? "bg-blue-600 text-white" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>
              {FRUIT_DATA.fruits[k].label}
            </button>
          ))}
        </div>
      </div>

      {entry ? (
        <>
          <div className="rounded-2xl bg-neutral-900 p-4">
            <h3 className="mb-3 text-lg font-semibold">Nutritional insights <span className="text-xs font-normal text-neutral-400">per 100 g (estimate)</span></h3>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Stat label="Calories" value={entry.nutrition.kcal} unit="kcal" />
              <Stat label="Fibre" value={entry.nutrition.fiber_g} unit="g" />
              <Stat label="Natural sugar" value={entry.nutrition.sugar_g} unit="g" />
            </div>
            {entry.nutrition.vitamins.length ? (
              <ul className="mb-3 space-y-1 text-sm">
                {entry.nutrition.vitamins.map((v) => (
                  <li key={v.name} className="flex justify-between"><span>{v.name}</span><span className="text-neutral-400">{v.amount} {v.unit} · ~{v.pct_dv}% DV</span></li>
                ))}
              </ul>
            ) : (
              <p className="mb-3 text-sm text-neutral-400">Vitamin data isn&apos;t included in this build.</p>
            )}
            <p className="text-xs text-neutral-500">{ESTIMATE_NOTE}</p>
          </div>

          <div className="rounded-2xl bg-neutral-900 p-4">
            <h3 className="mb-3 text-lg font-semibold">Smart storage</h3>
            {prediction.label === "Fresh" ? (
              <>
                <div className="mb-3 flex gap-2" role="group" aria-label="Ripeness">
                  {RIPENESS.map((r) => (
                    <button key={r.key} onClick={() => setRipeness(r.key)} aria-pressed={ripeness === r.key}
                      className={`flex-1 rounded-full py-1.5 text-sm ${ripeness === r.key ? "bg-blue-600" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`}>{r.label}</button>
                  ))}
                </div>
                <p className="mb-1 text-xs text-neutral-400">You choose the ripeness - the scanner doesn&apos;t measure it.</p>
                {plan && (
                  <div className="mt-2">
                    <p className="text-lg font-semibold">{plan.headline}</p>
                    {plan.details.map((d) => <p key={d} className="text-sm text-neutral-300">{d}</p>)}
                    {plan.tip && <p className="mt-2 rounded-lg bg-neutral-800 p-2 text-sm text-neutral-200">Tip: {plan.tip}</p>}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-neutral-300">Storage advice is for fresh fruit. This one looks rotten in the photo, and a photo can&apos;t tell you whether food is safe to eat.</p>
            )}
            <p className="mt-3 text-xs text-neutral-500">{STORAGE_NOTE}</p>
          </div>
          <p className="text-center text-[11px] text-neutral-600">{FRUIT_DATA.meta.attribution}</p>
        </>
      ) : null}
    </section>
  );
}
