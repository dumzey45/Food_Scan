import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import {
  ESTIMATE_NOTE, FRUIT_DATA, FRUIT_KEYS, STORAGE_NOTE, storagePlan, type Ripeness,
} from "../lib/insights";

const RIPENESS: { key: Ripeness; label: string }[] = [
  { key: "unripe", label: "Unripe" }, { key: "ripe", label: "Ripe" }, { key: "overripe", label: "Overripe" },
];

function Stat({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <View className="flex-1 bg-gray-800 rounded-xl p-3 items-center">
      <Text className="text-white text-xl font-bold">{value}<Text className="text-gray-400 text-sm font-normal"> {unit}</Text></Text>
      <Text className="text-gray-400 text-xs">{label}</Text>
    </View>
  );
}

export default function FruitInsights({ label, fruit: detected }: { label: string; fruit?: { name: string; confidence: number } | null }) {
  const fruit = detected && FRUIT_DATA.fruits[detected.name] ? detected.name : null;
  const [ripeness, setRipeness] = useState<Ripeness>("ripe");
  useEffect(() => setRipeness("ripe"), [detected]);

  const entry = fruit ? FRUIT_DATA.fruits[fruit] : null;
  const plan = fruit && label === "Fresh" ? storagePlan(fruit, ripeness) : null;

  if (!entry) {
    return (
      <View className="w-full mt-6 bg-gray-900 rounded-2xl p-4">
        <Text className="text-white text-lg font-semibold mb-1">Fruit not recognised</Text>
        <Text className="text-gray-300 text-sm">
          Nutrition and storage info appear only when the scanner is confident which fruit it is. Try a closer, well-lit photo with one fruit filling the frame. Supported: {FRUIT_KEYS.map((k) => FRUIT_DATA.fruits[k].label).join(", ")}.
        </Text>
      </View>
    );
  }

  return (
    <View className="w-full mt-6">
      <View className="bg-gray-900 rounded-2xl p-4 mb-4">
        <Text className="text-gray-400 text-sm">Identified as</Text>
        <Text className="text-white text-2xl font-bold">{entry.label} <Text className="text-gray-400 text-sm font-normal">({Math.round(detected!.confidence)}% sure)</Text></Text>
      </View>

      <View className="bg-gray-900 rounded-2xl p-4 mb-4">
        <Text className="text-white text-lg font-semibold mb-3">Nutritional insights <Text className="text-gray-400 text-xs font-normal">per 100 g (estimate)</Text></Text>
        <View className="flex-row mb-3" style={{ gap: 8 }}>
          <Stat label="Calories" value={entry.nutrition.kcal} unit="kcal" />
          <Stat label="Fibre" value={entry.nutrition.fiber_g} unit="g" />
          <Stat label="Natural sugar" value={entry.nutrition.sugar_g} unit="g" />
        </View>
        {entry.nutrition.vitamins.length ? (
          entry.nutrition.vitamins.map((v) => (
            <View key={v.name} className="flex-row justify-between mb-1">
              <Text className="text-white text-sm">{v.name}</Text>
              <Text className="text-gray-400 text-sm">{v.amount} {v.unit} · ~{v.pct_dv}% DV</Text>
            </View>
          ))
        ) : (
          <Text className="text-gray-400 text-sm mb-1">Vitamin data isn&apos;t included in this build.</Text>
        )}
        <Text className="text-gray-500 text-xs mt-2">{ESTIMATE_NOTE}</Text>
      </View>

      <View className="bg-gray-900 rounded-2xl p-4 mb-4">
        <Text className="text-white text-lg font-semibold mb-3">Smart storage</Text>
        {label === "Fresh" ? (
          <>
            <View className="flex-row mb-2" style={{ gap: 8 }}>
              {RIPENESS.map((r) => (
                <TouchableOpacity key={r.key} onPress={() => setRipeness(r.key)} className={`flex-1 rounded-full py-2 items-center ${ripeness === r.key ? "bg-blue-600" : "bg-gray-800"}`}>
                  <Text className={ripeness === r.key ? "text-white" : "text-gray-300"}>{r.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text className="text-gray-400 text-xs mb-2">The scanner doesn&apos;t measure ripeness - choose what matches your fruit.</Text>
            {plan && (
              <View>
                <Text className="text-white text-lg font-semibold">{plan.headline}</Text>
                {plan.details.map((d) => <Text key={d} className="text-gray-300 text-sm">{d}</Text>)}
                {plan.tip && <Text className="text-gray-200 text-sm bg-gray-800 rounded-lg p-2 mt-2">Tip: {plan.tip}</Text>}
              </View>
            )}
          </>
        ) : (
          <Text className="text-gray-300 text-sm">Storage advice is for fresh fruit. This one looks rotten in the photo, and a photo can&apos;t tell you whether food is safe to eat.</Text>
        )}
        <Text className="text-gray-500 text-xs mt-3">{STORAGE_NOTE}</Text>
      </View>
      <Text className="text-gray-600 text-center" style={{ fontSize: 11 }}>{FRUIT_DATA.meta.attribution}</Text>
    </View>
  );
}
