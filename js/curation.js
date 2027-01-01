// curation.js — per-move Keep / Drop verdicts from the moves.html gallery.
// Sources, later wins: data/curation.json (committed, shared) then this browser's localStorage (your clicks).
// 'drop' removes a move from every routine; 'keep' is informational (and lets the composer prefer it).
const KEY = 'dg.curation.v1';
let fileVerdicts = {};

export async function loadCuration() {
  try {
    const r = await fetch(new URL('../data/curation.json', import.meta.url));
    if (r.ok) fileVerdicts = (await r.json()).verdicts || {};
  } catch { /* no file yet, or running in node without fetch: fine */ }
  return verdicts();
}
function local() {
  try { return JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}'); } catch { return {}; }
}
export function verdicts() { return { ...fileVerdicts, ...local() }; }
export function verdictOf(id) { return verdicts()[id] || ''; }
export function setVerdict(id, v) {
  const l = local();
  if (v) l[id] = v; else delete l[id];
  globalThis.localStorage?.setItem(KEY, JSON.stringify(l));
}
export const isKept = (m) => verdictOf(m.id) === 'keep';
export const isDropped = (m) => verdictOf(m.id) === 'drop' || (m.combo && m.combo.some(x => verdictOf(x.id) === 'drop'));
export function exportCuration() {
  return JSON.stringify({ format: 'dance-curation/1', saved: new Date().toISOString(), verdicts: verdicts() }, null, 1);
}
