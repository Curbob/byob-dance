// slide-diag.mjs — where does planted-foot slide come from? per-clip (raw) vs routine (transitions, groove)
import fs from 'node:fs';
import { MOVES, loadMocap, sampleMove } from '../js/moves.js';
import { solve } from '../js/skeleton.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
const mc = MOVES.filter(m => m.mocap);
function slideOf(poseAt, beats, bpm) {
  const spb = 30, dt = 60 / bpm / spb; let s = 0, n = 0, pj = null, total = 0;
  for (let i = 0; i <= beats * spb; i++) {
    const J = solve(poseAt(i / spb)); total++;
    if (pj) for (const k of ['lAn', 'rAn']) if (J[k][1] < 0.075 && pj[k][1] < 0.075) { s += Math.hypot(J[k][0] - pj[k][0], J[k][2] - pj[k][2]) / dt; n++; }
    pj = J;
  }
  return { slide: 100 * s / Math.max(1, n), plantedFrac: n / total / 2 };
}
const res = mc.map(m => ({ m, ...slideOf(b => sampleMove(m, Math.min(b, m.beats - 0.001)), m.beats, m.srcBpm) }));
res.sort((a, b) => a.slide - b.slide);
const med = res[res.length >> 1].slide;
console.log(`within-clip planted-foot slide at source tempo: median ${med.toFixed(1)} cm/s, p90 ${res[Math.floor(res.length * 0.9)].slide.toFixed(1)}, planted frac median ${res[res.length >> 1].plantedFrac.toFixed(2)}`);
const byG = {}; res.forEach(r => (byG[r.m.genreName] = byG[r.m.genreName] || []).push(r.slide));
for (const [g, a] of Object.entries(byG)) { a.sort((x, y) => x - y); console.log(`  ${g.padEnd(15)} median ${a[a.length >> 1].toFixed(1)} cm/s`); }
// yaw-driven slide: how much do clips rotate while feet planted?
const turn = mc.map(m => { const ys = m.full.map(([, p]) => p.yaw); return Math.max(...ys) - Math.min(...ys); }).sort((a, b) => a - b);
console.log('clip yaw range median', turn[turn.length >> 1].toFixed(1), 'deg; p90', turn[Math.floor(turn.length * 0.9)].toFixed(1));
