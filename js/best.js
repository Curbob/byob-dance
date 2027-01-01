// best.js — best score per song and level, kept in this browser.
const KEY = 'byob.best';
function all() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } }
function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return true; } catch { return false; } }
/** { points, stars, at } or null */
export function getBest(song, level) { const b = all()[song]?.[level]; return b && Number.isFinite(b.points) && Number.isInteger(b.stars) && b.stars >= 0 && b.stars <= 5 ? b : null; }
/** Records a result. Returns the best from before this one (or null). */
export function addResult(song, level, points, stars) {
  const old = getBest(song, level); if (points > 0 && (!old || points > old.points)) { const o = all(); o[song] = { ...o[song], [level]: { points, stars, at: Date.now() } }; save(o); } return old;
}
export function forget(song) { const o = all(); if (song in o) { delete o[song]; save(o); } }
