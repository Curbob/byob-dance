// steps.js — real footwork. A foot is either planted (it does not move at all) or stepping (it lifts and lands).
// planSteps() walks the routine once and decides where each foot is at every moment; solve() and the avatars then
// bend the legs to reach those feet (two-bone IK). Nothing here knows about the renderer.
export const ANKLE = 0.065;               // ankle height of a flat foot in our rig (m)
const DS = 0.025;                          // track resolution in beats
const MOVE_MIN = 0.09, TURN_MIN = 28;      // smaller changes (m / deg) don't deserve a step: the foot stays put
const AIR = 0.075;                         // authored foot higher than this = a lifted foot (knee-up, kick)
const STEP = 0.46;                         // beats one step takes
const smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const wrap = (d) => ((d % 360) + 540) % 360 - 180;
const FEET = ['l', 'r'];

/**
 * raw(b) -> { pose, J, mocap }  the routine without footwork: pose params + solved joints at beat b
 * spans  -> [{ beat, end, mocap, keys: [beats where the move has a key pose] }]
 */
export function planSteps(raw, spans, nBeats) {
  const n = Math.ceil((nBeats + 2) / DS) + 1;
  const mk = () => ({ x: new Float32Array(n), z: new Float32Array(n), lift: new Float32Array(n), yaw: new Float32Array(n), pitch: new Float32Array(n), swing: new Float32Array(n) });
  const T = { l: mk(), r: mk() };
  const want = (b, f) => { // where the authored pose puts this foot
    const { pose: p, J } = raw(b), a = J[f + 'An'], h = a[1] - ANKLE - Math.max(0, p.jump), air = h > AIR;
    const heel = p[f + 'LFlx'] > 15 && p[f + 'Knee'] < 12;
    return { x: a[0], z: a[2], lift: air ? h : 0, air, jump: Math.max(0, p.jump),
      yaw: p.yaw + (f === 'l' ? 1 : -1) * (p[f + 'LTw'] || 0), pitch: air ? (p[f + 'Knee'] > 40 ? 28 : -8) : heel ? -16 : 0 };
  };
  const put = (f, i, s, swing = 0) => { const t = T[f]; if (i < 0 || i >= n) return; t.x[i] = s.x; t.z[i] = s.z; t.lift[i] = s.lift; t.yaw[i] = s.yaw; t.pitch[i] = s.pitch; t.swing[i] = swing; };
  const idx = (b) => Math.round(b / DS);
  const cur = { l: want(0, 'l'), r: want(0, 'r') };
  let at = 0; // everything before this beat is written

  // hold both feet until `to`, except for the given moves { f: { from, to, t: target, arc } }
  const write = (to, moves) => {
    for (const f of FEET) {
      const a = cur[f], m = moves[f];
      for (let i = idx(at); i < idx(to); i++) {
        if (!m) { put(f, i, a); continue; }
        const u = (i * DS - m.from) / (m.to - m.from), e = smooth(u), c = Math.max(0, Math.min(1, u));
        put(f, i, { x: mix(a.x, m.t.x, e), z: mix(a.z, m.t.z, e), yaw: a.yaw + m.t.turn * e,
          lift: mix(a.lift, m.t.lift, e) + m.arc * Math.sin(Math.PI * c) ** 1.5, pitch: mix(a.pitch, m.t.pitch, e) + (m.arc ? 16 * Math.sin(Math.PI * Math.min(1, c * 1.15)) : 0) },
        u > 0 && u < 1 ? 1 : 0);
      }
      if (m) cur[f] = { ...m.t, yaw: a.yaw + m.t.turn };
    }
    at = to;
  };
  // turn a foot the way the body turns (the short way round could go against a half turn)
  const turned = (from, to) => { let sum = 0, p = raw(from).pose.yaw; for (let i = 1; i <= 12; i++) { const y = raw(from + (to - from) * i / 12).pose.yaw; sum += wrap(y - p); p = y; } return sum; };
  // get both feet to their places for the pose at beat s
  const stepTo = (s, target) => {
    const gap = s - at; if (gap <= 1e-6) return;
    const err = {}, need = [], body = turned(at, s);
    for (const f of FEET) { const dy = wrap(target[f].yaw - cur[f].yaw); target[f].turn = Math.abs(dy) > 100 && Math.abs(body) > 60 && dy * body < 0 ? dy - 360 * Math.sign(dy) : dy; }
    for (const f of FEET) {
      const a = cur[f], t = target[f];
      err[f] = Math.hypot(t.x - a.x, t.z - a.z) + Math.abs(wrap(t.yaw - a.yaw)) * MOVE_MIN / TURN_MIN;
      if (t.air || a.air || err[f] > MOVE_MIN) need.push(f);
      else if (t.pitch !== a.pitch) need.push(f);
    }
    if (!need.length) return write(s, {});
    const go = (f, from, to) => { const d = err[f], flat = !target[f].air && !cur[f].air; return { from, to, t: target[f], arc: flat ? (d > MOVE_MIN ? Math.min(0.11, 0.045 + 0.16 * d) : 0) : flat ? 0 : 0.02 }; };
    let peak = Math.max(target.l.jump, cur.l.jump || 0); for (let b = at; b < s; b += gap / 6) peak = Math.max(peak, raw(b).pose.jump);
    if (peak > 0.03) { // a jump: both feet travel together
      const m = {}; for (const f of need) { m[f] = go(f, at, s); m[f].arc = 0; } return write(s, m);
    }
    if (need.length === 1) { const f = need[0]; return write(s, { [f]: go(f, s - Math.min(STEP, gap), s) }); }
    // both feet move: one after the other. A lifted foot comes down before the other leaves the floor; otherwise the
    // foot on the side we're travelling to leads.
    const dir = (target.l.x + target.r.x) - (cur.l.x + cur.r.x);
    let first = cur.l.air && !cur.r.air ? 'l' : cur.r.air && !cur.l.air ? 'r' : target.l.air ? 'r' : target.r.air ? 'l' : dir >= 0 ? 'l' : 'r';
    const second = first === 'l' ? 'r' : 'l', d = Math.min(STEP, gap / 2);
    write(s - d, { [first]: go(first, s - 2 * d, s - d) }); write(s, { [second]: go(second, s - d, s) });
  };
  // motion capture keeps its own footwork: pin the feet where the dancer really stood, follow the clip in between
  const clip = (from, to) => {
    const i0 = idx(from), i1 = idx(to), F = { l: [], r: [] };
    for (let i = i0; i <= i1; i++) { const r = raw(i * DS); for (const f of FEET) F[f].push(want2(r, f)); }
    for (const f of FEET) {
      const S = F[f], N = S.length, down = S.map((s, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(N - 1, i + 1)]; return s.h < 0.05 && Math.hypot(b.x - a.x, b.z - a.z) / (2 * DS) < 0.55; });
      const runs = [{ a: 0, b: 0, fixed: true }]; // starts on the spot we stepped to
      for (let i = 0; i < N; i++) if (down[i]) { let j = i; while (j + 1 < N && down[j + 1]) j++; if ((j - i) * DS >= 0.12 || j === N - 1) runs.push({ a: i, b: j }); i = j; }
      for (const r of runs) { if (r.fixed) { r.x = cur[f].x; r.z = cur[f].z; r.yaw = cur[f].yaw; r.lift = cur[f].lift; r.pitch = cur[f].pitch; continue; } const k = (r.a + r.b) >> 1; r.x = S[k].x; r.z = S[k].z; r.yaw = S[k].yaw; }
      const merged = [runs[0]]; // tiny shuffles: keep standing where we are
      for (const r of runs.slice(1)) { const p = merged[merged.length - 1]; if ((p.fixed && !p.lift && r.a * DS < 0.2) || !p.lift && Math.hypot(r.x - p.x, r.z - p.z) < 0.06 && Math.abs(wrap(r.yaw - p.yaw)) < 25) p.b = r.b; else merged.push(r); }
      const last = merged[merged.length - 1]; if (N - 1 - last.b < 0.3 / DS) last.b = N - 1;
      for (let k = 0; k < merged.length; k++) {
        const r = merged[k], q = merged[k + 1];
        for (let i = r.a; i <= r.b; i++) put(f, i0 + i, { x: r.x, z: r.z, yaw: r.yaw, lift: r.lift || 0, pitch: r.pitch || 0 });
        const end = q ? q.a : N - 1, len = end - r.b; if (len <= 0) continue;
        let top = 0; for (let i = r.b; i <= end; i++) top = Math.max(top, S[i].h);
        const far = q ? Math.hypot(q.x - r.x, q.z - r.z) : 0, extra = Math.max(0, Math.min(0.1, 0.04 + 0.16 * far) - top);
        for (let i = r.b + 1; i < end + (q ? 0 : 1); i++) { // follow the clip, bending it so it leaves and lands on the pins
          const u = smooth((i - r.b) / len), s = S[i], A = S[r.b], B = S[end];
          const cx = mix(r.x - A.x, q ? q.x - B.x : 0, u), cz = mix(r.z - A.z, q ? q.z - B.z : 0, u), cy = mix(wrap(r.yaw - A.yaw), q ? wrap(q.yaw - B.yaw) : 0, u), cl = mix((r.lift || 0) - A.h, q ? -B.h : 0, u);
          const edge = Math.sin(Math.PI * Math.min(1, (i - r.b) / len * (q ? 1 : 0.5)));
          put(f, i0 + i, { x: s.x + cx, z: s.z + cz, yaw: s.yaw + cy, lift: Math.max(0, s.h + cl) + extra * edge, pitch: s.h > 0.1 ? 15 : 8 * edge }, 1);
        }
      }
      const e = Math.min(n - 1, i1), t = T[f], s = S[N - 1];
      cur[f] = { x: t.x[e], z: t.z[e], yaw: t.yaw[e], lift: t.lift[e], pitch: t.pitch[e], air: t.lift[e] > 0.03, jump: 0 };
    }
    at = to;
  };
  const want2 = ({ pose: p, J }, f) => ({ x: J[f + 'An'][0], z: J[f + 'An'][2], h: J[f + 'An'][1] - ANKLE - Math.max(0, p.jump), yaw: p.yaw + (f === 'l' ? 1 : -1) * (p[f + 'LTw'] || 0) });

  spans.forEach((sp, k) => {
    const next = spans[k + 1];
    if (sp.mocap) {
      const t = { l: want(sp.beat, 'l'), r: want(sp.beat, 'r') };
      stepTo(sp.beat, t); // gets there on the first beat, then the clip takes over
      const end = next ? sp.end - Math.min(1, (sp.end - sp.beat) / 4) : sp.end; // leave time to step into the next move
      if (end > at) clip(at, end);
    } else for (const b of sp.keys) stepTo(b, { l: want(b, 'l'), r: want(b, 'r') });
  });
  write((n - 1) * DS + DS, {});

  for (const f of FEET) { const y = T[f].yaw; for (let i = 1; i < n; i++) y[i] = y[i - 1] + wrap(y[i] - y[i - 1]); }

  // Weight: lean the hips over the standing foot while the other one is in the air, and never outside the feet.
  const sx = new Float32Array(n), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const { J } = raw(i * DS), px = J.pelvis[0], pz = J.pelvis[2], L = T.l, R = T.r;
    const upL = L.swing[i] || L.lift[i] > 0.03, upR = R.swing[i] || R.lift[i] > 0.03;
    const mx = (L.x[i] + R.x[i]) / 2, mz = (L.z[i] + R.z[i]) / 2;
    let tx = px, tz = pz;
    if (upL !== upR) { const s = upL ? R : L; tx = mix(px, s.x[i], 0.45); tz = mix(pz, s.z[i], 0.35); }
    else if (!upL) { // both down: stay between the feet, a little off centre at most
      const wx = Math.abs(L.x[i] - R.x[i]) / 2 * 0.7 + 0.02; tx = Math.max(mx - wx, Math.min(mx + wx, px)); tz = Math.max(mz - 0.1, Math.min(mz + 0.1, pz)); }
    sx[i] = tx - px; sz[i] = tz - pz;
  }
  const blur = (a) => { const r = Math.round(0.3 / DS), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / (r * 0.45)) ** 2)), W = w.reduce((x, y) => x + y, 0), o = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += a[Math.max(0, Math.min(n - 1, i + j))] * w[j + r]; o[i] = s / W; } return o; };
  return { ds: DS, n, feet: T, shiftX: blur(sx), shiftZ: blur(sz) };
}

/** Feet + hip shift at beat b: { l: {x,z,lift,yaw,pitch}, r: {...}, shift: [x, z] } */
export function feetAt(track, b) {
  const f = Math.max(0, Math.min(track.n - 1.001, b / track.ds)), i = Math.floor(f), u = f - i, g = (a) => a[i] + (a[i + 1] - a[i]) * u, o = {};
  for (const s of FEET) { const t = track.feet[s]; o[s] = { x: g(t.x), z: g(t.z), lift: Math.max(0, g(t.lift)), yaw: g(t.yaw), pitch: g(t.pitch) }; }
  o.shift = [g(track.shiftX), g(track.shiftZ)];
  return o;
}

// ---- two-bone leg IK ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function basisQuat(x, y, z) { // rotation whose columns are x, y, z -> [x,y,z,w]
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); return [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); return [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); return [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s];
}
export const REACH = 0.992; // never lock the knee completely straight: it pops
/** Bend a leg from `hip` to `ankle`; the knee points along yaw `kneeYaw` (deg). Returns knee, ankle and bone rotations
 *  (bones point down -Y at rest, knee hinge on X: same convention as skeleton.solve). */
export function legIK(hip, ankle, L1, L2, kneeYaw) {
  let d = sub(ankle, hip), len = Math.hypot(...d); const max = (L1 + L2) * REACH, min = Math.abs(L1 - L2) + 0.12;
  const u = norm(d); if (len > max || len < min) { len = Math.max(min, Math.min(max, len)); ankle = [hip[0] + u[0] * len, hip[1] + u[1] * len, hip[2] + u[2] * len]; }
  const a = kneeYaw * Math.PI / 180, fwd = [Math.sin(a), 0.35 * Math.max(0, 1 + u[1]), Math.cos(a)], k = dot(fwd, u);
  const pole = norm([fwd[0] - u[0] * k, fwd[1] - u[1] * k, fwd[2] - u[2] * k]);
  const c = (L1 * L1 + len * len - L2 * L2) / (2 * L1 * len), s = Math.sqrt(Math.max(0, 1 - c * c));
  const knee = [0, 1, 2].map(i => hip[i] + L1 * (u[i] * c + pole[i] * s));
  const x = norm(cross(pole, u)), rot = (from, to) => { const y = norm(sub(from, to)), xx = norm(x), z = cross(xx, y); return basisQuat(xx, y, z); };
  return { knee, ankle, qUL: rot(hip, knee), qLL: rot(knee, ankle) };
}
/** How high the hip joint can be and still reach this ankle. */
export const maxHipY = (hip, ankle, L) => { const h2 = (hip[0] - ankle[0]) ** 2 + (hip[2] - ankle[2]) ** 2, m = L * REACH; return ankle[1] + Math.sqrt(Math.max(0.04, m * m - h2)); };
/** Where the ankle goes for a foot target. A raised heel pivots on the toes, raised toes pivot on the heel. */
export function ankleTarget(f, jump, heel, ankleH, footLen) {
  const p = (f.pitch + heel) * Math.PI / 180, y = f.yaw * Math.PI / 180, up = f.lift > 0.02 ? 0 : 1;
  const back = p > 0 ? footLen * (1 - Math.cos(p)) + ankleH * Math.sin(p) : 0, rise = p > 0 ? footLen * Math.sin(p) : 0;
  return [f.x + Math.sin(y) * back * up, ankleH + f.lift + jump + rise * up, f.z + Math.cos(y) * back * up];
}
/** Heel lift (deg) of a foot that carries little weight: w = 0..1 share of the body over this foot. */
export const heelLift = (w) => 24 * smooth((0.34 - w) / 0.3);
