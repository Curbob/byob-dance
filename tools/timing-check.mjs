// timing-check.mjs — does each new move land on its beat, and does anything jump between moves?
// node tools/timing-check.mjs   Runs the old and the new motion on the same routines. Works without the mocap file.
import fs from 'node:fs';
import { MOVE_BY_ID, sampleMove, loadMocap } from '../js/moves.js';
import { solve } from '../js/skeleton.js';
import { buildRoutine, sampleRoutine } from '../js/choreo.js';
const file = new URL('../data/mocap-moves.json', import.meta.url), hasMocap = fs.existsSync(file);
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(file)) });
if (hasMocap) await loadMocap();
const beats = Array.from({ length: 384 }, (_, i) => 1 + i * 0.5), bars = Array.from({ length: 96 }, (_, i) => ({ beatIdx: i * 4 }));
const plan = [['A', 0.3], ['B', 0.6], ['C', 0.9], ['B', 0.6], ['C', 0.9], ['D', 0.5], ['C', 0.9], ['A', 0.3]];
const an = { bpm: 120, beats, bars, segments: plan.map(([L, e], i) => ({ startBar: i * 12, endBar: (i + 1) * 12, label: L, role: L === 'C' ? 'chorus' : 'verse', energy: e })) };
const q = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), rel = (J, k) => J[k].map((v, i) => v - J.chest[i]);
const JOINTS = ['lHa', 'rHa', 'lKn', 'rKn', 'lAn', 'rAn', 'head', 'pelvis'];
let fail = 0;
for (const source of hasMocap ? ['hand', 'mix'] : ['hand']) for (const [name, opts] of [['old', { old: true }], ['new', {}], ['snap0', { snap: 0 }], ['snap1', { snap: 1 }]]) {
  const err = [], late = [], pop = [], share = []; let slide = 0, planted = 0, top = 0;
  for (const seed of [777, 1, 42, 99, 2027]) {
    const r = buildRoutine(an, seed, { source }), at = (b) => solve(sampleRoutine(r, an, b, { ...opts, tSec: b * 0.5 }).pose);
    r.timeline.forEach((e, k) => {
      const p = r.timeline[k - 1], m = MOVE_BY_ID[e.moveId]; if (!p || e.seg < 0) return;
      const A = at(e.beat - 1e-4), B = at(e.beat + 1e-4); pop.push(100 * Math.max(...JOINTS.map(j => d(A[j], B[j]))));
      if ((p.moveId === e.moveId && p.mirror === e.mirror) || m.mocap || m.pose) return;
      const T = solve(sampleMove(m, 0, e.mirror)), E = (b) => { const J = at(b); return Math.max(...['lHa', 'rHa'].map(h => d(rel(J, h), rel(T, h)))); };
      err.push(100 * E(e.beat)); let x = -0.5; while (x < 0.95 && E(e.beat + x) > 0.15) x += 0.02; late.push(Math.max(0, x) * 500); // first time within 15 cm
    });
    for (const e of r.timeline) { const m = MOVE_BY_ID[e.moveId]; if (m.mocap || m.pose) continue;
      for (let c = e.beat + 1; c < e.beat + e.beats; c++) { const s = []; for (let i = 0; i < 30; i++) { const A = at(c - 0.5 + i / 30), B = at(c - 0.5 + (i + 1) / 30); s.push(Math.max(...['lHa', 'rHa'].map(h => d(rel(A, h), rel(B, h))))); }
        const tot = s.reduce((x, y) => x + y, 0); if (tot < 0.15) continue; s.sort((x, y) => y - x); let sum = 0, n = 0; while (sum < 0.8 * tot) sum += s[n++]; share.push(100 * n / 30); } }
    let prev = null; for (let t = 2; t < 120; t += 1 / 60) { const J = at((t - 1) / 0.5); if (prev) for (const k of ['lAn', 'rAn', 'lHa', 'rHa']) { const v = d(J[k], prev[k]) * 60; if (k[1] === 'H') top = Math.max(top, v); else if (J[k][1] < 0.075 && prev[k][1] < 0.075) { slide += Math.hypot(J[k][0] - prev[k][0], J[k][2] - prev[k][2]) * 60; planted++; } } prev = J; }
  }
  console.log(`${source.padEnd(5)}${name.padEnd(6)} hand error on the downbeat ${q(err, 0.5).toFixed(0)} cm (p90 ${q(err, 0.9).toFixed(0)}) | lands ${q(late, 0.5).toFixed(0)} ms late (p90 ${q(late, 0.9).toFixed(0)}) | jump between moves max ${Math.max(...pop).toFixed(1)} cm | 80% of hand travel in ${q(share, 0.5).toFixed(0)}% of a beat | foot slide ${(100 * slide / planted).toFixed(0)} cm/s | top hand speed ${top.toFixed(1)} m/s`);
  if (name !== 'old' && (q(err, 0.9) > 12 || q(late, 0.9) > 70 || Math.max(...pop) > 1)) { fail++; console.log('  FAIL: want p90 error <= 12 cm, p90 late <= 70 ms, no jump over 1 cm'); }
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
