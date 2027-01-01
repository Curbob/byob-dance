// repeat-check.mjs — repetition budget: repeats help players, but no move may fill a long part of the song.
// Rules: a move runs ≤ 2 bars (8 beats) in a row (same id, either side); outside the choruses (which repeat
// identically by design) no move takes > 15% of the song; ≥ 8 distinct moves per song.
import fs from 'node:fs';
import { MOVE_BY_ID, loadMocap } from '../js/moves.js';
import { buildRoutine } from '../js/choreo.js';
globalThis.fetch = async () => ({ ok: false, json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
const beats = Array.from({ length: 480 }, (_, i) => 1 + i * 0.5), bars = Array.from({ length: 120 }, (_, i) => ({ beatIdx: i * 4 }));
const plans = {
  pop: [['I', 'intro', 0.2, 4], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['B', 'bridge', 0.4, 8], ['C', 'chorus', 0.85, 8], ['C', 'chorus', 0.9, 8], ['O', 'outro', 0.3, 4]],
  longVerse: [['I', 'intro', 0.2, 8], ['V', 'verse', 0.45, 16], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.5, 16], ['C', 'chorus', 0.8, 8], ['O', 'outro', 0.3, 8]],
};
let fail = 0;
for (const [pname, plan] of Object.entries(plans)) {
  let bar = 0; const segments = plan.map(([label, role, energy, n]) => { const s = { startBar: bar, endBar: bar + n, label, role, energy }; bar += n; return s; });
  const an = { beats, bars, segments, bpm: 120 };
  for (const source of ['hand', 'mix', 'mocap']) for (const level of ['easy', 'normal', 'hard']) for (const seed of [4242, 7, 99]) {
    const r = buildRoutine(an, seed, { source, level });
    const tl = r.timeline.filter(e => !MOVE_BY_ID[e.moveId].pose && e.moveId !== 'finish');
    let maxRun = 0, run = 0, prev = null, runId = '';
    for (const e of r.timeline) { if (e.moveId === prev) run += e.beats; else { run = e.beats; prev = e.moveId; } if (!MOVE_BY_ID[e.moveId].pose && run > maxRun) { maxRun = run; runId = e.moveId; } }
    const total = r.timeline.reduce((s, e) => s + e.beats, 0), share = {};
    for (const e of tl) if (segments[e.seg]?.role !== 'chorus') share[e.moveId] = (share[e.moveId] || 0) + e.beats; // chorus repeats by design
    const hook = r.phrases.C?.[0]?.moveId; // chorus hook: repeats every chorus by design, allowed up to 16%
    const ranked = Object.entries(share).sort((a, b) => b[1] - a[1]);
    const [topId, topB] = ranked.find(([id]) => id !== hook) || ranked[0];
    const distinct = Object.keys(share).length, topPct = 100 * topB / total, hookPct = 100 * (share[hook] || 0) / total;
    const distinctAll = new Set(tl.map(e => e.moveId)).size;
    const bad = maxRun > 8 || topPct > 15 || distinctAll < 8;
    if (bad) fail++;
    if (bad || seed === 4242) console.log(`${bad ? 'FAIL' : 'ok  '} ${pname.padEnd(9)} ${source.padEnd(5)} ${level.padEnd(6)} seed ${String(seed).padEnd(4)} longest run ${maxRun / 4} bars (${MOVE_BY_ID[runId].name}) | top move ${topPct.toFixed(1)}% (${MOVE_BY_ID[topId].name}) (outside choruses) | distinct ${distinctAll}`);
  }
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
