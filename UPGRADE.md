# Food Scan upgrade notes

## What changed (v1 stays the default and keeps working)
- `backend/server.js`: fixed Fresh/Rotten polarity (model output = P(rotten)) and confidence; EXIF auto-orientation, size cap, bilinear resize; `/health` returns SHA-256 of the loaded model files; per-version config (`MODEL_VERSION=v1|v2`).
- `frontend/app/index.tsx`: photo is re-encoded with expo-image-manipulator (orientation baked in, <=1024px wide) before upload. Works in Expo Go.
- `notebooks/food_scan_v2_train.ipynb`: trains/evaluates/exports v2 (see below). `tools/eval.js`: evaluate any backend on a held-out folder.
- `web/`: new Next.js web app (camera + upload, history, PWA manifest) using the same backend. See `web/README.md`.
- `model/CHECKSUMS_v1.sha256`: fingerprints of the original model (unchanged).

## Deploy the backend fix
1. `cd backend && npm install && npm start` (Node >= 18.17, needed by `sharp`). Deploy to Render as before.
2. Open `<backend>/health` - the `sha256` map must equal `model/CHECKSUMS_v1.sha256`.

## Train v2 (Colab, free T4, run all cells)
1. The notebook tries to download three Mendeley datasets (FruitVision, Fresh & Rotten Fruits, AgriFreshNET). If a download fails it tells you which zip to upload and where. Check each dataset's licence on its page. One whole dataset (`HOLDOUT_SOURCE`) is kept out of training as an independent test.
2. Run all cells. It prints v1-vs-v2 metrics on independent images and lighting-shift tests, then downloads `food_scan_v2_artifacts.zip`.
3. Host `model_v2/` (e.g. a GitHub repo + jsDelivr, like v1). On the server set `MODEL_VERSION=v2`, `MODEL_URL=<url>/model.json`, `FRESH_THRESHOLD=<value in labels.json>`.
4. Only switch if v2 beats v1 on the independent numbers printed by the notebook.

## Limits
Only visible fresh/rotten appearance is predicted. No nutrition, food-safety, chemical/pesticide or internal-quality claims. Detection and ripeness are not implemented yet (need labelled data).

## Nutrition + storage upgrade
- **Data:** `shared/fruit-data.json` (12 fruits), copied to `web/data/` and `frontend/data/`. Built by `tools/build_fruit_data.py` from public sources, nothing typed by hand: nutrition = USDA FoodData Central SR Legacy via tempo-food-db (CC BY 4.0, USDA data public domain), per 100 g raw edible portion; storage = USDA FSIS FoodKeeper (CC0). Attribution is shown in the UI.
- **Vitamins:** not available in the two sources I could reach, so the UI says "not included" until you run `python tools/build_fruit_data.py ... --sr-legacy-zip FoodData_Central_sr_legacy_food_csv_2018-04.zip` (official USDA download), then copy the JSON to `web/data/` and `frontend/data/`. That path was only tested on synthetic CSVs.
- **UI:** web `components/Insights.tsx`, Expo `components/FruitInsights.tsx` (+ `FoodDetails.tsx`), shared logic `lib/insights.ts`. The fruit is auto-selected when the backend returns one, otherwise the user taps it. Ripeness is chosen by the user (the scanner does not measure it). The health score (fresh/rotten) is unchanged.
- **Fruit-type model (optional backend feature):** train it in the notebook, host `fruit_model/`, set `FRUIT_MODEL_URL` (+ optional `FRUIT_LABELS_URL`, `FRUIT_MIN_CONF`). Without it the backend behaves as before.

## Automatic fruit identification (latest)
- The apps no longer ask the user to pick the fruit. The backend returns `fruit` {name, confidence}; the apps show nutrition + storage for that fruit, or "Fruit not recognised". Ripeness is still a user toggle (no ripeness model exists).
- **Fruit head** (`backend/fruit_head.json`, auto-loaded): a linear classifier on the *same* frozen features as the fresh/rotten model (one forward pass, ~0.2 MB, nothing extra to deploy). 12 fruits + "other". Trained on Fruits-360 (CC BY-SA 4.0 - credit Muresan & Oltean; check share-alike before publishing) with random-background/lighting/decay augmentation. Scripts: `tools/fruit_head/` (needs the Fruits-360 images and a node + python environment).
- **Measured results (interim model, min confidence 0.7):**
  - Fruits-360 held-out test, plain studio photos: 86.8% of supported fruits identified correctly, 0.3% wrong fruit.
  - Same images on random backgrounds/lighting: 71% right, 2% wrong.
  - **Your 66 real photos through the live server (my own fruit labels):** 12 of 38 supported-fruit photos identified (32%), 0 wrong fruit, 26 "not recognised"; 1 of 28 non-supported produce photos wrongly given a fruit.
  - Real-world weakness: rotten/cut fruit (banana, avocado, watermelon, pineapple) mostly lands in "other". Fruits-360 has no rotten or cut fruit, and adding ~33 of your photos to training barely helped (tested 2-fold).
- **To fix properly:** train the fruit classifier in the Colab notebook (fine-tunes the backbone on real photos: AgriFreshNET + Sultana, CC BY 4.0), then set `FRUIT_MODEL_URL` (a separate model takes over from the head) - or add real photos of rotten/cut fruit to this head.
