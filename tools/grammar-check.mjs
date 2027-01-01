// grammar-check.mjs — verify the routine grammar rules on a synthetic song structure.
import fs from 'node:fs';
import { MOVE_BY_ID, loadMocap } from '../js/moves.js';
import { buildRoutine, sampleRoutine, domOf } from '../js/choreo.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
const beats = Array.from({ length: 420 }, (_, i) => 1 + i * 0.5);
const bars = Array.from({ length: 105 }, (_, i) => ({ beatIdx: i * 4 }));
const plan = [['I', 'intro', 0.2, 4], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8], ['V', 'verse', 0.45, 8], ['C', 'chorus', 0.8, 8],
  ['B', 'bridge', 0.4, 8], ['C', 'chorus', 0.85, 8], ['C', 'chorus', 0.9, 8], ['O', 'outro', 0.3, 4]];
let bar = 0; const segments = plan.map(([label, role, energy, n]) => { const s = { startBar: bar, endBar: bar + n, label, role, energy }; bar += n; return s; });
const an = { beats, bars, segments, bpm: 120 };
let fail = 0; const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };
for (const source of ['hand', 'mix', 'mocap']) {
  console.log(`\n== source ${source}`);
  const r = buildRoutine(an, 4242, { source });
  const tl = r.timeline;
  const bySeg = (si) => tl.filter(e => e.seg === si);
  const sig = (si) => bySeg(si).map(e => e.moveId + (e.mirror ? "'" : '')).join(' ');
  const ch = segments.map((s, i) => s.role === 'chorus' ? i : -1).filter(i => i >= 0);
  // choruses identical except the exit bar
  const body = (si) => bySeg(si).slice(0, -1).map(e => e.moveId + e.mirror).join();
  ok(ch.every(i => body(i) === body(ch[0])), 'choruses identical except exit bar');
  const c0 = bySeg(ch[0]);
  const st = c0.filter(e => e.start); ok(r.pace === 'held' ? st.length === 2 && st[0].combo === st[1].combo : st.length === 4 && st[0].combo === st[1].combo && st[0].combo === st[3].combo && st[0].combo !== st[2].combo, `chorus opens and closes on its hook combo (${st[0].comboName})`);
  ok(tl.filter(e => e.start).every(e => { const at = segments[e.seg].startBar * 4; return (e.beat - at) % 4 === 0; }), 'combos start on a downbeat');
  const gold = tl.filter(e => e.gold);
  ok(gold.length >= 2 && gold.length <= 4 && new Set(gold.map(g => g.moveId)).size === 1, `${gold.length} star moves, all '${MOVE_BY_ID[r.gold].name}', on chorus exits`);
  ok(gold.every(g => segments[g.seg].role === 'chorus' && bySeg(g.seg).slice(-1)[0] === g), 'gold sits on the last bar of a chorus');
  const bridgeE = bySeg(5).filter(e => !MOVE_BY_ID[e.moveId].pose);
  ok(bridgeE.filter(e => domOf(MOVE_BY_ID[e.moveId]) !== 'arms').length >= bridgeE.length * 0.6, 'bridge draws mostly non-arm moves (turn/jump/travel/footwork/groove)');
  // jump/turn cap outside bridge: per 8-bar window, count distinct big moves
  let capOK = true;
  segments.forEach((s, si) => { if (s.role === 'bridge') return; const big = new Set(bySeg(si).filter(e => ['jump', 'turn'].includes(domOf(MOVE_BY_ID[e.moveId]))).map(e => e.moveId)); if (big.size > 1) capOK = false; });
  ok(capOK, 'max 1 distinct jump/turn move per non-bridge section');
  const pairs = []; for (let i = 1; i < tl.length; i++) if (tl[i].moveId === tl[i - 1].moveId && tl[i].beats === 4) pairs.push(tl[i].mirror !== tl[i - 1].mirror);
  if (r.phrasing === 'single') ok(pairs.filter(Boolean).length <= pairs.length * 0.6, `mirrored pairs ${pairs.filter(Boolean).length}/${pairs.length} (≤ ~half)`);
  ok(tl[0].moveId === 'ready' || segments[0].role !== 'intro', 'intro starts on a held ready pose');
  // returning verse differs by exactly one move
  const vs = segments.map((s, i) => s.role === 'verse' ? i : -1).filter(i => i >= 0);
  const vset = (si) => new Set(bySeg(si).map(e => e.moveId));
  const diff = [...vset(vs[1])].filter(x => !vset(vs[0]).has(x)).length;
  ok(diff === 0, `returning verse repeats exactly on Normal (diff ${diff})`);
  console.log('  chorus 1:', sig(ch[0]).split(' ').map(x => (MOVE_BY_ID[x.replace("'", '')]?.name || x) + (x.endsWith("'") ? "'" : '')).join(' | '));
  // runtime sanity: sample every frame, no NaN
  let nan = 0; for (let b = -2; b < 425; b += 0.07) { const p = sampleRoutine(r, an, b, { tSec: b / 2 }).pose; const nums = Object.values(p).flatMap(v => typeof v === 'object' ? Object.values(v).flatMap(f => Object.values(f)) : v); if (!p.feet || nums.some(v => !Number.isFinite(v))) nan++; }
  ok(nan === 0, 'no NaN poses across the song');
}
console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
process.exit(fail ? 1 : 0);
