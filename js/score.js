// score.js — how well do the player's arms match the coach? Pure maths: no camera, no screen (tools/score-check.mjs tests it).
//
// "Arms" = for each side, elbow and hand relative to the shoulder, as seen from the front, in arm lengths:
//   { l: [ex, ey, hx, hy] | null, r: ... }   x = screen right, y = up. l/r are the COACH's sides; the player faces the
//   screen like a mirror, so the coach's left is matched by the player's right arm (see playerArms).
// A move's score compares the player's error with the error of someone who just lets their arms hang. Standing still is 0
// by definition, and a move that barely leaves that position hardly counts.
const ARM = 0.55; // the coach's arm length (m)
const REST = { l: [0.06, -0.52, 0.1, -0.98], r: [-0.06, -0.52, -0.1, -0.98] };
// Everyone runs a steady bit behind the coach: reaction time plus the camera's own delay (0.7 s in our first real test).
// findLag() measures that from the dancing, and each move is then judged around it, so a slow camera costs no points.
export const MAX_LAG = 1.1, LAG0 = 0.45, NEAR = 0.2;
const lags = (a, b) => { const o = []; for (let x = a; x <= b + 1e-6; x += 0.05) o.push(x); return o; };

export function coachArms(J) {
  const o = {}; for (const s of ['l', 'r']) { const a = J[s + 'Sh'], e = J[s + 'El'], h = J[s + 'Ha']; o[s] = [(e[0] - a[0]) / ARM, (e[1] - a[1]) / ARM, (h[0] - a[0]) / ARM, (h[1] - a[1]) / ARM]; } return o;
}
const seen = (p) => p && (p.visibility ?? 1) > 0.5 && p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02;
const dist = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);
/** Torso height in the picture, or 0 if shoulders and hips aren't both visible. */
export function torso(L, aspect) {
  if (!L || ![11, 12, 23, 24].every(i => seen(L[i]))) return 0;
  const m = (a, b) => ({ x: (L[a].x + L[b].x) / 2, y: (L[a].y + L[b].y) / 2 }); return dist(m(11, 12), m(23, 24), aspect);
}
/** Most people are near 1.05; anything far off is a bad measurement. */
export const clampRatio = (r) => Math.max(0.95, Math.min(1.35, r));
/** The longer visible arm / torso height in one picture. Arms pointing at the camera look short, so take a high percentile. */
export function reach(L, aspect, T) { let m = 0; for (const [a, b, c] of [[11, 13, 15], [12, 14, 16]]) if (seen(L[a]) && seen(L[b]) && seen(L[c])) m = Math.max(m, dist(L[a], L[b], aspect) + dist(L[b], L[c], aspect)); return m / T; }
/** Arm length / torso height, measured while both arms are held straight up. */
export function armRatio(L, aspect) {
  const t = torso(L, aspect); if (!t) return 0;
  const len = (a, b, c) => dist(L[a], L[b], aspect) + dist(L[b], L[c], aspect); return clampRatio((len(11, 13, 15) + len(12, 14, 16)) / 2 / t);
}
/** Camera landmarks (not mirrored) -> arms. scale = arm length in picture heights. */
export function playerArms(L, aspect, scale) {
  const arm = (s, e, h) => (seen(L[s]) && seen(L[e]) && seen(L[h]) ? [-(L[e].x - L[s].x) * aspect / scale, -(L[e].y - L[s].y) / scale, -(L[h].x - L[s].x) * aspect / scale, -(L[h].y - L[s].y) / scale] : null);
  return { l: arm(12, 14, 16), r: arm(11, 13, 15) };
}
const err2 = (a, b) => 0.35 * ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) + 0.65 * ((a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2);
const toScore = (r) => Math.max(0, Math.min(1, (0.72 - r) / 0.44)); // within 28% of the "still" error = full marks

/** The player's steady delay (s), or null if their dancing doesn't point to one (too short, standing still, random). */
export function findLag(samples, coachAt) {
  const S = samples.filter(s => s.arms.l || s.arms.r); if (S.length < 50 || S[S.length - 1].t - S[0].t < 7) return null;
  const E = lags(-0.1, MAX_LAG).map(lag => { let e = 0, n = 0; for (const s of S) { const c = coachAt(s.t - lag); for (const k of ['l', 'r']) if (s.arms[k]) { e += err2(s.arms[k], c[k]); n++; } } return [e / n, lag]; });
  const best = E.reduce((a, b) => (b[0] < a[0] ? b : a)), mean = E.reduce((a, b) => a + b[0], 0) / E.length; return best[0] < 0.8 * mean ? Math.max(0, best[1]) : null;
}
/**
 * samples: [{ t, arms }] in song seconds; coachAt(t) -> coach arms. Returns null if the player was out of view for most of it.
 * { score 0..1, l, r (per side, null = not used or not seen), weight 0..1, lag }
 */
export function scoreMove(samples, from, to, coachAt, lag0 = null) {
  const [near, far] = lag0 == null ? [0, 0.9] : [Math.max(-0.1, lag0 - NEAR), Math.min(MAX_LAG, lag0 + NEAR)];
  const S = samples.filter(s => s.t >= from - 0.1 && s.t <= to + far); if (S.length < 4) return null;
  if (S.filter(s => s.arms.l || s.arms.r).length < S.length * 0.5) return null;
  let best = null;
  for (const lag of lags(near, far)) {
    const E = { l: 0, r: 0 }, R = { l: 0, r: 0 }, N = { l: 0, r: 0 };
    for (const s of S) { const t = s.t - lag; if (t < from || t > to) continue; const c = coachAt(t); for (const k of ['l', 'r']) if (s.arms[k]) { E[k] += err2(s.arms[k], c[k]); R[k] += err2(REST[k], c[k]); N[k]++; } }
    if (N.l + N.r < 4) continue;
    const mean = (A) => { let x = 0; for (const k of ['l', 'r']) if (N[k]) x += A[k] / N[k]; return x; }, still = mean(R), floor = Math.max(still, 0.12), ratio = Math.sqrt(mean(E) / floor);
    if (!best || ratio < best.ratio) { const side = (k) => (N[k] >= 3 && R[k] / N[k] > 0.08 ? toScore(Math.sqrt(E[k] / R[k])) : null);
      best = { ratio, score: toScore(ratio), l: side('l'), r: side('r'), weight: Math.min(1, still / 0.5), lag }; }
  }
  return best;
}
/** Is this arm right, right now? 0..1, allowing for reaction time. */
export function liveMatch(arm, side, t, coachAt, lag0 = LAG0) { if (!arm) return 0; let e = 9; for (let lag = lag0 - NEAR; lag <= lag0 + NEAR; lag += 0.1) e = Math.min(e, err2(arm, coachAt(t - lag)[side])); return Math.max(0, Math.min(1, 1.25 - Math.sqrt(e) / 0.75)); }
export const RATINGS = [['Perfect', 0.8], ['Great', 0.6], ['Good', 0.35], ['Miss', -1]];
export const rate = (s) => RATINGS.find(r => s >= r[1])[0];
export function total(moves) {
  const M = moves.filter(m => m.res), W = M.reduce((a, m) => a + m.res.weight, 0), avg = (k) => { const X = M.filter(m => m.res[k] != null); return X.length ? X.reduce((a, m) => a + m.res[k], 0) / X.length : null; };
  return { score: W ? M.reduce((a, m) => a + m.res.score * m.res.weight, 0) / W : 0, l: avg('l'), r: avg('r'), moves: M.length, unseen: moves.length - M.length,
    counts: Object.fromEntries(RATINGS.map(([n]) => [n, M.filter(m => m.res.weight > 0.1 && rate(m.res.score) === n).length])) };
}

// ---- points and stars: a whole song is worth MAX_POINTS, shared out by how much each move asks of the arms
export const MAX_POINTS = 10000, STAR_MOVE = 3, STAR_AT = [0.25, 0.4, 0.55, 0.7, 0.85].map(x => x * MAX_POINTS);
/** How much a move asks of the arms, 0..1, from the coach alone (so a song's total is known before anyone dances). */
export function moveWeight(from, to, coachAt) {
  let e = 0, n = 0; for (let t = from + 0.05; t < to; t += 0.1) { const c = coachAt(t); e += err2(REST.l, c.l) + err2(REST.r, c.r); n++; } return n ? Math.min(1, e / n / 0.5) : 0;
}
/** moves: [{ from, to, gold }] -> what each is worth in points; adds up to MAX_POINTS. */
export function shareOut(moves, coachAt) {
  const w = moves.map(m => moveWeight(m.from, m.to, coachAt) * (m.gold ? STAR_MOVE : 1)), sum = w.reduce((a, b) => a + b, 0); return w.map(x => (sum ? MAX_POINTS * x / sum : 0));
}
/** moves: [{ worth, res }]. Not seen = no points. */
export const pointsOf = (moves) => moves.reduce((a, m) => a + (m.res ? m.res.score * m.worth : 0), 0);
export const starsFor = (p) => STAR_AT.filter(x => p >= x - 0.5).length;
/** How full star i (0..4) is, 0..1. */
export const starFill = (p, i) => { const a = i ? STAR_AT[i - 1] : 0; return Math.max(0, Math.min(1, (p - a) / (STAR_AT[i] - a))); };
