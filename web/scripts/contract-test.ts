// Contract test: lib/api.ts against a running backend.  NEXT_PUBLIC_BACKEND_URL=http://localhost:3000 npx tsx scripts/contract-test.ts <fresh.jpg> <rotten.jpg>
import { readFileSync } from "node:fs";
import { predict } from "../lib/api";
(async () => {
  const [freshPath, rottenPath] = process.argv.slice(2);
  let woke = 0;
  const f = await predict(new Blob([readFileSync(freshPath)]), { retries: 30, retryDelayMs: 1000, onWaking: () => woke++ });
  const r = await predict(new Blob([readFileSync(rottenPath)]), { retries: 30, retryDelayMs: 1000 });
  console.log("fresh image  ->", JSON.stringify(f), "| waking callbacks:", woke);
  console.log("rotten image ->", JSON.stringify(r));
  try { await predict(new Blob(["not an image"]), { retryDelayMs: 200 }); console.log("bad file -> UNEXPECTED SUCCESS"); }
  catch (e) { console.log("bad file     -> error:", (e as Error).message); }
})();
