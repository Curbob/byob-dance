// combos.js — 8-count combos: two to four simple moves where each one sets up the next.
// A combo is [moveId, beats] parts that add up to 8 beats and always split at beat 4. Sides are not written down:
// flowCost() tries them and keeps the smoothest. The combos here are our own; none is taken from a song's routine.
import { MOVE_BY_ID, sampleMove, lastKey } from './moves.js';
import { solve } from './skeleton.js';

// id, name, parts. Each one has an idea: a little story, a low-to-high build, or a shape that opens out.
const LIST = [
  // one move per bar: easy enough to learn in one go
  ['loud', 'Say It Louder', ['listen', 4], ['shoutOut', 4]],          // can't hear you -> shout it
  ['found', 'Found You', ['lookout', 4], ['pointFwd', 4]],            // look around -> there you are
  ['risingstar', 'Rising Star', ['pointLow', 4], ['skyPoint', 4]],    // low to high
  ['openheart', 'Open Heart', ['heartReach', 4], ['openClose', 4]],
  ['archer', 'Archer', ['bowPull', 4], ['muscle', 4]],                // draw the bow, then show off
  ['whoknows', 'Who Knows', ['shrug', 4], ['thumbOver', 4]],
  ['washday', 'Wash Day', ['wiper', 4], ['clapHigh', 4]],
  ['takeoff', 'Take Off', ['birdFlap', 4], ['airplane', 4]],          // flap, then glide
  ['weather', 'Clear Skies', ['rainbow', 4], ['helloWave', 4]],
  ['slaphappy', 'Slap Happy', ['thighSlap', 4], ['sideClap', 4]],
  ['strong', 'Show of Strength', ['fistPump', 4], ['muscle', 4]],
  ['lift', 'Lift Off', ['scoop', 4], ['pushFront', 4]],               // gather it up, send it out
  ['elbow', 'Elbow Room', ['elbowUp', 4], ['pointSide', 4]],
  ['river', 'River Run', ['paddle', 4], ['pushFront', 4]],
  ['sinkswim', 'Sink & Shrug', ['pushDown', 4], ['shrug', 4]],
  ['halo', 'Halo', ['handsHead', 4], ['sway', 4]],
  ['bumpout', 'Bump Out', ['hipBump', 4], ['pointSide', 4]],
  ['turbine', 'Turbine', ['windmill', 4], ['airplane', 4]],
  // three parts: the two short ones are a call, the long one is the answer
  ['callout', 'Call Out', ['pointSide', 2], ['pointFwd', 2], ['stepClap', 4]],
  ['signal', 'Signal', ['xBlock', 2], ['pushFront', 2], ['shrug', 4]],
  ['clapback', 'Clap Back', ['sideClap', 2], ['stepClap', 2], ['pushSide', 4]],
  ['hookline', 'Hook Line', ['bowPull', 2], ['fistPump', 2], ['sidePunch', 4]],
  ['closeup', 'Close-Up', ['frameFace', 2], ['heartReach', 2], ['pointFwd', 4]],
  ['coop', 'Fly the Coop', ['chickenWing', 4], ['stepClap', 2], ['birdFlap', 2]],
  ['kneedrum', 'Knee Drum', ['kneeLift', 4], ['muscle', 2], ['thighSlap', 2]],
  ['twister', 'Twister', ['twist', 4], ['sidePunch', 2], ['vCheer', 2]],
  ['sidewinder', 'Sidewinder', ['sideKick', 4], ['pointLow', 2], ['skyPoint', 2]],
  ['saturday', 'Saturday', ['hipRoll', 4], ['hipBump', 2], ['pointSide', 2]],
  // body-led, for bridges and big choruses
  ['jackpot', 'Jackpot', ['jacks', 4], ['muscle', 4]],
  ['launch', 'Countdown', ['jumpClap', 4], ['skyPoint', 4]],
  ['turnout', 'Turn Out', ['spin', 4], ['sidePunch', 4]],
  ['roundup', 'Round Up', ['lasso', 4], ['stepClap', 4]],
  ['heels', 'Well Heeled', ['heelTap', 4], ['stepClap', 4]],
  // Hard: trickier moves, quicker changes
  ['oldschool', 'Old School', ['runningMan', 4], ['charleston', 4]],
  ['liquid', 'Liquid', ['snake', 4], ['bodyWave', 4]],
  ['yardwork', 'Yard Work', ['lawnmower', 4], ['sprinkler', 4]],
  ['deepend', 'Deep End', ['swim', 4], ['bodyWave', 4]],
  ['roller', 'High Roller', ['armRoll', 2], ['churn', 2], ['sidePunch', 4]],
  ['shaker', 'Shaker', ['shimmy', 4], ['reach', 2], ['runningMan', 2]],
];
export const COMBOS = LIST.map(([id, name, ...parts]) => ({ id: 'combo:' + id, name, parts }));

// ---- how well does one move lead into the next? ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]);
const rel = (J, k) => sub(J[k], J.chest);
const SNAP_CACHE = new Map();
/** Joints a little before the handover (pose + velocity) or on the first beat. */
function still(m, t, mirror) {
  const k = m.id + '|' + t + '|' + mirror; let r = SNAP_CACHE.get(k);
  if (!r) SNAP_CACHE.set(k, r = solve(sampleMove(m, t, mirror)));
  return r;
}
/**
 * Cost of going from `a` (played for `beats`, side ma) to `b` (side mb). 0 = effortless, above ~1.5 = awkward.
 * travel: hands cross more than half a metre · turn back: hands must reverse · foot: the foot that has to step is the
 * one carrying the weight · stall: the next move starts in the pose we're already in · clash: an arm would pass through the head or chest · body: hips/facing jump
 */
export function flowParts(a, ma, beats, b, mb) {
  // hand-made moves wait on their last pose; clips are still moving when the handover starts
  const T = Math.min(beats, a.beats), t = a.mocap ? T - 0.6 : lastKey(a, beats), A = still(a, t, ma), A0 = a.mocap ? still(a, t - 0.2, ma) : A, B = still(b, 0, mb);
  let travel = 0, back = 0, clash = 0, foot = 0, reach = 0;
  for (const h of ['lHa', 'rHa']) {
    const go = sub(rel(B, h), rel(A, h)), d = len(go), v = sub(rel(A, h), rel(A0, h)), s = len(v);
    travel += Math.max(0, d - 0.6) * 0.8; reach = Math.max(reach, d);
    if (d > 0.2 && s > 0.06) { const c = (go[0] * v[0] + go[1] * v[1] + go[2] * v[2]) / (d * s); if (c < 0) back += -c * 0.35; }
    for (let u = 0.2; u < 0.9; u += 0.2) { // straight path between the poses
      const p = A[h].map((x, i) => x + (B[h][i] - x) * u), q = (j) => A[j].map((x, i) => x + (B[j][i] - x) * u);
      clash = Math.max(clash, (0.15 - len(sub(p, q('head')))) * 6, (0.11 - len(sub(p, q('chest')))) * 6);
    }
  }
  const w = Math.abs(A.lAn[0] - A.rAn[0]) > 0.12 ? (A.pelvis[0] - A.rAn[0]) / (A.lAn[0] - A.rAn[0]) : 0.5; // share on the left foot
  const need = (f) => Math.hypot(B[f][0] - A[f][0], B[f][2] - A[f][2]) + Math.max(0, B[f][1] - 0.14) > 0.12;
  const nl = need('lAn'), nr = need('rAn');
  if (nl !== nr) foot = Math.max(0, (nl ? w : 1 - w) - 0.55) * 1.2; else if (nl) foot = 0.1; // both feet: two quick steps
  const body = Math.max(0, Math.hypot(B.pelvis[0] - A.pelvis[0], B.pelvis[2] - A.pelvis[2]) - 0.12) * 3;
  const stall = Math.max(0, 0.2 - reach) * 2.5; // (almost) the same pose twice: nothing happens on the downbeat
  return { travel, back, clash: Math.max(0, clash), foot, body, stall };
}
export function flowCost(a, ma, beats, b, mb) { const p = flowParts(a, ma, beats, b, mb); return p.travel + p.back + p.clash + p.foot + p.body + p.stall; }

const CONTRAST = new Map();
/** How different two moves look (m): average hand distance from each key pose to the closest one in the other move, either
 *  side. Under ~0.25 a player can't tell where one stops and the next begins. */
export function contrast(a, b) {
  const key = [a.id, b.id].sort().join('|'); if (CONTRAST.has(key)) return CONTRAST.get(key);
  const shapes = (m, mir) => (m.mocap ? [0, 1, 2, 3] : m.full.map(k => k[0]).filter(t => t < 4)).map(t => still(m, t, mir));
  const d = (A, B) => ['lHa', 'rHa'].reduce((s, h) => s + len(sub(rel(A, h), rel(B, h))), 0) / 2;
  const near = (X, Y) => X.reduce((s, x) => s + Math.min(...Y.map(y => d(x, y))), 0) / X.length;
  const A = shapes(a, false), B = [...shapes(b, false), ...shapes(b, true)], r = (near(A, B) + near(shapes(b, false), [...A, ...shapes(a, true)])) / 2;
  CONTRAST.set(key, r); return r;
}

/** Choose the sides of a combo's moves: smoothest joins, including the join back into itself. `flip`: the second time
 *  round goes to the other side (preferred), unless repeating the same side is clearly smoother. */
export function setSides(c) {
  if (c.sides) return c;
  const M = c.parts.map(p => MOVE_BY_ID[p[0]]), n = M.length; let best = Infinity;
  for (let bits = 0; bits < 1 << (n - 1); bits++) {
    const S = M.map((_, i) => i > 0 && !!(bits >> (i - 1) & 1)), joins = [];
    for (let i = 1; i < n; i++) joins.push(flowCost(M[i - 1], S[i - 1], c.parts[i - 1][1], M[i], S[i]));
    const back = (side) => flowCost(M[n - 1], S[n - 1], c.parts[n - 1][1], M[0], side), other = back(true), same = back(false);
    const flip = other <= same + 0.15, loop = flip ? other : same, cost = joins.reduce((a, b) => a + b, 0) + 0.5 * loop;
    if (cost < best) { best = cost; c.sides = S; c.joins = joins; c.loop = loop; c.flip = flip; }
  }
  return c;
}
export const ends = (c, flip) => { const i = c.parts.length - 1; return [MOVE_BY_ID[c.parts[i][0]], c.sides[i] !== flip, c.parts[i][1]]; };
/** Pair moves from a pool into new combos, smoothest partners first. Used for motion-capture clips and to fill gaps. */
export function pairUp(pool, rand, { max = 8, level = 'normal', big = () => false, ok = () => true } = {}) {
  const left = [...pool], out = [];
  while (left.length > 1 && out.length < max) {
    const a = left.splice(Math.floor(rand() * left.length), 1)[0]; if (a.beats < 4) continue;
    const r = left.filter(b => b.beats >= 4 && !(big(a) && big(b)) && Math.abs(a.energy - b.energy) <= 1 && contrast(a, b) >= 0.25 && ok(a, b)).map(b => {
      const c = setSides({ parts: [[a.id, 4], [b.id, 4]] }), rev = setSides({ parts: [[b.id, 4], [a.id, 4]] });
      const q = (x) => x.joins[0] + 0.5 * x.loop; return q(c) <= q(rev) ? [q(c), c, b] : [q(rev), rev, b];
    }).sort((x, y) => x[0] - y[0]);
    if (!r.length || r[0][0] > 0.6) continue;
    const [, c, b] = r[Math.floor(rand() * Math.min(2, r.length))]; left.splice(left.indexOf(b), 1);
    c.id = 'pair:' + c.parts.map(p => p[0]).join('+'); c.name = c.parts.map(p => MOVE_BY_ID[p[0]].name).join(' + '); out.push(c);
  }
  return out;
}
