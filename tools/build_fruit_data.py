#!/usr/bin/env python3
"""Build shared/fruit-data.json (nutrition + storage reference) from public-domain/CC sources. No values are typed by hand.

Nutrition (per 100 g raw edible portion): USDA FoodData Central SR Legacy, via tempo-food-db (CC BY 4.0; underlying USDA data is public domain/CC0).
    npm pack tempo-food-db && tar xzf tempo-food-db-*.tgz   ->  package/data/tempolife-foods.json
Storage: USDA FSIS FoodKeeper data (CC0), via the CSV in github.com/jelera/food-shelflife-db (lib/seeds/ingredients.csv).
Vitamins (optional): pass the official SR Legacy CSV zip (FoodData_Central_sr_legacy_food_csv_2018-04.zip from fdc.nal.usda.gov/download-datasets).

Usage: python build_fruit_data.py --tempo tempolife-foods.json --foodkeeper ingredients.csv --out ../shared/fruit-data.json [--sr-legacy-zip file.zip]
"""
import argparse, csv, io, json, sys, zipfile

# our key -> (USDA SR Legacy description used by tempo-food-db, FoodKeeper item name)
FRUITS = {
    "apple":       ("Apples, raw, with skin", "Apples"),
    "banana":      ("Bananas, raw", "Bananas"),
    "orange":      ("Oranges, raw", "Citrus fruit"),
    "mango":       ("Mangos, raw", "Papaya, mango, feijoa, passionfruit, casaha melon"),
    "grape":       ("Grapes, red or green (European type, such as Thompson seedless), raw", "Grapes"),
    "strawberry":  ("Strawberries, raw", "Strawberries"),
    "pineapple":   ("Pineapple, raw", "Pineapple"),
    "watermelon":  ("Watermelon, raw", "Watermelon"),
    "pomegranate": ("Pomegranates, raw", "Pomegranate"),
    "guava":       ("Guavas, common, raw", "Guava"),
    "papaya":      ("Papayas, raw", "Papaya, mango, feijoa, passionfruit, casaha melon"),
    "avocado":     ("Avocados, raw", "Avocados"),
}
LABELS = {k: k.capitalize() for k in FRUITS}
# SR Legacy description for the official-CSV vitamin lookup (exact SR Legacy names)
SR_NAMES = {"apple": "Apples, raw, with skin", "banana": "Bananas, raw", "orange": "Oranges, raw, all commercial varieties", "mango": "Mangos, raw",
            "grape": "Grapes, red or green (European type, such as Thompson seedless), raw", "strawberry": "Strawberries, raw",
            "pineapple": "Pineapple, raw, all varieties", "watermelon": "Watermelon, raw", "pomegranate": "Pomegranates, raw",
            "guava": "Guavas, common, raw", "papaya": "Papayas, raw", "avocado": "Avocados, raw, all commercial varieties"}
# FDA Daily Values (adults, 2016 labelling rules) used only to express vitamins as an approximate % of the daily need per 100 g
VITAMINS = [  # (label, SR Legacy nutrient name, unit, FDA daily value)
    ("Vitamin C", "Vitamin C, total ascorbic acid", "mg", 90), ("Vitamin A", "Vitamin A, RAE", "µg", 900),
    ("Vitamin K", "Vitamin K (phylloquinone)", "µg", 120), ("Vitamin E", "Vitamin E (alpha-tocopherol)", "mg", 15),
    ("Folate (B9)", "Folate, DFE", "µg", 400), ("Vitamin B6", "Vitamin B-6", "mg", 1.7),
    ("Thiamin (B1)", "Thiamin", "mg", 1.2), ("Riboflavin (B2)", "Riboflavin", "mg", 1.3), ("Niacin (B3)", "Niacin", "mg", 16),
]

def num(x):
    x = (x or "").strip()
    return float(x) if x not in ("", "None", "null") else None

def span(rows, prefix):
    """Read <prefix>_Min/_Max/_Metric/_tips from a FoodKeeper row -> dict or None."""
    metric = rows.get(prefix + "_Metric", "").strip()
    if not metric: return None
    out = {"unit": metric.lower(), "min": num(rows.get(prefix + "_Min")), "max": num(rows.get(prefix + "_Max")),
           "until_ripe": metric.lower() == "when ripe"}
    if out["until_ripe"]: out["unit"] = None
    tip = rows.get(prefix + "_tips", "").strip()
    if tip: out["tip"] = tip
    for k in ("min", "max"):
        if out[k] is not None and out[k] == int(out[k]): out[k] = int(out[k])
    return out

def vitamins_from_sr(zip_path):
    z = zipfile.ZipFile(zip_path)
    read = lambda suffix: csv.DictReader(io.TextIOWrapper(z.open(next(n for n in z.namelist() if n.endswith(suffix))), encoding="utf-8-sig"))
    foods = {r["description"]: r["fdc_id"] for r in read("food.csv")}
    nut = {r["name"].strip().lower(): (r["id"], r.get("unit_name", "").lower()) for r in read("nutrient.csv")}
    ids = {}
    for label, name, unit, dv in VITAMINS:
        if name.lower() not in nut: print("WARNING: nutrient not found in SR CSV:", name, file=sys.stderr); continue
        ids[nut[name.lower()][0]] = (label, name, unit, dv, nut[name.lower()][1])
    want = {foods[d]: k for k, d in SR_NAMES.items() if d in foods}
    for k, d in SR_NAMES.items():
        if d not in foods: print("WARNING: SR Legacy food not found:", d, file=sys.stderr)
    amounts = {}
    for r in read("food_nutrient.csv"):
        if r["fdc_id"] in want and r["nutrient_id"] in ids: amounts[(want[r["fdc_id"]], r["nutrient_id"])] = float(r["amount"])
    out = {}
    for k in FRUITS:
        lst = []
        for nid, (label, name, unit, dv, src_unit) in ids.items():
            a = amounts.get((k, nid))
            if a is None or a <= 0: continue
            pct = 100 * a / dv
            if pct >= 5: lst.append({"name": label, "amount": round(a, 2), "unit": unit, "pct_dv": round(pct)})
        out[k] = sorted(lst, key=lambda v: -v["pct_dv"])[:5]
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--tempo", required=True); ap.add_argument("--foodkeeper", required=True)
    ap.add_argument("--out", required=True); ap.add_argument("--sr-legacy-zip")
    a = ap.parse_args()
    tempo = [t for t in json.load(open(a.tempo, encoding="utf-8")) if t.get("source") == "usda_sr_legacy"]
    fk = {r["Name"].strip(): r for r in csv.DictReader(open(a.foodkeeper, encoding="utf-8-sig")) if r["Category_ID"] == "18"}
    vit = vitamins_from_sr(a.sr_legacy_zip) if a.sr_legacy_zip else {}
    fruits = {}
    for key, (usda_name, fk_name) in FRUITS.items():
        hits = [t for t in tempo if t["name"] == usda_name]
        if len(hits) != 1: sys.exit(f"{key}: expected exactly 1 SR Legacy row named {usda_name!r}, found {len(hits)}")
        t = hits[0]
        if fk_name not in fk: sys.exit(f"{key}: FoodKeeper item {fk_name!r} not found")
        r = fk[fk_name]
        room = span(r, "DOP_Pantry") or span(r, "Pantry"); fridge = span(r, "DOP_Refrigerate") or span(r, "Refrigerate")
        fruits[key] = {
            "label": LABELS[key],
            "nutrition": {"usda_description": usda_name, "kcal": num(str(t["kcal_per_100g"])), "fiber_g": num(str(t["fiber_g"])),
                          "sugar_g": num(str(t["sugar_g"])), "vitamins": vit.get(key, [])},
            "storage": {"foodkeeper_item": fk_name, "room": room, "fridge": fridge},
        }
        n = fruits[key]["nutrition"]
        if None in (n["kcal"], n["fiber_g"], n["sugar_g"]): sys.exit(f"{key}: missing nutrition value in source: {n}")
    data = {"meta": {
        "nutrition_basis": "per 100 g raw edible portion",
        "nutrition_source": "USDA FoodData Central, SR Legacy (public domain/CC0), as packaged in tempo-food-db (CC BY 4.0, https://tempolife.app)",
        "storage_source": "USDA FSIS FoodKeeper data (CC0). Durations are from date of purchase unless a tip says otherwise.",
        "vitamins_included": bool(vit),
        "attribution": "Food nutrition data from TempoLife (tempolife.app), CC-BY-4.0; underlying data USDA FoodData Central (public domain). Storage data: USDA FSIS FoodKeeper (CC0).",
    }, "fruits": fruits}
    json.dump(data, open(a.out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print("wrote", a.out, "fruits:", len(fruits), "| vitamins:", bool(vit))

if __name__ == "__main__": main()
