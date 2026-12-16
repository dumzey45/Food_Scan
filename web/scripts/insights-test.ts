import assert from "node:assert";
import { FRUIT_KEYS, storagePlan, formatSpan, FRUIT_DATA } from "../lib/insights";
assert.equal(FRUIT_KEYS.length, 12);
const show = (f: string, r: "unripe" | "ripe" | "overripe") => { const p = storagePlan(f, r)!; console.log(f.padEnd(11), r.padEnd(8), "->", p.headline, "|", p.details.join(" "), p.tip ? `| tip: ${p.tip}` : ""); return p; };
assert.equal(show("apple", "ripe").headline, "Refrigerator: 4\u20136 weeks");
assert.equal(show("banana", "unripe").headline, "Room temperature, until ripe");
assert.equal(show("banana", "ripe").headline, "Refrigerator: 3 days");
assert.equal(show("strawberry", "ripe").headline, "Refrigerator: 2\u20133 days");
assert.equal(show("grape", "ripe").headline, "Refrigerator: 1 week");
assert.equal(show("orange", "ripe").headline, "Refrigerator: 10\u201321 days");
assert.equal(show("pineapple", "unripe").headline, "Room temperature, until ripe");
assert.equal(show("mango", "overripe").headline, "Use it soon");
assert.equal(storagePlan("durian", "ripe"), null);
assert.equal(formatSpan({ unit: "weeks", min: 3, max: 3, until_ripe: false }), "3 weeks");
for (const k of FRUIT_KEYS) { const n = FRUIT_DATA.fruits[k].nutrition; assert.ok(n.kcal > 0 && n.fiber_g >= 0 && n.sugar_g >= 0, k); for (const r of ["unripe", "ripe", "overripe"] as const) assert.ok(storagePlan(k, r), `${k}/${r}`); }
console.log("insights tests passed");
