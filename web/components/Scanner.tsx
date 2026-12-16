"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { predict, type Prediction } from "@/lib/api";
import { prepareImage, type Prepared } from "@/lib/image";
import { loadHistory, saveHistory, type HistoryItem } from "@/lib/history";
import ResultCard from "./ResultCard";
import Insights from "./Insights";
import Tutorial from "./Tutorial";
import History from "./History";

type Phase = "camera" | "scanning" | "result";
type Cam = "starting" | "ready" | "denied" | "unsupported";
const TUTORIAL_KEY = "foodscan.tutorialSeen";

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [phase, setPhase] = useState<Phase>("camera");
  const [cam, setCam] = useState<Cam>("starting");
  const [torchOk, setTorchOk] = useState(false);
  const [torch, setTorch] = useState(false);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waking, setWaking] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [tutorial, setTutorial] = useState(false);

  useEffect(() => {
    setHistory(loadHistory());
    try { if (!localStorage.getItem(TUTORIAL_KEY)) setTutorial(true); } catch { /* storage blocked */ }
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null; setTorchOk(false); setTorch(false);
  }, []);

  useEffect(() => {
    if (phase !== "camera") { stopCamera(); return; }
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCam("unsupported"); return; }   // needs HTTPS or localhost
      setCam("starting");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) { v.srcObject = stream; await v.play().catch(() => undefined); }
        const caps = stream.getVideoTracks()[0]?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorchOk(!!caps?.torch); setCam("ready");
      } catch (e) {
        if (!cancelled) setCam((e as Error).name === "NotAllowedError" ? "denied" : "unsupported");
      }
    })();
    return () => { cancelled = true; stopCamera(); };
  }, [phase, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]; if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorchOk(false); }
  };

  const run = async (p: Prepared) => {
    setError(null); setWaking(false); setPhase("scanning");
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(p.blob); });
    const ctl = new AbortController(); abortRef.current = ctl;
    try {
      const result = await predict(p.blob, { signal: ctl.signal, onWaking: () => setWaking(true) });
      setPrediction(result); setPhase("result");
      setHistory((h) => { const next = [{ id: crypto.randomUUID(), label: result.label, confidence: Math.round(result.confidence), at: Date.now(), thumb: p.thumb }, ...h].slice(0, 20); saveHistory(next); return next; });
    } catch (e) {
      if ((e as Error).name === "AbortError") { setPhase("camera"); return; }
      setError((e as Error).message || "Something went wrong"); setPhase("camera");
    } finally { setWaking(false); }
  };

  const capture = async () => {
    const v = videoRef.current; if (!v || !v.videoWidth) return;
    try { await run(await prepareImage(v)); } catch (e) { setError((e as Error).message); }
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try { await run(await prepareImage(f)); } catch (err) { setError((err as Error).message); }
  };
  const again = () => { setPrediction(null); setPhase("camera"); };
  const closeTutorial = () => { setTutorial(false); try { localStorage.setItem(TUTORIAL_KEY, "1"); } catch { /* ignore */ } };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center px-4 pb-10 pt-6">
      <header className="mb-4 flex w-full items-center justify-between">
        <h1 className="text-2xl font-bold">Food Scan</h1>
        <button onClick={() => setTutorial(true)} className="rounded-full border border-neutral-700 px-3 py-1 text-sm text-neutral-300 hover:text-white" aria-label="How to scan">?</button>
      </header>

      {phase === "result" && prediction ? (
        <>
          <ResultCard prediction={prediction} preview={preview} onClose={again} />
          <Insights prediction={prediction} />
        </>
      ) : (
        <>
          <div className="relative aspect-[3/4] w-full overflow-hidden rounded-2xl bg-neutral-900">
            <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${cam === "ready" && phase === "camera" ? "" : "invisible"}`} />
            {phase === "camera" && cam === "ready" && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-3/5 w-4/5 rounded-3xl border-4 border-white/70" /></div>}
            {phase === "scanning" && preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Captured" className="absolute inset-0 h-full w-full object-cover opacity-60" />
            )}
            {phase === "scanning" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40" role="status">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
                <p className="text-sm">{waking ? "Waking up the server - this can take up to a minute..." : "Analysing..."}</p>
                <button onClick={() => abortRef.current?.abort()} className="rounded-full border border-white/50 px-4 py-1 text-sm">Cancel</button>
              </div>
            )}
            {phase === "camera" && cam !== "ready" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                {cam === "starting" && <p className="text-neutral-300">Starting camera...</p>}
                {cam === "denied" && <p className="text-neutral-300">Camera access was blocked. Allow it in your browser settings, or upload a photo instead.</p>}
                {cam === "unsupported" && <p className="text-neutral-300">Camera isn&apos;t available here (it needs HTTPS and a supported browser). Upload a photo instead.</p>}
              </div>
            )}
            {phase === "camera" && torchOk && (
              <button onClick={toggleTorch} className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-2 text-sm" aria-pressed={torch}>{torch ? "Torch on" : "Torch off"}</button>
            )}
          </div>

          {error && <p role="alert" className="mt-4 w-full rounded-xl bg-red-950 p-3 text-center text-sm text-red-300">{error}</p>}

          <div className="mt-5 flex w-full items-center justify-center gap-4">
            <button onClick={() => fileRef.current?.click()} disabled={phase !== "camera"} className="rounded-full border border-neutral-600 px-5 py-3 text-sm hover:border-white disabled:opacity-40">Upload photo</button>
            <button onClick={capture} disabled={phase !== "camera" || cam !== "ready"} aria-label="Scan" className="h-20 w-20 rounded-full border-4 border-white bg-white/90 transition active:scale-95 disabled:opacity-30" />
            <span className="w-[104px]" aria-hidden />
          </div>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
        </>
      )}

      <History items={history} onClear={() => { setHistory([]); saveHistory([]); }} />
      {tutorial && <Tutorial onClose={closeTutorial} />}
    </main>
  );
}
