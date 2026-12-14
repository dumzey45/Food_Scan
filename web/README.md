# Food Scan - web (Next.js)

Web version of the Food Scan app. Uses the same backend as the mobile app (`POST /predict`, `GET /health`).

## Run
```bash
npm install
cp .env.example .env.local     # set NEXT_PUBLIC_BACKEND_URL (default: https://food-scan.onrender.com)
npm run dev                     # http://localhost:3000
npm run build && npm start      # production
```
Camera access needs **HTTPS or localhost**; on other origins the page falls back to "Upload photo".

## Deploy
Vercel / Netlify / any Node host: import the `web/` folder, set `NEXT_PUBLIC_BACKEND_URL`. The backend already allows any origin (CORS `*`) - restrict it to your web domain in `backend/server.js` once deployed.

## Features
Live camera scan (rear camera, torch where supported), photo upload, client-side orientation fix + resize (<=1024px) before upload, cold-start handling for free-tier hosting (retries up to ~1 min with a "waking up" message), result card matching the mobile app, local scan history (this browser only), first-visit tips, installable PWA manifest.

## Test
`NEXT_PUBLIC_BACKEND_URL=http://localhost:3000 npx tsx scripts/contract-test.ts fresh.jpg rotten.jpg` checks the API client against a running backend.

Shows visible freshness only - not nutrition, safety or chemical checks.
