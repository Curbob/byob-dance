// steps-check.mjs — are the feet really planted? node tools/steps-check.mjs   Works without the mocap file.
import fs from 'node:fs';
import { MOVE_BY_ID, loadMocap } from '../js/moves.js';
import { solve } from '../js/skeleton.js';
import { buildRoutine, sampleRoutine } from '../js/choreo.js';
const file = new URL('../data/mocap-moves.json', import.meta.url), hasMocap = fs.existsSync(file);
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(file)) });
if (hasMocap) await loadMocap();
const beats = Array.from({ length: 256 }, (_, i) => 1 + i * 0.5), bars = Array.from({ length: 64 }, (_, i) => ({ beatIdx: i * 4 }));
const plan = [['A', 'verse', 0.4], ['C', 'chorus', 0.9], ['A', 'verse', 0.4], ['C', 'chorus', 0.9], ['B', 'bridge', 0.5], ['C', 'chorus', 0.9], ['C', 'chorus', 0.9], ['O', 'outro', 0.3]];
const an = { bpm: 120, beats, bars, segments: plan.map(([label, role, energy], i) => ({ startBar: i * 8, endBar: i * 8 + 8, label, role, energy })) };
const q = (a, p) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0; };
let fail = 0;
for (const source of hasMocap ? ['hand', 'mix', 'mocap'] : ['hand']) for (const [name, opts] of [['before', { steps: false }], ['steps', {}]]) {
  let slide = 0, planted = 0, air = 0, jumpAir = 0, N = 0, steps = 0, both = 0, short = 0, ms = 0; const knee = [], pel = [], worst = [], below = [];
  for (const seed of [777, 1, 42]) {
    const r = buildRoutine(an, seed, { source }), t0 = performance.now(); sampleRoutine(r, an, 1, opts); ms = Math.max(ms, performance.now() - t0);
    let prev = null, pp = null, lp = null, up = { l: false, r: false };
    for (let b = 0.5; b < 250; b += 1 / 30) {
      const s = sampleRoutine(r, an, b, { ...opts, tSec: b * 0.5 }), J = solve(s.pose), jump = s.pose.jump > 0.01; N++;
      const low = {}; for (const f of ['l', 'r']) low[f] = Math.min(J[f + 'Toe'][1] - 0.035, J[f + 'An'][1] - 0.065); // ball of the foot / heel height
      below.push(-100 * Math.min(low.l, low.r));
      if (low.l > 0.02 && low.r > 0.02) { if (jump) jumpAir++; else air++; }
      if (prev) for (const f of ['l', 'r']) {
        const pt = J[f + 'Toe'], qt = prev[f + 'Toe'], v = Math.hypot(pt[0] - qt[0], pt[2] - qt[2]) * 60;
        if (low[f] < 0.012 && lp[f] < 0.012 && !jump) { // on the floor in both frames
          slide += v; planted++; worst.push(v); }
        if (low[f] > 0.03 && !up[f]) { steps++; up[f] = true; } else if (low[f] < 0.012) up[f] = false;
        knee.push(Math.hypot(...J[f + 'Kn'].map((x, i) => x - prev[f + 'Kn'][i])) * 60);
      }
      if (pp) pel.push(Math.hypot(...J.pelvis.map((x, i) => x - 2 * prev.pelvis[i] + pp.pelvis[i])) * 3600);
      pp = prev; prev = J; lp = low;
    }
  }
  const mean = 100 * slide / planted, a = 100 * air / N;
  console.log(`${source.padEnd(6)}${name.padEnd(7)} planted-foot slide ${mean.toFixed(1)} cm/s (p90 ${(100 * q(worst, 0.9)).toFixed(0)}) | real steps ${(steps / (3 * 62)).toFixed(1)} per bar | both feet off the floor without a jump ${a.toFixed(1)}% | foot under the floor max ${Math.max(...below).toFixed(1)} cm | knee speed p99 ${q(knee, 0.99).toFixed(1)} max ${Math.max(...knee).toFixed(1)} m/s | hip accel p99 ${q(pel, 0.99).toFixed(0)} | setup ${ms.toFixed(0)} ms`);
  if (name === 'steps' && (mean > 6 || a > 3 || Math.max(...below) > 1.5)) { fail++; console.log('  FAIL: want slide <= 6 cm/s, floating <= 3%, nothing under the floor'); }
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
