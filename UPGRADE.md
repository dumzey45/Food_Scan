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
