// routine-arms.mjs — arm reach of the moves that actually end up in routines (per level / source).
import fs from 'node:fs';
import { MOVE_BY_ID, loadMocap, armActivity } from '../js/moves.js';
import { buildRoutine } from '../js/choreo.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
const beats = Array.from({ length: 420 }, (_, i) => 1 + i * 0.5), bars = Array.from({ length: 105 }, (_, i) => ({ beatIdx: i * 4 }));
const plan = [['I', 'intro', 0.2, 4], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['B', 'bridge', 0.4, 8], ['C', 'chorus', 0.85, 8], ['O', 'outro', 0.3, 4]];
let bar = 0; const segments = plan.map(([label, role, energy, n]) => { const s = { startBar: bar, endBar: bar + n, label, role, energy }; bar += n; return s; });
const an = { beats, bars, segments, bpm: 120 };
const seeds = [1, 7, 99, 2024, 4242];
for (const source of ['mix', 'mocap', 'hand']) for (const level of ['easy', 'normal', 'hard']) {
  let reach = 0, n = 0, low = 0, combos = 0;
  for (const seed of seeds) {
    const r = buildRoutine(an, seed, { source, level });
    for (const e of r.timeline) { const m = MOVE_BY_ID[e.moveId]; if (m.pose || m.energy === 0) continue; armActivity(m); reach += m.armReach * e.beats; n += e.beats; if (m.armReach < 0.45) low += e.beats; if (m.combo) combos += e.beats; }
  }
  console.log(`${source.padEnd(5)} ${level.padEnd(6)} beat-weighted arm reach ${(reach / n).toFixed(2)} m | beats with small arms (<0.45) ${Math.round(100 * low / n)}% | beats with layered arms ${Math.round(100 * combos / n)}%`);
}
