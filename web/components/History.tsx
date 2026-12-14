import type { HistoryItem } from "@/lib/history";

export default function History({ items, onClear }: { items: HistoryItem[]; onClear: () => void }) {
  if (!items.length) return null;
  return (
    <section className="mt-8 w-full" aria-label="Recent scans">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Recent scans</h3>
        <button onClick={onClear} className="text-sm text-neutral-400 underline hover:text-white">Clear</button>
      </div>
      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-3 rounded-xl bg-neutral-900 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={it.thumb} alt="" className="h-12 w-12 rounded-lg object-cover" />
            <span className={`font-semibold ${it.label === "Fresh" ? "text-green-400" : "text-red-400"}`}>{it.label}</span>
            <span className="text-neutral-300">{it.confidence}%</span>
            <span className="ml-auto text-xs text-neutral-500">{new Date(it.at).toLocaleString()}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-neutral-500">Stored only in this browser.</p>
    </section>
  );
}
