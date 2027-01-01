// level-check.mjs — difficulty levels produce different, appropriate routines.
import { MOVES, MOVE_BY_ID, moveArrows, stepsOf } from '../js/moves.js';
import { buildRoutine } from '../js/choreo.js';
const beats = Array.from({ length: 420 }, (_, i) => 1 + i * 0.5), bars = Array.from({ length: 105 }, (_, i) => ({ beatIdx: i * 4 }));
const plan = [['I', 'intro', 0.2, 4], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['B', 'bridge', 0.4, 8], ['C', 'chorus', 0.85, 8], ['O', 'outro', 0.3, 4]];
let bar = 0; const segments = plan.map(([label, role, energy, n]) => { const s = { startBar: bar, endBar: bar + n, label, role, energy }; bar += n; return s; });
const an = { beats, bars, segments, bpm: 120 };
let fail = 0;
for (const source of ['hand']) {
  const stats = {};
  for (const level of ['easy', 'normal', 'hard']) {
    const r = buildRoutine(an, 4242, { source, level });
    const mv = r.timeline.map(e => MOVE_BY_ID[e.moveId]).filter(m => !m.pose && m.energy > 0);
    const avg = mv.reduce((s, m) => s + m.difficulty, 0) / mv.length;
    const twoBeat = r.timeline.filter(e => e.beats === 2).length;
    const changes = r.timeline.filter((e, i) => i && e.moveId !== r.timeline[i - 1].moveId).length;
    const runs = []; let cur = null; for (const e of r.timeline) { if (MOVE_BY_ID[e.moveId].pose) { cur = null; continue; } if (cur && cur.id === e.moveId) cur.beats += e.beats; else { cur = { id: e.moveId, beats: e.beats }; runs.push(cur); } }
    const runBars = runs.reduce((s, x) => s + x.beats, 0) / runs.length / 4;
    const steps = mv.reduce((s, m) => s + stepsOf(m), 0) / mv.length;
    stats[level] = { avg, twoBeat, changes, distinct: new Set(mv.map(m => m.id)).size };
    console.log(`${source.padEnd(5)} ${level.padEnd(6)} avg difficulty ${avg.toFixed(2)} | distinct moves ${stats[level].distinct} | move changes ${changes} | avg run ${runBars.toFixed(1)} bars | steps/move ${steps.toFixed(1)} | 2-beat units ${twoBeat}`);
  }
  if (!(stats.easy.avg < stats.normal.avg && stats.normal.avg < stats.hard.avg)) { console.log('FAIL difficulty not monotonic for', source); fail++; }
  if (stats.easy.twoBeat !== 0) { console.log('FAIL easy has 2-beat units'); fail++; }
}
// arrows: how many cards get at least one arrow
const withArrow = MOVES.filter(m => !m.pose && m.energy > 0).filter(m => moveArrows(m, false, 4).arrows.length > 0).length;
console.log(`cards with direction arrows: ${withArrow}/${MOVES.filter(m => !m.pose && m.energy > 0).length}`);
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
