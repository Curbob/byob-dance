// choreo.js — turn an analysis (beats + sections) into a deterministic dance routine, and sample it with
// "animator" polish: overlapping action between body parts, hip figure-8, weight shift, breathing, beat bounce.
import { MOVES, MOVE_BY_ID, sampleMove, LEVELS, stepsOf, armActivity, makeCombo, tooBusy, lastKey } from './moves.js';
import { lerpPose, mirrorPose, solve } from './skeleton.js';
import { isDropped, isKept } from './curation.js';
import { HAND_KEYS } from './hands.js';
import { planSteps, feetAt } from './steps.js';
import { COMBOS, setSides, pairUp, flowCost, ends } from './combos.js';

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const VOCAB_SIZE = { easy: 12, normal: 14, hard: 16 }; // moves per song
export const GENRES = { BR: 'Break', PO: 'Pop', LO: 'Lock', MH: 'Middle Hip-hop', LH: 'LA Hip-hop', HO: 'House', WA: 'Waack', KR: 'Krump', JS: 'Street Jazz', JB: 'Ballet Jazz' };

/** Candidate moves for a song. source: 'mix' | 'mocap' | 'hand'; style: 'auto' | genre code. */
function movePool(opts, rand) {
  const { source = 'mix', style = 'auto', bpm = 120 } = opts;
  const usable = (m) => !isDropped(m) && (isKept(m) || !tooBusy(m, opts.level || 'normal'));
  const hand = MOVES.filter(m => m.energy > 0 && !m.mocap && !m.pose && usable(m));
  let mocap = MOVES.filter(m => m.mocap && usable(m));
  // tempo match: clips are time-warped onto the song's beats; keep warps within ~±35%
  const fold = (r) => { while (r > 1.5) r /= 2; while (r < 0.75) r *= 2; return r; };
  const warp = (m) => Math.abs(Math.log2(fold(bpm / m.srcBpm)));
  mocap = mocap.filter(m => warp(m) < 0.45);
  let genres = [];
  if (style !== 'auto') genres = [style];
  else genres = [...new Set(mocap.map(m => m.genre))]; // mix every style; the vocabulary picker ranks by arm work
  mocap = mocap.filter(m => genres.includes(m.genre));
  let pool = source === 'hand' || !mocap.length ? hand : source === 'mocap' ? mocap : [...mocap, ...hand];
  // difficulty level: cap (and for Hard, floor) move difficulty; fall back gracefully if the pool gets thin
  const L = LEVELS[opts.level || 'normal'] || LEVELS.normal;
  const lv = pool.filter(m => m.difficulty <= L.max && m.difficulty >= (L.min || 0));
  const want = (VOCAB_SIZE[opts.level || 'normal'] || 14) + 6; // enough to choose from, or jumps and turns run out
  if (lv.length >= want) pool = lv;
  else { // thin pool: add the moves closest to this level's range
    const mid = (L.max + (L.min || L.prefMin || 1)) / 2;
    const rest = pool.filter(m => !lv.includes(m)).sort((a, b) => Math.abs(a.difficulty - mid) - Math.abs(b.difficulty - mid));
    pool = [...lv, ...rest.slice(0, want - lv.length)];
  }
  // simplicity: cap the number of distinct key poses per move (moves are 2–3 steps, repeated)
  const simple = pool.filter(m => stepsOf(m) <= L.steps);
  pool = simple.length >= 8 ? simple : [...pool].sort((a, b) => stepsOf(a) - stepsOf(b)).slice(0, 8);
  return { pool, genres };
}

/** The song's move vocabulary: a few moves spread across energy levels, reused all song long. */
function pickVocab(POOL, n, rand, prefMin = 0, L = LEVELS.normal) {
  if (POOL.length <= n) return POOL;
  // keep each level distinct from the one below: prefer moves above the easier level's range when there are enough
  const pref = POOL.filter(m => m.difficulty >= prefMin);
  let SRC = pref.length >= n + 2 ? pref : POOL;
  // dance-game moves are arm-led: prefer clips whose hands actually go somewhere
  const army = SRC.filter(m => (armActivity(m), m.armReach) >= ARM_OK);
  if (army.length >= n + 2) SRC = army;
  const usage = {}, out = []; let big = 0;
  for (let i = 0; i < n; i++) {
    const e = n === 1 ? 0.5 : i / (n - 1);
    const pool = big >= 2 ? SRC.filter(m => !BIG.has(domOf(m))) : SRC;
    const m = pickMove(e, rand, usage, out.map(x => x.id), pool);
    out.push(m); if (BIG.has(domOf(m))) big++;
  }
  // bridges need body moves: make sure ≥2 of the vocabulary aren't arm-only
  const body = () => out.filter(m => domOf(m) !== 'arms').length;
  const extra = POOL.filter(m => domOf(m) !== 'arms' && !out.includes(m) && (big < 2 || !BIG.has(domOf(m))));
  for (let k = out.length - 1; k >= 0 && body() < 2 && extra.length; k--) if (domOf(out[k]) === 'arms' && k > 0) out[k] = extra.splice(Math.floor(rand() * extra.length), 1)[0];
  return out;
}

/**
 * "Combine a couple": any vocabulary move whose arms stay small (feet-led footwork/groove/pop clips) gets the
 * arm pattern of a big-arm move layered on top. Donors: arm-led, not jumps/turns, within the level's
 * difficulty/steps caps, each donor used once per song so combos stay distinct.
 */
export const ARM_OK = 0.5;
function armUp(vocab, rand, L, donorsFrom) {
  const used = new Set(vocab.map(m => m.id));
  const donors = donorsFrom.filter(d => !d.pose && !d.combo && d.energy > 0 && (armActivity(d), d.armReach) >= 0.6 && !BIG.has(domOf(d))
    && d.difficulty <= L.max && stepsOf(d) <= L.steps + 1 && !used.has(d.id));
  return vocab.map(m => {
    if (m.pose || (armActivity(m), m.armReach) >= ARM_OK || BIG.has(domOf(m)) || !donors.length) return m;
    // a donor long enough to cover the base without holding its last frame, energy close to the base
    const ok = donors.filter(d => !d.mocap || d.beats >= m.beats);
    if (!ok.length) return m;
    ok.sort((a, b) => Math.abs(a.energy - m.energy) - Math.abs(b.energy - m.energy));
    const d = ok[Math.floor(rand() * Math.min(3, ok.length))];
    donors.splice(donors.indexOf(d), 1);
    return makeCombo(m, d);
  });
}

// pose distance used for transition-aware picking (legs matter most: they cause foot sliding in crossfades)
const TW = { lLAbd: 2, lLFlx: 2, lKnee: 2, rLAbd: 2, rLFlx: 2, rKnee: 2, lLTw: 1, rLTw: 1, spF: 1, spS: 1, spT: 1, lAbd: 0.5, rAbd: 0.5, lFlx: 0.5, rFlx: 0.5, lElb: 0.3, rElb: 0.3 };
function poseDist(a, b) { let s = 0; for (const k in TW) s += TW[k] * (a[k] - b[k]) ** 2; return Math.sqrt(s); }
const endPose = (m, mirror) => sampleMove(m, Math.max(0, m.beats - 1e-3), mirror);
const startPose = (m, mirror) => sampleMove(m, 0, mirror);

function pickMove(energy, rand, usage, exclude, POOL, prevEnd = null) {
  const target = 1 + 2 * energy;
  let pool = POOL.filter(m => Math.abs(m.energy - target) <= 0.75 && !exclude.includes(m.id));
  if (pool.length < 4) pool = POOL.filter(m => Math.abs(m.energy - target) <= 1.25 && !exclude.includes(m.id));
  if (!pool.length) pool = POOL.filter(m => !exclude.includes(m.id));
  if (!pool.length) pool = POOL;
  const minUse = Math.min(...pool.map(m => usage[m.id] || 0));
  let fresh = pool.filter(m => (usage[m.id] || 0) === minUse);
  let m;
  if (prevEnd && fresh.length > 1) { // motion-graph style: of 6 random fresh candidates, take the smoothest transition
    const cand = []; for (let i = 0; i < Math.min(6, fresh.length); i++) cand.push(fresh.splice(Math.floor(rand() * fresh.length), 1)[0]);
    cand.sort((a, b) => poseDist(prevEnd, startPose(a, false)) - poseDist(prevEnd, startPose(b, false)));
    m = cand[0];
  } else m = fresh[Math.floor(rand() * fresh.length)];
  usage[m.id] = (usage[m.id] || 0) + 1;
  return m;
}
// ---------------------------------------------------------------------------------------------
// Routine grammar (1-bar units, repeated choruses):
//  * unit = 1 bar (4 beats); chorus hooks use 2-beat moves; plain back-to-back repeats are normal,
//    mirror at most ~half the pairs; a phrase may end on a held pose
//  * chorus = signature block, identical every time, hook (signature move) on the first downbeat and the
//    hook repeated twice; only the exit bar changes between occurrences
//  * bridges get their own pool (turns/jumps/travel/footwork); elsewhere max 1 jump/turn per 8 bars
//  * ~3 Star Moves per song on chorus exits (first, middle, final chorus), always the same pose-like move
// ---------------------------------------------------------------------------------------------
const HAND_DOM = { spin: 'turn', jacks: 'jump', jumpClap: 'jump', grapevine: 'travel', runningMan: 'footwork', heelTap: 'footwork',
  charleston: 'footwork', sideKick: 'footwork', kneeLift: 'footwork', twist: 'groove', hipRoll: 'groove', bodyWave: 'groove', shimmy: 'groove' };
export const domOf = (m) => m.tags?.dom || HAND_DOM[m.id] || 'arms';
const BIG = new Set(['jump', 'turn']);

// slot = [letter, mirror, beats]; 'H' = held pose.
// Repetition budget (user feedback: repeats help, but not one move for a long part of the song):
// a move runs at most 2 bars in a row, then something else; each section uses ~4 moves; the chorus is the
// only thing that repeats across the song (identically, so players learn it).
const VERSE_T = [
  [['A', 0, 4], ['A', 0, 4], ['B', 0, 4], ['B', 1, 4], ['C', 0, 4], ['C', 0, 4], ['D', 0, 4], ['H', 0, 4]],
  [['A', 0, 4], ['A', 1, 4], ['B', 0, 4], ['B', 0, 4], ['C', 0, 4], ['C', 1, 4], ['D', 0, 4], ['D', 0, 4]],
  [['A', 0, 4], ['A', 0, 4], ['B', 0, 4], ['B', 0, 4], ['D', 0, 4], ['D', 1, 4], ['C', 0, 4], ['C', 0, 4]],
];
const CHORUS_T = [['S', 0, 2], ['S', 0, 2], ['S', 1, 2], ['S', 1, 2], ['X', 0, 4], ['X', 0, 4],
  ['Y', 0, 2], ['Y', 0, 2], ['Y', 1, 2], ['Y', 1, 2], ['Z', 0, 4], ['EXIT', 0, 4]];
// Easy: no 2-beat switches — the hook is one bar each side
const CHORUS_EASY = [['S', 0, 4], ['S', 1, 4], ['X', 0, 4], ['X', 0, 4], ['Y', 0, 4], ['Y', 1, 4], ['Z', 0, 4], ['EXIT', 0, 4]];
const BRIDGE_T = [['A', 0, 4], ['A', 1, 4], ['B', 0, 4], ['B', 0, 4], ['C', 0, 4], ['C', 1, 4], ['D', 0, 4], ['H', 0, 4]];
// Easy/Normal: simple moves, each done for 2 bars (same side, or one side then the other), 4 moves per 8 bars
const VERSE_SIMPLE = [
  [['A', 0, 4], ['A', 0, 4], ['B', 0, 4], ['B', 1, 4], ['C', 0, 4], ['C', 0, 4], ['D', 0, 4], ['D', 1, 4]],
  [['A', 0, 4], ['A', 1, 4], ['B', 0, 4], ['B', 0, 4], ['C', 0, 4], ['C', 1, 4], ['D', 0, 4], ['D', 0, 4]],
  [['A', 0, 4], ['A', 0, 4], ['B', 0, 4], ['B', 1, 4], ['C', 0, 4], ['C', 1, 4], ['D', 0, 4], ['D', 0, 4]],
];
const CHORUS_SIMPLE = [['S', 0, 2], ['S', 0, 2], ['S', 1, 2], ['S', 1, 2], ['X', 0, 4], ['X', 0, 4],
  ['Y', 0, 4], ['Y', 1, 4], ['Z', 0, 4], ['EXIT', 0, 4]];
const BRIDGE_SIMPLE = [['A', 0, 4], ['A', 0, 4], ['B', 0, 4], ['B', 1, 4], ['C', 0, 4], ['C', 0, 4], ['D', 0, 4], ['H', 0, 4]];
const HOLDS = ['poseHip', 'posePoint'];

function fillTemplate(T, energy, rand, usage, POOL, opts = {}) {
  const map = {}, out = []; let big = 0;
  for (const [L, mir, beats] of T) {
    if (L === 'H') { out.push({ moveId: HOLDS[Math.floor(rand() * HOLDS.length)], mirror: !!mir, beats }); continue; }
    if (!map[L]) {
      const last = out[out.length - 1], prevEnd = last ? endPose(MOVE_BY_ID[last.moveId], last.mirror) : null;
      let pool = POOL;
      if (opts.bridge) { // bridges are the body-move section: may reach past the song vocabulary for non-arm moves
        const bp = [...new Set([...POOL, ...(opts.bridgePool || [])])].filter(m => domOf(m) !== 'arms' && !Object.values(map).includes(m.id)); if (bp.length >= 1) pool = bp; }
      else if (big >= 1) pool = POOL.filter(m => !BIG.has(domOf(m)));
      if (opts.signature && L === 'S') { const sp = pool.filter(m => domOf(m) === 'arms' || domOf(m) === 'groove'); if (sp.length >= 3) pool = sp; }
      const m = pickMove(energy, rand, usage, [...Object.values(map), ...(opts.avoid && !out.length ? [opts.avoid] : [])], pool, prevEnd);
      map[L] = m.id; if (BIG.has(domOf(m))) big++;
    }
    out.push({ moveId: map[L], mirror: !!mir, beats: Math.min(beats, MOVE_BY_ID[map[L]].beats) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// 8-count phrasing: a section is built from 8-count combos (js/combos.js), not single moves.
//  * a phrase is four 8-counts: learn it, do it again (other side if that flows), learn the next one, repeat
//  * the chorus opens and closes on the same hook combo, every time
//  * a song uses only a few combos, so they come back often enough to learn
// ---------------------------------------------------------------------------------------------
const COMBO_COUNT = { easy: 6, normal: 6, hard: 7 };   // combos per song (2-3 moves each)
const COMBO_DIFF = { easy: 1.15, normal: 1.65, hard: 2.4 };
/** Do each move for two bars before changing? Always on Easy; on Normal when a single bar would go by too fast to copy. */
const SLOW_BAR = 2.2; // seconds
export const heldPace = (an, opts) => { const l = opts.level || 'normal'; return opts.pace ? opts.pace === 'held' : l === 'easy' || (l === 'normal' && 240 / (an.bpm || 120) < SLOW_BAR); };
const meanOf = (c, k) => c.parts.reduce((s, [id, n]) => s + MOVE_BY_ID[id][k] * n, 0) / 8;
const isBig = (m) => BIG.has(domOf(m)), comboBig = (c) => c.parts.some(([id]) => isBig(MOVE_BY_ID[id]));
const bodyShare = (c) => c.parts.reduce((s, [id, n]) => s + (domOf(MOVE_BY_ID[id]) !== 'arms' ? n : 0), 0) / 8;

/** The song's combos: our written ones that suit the level, plus pairs made from this song's motion-capture moves. */
function comboBook(opts, rand, FULL, vocab, goldId) {
  const level = opts.level || 'normal', L = LEVELS[level] || LEVELS.normal, n = COMBO_COUNT[level] || 7, source = opts.source || 'mix';
  const allowed = (id) => { const m = MOVE_BY_ID[id]; return m && id !== goldId && !isDropped(m) && (isKept(m) || (m.difficulty <= L.max && !tooBusy(m, level))); };
  const written = source === 'mocap' ? [] : COMBOS.filter(c => !isDropped(c) && c.parts.every(([id]) => allowed(id)) && (!(level === 'easy' || opts.held) || c.parts.every(p => p[1] === 4))).map(setSides);
  // (on Hard, hand-made moves get paired up too: there are only a few written combos at that level)
  const clips = source === 'hand' && level !== 'hard' ? [] : pairUp(vocab.filter(m => (source === 'hand' || m.mocap) && m.id !== goldId), rand, { big: isBig, max: source === 'mocap' ? n + 2 : Math.ceil(n / 2) });
  // body-led combos for the bridge
  const bodyPool = FULL.filter(m => domOf(m) !== 'arms' && m.id !== goldId && (source === 'mocap' ? m.mocap : true));
  const shuffled = bodyPool.map(m => [rand(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 14);
  const body = [...written.filter(c => bodyShare(c) > 0.5 && (source !== 'mix' || rand() < 0.5)), ...pairUp(shuffled, rand, { big: isBig, max: 5 })];
  // spread over the energy range, near the level's difficulty, no move in more than two combos
  const want = COMBO_DIFF[level], pick = [], uses = {}, pool = [...clips, ...written];
  const nWritten = written.length ? n - Math.min(clips.length, source === 'mocap' ? n : Math.floor(n / 2)) : 0;
  const counts = { w: 0, c: 0 };
  for (let i = 0; i < n; i++) {
    const e = 1 + 2 * (i / (n - 1)) * 0.8, quota = (c) => c.id.startsWith('pair:') ? counts.c < n - nWritten : counts.w < nWritten;
    let cand = pool.filter(c => !pick.includes(c) && quota(c) && c.parts.every(([id]) => !uses[id]) && !(comboBig(c) && pick.some(comboBig)));
    if (!cand.length) cand = pool.filter(c => !pick.includes(c) && c.parts.every(([id]) => (uses[id] || 0) < 2));
    if (!cand.length) break;
    const score = (c) => Math.abs(meanOf(c, 'energy') - e) * 0.6 + Math.abs(meanOf(c, 'difficulty') - want) * (level === 'normal' ? 1 : level === 'hard' ? 2.5 : 1.6) + Math.max(...c.joins) * 0.8 + (level === 'normal' ? 0.25 * (c.parts.length - 2) : 0) + rand() * 0.5;
    const c = cand.map(c => [score(c), c]).sort((a, b) => a[0] - b[0])[0][1];
    pick.push(c); for (const [id] of c.parts) uses[id] = (uses[id] || 0) + 1; counts[c.id.startsWith('pair:') ? 'c' : 'w']++;
  }
  // the chorus hook is kept out of every other section, so the chorus has something of its own
  const hook = pick.filter(c => !comboBig(c)).sort((a, b) => meanOf(b, 'energy') - meanOf(a, 'energy'))[0] || null;
  return { pick, hook, body: body.length >= 2 ? body : [...body, ...pick], uses: {} };
}

/** Fill one 8-bar phrase with combos. kind: 'verse' | 'chorus' | 'bridge'. prev = last slot before it. */
function comboPhrase(kind, energy, rand, book, prev, hard, held) {
  const target = 1 + 2 * energy, seenIds = [];
  const choose = (from) => {
    let pool = from.filter(c => !seenIds.includes(c)); const last = seenIds.length ? ends(seenIds[seenIds.length - 1], false)[0].id : prev?.moveId;
    const fresh = pool.filter(c => c.parts[0][0] !== last && !(comboBig(c) && seenIds.some(comboBig)) && !c.parts.some(p => seenIds.some(s => s.parts.some(q => q[0] === p[0])))); if (fresh.length) pool = fresh;
    if (!pool.length) pool = from;
    const score = (c) => (book.uses[c.id] || 0) * (kind === 'bridge' ? 0.3 : 0.7) + Math.abs(meanOf(c, 'energy') - target) * 0.7 + (kind === 'chorus' && comboBig(c) ? (seenIds.length ? 0.5 : 1.5) : 0) + rand() * 0.3;
    const c = pool.map(c => [score(c), c]).sort((a, b) => a[0] - b[0])[0][1];
    book.uses[c.id] = (book.uses[c.id] || 0) + 1; seenIds.push(c); return c;
  };
  const rest = book.pick.filter(c => c !== book.hook), from = (kind === 'bridge' ? book.body : rest).filter(c => c !== book.hook);
  const P = kind === 'chorus' && book.hook ? book.hook : choose(from); if (P === book.hook) seenIds.push(P);
  const Q = choose(from), out = [];
  // held: every move twice in a row (A A B B), so a combo lasts four bars and two of them fill the phrase
  const shape = held ? (kind === 'chorus' ? [[P, 0], [P, 1, 'EXIT']] : kind === 'bridge' || rand() < 0.35 ? [[P, 0], [Q, 0, 'H']] : [[P, 0], [Q, 0]]) : kind === 'chorus' ? [[P, 0], [P, 1], [Q, 0], [P, 0, 'EXIT']] : kind === 'bridge' ? [[P, 0], [P, 1], [Q, 0], [Q, 1, 'H']]
    : hard && rand() < 0.5 ? [[P, 0], [Q, 0], [P, 1], [Q, 1]] : rand() < 0.35 ? [[P, 0], [P, 1], [Q, 0], [Q, 1, 'H']] : [[P, 0], [P, 1], [Q, 0], [Q, 1]];
  const side = new Map(); // which way round each combo is done the first time: whatever follows on best
  for (const [c, again, end] of shape) {
    const last = out[out.length - 1] || prev;
    if (!side.has(c)) side.set(c, !!last && MOVE_BY_ID[last.moveId] && !MOVE_BY_ID[last.moveId].pose
      ? (([a, b]) => b < a - 0.02)([false, true].map(f => flowCost(MOVE_BY_ID[last.moveId], last.mirror, last.beats, MOVE_BY_ID[c.parts[0][0]], f))) : false);
    const flip = side.get(c) !== !!(again && c.flip); let at = 0;
    for (let i = 0; i < c.parts.length; i++) {
      const [id, beats] = c.parts[i], slot = { moveId: id, mirror: c.sides[i] !== flip, beats, combo: c.id, comboName: c.name };
      if (end && at >= 4 && !held) break;
      out.push({ ...slot, start: at === 0 }); if (held && !(end && at >= 4)) out.push({ ...slot });
      at += beats;
    }
    if (end === 'EXIT') { const i = c.parts.findIndex((_, k) => c.parts.slice(0, k).reduce((s, p) => s + p[1], 0) >= 4); out.push({ moveId: c.parts[i][0], mirror: c.sides[i] !== flip, beats: 4, combo: c.id, comboName: c.name }); }
    if (end === 'H') out.push({ moveId: HOLDS[Math.floor(rand() * HOLDS.length)], mirror: false, beats: 4, combo: c.id, comboName: c.name });
  }
  return out;
}

/**
 * routine = { timeline: [{beat, beats, moveId, mirror, seg, gold?, boost?}], phrases: {label: slots}, seed }
 * `beat` is an index into analysis.beats (integer).
 */
export function buildRoutine(an, seed = 1, opts = {}) {
  const rand = rng(seed), usage = {}, phrases = {}, timeline = [], seen = {};
  const { pool: FULL, genres } = movePool({ bpm: an.bpm, ...opts }, rand);
  const L = LEVELS[opts.level || 'normal'] || LEVELS.normal;
  // bigger per-song vocabulary: ~4 moves per section so nothing fills a long stretch of the song
  const VOCAB = VOCAB_SIZE[opts.level || 'normal'] || L.vocab;
  // arm combos (donor arms layered on feet-led moves) are OFF by default since the 41 arm-led hand moves landed
  // (user call, round 11); ?combos=1 / opts.combos brings them back
  const vocab = pickVocab(FULL, VOCAB, rand, L.prefMin || 0, L);
  const POOL = !opts.combos ? vocab : armUp(vocab, rand, L,
    [...MOVES.filter(m => !m.mocap && !isDropped(m)), ...(opts.source === 'hand' ? [] : FULL.filter(m => m.mocap))]);
  const nBeats = an.beats.length;
  const segBeat = (bar) => bar < an.bars.length ? an.bars[bar].beatIdx : nBeats;
  const first = an.bars.length ? an.bars[0].beatIdx : 0;
  if (first > 0) timeline.push({ beat: 0, beats: first, moveId: 'ready', mirror: false, seg: -1 });
  const finishAt = Math.max(first, nBeats - 4);
  // one Star Move per song: a pose-like, arm-led move, reused on every gold chorus exit
  const goldId = (opts.level === 'easy' ? ['posePoint', 'reach', 'disco'] : ['posePoint', 'disco', 'reach', 'punch'])[Math.floor(rand() * (opts.level === 'easy' ? 3 : 4))];
  for (let k = POOL.length - 1; k >= 0; k--) if (POOL[k].id === goldId && POOL.length > 8) POOL.splice(k, 1);
  // phrasing: 8-count combos (default) or the earlier one-move-at-a-time templates
  const byCombo = (opts.phrasing || 'combo') === 'combo', held = byCombo && heldPace(an, opts), book = byCombo ? comboBook({ ...opts, held }, rand, FULL, vocab, goldId) : null;
  const fill = (kind, T, energy, o) => byCombo && book.pick.length >= 3 ? comboPhrase(kind, energy, rand, book, timeline[timeline.length - 1], opts.level === 'hard', held) : fillTemplate(T(), energy, rand, usage, POOL, o);
  const chorusIdx = an.segments.map((s, i) => s.role === 'chorus' ? i : -1).filter(i => i >= 0);
  const goldSegs = new Set(chorusIdx.length <= 3 ? chorusIdx : [chorusIdx[0], chorusIdx[chorusIdx.length >> 1], chorusIdx[chorusIdx.length - 1]]);
  const lastChorus = chorusIdx[chorusIdx.length - 1];
  let choruses = 0;
  const easy = opts.level === 'easy', hard = opts.level === 'hard';
  an.segments.forEach((sg, si) => {
    const occ = seen[sg.label] || 0; seen[sg.label] = occ + 1;
    let slots;
    if (sg.role === 'chorus') {
      if (!phrases[sg.label]) phrases[sg.label] = fill('chorus', () => easy ? CHORUS_EASY : hard ? CHORUS_T : CHORUS_SIMPLE, Math.max(sg.energy, 0.55), { signature: true, avoid: timeline[timeline.length - 1]?.moveId });
      slots = phrases[sg.label].map(x => ({ ...x }));
      const exit = slots[slots.length - 1], prevSlot = slots[slots.length - 2];
      if (goldSegs.has(si)) Object.assign(exit, { moveId: goldId, mirror: false, beats: 4, gold: true });
      else if (occ % 2 === 1) Object.assign(exit, { moveId: prevSlot.moveId, mirror: !prevSlot.mirror }); // side swap
      choruses++;
    } else if (sg.role === 'bridge' || (choruses >= 2 && sg.energy < 0.5 && sg.role !== 'outro')) {
      if (!phrases[sg.label]) phrases[sg.label] = fill('bridge', () => hard ? BRIDGE_T : BRIDGE_SIMPLE, sg.energy, { bridge: true, bridgePool: FULL, avoid: timeline[timeline.length - 1]?.moveId });
      slots = phrases[sg.label];
    } else {
      if (!phrases[sg.label]) { const VT = hard ? VERSE_T : VERSE_SIMPLE; phrases[sg.label] = fill('verse', () => VT[Math.floor(rand() * VT.length)], sg.energy, { avoid: timeline[timeline.length - 1]?.moveId }); }
      slots = phrases[sg.label];
      if (hard && occ % 2 === 1 && !slots[0].combo) { // Hard only: returning verse swaps one move (Easy/Normal repeat it exactly)
        const ids = [...new Set(slots.map(x => x.moveId).filter(id => !MOVE_BY_ID[id].pose))], victim = ids[Math.min(2, ids.length - 1)];
        const m = pickMove(sg.energy, rand, usage, ids, POOL.filter(x => !BIG.has(domOf(x))));
        slots = slots.map(x => x.moveId === victim ? { ...x, moveId: m.id, beats: Math.min(x.beats, m.beats) } : x);
      }
    }
    let pos = segBeat(sg.startBar); const end = Math.min(segBeat(sg.endBar), finishAt); let i = 0, pass = 0;
    // intro: hold a ready pose for the first bar (coaches start frozen / walk in)
    if (sg.role === 'intro' && si === 0 && end - pos >= 8) { timeline.push({ beat: pos, beats: 4, moveId: 'ready', mirror: false, seg: si }); pos += 4; }
    const isChorus = sg.role === 'chorus', isBridge = !isChorus && (sg.role === 'bridge' || (choruses >= 2 && sg.energy < 0.5 && sg.role !== 'outro'));
    while (pos < end) {
      // long verse/bridge: each further 8-bar pass gets its own fresh phrase instead of looping the first one
      // (the chorus loops on purpose: its hook is the part players learn)
      if (i && i % slots.length === 0 && !isChorus) {
        pass++; const key = `${sg.label}#${pass}`;
        if (!phrases[key]) { const T = () => isBridge ? (hard ? BRIDGE_T : BRIDGE_SIMPLE) : (hard ? VERSE_T : VERSE_SIMPLE)[Math.floor(rand() * 3)];
          phrases[key] = fill(isBridge ? 'bridge' : 'verse', T, sg.energy, { bridge: isBridge, bridgePool: FULL, avoid: timeline[timeline.length - 1]?.moveId }); }
        slots = phrases[key]; i = 0;
      }
      const it = slots[i % slots.length], len = Math.min(it.beats, end - pos);
      timeline.push({ beat: pos, beats: len, moveId: it.moveId, mirror: it.mirror, seg: si, ...(it.combo ? { combo: it.combo, comboName: it.comboName, ...(it.start ? { start: true } : {}) } : {}), ...(it.gold ? { gold: true } : {}), ...(si === lastChorus ? { boost: 1.25 } : {}) });
      pos += len; i++;
    }
  });
  if (nBeats - finishAt > 0) timeline.push({ beat: finishAt, beats: nBeats - finishAt, moveId: 'finish', mirror: false, seg: an.segments.length - 1 });
  // repetition guard: where phrases meet (chorus exit → returning verse, gold → verse…) the same move could
  // chain past 2 bars. Swap the overflowing non-chorus entries for another vocabulary move.
  for (let k = 1, run = timeline[0].beats; k < timeline.length; k++) {
    const e = timeline[k], p = timeline[k - 1];
    run = e.moveId === p.moveId ? run + e.beats : e.beats;
    if (run <= 8 || MOVE_BY_ID[e.moveId].pose || e.gold || an.segments[e.seg]?.role === 'chorus') continue;
    const avoid = [p.moveId, timeline[k + 1]?.moveId, goldId].filter(Boolean);
    const alt = pickMove(an.segments[e.seg]?.energy ?? 0.5, rand, usage, avoid, POOL.filter(m => !BIG.has(domOf(m))));
    const orig = e.moveId;
    for (let j = k; j < timeline.length && timeline[j].moveId === orig && timeline[j].seg === e.seg; j++) { timeline[j].moveId = alt.id; delete timeline[j].combo; delete timeline[j].comboName; }
    run = e.beats;
  }
  // root continuity: each entry starts where the previous one ended (no crossfade slide), then eases
  // back to centre over ~ROOT_TAU beats so the dancer never wanders off.
  let prevEnd = null; const R = { timeline };
  timeline.forEach((e, k) => {
    const m = MOVE_BY_ID[e.moveId], s0 = sampleMove(m, 0, e.mirror), s1 = sampleMove(m, Math.max(0, e.beats - 1e-3), e.mirror);
    let cx = 0, cz = 0;
    if (prevEnd) { cx = prevEnd[0] - s0.rootX; cz = prevEnd[1] - s0.rootZ; const L = Math.hypot(cx, cz); if (L > 0.5) { cx *= 0.5 / L; cz *= 0.5 / L; } }
    e.carry = [+cx.toFixed(4), +cz.toFixed(4)];
    const d = Math.exp(-e.beats / ROOT_TAU);
    prevEnd = [s1.rootX + cx * d, s1.rootZ + cz * d];
  });
  const usedGenres = [...new Set(POOL.filter(m => m.mocap).map(m => m.genre))];
  const combos = Object.fromEntries(POOL.filter(m => m.combo).map(m => [m.id, m.combo.map(x => x.id)]));
  return { gold: goldId, level: opts.level || 'normal', format: 'dance-routine/0.6', phrasing: byCombo ? 'combo' : 'single', pace: held ? 'held' : 'quick', seed, phrases, timeline, genres: usedGenres, combos, source: opts.source || 'mix' };
}

/** Fractional beat position for a song time (extrapolates before first / after last beat). */
export function beatPosition(beats, t) {
  const n = beats.length; if (!n) return 0;
  if (t <= beats[0]) { const p = n > 1 ? beats[1] - beats[0] : 0.5; return (t - beats[0]) / p; }
  if (t >= beats[n - 1]) { const p = n > 1 ? beats[n - 1] - beats[n - 2] : 0.5; return n - 1 + (t - beats[n - 1]) / p; }
  let lo = 0, hi = n - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beats[mid] <= t) lo = mid; else hi = mid; }
  return lo + (t - beats[lo]) / (beats[lo + 1] - beats[lo]);
}

function entryAt(tl, b) {
  let lo = 0, hi = tl.length - 1; if (!tl.length || b < tl[0].beat) return -1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tl[mid].beat <= b) lo = mid; else hi = mid - 1; }
  return lo;
}

const BLEND = 0.6; // beats of crossfade between moves
const ROOT_TAU = 4; // beats for root carry-over to ease back to centre
function withCarry(p, e, local) {
  if (!e.carry) return p;
  const d = Math.exp(-Math.max(0, local) / ROOT_TAU);
  p.rootX += e.carry[0] * d; p.rootZ += e.carry[1] * d;
  return p;
}
/** Precomputed foot-lock: walk the routine in small steps; while a foot is planted, shift the root to cancel its
 *  horizontal motion (fixes mocap skating, crossfade slides, tempo-warp slide). Leaks back to 0 over ROOT_TAU beats. */
const LOCK_STEP = 0.05;
function footLockTrack(routine, an, nBeats, mo) {
  const n = Math.ceil((nBeats + 2) / LOCK_STEP) + 1, X = new Float32Array(n), Z = new Float32Array(n);
  const tl = routine.timeline, leak = Math.exp(-LOCK_STEP / ROOT_TAU);
  const maxStep = 3.0 * LOCK_STEP; // m per step (~0.9 m/s at 120 BPM): faster = swinging, not planted
  let prev = null, cx = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    const b = i * LOCK_STEP, J = solve(rawBase(routine, an, b, entryAt(tl, b), mo));
    cx *= leak; cz *= leak;
    if (prev) {
      let dx = 0, dz = 0, c = 0;
      for (const f of ['lAn', 'rAn']) {
        const a = J[f], q = prev[f], mv = Math.hypot(a[0] - q[0], a[2] - q[2]);
        if (a[1] < 0.085 && q[1] < 0.085 && mv < maxStep) { dx += a[0] - q[0]; dz += a[2] - q[2]; c++; }
      }
      if (c) { cx -= dx / c; cz -= dz / c; }
    }
    const L = Math.hypot(cx, cz); if (L > 0.6) { cx *= 0.6 / L; cz *= 0.6 / L; }
    X[i] = cx; Z[i] = cz; prev = J;
  }
  return { step: LOCK_STEP, x: X, z: Z };
}
function lockAt(lock, b) {
  if (!lock || b <= 0) return [0, 0];
  const f = b / lock.step, i = Math.floor(f), u = f - i, n = lock.x.length - 1;
  if (i >= n) return [lock.x[n], lock.z[n]];
  return [lock.x[i] + (lock.x[i + 1] - lock.x[i]) * u, lock.z[i] + (lock.z[i + 1] - lock.z[i]) * u];
}

/** Motion style: `old` = the first version's timing (kept for side-by-side comparison), `snap` 0..1,
 *  `steps` = planted feet and real steps (js/steps.js), `flow` = a move's last pose leads straight into the next move. */
const OLD = { old: true, snap: 0, steps: false, flow: false };
const motionOf = (opts) => opts.old ? OLD : { old: false, snap: Math.round((opts.snap ?? 0.7) * 20) / 20, steps: opts.steps ?? true, flow: opts.flow ?? opts.steps ?? true };
/** Foot-lock track for this motion style, built on first use (not part of the exported routine). */
const LOCKS = new WeakMap();
function lockFor(routine, an, mo) {
  let m = LOCKS.get(routine); if (!m) LOCKS.set(routine, m = new Map());
  const key = mo.old ? 'old' : mo.snap;
  if (!m.has(key)) m.set(key, footLockTrack(routine, an, an.beats.length, mo));
  return m.get(key);
}

const TRACKS = new WeakMap();
function stepsFor(routine, an, mo) {
  let m = TRACKS.get(routine); if (!m) TRACKS.set(routine, m = new Map());
  const key = mo.snap + '|' + mo.flow;
  if (!m.has(key)) {
    const nBeats = an.beats.length, cache = new Map();
    const raw = (b) => { const k = Math.round(b * 1e4); let r = cache.get(k); if (!r) { const e = routine.timeline[entryAt(routine.timeline, b)], pose = rawBase(routine, an, b, entryAt(routine.timeline, b), mo); cache.set(k, r = { pose, J: solve(pose), mocap: !!(e && MOVE_BY_ID[e.moveId].mocap) }); } return r; };
    const spans = routine.timeline.map(e => {
      const mv = MOVE_BY_ID[e.moveId], keys = [];
      if (!mv.mocap) for (let loop = 0; loop < e.beats; loop += mv.beats) for (const [t] of mv.full) if (loop + t < e.beats - 1e-6) keys.push(e.beat + loop + t);
      return { beat: e.beat, end: e.beat + e.beats, mocap: !!mv.mocap, keys };
    });
    m.set(key, planSteps(raw, spans, nBeats));
  }
  return m.get(key);
}

/** Raw choreographed pose at fractional beat b (move sampling + crossfade + planted-foot fix), no polish. */
function rawPose(routine, an, b, mo) {
  const p = rawBase(routine, an, b, entryAt(routine.timeline, b), mo);
  if (mo.steps) return p; // the step plan holds the feet instead
  const [lx, lz] = lockAt(lockFor(routine, an, mo), b); p.rootX += lx; p.rootZ += lz;
  return p;
}
const smooth = (u) => u * u * (3 - 2 * u);
/** A plain repeat of a looping move just keeps looping: no blend needed. */
const continues = (e, n) => e.moveId === n.moveId && e.mirror === n.mirror && !MOVE_BY_ID[e.moveId].mocap && e.beats % MOVE_BY_ID[e.moveId].beats === 0;
/** 0..1 progress of the lead-in to the next entry. Reaches 1 exactly on the next entry's first beat. */
function leadIn(tl, idx, b) {
  const e = tl[idx], n = tl[idx + 1]; if (!n || continues(e, n)) return 0;
  return smooth(Math.max(0, 1 - (n.beat - b) / Math.min(BLEND, e.beats / 2)));
}
/** Anticipation: just before travelling, lean a few percent the other way. d = beats until the next move. */
const windUp = (d, e, n) => d <= BLEND || d >= BLEND + 0.4 || e.beats < 2 || continues(e, n) || MOVE_BY_ID[e.moveId].mocap ? 0 : 0.09 * Math.sin(Math.PI * (d - BLEND) / 0.4) ** 2;
function rawBase(routine, an, b, idx, mo) {
  const tl = routine.timeline;
  if (idx < 0) return sampleMove(MOVE_BY_ID.idle, b);
  if (b >= an.beats.length) return sampleMove(MOVE_BY_ID.finish, 3.5);
  const e = tl[idx], m = MOVE_BY_ID[e.moveId], local = b - e.beat;
  const next = tl[idx + 1], hand = mo.flow && next && !m.mocap && !m.pose && !continues(e, next);
  const loop = hand ? Math.ceil(e.beats / m.beats - 1e-6) - 1 : 0, local0 = loop * m.beats; // hold only in the last time round
  const hold = hand && local >= local0 ? lastKey(m, e.beats - local0) : Infinity;
  let pose = withCarry(sampleMove(m, local, e.mirror, mo.snap, hold), e, local);
  if (mo.old) { // blends AFTER the downbeat, so every new move lands ~a quarter second late
    const prev = tl[idx - 1];
    if (prev && local < BLEND) {
      const pp = withCarry(sampleMove(MOVE_BY_ID[prev.moveId], b - prev.beat, prev.mirror), prev, b - prev.beat);
      pose = lerpPose(pp, pose, smooth(local / BLEND));
    }
    return pose;
  }
  // leave the old move early, so the new move's first pose lands ON its beat
  const u = leadIn(tl, idx, b) - (mo.flow && next ? windUp(next.beat - b, e, next) * mo.snap : 0);
  if (u) { const n = next; pose = lerpPose(pose, withCarry(sampleMove(MOVE_BY_ID[n.moveId], 0, n.mirror, mo.snap), n, 0), u); }
  return pose;
}

// Overlapping action: hips/legs lead, then torso, upper arms, forearms, head trail slightly behind.
// Offsets in beats. This is the single biggest "not a robot" trick in hand animation.
const GROUPS = [
  [0.04, ['rootX', 'rootZ', 'yaw', 'sway', 'jump', 'bob', 'lLAbd', 'lLFlx', 'lKnee', 'rLAbd', 'rLFlx', 'rKnee']],
  [0.0, ['spF', 'spS', 'spT']],
  [-0.05, ['lAbd', 'lFlx', 'lTw', 'rAbd', 'rFlx', 'rTw']],
  [-0.1, ['lElb', 'rElb']],
  [-0.12, ['hdN', 'hdT', 'hdR']],
];

// New timing: same idea, but shifted so the arms arrive ON the beat and the body gets there just before them.
const handKeys = (s) => HAND_KEYS.map(k => s + k);
const GROUPS_NEW = [
  [0.07, GROUPS[0][1].concat('lLTw', 'rLTw')],
  [0.05, GROUPS[1][1]],
  [0.02, GROUPS[2][1]],
  [-0.02, GROUPS[3][1].concat(handKeys('l'), handKeys('r'))],
  [-0.05, GROUPS[4][1]],
];
/** Per-entry settings, blended through the lead-in so nothing jumps when one move hands over to the next. */
function mixAt(routine, an, b, idx) {
  const tl = routine.timeline, of = (e) => ({ mocap: MOVE_BY_ID[e.moveId].mocap ? 1 : 0, energy: e.seg >= 0 ? an.segments[e.seg].energy : 0.4,
    boost: e.boost || 1, on: e.moveId === 'finish' ? 0 : 1 });
  if (idx < 0) return { mocap: 0, energy: 0.4, boost: 1, on: 1 };
  const a = of(tl[idx]), n = tl[idx + 1]; if (!n) return a;
  const c = of(n), u = smooth(Math.max(0, 1 - (n.beat - b) / BLEND));
  for (const k in a) a[k] += (c[k] - a[k]) * u;
  return a;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Wrists trail the forearm (drag + follow-through). Mocap has no finger data, so open its hands as the arm extends. */
function handMotion(pose, routine, an, b, mo, mocap) {
  const d = 0.07, p0 = rawPose(routine, an, b - 0.05 - d, mo), p1 = rawPose(routine, an, b - 0.05 + d, mo);
  for (const s of ['l', 'r']) {
    const v = (p1[s + 'Elb'] - p0[s + 'Elb']) * 0.35 + (p1[s + 'Abd'] - p0[s + 'Abd']) * 0.2 + (p1[s + 'Flx'] - p0[s + 'Flx']) * 0.2;
    pose[s + 'WF'] -= 28 * Math.tanh(v / 28);
    if (mocap > 0) {
      const ext = clamp((70 - pose[s + 'Elb']) / 60, 0, 1) * clamp((Math.max(Math.abs(pose[s + 'Abd']), Math.abs(pose[s + 'Flx'])) - 35) / 45, 0, 1);
      pose[s + 'Curl'] += mocap * (0.45 - 0.4 * ext - pose[s + 'Curl']); pose[s + 'Spr'] += mocap * (0.1 + 0.4 * ext - pose[s + 'Spr']);
    }
  }
}

/** Pose + cue info for a fractional beat position. opts: {mirror, groove, overlap, tSec, old, snap, steps}. */
export function sampleRoutine(routine, an, b, opts = {}) {
  const tl = routine.timeline, idx = entryAt(tl, b), e = idx >= 0 ? tl[idx] : null;
  const mo = motionOf(opts), isMocap = !!(e && MOVE_BY_ID[e.moveId].mocap);
  const mx = mo.old ? { mocap: +isMocap, energy: e && e.seg >= 0 ? an.segments[e.seg].energy : 0.4, boost: e?.boost || 1, on: e && e.moveId === 'finish' ? 0 : 1 } : mixAt(routine, an, b, idx);
  const segE = mx.energy, overlap = (opts.overlap ?? 1) * (1 - 0.7 * mx.mocap); // real motion already has overlapping action
  const pose = {};
  for (const [dt, keys] of mo.old ? GROUPS : GROUPS_NEW) {
    const p = rawPose(routine, an, b + dt * overlap, mo);
    for (const k of keys) pose[k] = p[k];
  }
  if (!mo.old) handMotion(pose, routine, an, b, mo, mx.mocap);
  const groove = (opts.groove ?? 1) * (1 - 0.75 * mx.mocap) * mx.on * (b >= an.beats.length - 0.5 ? 0 : 1);
  if (groove > 0) {
    const amt = (0.35 + 0.65 * segE) * groove * mx.boost, ph = ((b % 1) + 1) % 1;
    // bounce: sharp drop on the beat, quick recovery (squared cosine is snappier than a sine)
    const bounce = Math.pow((Math.cos(2 * Math.PI * ph) + 1) / 2, 2);
    pose.lKnee += 14 * amt * bounce; pose.rKnee += 14 * amt * bounce;
    pose.lLFlx += 6 * amt * bounce; pose.rLFlx += 6 * amt * bounce;
    pose.spF += 3 * amt * bounce; pose.hdN += 5 * amt * Math.pow((Math.cos(2 * Math.PI * (ph - 0.08)) + 1) / 2, 2);
    // hip figure-8 over 2 beats, shoulders counter-rotate so the chest stays readable
    const w = Math.PI * b;
    pose.sway += 4 * amt * Math.sin(w); pose.rootX += 0.012 * amt * Math.sin(w);
    pose.yaw += 4 * amt * Math.sin(w + Math.PI / 2); pose.spT -= 3 * amt * Math.sin(w + Math.PI / 2);
    pose.spS -= 3 * amt * Math.sin(w);
    // weight shift toward the planted foot
    const lOut = Math.abs(pose.lLAbd - 4) + Math.abs(pose.lLFlx), rOut = Math.abs(pose.rLAbd - 4) + Math.abs(pose.rLFlx);
    pose.rootX += 0.03 * Math.max(-1, Math.min(1, (rOut - lOut) / 30));
    // loose arms: relaxed arms get a little swing instead of hanging dead
    if (!mo.old || !isMocap) for (const [s, sign] of [['l', 1], ['r', -1]]) {
      const loose = mo.old ? +(pose[s + 'Abd'] < 40 && pose[s + 'Flx'] < 30) : clamp((48 - pose[s + 'Abd']) / 16, 0, 1) * clamp((38 - pose[s + 'Flx']) / 16, 0, 1) * (1 - mx.mocap);
      pose[s + 'Flx'] += 7 * amt * Math.sin(w) * sign * loose;
    }
    // tiny organic drift so held poses don't look frozen
    const T = b * 0.37, dr = mo.old ? 1 : Math.min(1, groove);
    pose.hdR += dr * 3 * Math.sin(T * 2.1 + 1.3); pose.hdT += dr * 2 * Math.sin(T * 1.7 + 0.4);
    pose.lElb += dr * 4 * Math.sin(T * 2.9); pose.rElb += dr * 4 * Math.sin(T * 2.3 + 2);
  }
  pose.spF += 1.5 * Math.sin(2 * Math.PI * (opts.tSec ?? 0) / 3.6); // breathing
  if (mo.steps) { const f = feetAt(stepsFor(routine, an, mo), b); pose.rootX += f.shift[0]; pose.rootZ += f.shift[1]; pose.feet = { l: f.l, r: f.r }; }
  const out = opts.mirror ? mirrorPose(pose) : pose;
  const upcoming = [];
  for (let k = Math.max(0, idx + 1); k < tl.length && upcoming.length < 10; k++) upcoming.push(tl[k]);
  if (mo.old) out.old = true; // avatars keep the old stiff hands in comparison mode
  return { pose: out, entry: e, idx, upcoming, segIdx: e ? e.seg : -1 };
}
