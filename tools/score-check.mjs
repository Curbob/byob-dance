// score-check.mjs — does the scoring tell good dancing from standing still, waving, and the wrong side?
// node tools/score-check.mjs   Works without a camera or the mocap file.
import { solve } from '../js/skeleton.js';
import { buildRoutine, sampleRoutine } from '../js/choreo.js';
import { coachArms, scoreMove, findLag, total, shareOut, pointsOf, starsFor, MAX_POINTS } from '../js/score.js';
const plan = [['V', 'verse', 0.45], ['C', 'chorus', 0.8], ['V', 'verse', 0.45], ['C', 'chorus', 0.8], ['B', 'bridge', 0.4], ['C', 'chorus', 0.85]];
const an = { bpm: 120, beats: Array.from({ length: 200 }, (_, i) => 1 + i * 0.5), bars: Array.from({ length: 50 }, (_, i) => ({ beatIdx: i * 4 })), segments: plan.map(([label, role, energy], i) => ({ startBar: i * 8, endBar: i * 8 + 8, label, role, energy })) };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.4;
const T = (b) => 1 + b * 0.5;
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
for (const level of ['easy', 'normal', 'hard']) {
  const sum = {}; let n = 0;
  for (const sd of [1, 42, 777]) { n++;
    const routine = buildRoutine(an, sd, { source: 'hand', level }), other = buildRoutine(an, sd + 5, { source: 'hand', level }), cache = new Map();
    const pose = (r, t, mirror = false) => { const b = (t - 1) / 0.5; return sampleRoutine(r, an, b, { snap: 0.7, tSec: t, mirror }).pose; };
    const coachAt = (t) => { const k = Math.round(t * 30); let c = cache.get(k); if (!c) cache.set(k, c = coachArms(solve(pose(routine, k / 30)))); return c; };
    const noisy = (a, s) => ({ l: a.l.map(v => v + gauss() * s), r: a.r.map(v => v + gauss() * s) }), arms = (r, t, m) => coachArms(solve(pose(r, t, m)));
    const small = (a) => ({ l: a.l.map((v, i) => 0.6 * v + 0.4 * [0.06, -0.52, 0.1, -0.98][i]), r: a.r.map((v, i) => 0.6 * v + 0.4 * [-0.06, -0.52, -0.1, -0.98][i]) });
    const hang = { l: [0.1, -0.5, 0.15, -0.95], r: [-0.1, -0.5, -0.15, -0.95] };
    const P = { exact: t => coachAt(t), good: t => noisy(arms(routine, t - 0.25), 0.1), 'slow camera': t => noisy(arms(routine, t - 0.75), 0.1), child: t => noisy(small(arms(routine, t - 0.35)), 0.14), still: () => noisy(hang, 0.05), 'hands up': () => noisy({ l: [0.15, 0.5, 0.15, 1], r: [-0.15, 0.5, -0.15, 1] }, 0.05),
      waving: t => { const w = Math.sin(t * 7), v = Math.cos(t * 5.3); return { l: [0.4, 0.2 * w, 0.6 + 0.3 * v, 0.8 * w], r: [-0.4, 0.2 * v, -0.6 - 0.3 * w, 0.8 * v] }; }, 'other dance': t => noisy(arms(other, t - 0.2), 0.08), 'wrong side': t => noisy(arms(routine, t - 0.2, true), 0.08) };
    for (const who in P) { const S = []; for (let t = 1; t < 98; t += 1 / 24) S.push({ t, arms: P[who](t) });
      const lag = findLag(S, coachAt); const moves = routine.timeline.filter(e => e.seg >= 0 && e.beat + e.beats < 190).map(e => ({ res: scoreMove(S, T(e.beat), T(e.beat + e.beats), coachAt, lag) })); const r = total(moves); r.lag = lag;
      const list = routine.timeline.filter(e => e.seg >= 0 && e.beat + e.beats < 190), worth = shareOut(list.map(e => ({ from: T(e.beat), to: T(e.beat + e.beats), gold: e.gold })), coachAt); r.points = pointsOf(moves.map((m, i) => ({ ...m, worth: worth[i] }))); r.stars = starsFor(r.points); r.sum = worth.reduce((a, b) => a + b, 0); (sum[who] ||= []).push(r); }
  }
  const pc = (w) => 100 * sum[w].reduce((a, r) => a + r.score, 0) / n; console.log(level.padEnd(7), Object.keys(sum).map(w => `${w} ${pc(w).toFixed(0)}%`).join(' | '), '| delay found:', sum.good[0].lag?.toFixed(2), sum['slow camera'][0].lag?.toFixed(2));
  const st = (w) => sum[w].map(r => r.stars), lo = (w) => Math.min(...st(w)), hi = (w) => Math.max(...st(w)); console.log('        stars:', Object.keys(sum).map(w => `${w} ${st(w).join('')}`).join(' | '));
  ok(Object.values(sum).flat().every(r => Math.abs(r.sum - MAX_POINTS) < 1), `${level}: every song adds up to ${MAX_POINTS} points`); ok(lo('exact') === 5 && lo('good') === 5 && lo('child') >= 2 && hi('still') === 0 && hi('waving') <= 1 && hi('wrong side') < lo('good'), `${level}: stars make sense`);
  ok(pc('slow camera') > 80, `${level}: a slow camera costs nothing`);
  ok(pc('exact') > 97 && pc('good') > 80, `${level}: following well scores high`); ok(pc('child') > 45, `${level}: small, late, wobbly moves still earn something`);
  ok(pc('still') < 5 && pc('waving') < 20 && pc('hands up') < 25, `${level}: standing still, waving or holding hands up does not`); ok(pc('good') - Math.max(pc('wrong side'), pc('other dance')) > 30, `${level}: the wrong moves score clearly lower`);
}
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
