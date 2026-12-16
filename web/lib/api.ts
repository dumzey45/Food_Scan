export const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "https://food-scan.onrender.com").replace(/\/$/, "");

export type Prediction = {
  label: "Fresh" | "Rotten";
  /** Probability (0-100) of the predicted label. */
  confidence: number;
  pRotten?: number;
  modelVersion?: string;
  /** Detected fruit type, when the backend has a fruit model and is confident (otherwise null/absent). */
  fruit?: { name: string; confidence: number } | null;
};

const RETRY_STATUS = new Set([502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function parse(data: unknown): Prediction {
  const d = data as Partial<Prediction> | null;
  if (!d || (d.label !== "Fresh" && d.label !== "Rotten") || typeof d.confidence !== "number") {
    throw new Error("Unexpected response from the server");
  }
  const f = d.fruit;
  const fruit = f && typeof f.name === "string" && typeof f.confidence === "number" ? { name: f.name, confidence: f.confidence } : null;
  return { label: d.label, confidence: d.confidence, pRotten: d.pRotten, modelVersion: d.modelVersion, fruit };
}

/** Sends a JPEG to the backend. Retries while a free-tier server is waking up (502/503/504 or network failure). */
export async function predict(
  image: Blob,
  opts: { onWaking?: () => void; signal?: AbortSignal; retries?: number; retryDelayMs?: number } = {}
): Promise<Prediction> {
  const { onWaking, signal, retries = 12, retryDelayMs = 5000 } = opts;
  let lastError: Error = new Error("Backend unreachable");
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const form = new FormData();
      form.append("image", image, "food.jpg");
      const res = await fetch(`${BACKEND_URL}/predict`, { method: "POST", body: form, signal });
      if (res.ok) return parse(await res.json());
      if (!RETRY_STATUS.has(res.status)) {
        let msg = `Server error ${res.status}`;
        try { msg = (await res.json()).error || msg; } catch { /* keep default */ }
        throw Object.assign(new Error(msg), { fatal: true });
      }
      lastError = new Error("Server is starting up");
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal || (e as Error).name === "AbortError") throw e;
      lastError = new Error("Network error - backend unreachable");
    }
    if (attempt < retries) { onWaking?.(); await sleep(retryDelayMs); }
  }
  throw lastError;
}
