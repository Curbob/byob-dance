// challenge.js — a dance you can send to a friend as a small file: the routine, the beat grid, how your arms moved and what
// you scored. No music and no pictures. Files come from other people, so unpack() trusts nothing: every value is checked and
// rebuilt, and anything unexpected is refused.
import { MOVES } from './moves.js';
import { AVATARS } from './avatar.js';
import { MAX_POINTS, starsFor } from './score.js';

export const FORMAT = 'byob-challenge/1', EXT = '.byob', MAX_BYTES = 2e6;
const HZ = 12, SCALE = 80, NONE = -128, ROLES = ['intro', 'verse', 'chorus', 'bridge', 'outro'], LEVELS = ['easy', 'normal', 'hard'];
const DANCERS = Object.keys(AVATARS).filter(k => AVATARS[k].group === 'dancer');
export const cleanName = (s, n = 24) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** samples: [{ t, arms: { l, r } }] -> HZ-a-second track, smoothed, with the player's delay taken out. */
function trackArms(samples, duration, lag) {
  const N = Math.ceil(duration * HZ) + 1, out = new Int8Array(N * 8).fill(NONE), W = 0.16; let j = 0;
  for (let i = 0; i < N; i++) {
    const t = i / HZ + lag; while (j < samples.length && samples[j].t < t - W) j++;
    for (const [s, at] of [['l', 0], ['r', 4]]) { const sum = [0, 0, 0, 0]; let w = 0;
      for (let k = j; k < samples.length && samples[k].t <= t + W; k++) { const a = samples[k].arms[s]; if (!a) continue; const q = Math.exp(-0.5 * ((samples[k].t - t) / 0.065) ** 2); w += q; for (let n = 0; n < 4; n++) sum[n] += q * a[n]; }
      if (w > 0.05) for (let n = 0; n < 4; n++) out[i * 8 + at + n] = Math.max(-127, Math.min(127, Math.round(sum[n] / w * SCALE))); }
  }
  return out;
}
const player = (d, arms) => ({ from: cleanName(d.from) || 'A friend', dancer: d.dancer, mirror: !!d.mirror, points: Math.round(d.points), moves: d.moves.map(m => [m.index, +m.points.toFixed(1)]), arms: b64(new Uint8Array(arms.buffer)) });
/** An answer to a challenge also holds the challenger's dance (versus), moved onto the answering player's copy of the song. d: { from, dancer, level, pace, song: { title, sha, starter, duration }, an, timeline, mirror, print, samples, lag, moves: [{ index, points }], points } */
export function pack(d) {
  const ms = (t) => Math.round(t * 1000);
  return JSON.stringify({ format: FORMAT, level: d.level, pace: d.pace, ...player(d, trackArms(d.samples, d.song.duration, d.lag || 0)),
    song: { title: cleanName(d.song.title, 120), sha: d.song.sha, starter: d.song.starter || null, duration: +d.song.duration.toFixed(3), print: b64(d.print) },
    grid: { bpm: +d.an.bpm.toFixed(3), beats: d.an.beats.map(ms), bars: d.an.bars.map(b => b.beatIdx), sections: d.an.segments.map(s => [ms(s.start), ms(s.end), s.startBar, s.endBar, s.label, s.role, +(+s.energy).toFixed(3)]) },
    dance: d.timeline.map(e => [e.beat, e.beats, e.moveId, e.mirror ? 1 : 0, e.seg, e.gold ? 1 : 0, e.combo ? [e.combo, e.comboName, e.start ? 1 : 0] : 0]),
    versus: d.versus ? player({ ...d.versus, moves: [...d.versus.worth].map(([index, points]) => ({ index, points })) }, trackArms(Array.from({ length: Math.ceil(d.song.duration * HZ) + 1 }, (_, i) => ({ t: i / HZ, arms: armsAt(d.versus, i / HZ - d.versus.offset) })), d.song.duration, 0)) : undefined });
}

export const missingMoves = (timeline) => timeline.some(e => { const m = MOVES.find(x => x.id === e.moveId); return !m || m.mocap; }); // motion capture can't leave this computer
const bad = (why) => { throw new Error(why); };
const DAMAGED = "This file is damaged or isn't a BYOB Dance challenge.";
/** Text of a challenge file -> checked challenge. Throws an Error with a message fit to show. */
export function unpack(text) {
  if (typeof text !== 'string' || text.length > MAX_BYTES) bad("This file is too big to be a BYOB Dance challenge.");
  let j; try { j = JSON.parse(text); } catch { bad(DAMAGED); }
  if (!j || typeof j !== 'object' || typeof j.format !== 'string' || !j.format.startsWith('byob-challenge/')) bad(DAMAGED);
  if (j.format !== FORMAT) bad('This challenge was made with a different version of BYOB Dance. Update the game and try again.');
  const need = (c) => { if (!c) bad(DAMAGED); }, num = (v, lo, hi) => { need(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi); return v; }, int = (v, lo, hi) => { need(Number.isInteger(v)); return num(v, lo, hi); };
  const list = (v, lo, hi) => { need(Array.isArray(v) && v.length >= lo && v.length <= hi); return v; }, word = (v, n) => { need(typeof v === 'string' && v.length <= n); return cleanName(v, n); };
  const bytes = (v, n) => { need(typeof v === 'string' && v.length <= n * 1.4 + 8 && /^[A-Za-z0-9+/]*=*$/.test(v)); try { return unb64(v); } catch { return bad(DAMAGED); } };
  need(j.song && j.grid); const S = j.song, G = j.grid, duration = num(S.duration, 10, 1300);
  const beats = list(G.beats, 16, 6000).map(v => int(v, -60000, 1400000) / 1000); for (let i = 1; i < beats.length; i++) need(beats[i] - beats[i - 1] >= 0.1 && beats[i] - beats[i - 1] < 5);
  const bars = list(G.bars, 4, 3000).map(v => int(v, 0, beats.length - 1)); for (let i = 1; i < bars.length; i++) need(bars[i] > bars[i - 1]);
  const at = (i) => (i < bars.length ? beats[bars[i]] : duration);
  const segments = list(G.sections, 1, 200).map(s => { list(s, 7, 7); need(ROLES.includes(s[5])); return { start: int(s[0], -60000, 1400000) / 1000, end: int(s[1], -60000, 1400000) / 1000, startBar: int(s[2], 0, bars.length), endBar: int(s[3], 0, bars.length), label: word(s[4], 8) || 'A', role: s[5], energy: num(s[6], 0, 1) }; });
  const known = new Map(MOVES.map(m => [m.id, m])); let pos = null;
  const timeline = list(j.dance, 4, 3000).map(e => {
    list(e, 7, 7); const [beat, n, id, mir, seg, gold, combo] = e; int(beat, 0, beats.length + 64); num(n, 0.5, 64); need(pos == null || Math.abs(beat - pos) < 1e-6); pos = beat + n; need(typeof id === 'string' && id.length < 60);
    if (!known.has(id) || known.get(id).mocap) bad("This dance uses moves your copy of the game doesn't have. Update the game and try again.");
    const o = { beat, beats: n, moveId: id, mirror: !!int(mir, 0, 1), seg: int(seg, -5, segments.length - 1) }; if (int(gold, 0, 1)) o.gold = true;
    if (combo !== 0) { list(combo, 3, 3); o.combo = word(combo[0], 120); o.comboName = word(combo[1], 120); if (int(combo[2], 0, 1)) o.start = true; } return o;
  });
  const dancerOf = (p) => { // one player's dance
    need(p && typeof p === 'object'); const points = int(p.points, 0, MAX_POINTS), worth = new Map(); let sum = 0; for (const m of list(p.moves, 0, timeline.length)) { list(m, 2, 2); const i = int(m[0], 0, timeline.length - 1); need(!worth.has(i)); worth.set(i, num(m[1], 0, MAX_POINTS)); sum += m[1]; } need(sum <= MAX_POINTS + 5);
    const arms = bytes(p.arms, 1300 * HZ * 8 + 64); need(arms.length % 8 === 0 && arms.length >= 8);
    return { from: cleanName(word(p.from, 200)) || 'A friend', dancer: DANCERS.includes(p.dancer) ? p.dancer : 'mh_jay', mirror: p.mirror === true, points, stars: starsFor(points), worth, arms: new Int8Array(arms.buffer) };
  };
  const print = bytes(S.print, 1300 * 100 + 100); need(print.length > 500);
  need(LEVELS.includes(j.level));
  return { ...dancerOf(j), versus: j.versus == null ? null : dancerOf(j.versus), print,
    song: { title: word(S.title, 120) || 'a song', sha: typeof S.sha === 'string' && /^[0-9a-f]{64}$/.test(S.sha) ? S.sha : '', starter: typeof S.starter === 'string' ? S.starter.slice(0, 120) : '', duration },
    an: { version: 'challenge', method: 'from the challenge', bpm: num(G.bpm, 30, 320), beats, bars: bars.map((b, i) => ({ beatIdx: b, start: at(i), end: at(i + 1) })), segments, timings: {}, downbeatPhase: bars[0] % 4 },
    routine: { format: 'dance-routine/0.6', phrasing: 'combo', pace: j.pace === 'held' ? 'held' : 'quick', level: j.level, seed: 0, phrases: {}, genres: [], combos: [], source: 'hand', gold: timeline.find(e => e.gold)?.moveId || null, timeline } };
}
/** The challenger's beat grid moved onto your copy of the song, which starts `offset` seconds later. */
export function shifted(an, offset) {
  const m = (o) => ({ ...o, start: o.start + offset, end: o.end + offset }); return { ...an, beats: an.beats.map(t => t + offset), bars: an.bars.map(m), segments: an.segments.map(m) };
}
/** The friend's arms at time t of THEIR copy: { l: [ex, ey, hx, hy] | null, r }. */
export function armsAt(ch, t) {
  const A = ch.arms, N = A.length / 8, x = Math.max(0, Math.min(N - 1.001, t * HZ)), i = Math.floor(x), u = x - i, e = u * u * (3 - 2 * u), get = (at) => { const a = i * 8 + at, b = Math.min(N - 1, i + 1) * 8 + at; if (A[a] === NONE || A[b] === NONE) return null; return [0, 1, 2, 3].map(n => (A[a + n] + (A[b + n] - A[a + n]) * (0.5 * u + 0.5 * e)) / SCALE); };
  return { l: get(0), r: get(4) };
}
export const flipArms = (a) => { const f = (v) => v && v.map((x, i) => (i % 2 ? x : -x)); return { l: f(a.r), r: f(a.l) }; };
