import type { Prediction } from "@/lib/api";

const LOW_CONFIDENCE = 65; // UI hint only - the model's scores are not calibrated

export default function ResultCard({ prediction, preview, onClose }: { prediction: Prediction; preview: string | null; onClose: () => void }) {
  const fresh = prediction.label === "Fresh";
  const pct = Math.max(0, Math.min(100, Math.round(prediction.confidence)));
  return (
    <div className="w-full rounded-2xl bg-neutral-900 p-6 text-center shadow-xl">
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Scanned item" className="mx-auto mb-5 h-40 w-40 rounded-xl object-cover" />
      )}
      <h2 className={`mb-6 text-5xl font-bold tracking-wide ${fresh ? "text-green-400" : "text-red-400"}`}>{prediction.label.toUpperCase()}</h2>
      <div className="mb-4 h-10 w-full overflow-hidden rounded-full bg-neutral-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`flex h-10 items-center justify-center rounded-full text-lg font-bold ${fresh ? "bg-green-500" : "bg-red-600"}`} style={{ width: `${Math.max(pct, 12)}%` }}>
          {pct}%
        </div>
      </div>
      <p className="mb-2 text-xl">{pct}% {prediction.label}</p>
      {pct < LOW_CONFIDENCE && <p className="mb-2 text-sm text-amber-400">Low confidence - try again in better light with one item filling the frame.</p>}
      <p className="mb-6 text-xs text-neutral-400">Based on how the item looks in the photo only. Not a food-safety, nutrition or chemical check.</p>
      <button onClick={onClose} className="rounded-full bg-blue-600 px-10 py-4 text-lg font-bold hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">Scan Again</button>
    </div>
  );
}
