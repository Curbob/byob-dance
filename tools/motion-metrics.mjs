// motion-metrics.mjs — quantify "robotic": how often the whole body is dead-still, and boundary pops.
// node tools/motion-metrics.mjs  (uses the cached synthetic analysis from the harness via a quick in-node analysis stub)
import fs from 'node:fs';
import { MOVES, MOVE_BY_ID, sampleMove, loadMocap } from '../js/moves.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
import { solve } from '../js/skeleton.js';
import { buildRoutine, sampleRoutine } from '../js/choreo.js';

// fake analysis: 120 BPM, 96 bars, sections of 8 bars alternating energy
const beats = Array.from({ length: 384 }, (_, i) => 1 + i * 0.5);
const bars = Array.from({ length: 96 }, (_, i) => ({ beatIdx: i * 4, start: beats[i * 4], end: beats[i * 4] + 2 }));
const segs = []; const plan = [['A', 0.3], ['B', 0.6], ['C', 0.9], ['B', 0.6], ['C', 0.9], ['D', 0.5], ['C', 0.9], ['A', 0.3]];
plan.forEach(([L, e], i) => segs.push({ startBar: i * 12, endBar: (i + 1) * 12, label: L, role: L === 'C' ? 'chorus' : 'verse', energy: e }));
const an = { beats, bars, segments: segs };
const routine = buildRoutine(an, 777, { source: 'hand' });
const routineMc = buildRoutine({ ...an, bpm: 120 }, 777, { source: 'mocap' });

const EXT = ['lHa', 'rHa', 'lAn', 'rAn', 'head'];
function run(label, poseAt) {
  const fps = 60, dt = 1 / fps, T0 = 2, T1 = 180; let prev = null, prevV = null, still = 0, n = 0, jerkSpikes = 0; const speeds = [];
  for (let t = T0; t < T1; t += dt) {
    const J = solve(poseAt(t));
    if (prev) {
      let sp = 0; for (const k of EXT) sp += Math.hypot(J[k][0] - prev[k][0], J[k][1] - prev[k][1], J[k][2] - prev[k][2]) / dt;
      speeds.push(sp); n++;
      if (prevV != null && Math.abs(sp - prevV) / dt > 60) jerkSpikes++;
      prevV = sp;
    }
    prev = J;
  }
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
  for (const s of speeds) if (s < 0.08 * mean) still++;
  // foot slide: horizontal speed of a foot while it's planted (ankle within 4 cm of its floor height)
  let slide = 0, planted = 0, pj = null;
  for (let t = T0; t < T1; t += dt) { const J = solve(poseAt(t)); if (pj) for (const k of ['lAn', 'rAn']) if (J[k][1] < 0.075 && pj[k][1] < 0.075) { slide += Math.hypot(J[k][0] - pj[k][0], J[k][2] - pj[k][2]) / dt; planted++; } pj = J; }
  console.log(`${label.padEnd(34)} speed ${mean.toFixed(2)} m/s | dead-still ${(100 * still / n).toFixed(1)}% | accel spikes ${(100 * jerkSpikes / n).toFixed(2)}% | planted-foot slide ${(100 * slide / Math.max(1, planted)).toFixed(1)} cm/s`);
}
const bAt = t => (t - 1) / 0.5;
// "old" = pose-to-pose cosine (feel robot), no overlap, no groove extras
const savedFeel = MOVES.map(m => m.feel);
MOVES.forEach(m => m.feel = 'robot');
run('old: pose-to-pose, no overlap', t => sampleRoutine(routine, an, bAt(t), { overlap: 0, groove: 0.0001, tSec: t }).pose);
MOVES.forEach((m, i) => m.feel = savedFeel[i]);
run('new: splines only', t => sampleRoutine(routine, an, bAt(t), { overlap: 0, groove: 0.0001, tSec: t }).pose);
run('new: splines + overlap + groove', t => sampleRoutine(routine, an, bAt(t), { tSec: t }).pose);

run('mocap: AIST++ clips', t => sampleRoutine(routineMc, { ...an, bpm: 120 }, bAt(t), { tSec: t }).pose);

// variety
const ids = routine.timeline.map(e => e.moveId);
let changes = 0; for (let i = 1; i < ids.length; i++) if (ids[i] !== ids[i - 1]) changes++;
console.log(`\nhand routine: ${routine.timeline.length} entries, ${new Set(ids).size} distinct moves, change every ${(384 / changes).toFixed(1)} beats`);
const idm = routineMc.timeline.map(e => e.moveId); console.log(`mocap routine: ${new Set(idm).size} distinct moves, genres ${routineMc.genres}`);
for (const [L, p] of Object.entries(routine.phrases)) console.log(`  ${L}: ${p.filter(x => !x.mirror).map(x => x.moveId).join(' → ')}`);

// --- diagnosis variants for mocap slide
run('mocap no groove/overlap', t => sampleRoutine(routineMc, { ...an, bpm: 120 }, bAt(t), { tSec: t, groove: 0.00001, overlap: 0 }).pose);
{ // single clip looped at its own tempo through the routine machinery: one entry per 4 beats, same move, no mirror
  const one = MOVES.filter(m => m.mocap && m.genre === 'PO' && m.beats === 4)[0];
  const tl = []; for (let b = 0; b < 380; b += 4) tl.push({ beat: b, beats: 4, moveId: one.id, mirror: false, seg: 0, carry: [0, 0] });
  const r1 = { timeline: tl, phrases: {} };
  run(`single clip ${one.name} raw`, t => sampleMove(one, ((bAt(t) % 4) + 4) % 4));
  run(`single clip ${one.name} via routine`, t => sampleRoutine(r1, { ...an, bpm: one.srcBpm }, bAt(t), { tSec: t, groove: 0.00001, overlap: 0 }).pose);
}
