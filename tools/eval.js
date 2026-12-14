// Held-out evaluation through the real /predict endpoint.
// Usage: node tools/eval.js <heldout_dir> [backend_url]
// <heldout_dir> must contain fresh/ and rotten/ subfolders of images NOT used in training.
const fs = require("fs"), path = require("path");
const dir = process.argv[2], url = process.argv[3] || "http://localhost:3000";
const wilson = (k, n) => { // 95% Wilson interval
  if (!n) return [0, 0]; const z = 1.96, p = k / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [c - h, c + h];
};
(async () => {
  const rows = [];
  for (const truth of ["fresh", "rotten"]) {
    for (const f of fs.readdirSync(path.join(dir, truth)).filter(f => /\.(jpe?g|png|webp)$/i.test(f))) {
      const fd = new FormData();
      fd.append("image", new Blob([fs.readFileSync(path.join(dir, truth, f))]), f);
      const r = await (await fetch(url + "/predict", { method: "POST", body: fd })).json();
      if (r.error) { console.log("skip", f, r.error); continue; }
      rows.push({ truth, pred: r.label.toLowerCase(), pRotten: r.pRotten });
    }
  }
  const cm = { fresh: { fresh: 0, rotten: 0 }, rotten: { fresh: 0, rotten: 0 } };
  rows.forEach(r => cm[r.truth][r.pred]++);
  const n = rows.length, correct = cm.fresh.fresh + cm.rotten.rotten;
  console.log("n =", n, "(fresh", cm.fresh.fresh + cm.fresh.rotten, "/ rotten", cm.rotten.fresh + cm.rotten.rotten + ")");
  console.log("confusion (rows=truth):", JSON.stringify(cm));
  const acc = correct / n, [lo, hi] = wilson(correct, n);
  console.log(`accuracy ${acc.toFixed(3)}  95% CI [${lo.toFixed(3)}, ${hi.toFixed(3)}]`);
  let f1s = [];
  for (const c of ["fresh", "rotten"]) {
    const o = c === "fresh" ? "rotten" : "fresh";
    const tp = cm[c][c], fp = cm[o][c], fn = cm[c][o];
    const P = tp / (tp + fp || 1), R = tp / (tp + fn || 1), F = 2 * P * R / (P + R || 1);
    f1s.push(F);
    console.log(`${c}: precision ${P.toFixed(3)} recall ${R.toFixed(3)} F1 ${F.toFixed(3)}`);
  }
  console.log("macro-F1", (f1s[0] + f1s[1]) / 2 > 0 ? ((f1s[0] + f1s[1]) / 2).toFixed(3) : "0");
  // ROC-AUC of pRotten (threshold-free)
  const pos = rows.filter(r => r.truth === "rotten").map(r => r.pRotten), neg = rows.filter(r => r.truth === "fresh").map(r => r.pRotten);
  let w = 0; pos.forEach(p => neg.forEach(q => { w += p > q ? 1 : p === q ? 0.5 : 0; }));
  console.log("AUC", (w / (pos.length * neg.length)).toFixed(3));
})();
