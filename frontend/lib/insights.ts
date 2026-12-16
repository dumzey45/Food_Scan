import raw from "../data/fruit-data.json";

export type Ripeness = "unripe" | "ripe" | "overripe";
export type Span = { unit: string | null; min: number | null; max: number | null; until_ripe: boolean; tip?: string };
export type Vitamin = { name: string; amount: number; unit: string; pct_dv: number };
export type FruitEntry = {
  label: string;
  nutrition: { usda_description: string; kcal: number; fiber_g: number; sugar_g: number; vitamins: Vitamin[] };
  storage: { foodkeeper_item: string; room: Span | null; fridge: Span | null };
};
export type FruitData = { meta: { attribution: string; nutrition_basis: string; vitamins_included: boolean }; fruits: Record<string, FruitEntry> };

export const FRUIT_DATA = raw as unknown as FruitData;
export const FRUIT_KEYS = Object.keys(FRUIT_DATA.fruits);

export const ESTIMATE_NOTE =
  "Reference values for typical raw fruit (USDA), per 100 g edible portion - estimates, not measurements of the fruit in your photo. A photo cannot show a fruit's actual nutrition.";
export const STORAGE_NOTE =
  "General USDA FoodKeeper guidelines for quality. Real storage time depends on temperature, handling and the fruit's condition. A photo cannot show whether food is safe to eat.";

const DAYS: Record<string, number> = { days: 1, weeks: 7, months: 30 };
const plural = (n: number, u: string) => (n === 1 ? u.replace(/s$/, "") : u);

export function formatSpan(s: Span): string {
  if (s.until_ripe || s.min == null || s.max == null || !s.unit) return "until ripe";
  const u = s.unit;
  return s.min === s.max ? `${s.min} ${plural(s.min, u)}` : `${s.min}\u2013${s.max} ${u}`;
}
const maxDays = (s: Span | null) => (s && !s.until_ripe && s.max != null && s.unit ? s.max * (DAYS[s.unit] ?? 1) : 0);

export type StoragePlan = { headline: string; details: string[]; tip?: string };

/** Storage advice from FoodKeeper data. Ripeness is chosen by the user - the app does not detect it. */
export function storagePlan(fruit: string, ripeness: Ripeness): StoragePlan | null {
  const f = FRUIT_DATA.fruits[fruit];
  if (!f) return null;
  const { room, fridge } = f.storage;
  const ripeOnly = !!room?.until_ripe || /ripe/i.test(fridge?.tip ?? "");   // FoodKeeper: ripen at room temp, fridge applies to ripe fruit

  if (ripeness === "overripe") {
    return { headline: "Use it soon", details: ["Past its peak: eat or cook it promptly. The storage times for ripe fruit no longer apply."] };
  }
  if (ripeness === "unripe" && ripeOnly) {
    return { headline: "Room temperature, until ripe", details: ["Keep it out of the refrigerator until it ripens.", ...(fridge ? [`Once ripe, refrigerator: ${formatSpan(fridge)}.`] : [])], tip: room?.tip };
  }
  const fridgeBest = !!fridge && (!room || room.until_ripe || maxDays(fridge) > maxDays(room));
  const primary = fridgeBest ? fridge! : room ?? fridge!;
  const where = fridgeBest ? "Refrigerator" : "Room temperature";
  const details: string[] = [];
  const other = fridgeBest ? room : fridge;
  if (other && !other.until_ripe) details.push(`${fridgeBest ? "Room temperature" : "Refrigerator"}: ${formatSpan(other)}.`);
  if (ripeness === "unripe" && !ripeOnly) details.push("FoodKeeper does not give a separate unripe guideline for this fruit.");
  return { headline: `${where}: ${formatSpan(primary)}`, details, tip: primary.tip };
}
