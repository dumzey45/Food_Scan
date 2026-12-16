const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const sharp = require("sharp");
const tf = require("@tensorflow/tfjs"); // pure JS

const app = express();

/* =======================
   MODEL CONTRACT
   v1 (original, /model/tfjs_model): output = P(rotten) because the notebook's
   class folders sort as fresh=0, rotten=1. Inputs are RGB scaled to [0,1],
   images were squashed (no crop) to 224x224 with bilinear resize in training.
   v2 (future): preprocessing lives INSIDE the model, so the server sends raw 0-255.
======================= */
const MODEL_URL =
  process.env.MODEL_URL ||
  "https://cdn.jsdelivr.net/gh/dumzey45/food-scan-model@main/model.json";
const MODEL_VERSION = process.env.MODEL_VERSION || "v1";
const MODEL_CONFIGS = {
  v1: { input: "unit", resize: "squash" }, // /255, no crop (matches training)
  v2: { input: "raw", resize: "center_crop" }, // preprocessing baked into model
};
const CFG = MODEL_CONFIGS[MODEL_VERSION];
if (!CFG) throw new Error(`Unknown MODEL_VERSION ${MODEL_VERSION}`);
// Fresh if P(fresh) >= threshold. 0.5 until calibrated on held-out images.
const FRESH_THRESHOLD = parseFloat(process.env.FRESH_THRESHOLD || "0.5");
const MAX_SIDE = 1024; // cap decoded size to keep memory low

// Optional fruit-type model (enables nutrition/storage auto-selection). Trained by notebooks/food_scan_v2_train.ipynb.
// Softmax over fruit_labels.json "classes" (last class "other" = not a supported fruit). Raw 0-255 input, centre-crop.
const FRUIT_MODEL_URL = process.env.FRUIT_MODEL_URL || "";
const FRUIT_LABELS_URL = process.env.FRUIT_LABELS_URL || "";
const FRUIT_MIN_CONF = parseFloat(process.env.FRUIT_MIN_CONF || "0.6");
const FRUIT_CFG = { input: "raw", resize: "center_crop" };

app.use(cors({ origin: "*", methods: ["GET", "POST"] }));
app.use(express.json({ limit: "10mb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

/* =======================
   LOAD MODEL (+ fingerprint so deployed weights can be verified)
======================= */
let model = null;
let fingerprint = null;

async function loadModel() {
  console.log("⏳ Loading model:", MODEL_URL);
  const base = MODEL_URL.slice(0, MODEL_URL.lastIndexOf("/") + 1);
  const jsonRes = await fetch(MODEL_URL);
  const jsonText = await jsonRes.text();
  const manifest = JSON.parse(jsonText).weightsManifest[0].paths;
  const files = { "model.json": jsonText };
  const hashes = { "model.json": sha(jsonText) };
  for (const p of manifest) {
    const buf = Buffer.from(await (await fetch(base + p)).arrayBuffer());
    hashes[p] = sha(buf);
  }
  fingerprint = hashes;
  model = await tf.loadGraphModel(MODEL_URL);
  console.log("✅ Model loaded", MODEL_VERSION);
}
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

let fruitModel = null;
let fruitClasses = [];
async function loadFruitModel() {
  if (!FRUIT_MODEL_URL) return;
  const labels = await (await fetch(FRUIT_LABELS_URL || FRUIT_MODEL_URL.replace(/[^/]*$/, "fruit_labels.json"))).json();
  fruitClasses = labels.classes;
  fruitModel = await tf.loadGraphModel(FRUIT_MODEL_URL);
  console.log("✅ Fruit model loaded:", fruitClasses.length, "classes");
}

loadModel().catch((err) => console.error("❌ Model load failed:", err));
loadFruitModel().catch((err) => console.error("❌ Fruit model load failed (continuing without it):", err.message));

/* =======================
   PREPROCESS: EXIF-orient -> RGB -> (squash | center-crop) -> 224 bilinear
======================= */
async function toInputTensor(buffer, CFG_ = CFG) {
  let img = sharp(buffer, { failOn: "error" }).rotate(); // applies EXIF orientation
  if (CFG_.resize === "center_crop") {
    img = img.resize(MAX_SIDE, MAX_SIDE, { fit: "cover", position: "centre" });
  } else {
    img = img.resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true });
  }
  const { data, info } = await img
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  return tf.tidy(() => {
    let x = tf
      .tensor3d(new Uint8Array(data), [info.height, info.width, 3], "int32")
      .toFloat()
      .expandDims(0)
      .resizeBilinear([224, 224]);
    if (CFG_.input === "unit") x = x.div(255);
    return x;
  });
}

/* =======================
   ROUTES
======================= */
async function predictFruit(buffer) {
  if (!fruitModel) return null;
  try {
    const input = await toInputTensor(buffer, FRUIT_CFG);
    const out = fruitModel.predict(input);
    const probs = await out.data();
    tf.dispose([input, out]);
    let best = 0;
    probs.forEach((p, i) => { if (p > probs[best]) best = i; });
    const name = fruitClasses[best];
    if (!name || name === "other" || probs[best] < FRUIT_MIN_CONF) return null;
    return { name, confidence: Math.round(probs[best] * 100) };
  } catch (err) {
    console.error("❌ Fruit prediction error:", err.message);
    return null;                       // never break the fresh/rotten result
  }
}

app.get("/", (req, res) => res.status(200).send("Food Scan backend is LIVE 🚀"));

app.get("/health", (req, res) =>
  res.json({
    modelLoaded: !!model,
    modelVersion: MODEL_VERSION,
    modelUrl: MODEL_URL,
    sha256: fingerprint, // compare against `sha256sum` of repo model files
    freshThreshold: FRESH_THRESHOLD,
    fruitModelLoaded: !!fruitModel,
  })
);

app.post("/predict", upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No image uploaded" });
  if (!model) return res.status(503).json({ error: "Model still loading" });

  let input;
  try {
    input = await toInputTensor(req.file.buffer);
  } catch (err) {
    console.error("❌ Image decode error:", err.message);
    return res.status(400).json({ error: "Unsupported or corrupt image" });
  }

  try {
    const out = model.predict(input);
    const pRotten = (await out.data())[0]; // contract: output = P(rotten)
    tf.dispose([input, out]);

    const fruit = await predictFruit(req.file.buffer);
    const pFresh = 1 - pRotten;
    const isFresh = pFresh >= FRESH_THRESHOLD;
    res.json({
      label: isFresh ? "Fresh" : "Rotten",
      confidence: Math.round((isFresh ? pFresh : pRotten) * 100), // prob. of predicted class
      pRotten: Math.round(pRotten * 1000) / 1000,
      modelVersion: MODEL_VERSION,
      fruit, // {name, confidence} or null (no fruit model / not confident / not a supported fruit)
    });
  } catch (err) {
    console.error("❌ Prediction error:", err);
    res.status(500).json({ error: "Prediction failed" });
  }
});

app.use((err, req, res, next) => {
  if (err && err.code === "LIMIT_FILE_SIZE")
    return res.status(413).json({ error: "Image too large (max 5MB)" });
  console.error(err);
  res.status(500).json({ error: "Server error" });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, "0.0.0.0", () => console.log(`🚀 Server running on port ${PORT}`));
