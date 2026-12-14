export type HistoryItem = { id: string; label: "Fresh" | "Rotten"; confidence: number; at: number; thumb: string };
const KEY = "foodscan.history.v1";
const MAX = 20;

export function loadHistory(): HistoryItem[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveHistory(items: HistoryItem[]) {
  try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX))); } catch { /* storage full / blocked */ }
}
