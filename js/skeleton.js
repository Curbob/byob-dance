import { HAND_KEYS, HAND_REST } from './hands.js';
import { ANKLE, legIK, maxHipY, ankleTarget, heelLift, basisQuat } from './steps.js';
// skeleton.js — semantic pose params -> joint positions (forward kinematics), no three.js dependency.
// Figure faces +Z (toward camera). Figure's LEFT side is +X (screen right), so the dancer naturally
// mirrors the player like a dance-game coach.

export const PARAMS = [
  'rootX', 'rootZ', 'yaw', 'sway', 'jump', 'bob',      // whole body (m / deg)
  'spF', 'spS', 'spT',                                 // spine: forward lean, side lean (+ = toward own left), twist (+ = turn to own left)
  'hdN', 'hdT', 'hdR',                                 // head: nod down, tilt, turn
  'lAbd', 'lFlx', 'lTw', 'lElb',                       // left arm: abduct out/up, flex forward, twist, elbow bend
  'rAbd', 'rFlx', 'rTw', 'rElb',
  'lLAbd', 'lLFlx', 'lKnee',                           // left leg: abduct out, flex forward (kick), knee bend
  'rLAbd', 'rLFlx', 'rKnee',
  'lLTw', 'rLTw',                                      // leg twist (turn-out: + = knee/foot rotate outward)
  ...HAND_KEYS.flatMap(k => ['l' + k, 'r' + k]),       // hands (js/hands.js); only the avatars use these
];
export const REST = {
  rootX: 0, rootZ: 0, yaw: 0, sway: 0, jump: 0, bob: 0, spF: 0, spS: 0, spT: 0, hdN: 0, hdT: 0, hdR: 0,
  lAbd: 10, lFlx: 0, lTw: 0, lElb: 15, rAbd: 10, rFlx: 0, rTw: 0, rElb: 15,
  lLAbd: 4, lLFlx: 0, lKnee: 4, rLAbd: 4, rLFlx: 0, rKnee: 4, lLTw: 0, rLTw: 0,
};
for (const k of HAND_KEYS) REST['l' + k] = REST['r' + k] = HAND_REST[k];
const SWAP = [['lAbd', 'rAbd'], ['lFlx', 'rFlx'], ['lTw', 'rTw'], ['lElb', 'rElb'], ['lLAbd', 'rLAbd'], ['lLFlx', 'rLFlx'], ['lKnee', 'rKnee'], ['lLTw', 'rLTw'], ...HAND_KEYS.map(k => ['l' + k, 'r' + k])];
const NEGATE = ['rootX', 'yaw', 'sway', 'spS', 'spT', 'hdT', 'hdR'];

export function fullPose(partial) { return Object.assign({}, REST, partial); }
export function mirrorPose(p) {
  const q = Object.assign({}, p);
  for (const [a, b] of SWAP) { q[a] = p[b]; q[b] = p[a]; }
  for (const k of NEGATE) q[k] = -p[k];
  if (p.feet) { const m = (f) => ({ ...f, x: -f.x, yaw: -f.yaw }); q.feet = { l: m(p.feet.r), r: m(p.feet.l) }; }
  return q;
}
export function lerpPose(a, b, t) {
  const o = {}; for (const k of PARAMS) o[k] = a[k] + (b[k] - a[k]) * t;
  // yaw: blend the short way round (a finished spin at 360 must not un-spin to 0)
  let d = ((b.yaw - a.yaw) % 360 + 540) % 360 - 180; o.yaw = a.yaw + d * t;
  return o;
}

// ---- tiny quaternion math ----
const D = Math.PI / 180;
function qAxis(ax, deg) { const h = deg * D / 2, s = Math.sin(h); return [ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0, Math.cos(h)]; }
function qMul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
function qRot(q, v) {
  const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2];
  return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x];
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const X = 0, Y = 1, Z = 2;
const chain = (...qs) => qs.reduce(qMul);

export const BONES = { pelvisH: 0.98, spine1: 0.24, spine2: 0.24, neck: 0.09, head: 0.13, shW: 0.19, upArm: 0.29, foreArm: 0.26, hipW: 0.1, thigh: 0.45, shin: 0.44, foot: 0.13 };

/** Returns joint positions (meters, ground = y 0). If `Q` is given it also receives the world-space bone
 *  rotations ([x,y,z,w], same order as THREE.Quaternion) — used to retarget onto VRM avatars. */
export function solve(p, Q = null) {
  const B = BONES;
  const qRoot = chain(qAxis(Y, p.yaw), qAxis(Z, p.sway));
  const pelvis = [p.rootX, B.pelvisH + p.bob, p.rootZ];
  const qS1 = chain(qRoot, qAxis(Y, p.spT * 0.5), qAxis(X, p.spF * 0.5), qAxis(Z, -p.spS * 0.5));
  const mid = add(pelvis, qRot(qS1, [0, B.spine1, 0]));
  const qS2 = chain(qS1, qAxis(Y, p.spT * 0.5), qAxis(X, p.spF * 0.5), qAxis(Z, -p.spS * 0.5));
  const chest = add(mid, qRot(qS2, [0, B.spine2, 0]));
  const neck = add(chest, qRot(qS2, [0, B.neck, 0]));
  const qH = chain(qS2, qAxis(Y, p.hdR), qAxis(X, p.hdN), qAxis(Z, -p.hdT));
  const head = add(neck, qRot(qH, [0, B.head, 0.01]));
  const J = { pelvis, mid, chest, neck, head, nose: add(head, qRot(qH, [0, 0, 0.1])) };
  for (const side of ['l', 'r']) {
    const s = side === 'l' ? 1 : -1;
    const sh = add(chest, qRot(qS2, [s * B.shW, -0.03, 0]));
    const qA = chain(qS2, qAxis(Z, s * p[side + 'Abd']), qAxis(X, -p[side + 'Flx']), qAxis(Y, s * p[side + 'Tw']));
    const el = add(sh, qRot(qA, [0, -B.upArm, 0]));
    const qF = chain(qA, qAxis(X, -p[side + 'Elb']));
    const ha = add(el, qRot(qF, [0, -B.foreArm, 0]));
    const hip = add(pelvis, qRot(qRoot, [s * B.hipW, -0.04, 0]));
    const qL = chain(qRoot, qAxis(Z, s * p[side + 'LAbd']), qAxis(X, -p[side + 'LFlx']), qAxis(Y, s * (p[side + 'LTw'] || 0)));
    const kn = add(hip, qRot(qL, [0, -B.thigh, 0]));
    const qK = chain(qL, qAxis(X, p[side + 'Knee']));
    const an = add(kn, qRot(qK, [0, -B.shin, 0]));
    const qFoot = chain(qRoot, qAxis(Y, s * (p[side + 'LTw'] || 0)), qAxis(X, Math.min(0, -(p[side + 'LFlx'] - p[side + 'Knee'])) * 0.5));
    const toe = add(an, qRot(qFoot, [0, -0.03, B.foot]));
    Object.assign(J, { [side + 'Sh']: sh, [side + 'El']: el, [side + 'Ha']: ha, [side + 'Hip']: hip, [side + 'Kn']: kn, [side + 'An']: an, [side + 'Toe']: toe });
    if (Q) Object.assign(Q, { [side + 'UA']: qA, [side + 'LA']: qF, [side + 'UL']: qL, [side + 'LL']: qK, [side + 'Ft']: qFoot });
  }
  if (Q) Object.assign(Q, { root: qRoot, s1: qS1, s2: qS2, head: qH });
  // ground snap: lowest foot point touches y=0, then add jump
  const minY = Math.min(J.lAn[1], J.rAn[1], J.lToe[1], J.rToe[1]) - 0.035;
  const dy = -minY + Math.max(0, p.jump);
  for (const k in J) J[k] = [J[k][0], J[k][1] + dy, J[k][2]];
  if (p.feet) plantFeet(p, J, Q);
  if (p.arms) placeArms(p, J, Q);
  return J;
}

/**
 * Arms from a camera: p.arms = { l: [elbow x, y, hand x, y], r } relative to the shoulder, as seen from the front, in arm
 * lengths. Depth isn't in there, so bone lengths give how far an arm leaves the picture plane and the routine says which way.
 */
function placeArms(p, J, Q) {
  const B = BONES, ARM = B.upArm + B.foreArm, mul = (a, k) => a.map(v => v * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const s of ['l', 'r']) {
    const a = p.arms[s]; if (!a) continue;
    const sh = J[s + 'Sh'], u0 = sub(J[s + 'El'], sh), f0 = sub(J[s + 'Ha'], J[s + 'El']), way = (z) => Math.max(-1, Math.min(1, (z + 0.03) / 0.1));
    const aim = (x, y, len, z) => { const r = Math.hypot(x, y); return unit([x, y, r < len ? Math.sqrt(len * len - r * r) * way(z) : 0]); };
    const u = aim(a[0] * ARM, a[1] * ARM, B.upArm, u0[2]), f = aim((a[2] - a[0]) * ARM, (a[3] - a[1]) * ARM, B.foreArm, f0[2]);
    J[s + 'El'] = add(sh, mul(u, B.upArm)); J[s + 'Ha'] = add(J[s + 'El'], mul(f, B.foreArm));
    if (!Q) continue;
    // elbow hinge: across the plane of the two bones; when the arm is straight, lean on the routine's own hinge
    const ref = qRot(Q[s + 'UA'], [0, 0, 1]), bend = add(sub(f, mul(u, dot(f, u))), mul(sub(ref, mul(u, dot(ref, u))), 0.2)), x = unit(cross(mul(u, -1), unit(bend)));
    Q[s + 'UA'] = basisQuat(x, mul(u, -1), cross(x, mul(u, -1))); const fx = unit(sub(x, mul(f, dot(x, f)))); Q[s + 'LA'] = basisQuat(fx, mul(f, -1), cross(fx, mul(f, -1)));
  }
}

/** Smooth minimum: the hips sink gently as a leg runs out of length. */
const softMin = (a, b, k = 0.02) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };
/** Per-foot targets (ankle position + how far the heel is off the floor) for a pose with `feet`. */
export function footTargets(p, pelvis, ankleH = ANKLE, footLen = BONES.foot) {
  const { l, r } = p.feet, dx = l.x - r.x, dz = l.z - r.z, D2 = dx * dx + dz * dz || 1;
  const w = Math.max(0, Math.min(1, ((pelvis[0] - r.x) * dx + (pelvis[2] - r.z) * dz) / D2)); // share of the body over the left foot
  const wide = Math.min(1, Math.sqrt(D2) / 0.3), out = {};
  for (const [s, f, share] of [['l', l, w], ['r', r, 1 - w]]) {
    const heel = f.lift > 0.02 || f.pitch < -2 ? 0 : heelLift(share) * wide;
    out[s] = { at: ankleTarget(f, Math.max(0, p.jump), heel, ankleH, footLen), pitch: f.pitch + heel, yaw: f.yaw };
  }
  return out;
}
/** Bend the legs so the feet are exactly where the step plan (js/steps.js) put them. */
function plantFeet(p, J, Q) {
  const B = BONES, F = footTargets(p, J.pelvis);
  let drop = 0; for (const s of ['l', 'r']) { const top = maxHipY(J[s + 'Hip'], F[s].at, B.thigh + B.shin); drop = Math.max(drop, J[s + 'Hip'][1] - softMin(J[s + 'Hip'][1], top)); }
  for (const k in J) if (!/^[lr](An|Kn|Toe)$/.test(k)) J[k] = [J[k][0], J[k][1] - drop, J[k][2]];
  for (const s of ['l', 'r']) {
    const t = F[s], ik = legIK(J[s + 'Hip'], t.at, B.thigh, B.shin, kneeYaw(p, t, s));
    const qF = chain(qAxis(Y, t.yaw), qAxis(X, t.pitch));
    J[s + 'Kn'] = ik.knee; J[s + 'An'] = ik.ankle; J[s + 'Toe'] = add(ik.ankle, qRot(qF, [0, -0.03, B.foot]));
    if (Q) Object.assign(Q, { [s + 'UL']: ik.qUL, [s + 'LL']: ik.qLL, [s + 'Ft']: qF });
  }
}
/** Knees point between the toes and the hips, a little outwards. */
export const kneeYaw = (p, t, s) => { const d = ((t.yaw - p.yaw) % 360 + 540) % 360 - 180; return p.yaw + d * 0.6 + (s === 'l' ? 8 : -8); };

export const LIMBS = [
  ['pelvis', 'mid', 0.11], ['mid', 'chest', 0.12], ['chest', 'neck', 0.05],
  ['lSh', 'rSh', 0.06], ['lSh', 'lEl', 0.05], ['lEl', 'lHa', 0.042], ['rSh', 'rEl', 0.05], ['rEl', 'rHa', 0.042],
  ['lHip', 'rHip', 0.08], ['lHip', 'lKn', 0.068], ['lKn', 'lAn', 0.055], ['rHip', 'rKn', 0.068], ['rKn', 'rAn', 0.055],
  ['lAn', 'lToe', 0.04], ['rAn', 'rToe', 0.04],
];

/** Draw a 2D pictogram of a pose onto a canvas context (3/4 view so depth — knee lifts, crouches — reads).
 *  opts.arrows: [{path:[[x,y,z]...]}] world-space limb paths drawn as direction arrows (dance-game-style). */
export function drawPictogram(ctx, pose, w, h, color = '#fff', viewYaw = 28, opts = {}) {
  const J0 = solve(pose), cy = Math.cos(viewYaw * D), sy = Math.sin(viewYaw * D);
  const rot = ([x, y, z]) => [x * cy + z * sy, y, -x * sy + z * cy];
  const J = {}; for (const k in J0) J[k] = rot(J0[k]);
  // fit: fixed scale for a 2.25 m tall box so poses are comparable, centred on pelvis horizontally
  const sc = Math.min(h / 2.3, w / 1.6), cx = w / 2 - J.pelvis[0] * sc, base = h - 0.04 * sc;
  const P = k => [cx + J[k][0] * sc, base - J[k][1] * sc];
  const PW = (p) => { const r = rot(p); return [cx + r[0] * sc, base - r[1] * sc]; };
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // far side first, dimmer, for depth
  const far = viewYaw > 0 ? 'r' : 'l';
  const order = LIMBS.slice().sort((A, B) => (A[0][0] === far ? -1 : 0) - (B[0][0] === far ? -1 : 0));
  for (const [a, b, r] of order) {
    if ((a === 'lSh' && b === 'rSh') || (a === 'lHip' && b === 'rHip')) continue;
    ctx.globalAlpha = a[0] === far ? 0.6 : 1;
    ctx.lineWidth = Math.max(2, r * sc * 1.3);
    const pa = P(a), pb = P(b); ctx.beginPath(); ctx.moveTo(...pa); ctx.lineTo(...pb); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 0.1 * sc; const sl = P('lSh'), sr = P('rSh'), pl = P('lHip'), pr = P('rHip');
  ctx.beginPath(); ctx.moveTo(...sl); ctx.lineTo(...sr); ctx.lineTo(...pr); ctx.lineTo(...pl); ctx.closePath(); ctx.fill();
  for (const k of ['lHa', 'rHa']) { const p = P(k); ctx.beginPath(); ctx.arc(p[0], p[1], 0.045 * sc, 0, 7); ctx.fill(); }
  const hd = P('head'); ctx.beginPath(); ctx.arc(hd[0], hd[1], 0.11 * sc, 0, 7); ctx.fill();
  // direction arrows: smoothed limb path with an arrowhead at the destination
  for (const a of opts.arrows || []) {
    const pts = a.path.map(PW); if (pts.length < 2) continue;
    const col = opts.arrowColor || '#ff4fa3';
    for (const [lw, c] of [[0.075 * sc, '#000a'], [0.045 * sc, col]]) {
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, lw); ctx.beginPath(); ctx.moveTo(...pts[0]);
      for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
      const e = pts[pts.length - 1], s = pts[Math.max(0, pts.length - 3)];
      ctx.lineTo(...e); ctx.stroke();
      const ang = Math.atan2(e[1] - s[1], e[0] - s[0]), L = 0.13 * sc + (lw > 0.06 * sc ? 0.03 * sc : 0);
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(e[0] + Math.cos(ang) * L * 0.35, e[1] + Math.sin(ang) * L * 0.35);
      ctx.lineTo(e[0] + Math.cos(ang + 2.5) * L, e[1] + Math.sin(ang + 2.5) * L); ctx.lineTo(e[0] + Math.cos(ang - 2.5) * L, e[1] + Math.sin(ang - 2.5) * L); ctx.closePath(); ctx.fill();
    }
  }
}
