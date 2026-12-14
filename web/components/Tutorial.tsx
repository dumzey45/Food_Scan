export default function Tutorial({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/80 p-6" role="dialog" aria-modal="true" aria-label="How to scan">
      <div className="w-full max-w-sm rounded-2xl bg-neutral-900 p-6">
        <h2 className="mb-4 text-2xl font-bold">How to scan</h2>
        <ul className="mb-6 list-disc space-y-2 pl-5 text-neutral-200">
          <li>Put one fruit in the middle of the frame.</li>
          <li>Use good, even light - avoid harsh shadows.</li>
          <li>Fill the frame and hold steady, then tap the shutter.</li>
        </ul>
        <p className="mb-6 text-xs text-neutral-400">Food Scan only judges how fresh something looks. It cannot check nutrition, safety or chemicals.</p>
        <button onClick={onClose} className="w-full rounded-full bg-blue-600 py-3 text-lg font-bold hover:bg-blue-500">Got it</button>
      </div>
    </div>
  );
}
