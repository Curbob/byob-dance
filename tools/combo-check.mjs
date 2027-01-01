// combo-check.mjs — are the 8-count combos sound, and do routines built from them flow better than single moves?
// node tools/combo-check.mjs   Works without the mocap file.
import fs from 'node:fs';
import { MOVE_BY_ID, loadMocap, tooBusy, LEVELS } from '../js/moves.js';
import { COMBOS, setSides, flowCost, contrast } from '../js/combos.js';
import { buildRoutine } from '../js/choreo.js';
const file = new URL('../data/mocap-moves.json', import.meta.url), hasMocap = fs.existsSync(file);
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(file)) });
if (hasMocap) await loadMocap();
let fail = 0; const ok = (c, msg) => { if (!c) fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const bad = COMBOS.filter(c => { let at = 0, split = false; for (const [id, n] of c.parts) { if (!MOVE_BY_ID[id]) return true; at += n; if (at === 4) split = true; } return at !== 8 || !split; });
ok(!bad.length, `${COMBOS.length} combos are 8 counts long and split at 4 ${bad.map(c => c.id)}`);
const rough = COMBOS.map(setSides).filter(c => Math.max(...c.joins) > 0.45 || c.loop > 0.5);
ok(!rough.length, `no rough handover inside a combo ${rough.map(c => c.id)}`);
const dull = COMBOS.filter(c => c.parts.slice(1).some(([id], i) => contrast(MOVE_BY_ID[c.parts[i][0]], MOVE_BY_ID[id]) < 0.25));
ok(!dull.length, `neighbouring moves look different ${dull.map(c => c.id)}`);
const plan = [['I', 'intro', 0.2, 4], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['B', 'bridge', 0.4, 8], ['C', 'chorus', 0.85, 8], ['O', 'outro', 0.3, 4]];
let bar = 0; const segments = plan.map(([label, role, energy, n]) => { const s = { startBar: bar, endBar: bar + n, label, role, energy }; bar += n; return s; });
const an = { bpm: 120, segments, beats: Array.from({ length: bar * 4 + 4 }, (_, i) => 1 + i * 0.5), bars: Array.from({ length: bar + 1 }, (_, i) => ({ beatIdx: i * 4 })) };
const q = (a, p) => { a = [...a].sort((x, y) => x - y); return a[Math.floor((a.length - 1) * p)] ?? 0; };
for (const source of hasMocap ? ['hand', 'mix'] : ['hand']) for (const level of ['easy', 'normal', 'hard']) {
  const cost = {}; let busy = 0, combos = [], moves = [], over = 0, leak = 0;
  for (const phrasing of ['single', 'combo']) { const C = cost[phrasing] = [];
    for (let seed = 0; seed < 20; seed++) {
      const r = buildRoutine(an, seed, { source, level, phrasing });
      r.timeline.forEach((e, i) => { const p = r.timeline[i - 1], a = p && MOVE_BY_ID[p.moveId], b = MOVE_BY_ID[e.moveId]; if (!p || p.seg < 0 || a.pose || b.pose || b.id === 'finish' || (a === b && p.mirror === e.mirror)) return; C.push(flowCost(a, p.mirror, p.beats, b, e.mirror)); });
      if (phrasing === 'combo') { const play = r.timeline.filter(e => e.combo && !MOVE_BY_ID[e.moveId].pose && !e.gold);
        const hook = r.timeline.find(e => e.start && an.segments[e.seg].role === 'chorus').combo; leak += r.timeline.filter(e => e.combo === hook && an.segments[e.seg].role !== 'chorus').length;
        busy += play.filter(e => tooBusy(MOVE_BY_ID[e.moveId], level)).length; combos.push(new Set(play.map(e => e.combo)).size); moves.push(new Set(play.map(e => e.moveId)).size);
        over += r.timeline.filter((e, i) => i && r.timeline[i - 1].beat + r.timeline[i - 1].beats !== e.beat).length; }
    } }
  const s = cost.single, c = cost.combo;
  ok(q(c, 0.5) <= q(s, 0.5) && q(c, 0.9) < q(s, 0.9) && !busy && !over && !leak, `${source} ${level.padEnd(6)} handover cost single ${q(s, 0.5).toFixed(2)} (p90 ${q(s, 0.9).toFixed(2)}) -> combos ${q(c, 0.5).toFixed(2)} (p90 ${q(c, 0.9).toFixed(2)}) | ${q(combos, 0.5)} combos, ${q(moves, 0.5)} moves a song | too-busy moves ${busy} | gaps ${over} | hook outside chorus ${leak}`);
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
