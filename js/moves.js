// moves.js — hand-authored move library. Angles in degrees, distances in meters.
// Convention: "own left" = figure's left = +X = screen right. Arms/legs are authored per side;
// mirror() swaps sides. Keys are [beat, partialPose]; a move loops over `beats`.
import { fullPose, mirrorPose, lerpPose, solve } from './skeleton.js';
import { EXTRA_MOVES } from './moves-extra.js';
import { hand, HAND_KEYS } from './hands.js';

// arm presets (side-agnostic: Abd, Flx, Tw, Elb)
const A = {
  down: [10, 0, 0, 15], low: [35, 0, 0, 30], side: [90, 0, 0, 5], vUp: [145, 15, 0, 5], up: [172, 5, 0, 5], upFist: [172, 5, 0, 5],
  fwd: [5, 90, 0, 5], hip: [50, -5, -90, 110], flex: [90, 0, 90, 95], clap: [-20, 42, -30, 84], clapLow: [0, 40, -90, 50],
  clapHi: [172, 10, 90, 45], chamber: [25, 10, 90, 135], across: [-25, 35, 0, 10], roof: [115, 0, 90, 80],
  push: [150, 0, 90, 20], robot: [8, 0, 0, 90], robotUp: [8, 0, 0, 150], wave: [150, 0, 0, 35],
  rollHi: [0, 85, -90, 85], rollLo: [0, 55, -90, 85], swing: [55, 20, 0, 25], diag: [150, 25, 0, 0], shimmy: [60, 10, 90, 90],
};
const L = { // leg presets: LAbd, LFlx, Knee
  stand: [4, 0, 4], out: [18, 0, 6], heel: [6, 30, 0], kneeUp: [6, 80, 95], cross: [-10, 12, 18], bend: [5, 12, 24],
  crouch: [12, 35, 70], wide: [16, 8, 20],
};
function arms(l, r) {
  const a = A[l], b = A[r];
  return { lAbd: a[0], lFlx: a[1], lTw: a[2], lElb: a[3], rAbd: b[0], rFlx: b[1], rTw: b[2], rElb: b[3], ...hand('l', l), ...hand('r', r) };
}
function legs(l, r) {
  const a = L[l], b = L[r];
  return { lLAbd: a[0], lLFlx: a[1], lKnee: a[2], rLAbd: b[0], rLFlx: b[1], rKnee: b[2] };
}
const P = (armsLR, legsLR, extra = {}) => ({ ...arms(...armsLR), ...legs(...legsLR), ...extra });

export const MOVES = [
  // ---------- energy 0: utility ----------
  { id: 'idle', name: 'Groove', cue: 'Just vibe', beats: 4, energy: 0, keys: [
    [0, P(['low', 'low'], ['stand', 'bend'], { sway: 3, rootX: 0.02, hdT: 3 })],
    [2, P(['low', 'low'], ['bend', 'stand'], { sway: -3, rootX: -0.02, hdT: -3 })],
  ] },
  { id: 'ready', name: 'Ready…', cue: 'Get in position', beats: 4, energy: 0, pose: true, keys: [
    [0, P(['hip', 'hip'], ['stand', 'out'], { hdN: -5, hdT: 6 })], [3.9, P(['hip', 'hip'], ['stand', 'out'], { hdN: -5, hdT: 6 })],
  ] },
  { id: 'poseHip', name: 'Hold!', cue: 'Freeze — hand on hip', beats: 4, energy: 0, pose: true, keys: [
    [0, P(['hip', 'vUp'], ['out', 'bend'], { spS: -8, hdT: -8, sway: -6 })], [3.9, P(['hip', 'vUp'], ['out', 'bend'], { spS: -8, hdT: -8, sway: -6 })],
  ] },
  { id: 'posePoint', name: 'Point!', cue: 'Point to the sky — hold', beats: 4, energy: 0, pose: true, keys: [
    [0, P(['hip', 'diag'], ['bend', 'out'], { sway: -8, hdN: -18, hdR: -15, spS: -6 })], [3.9, P(['hip', 'diag'], ['bend', 'out'], { sway: -8, hdN: -18, hdR: -15, spS: -6 })],
  ] },
  { id: 'finish', name: 'Star Finish', cue: 'Strike a pose!', beats: 4, energy: 0, keys: [
    [0, P(['vUp', 'vUp'], ['wide', 'wide'], { hdN: -12 })],
    [3.9, P(['vUp', 'vUp'], ['wide', 'wide'], { hdN: -12 })],
  ] },

  // ---------- energy 1 ----------
  { id: 'stepClap', name: 'Step Clap', cue: 'Step side, clap', beats: 4, energy: 1, keys: [
    [0, P(['clap', 'clap'], ['out', 'bend'], { rootX: -0.1, sway: -5, spS: 4, hdT: -4 })],
    [1, P(['low', 'low'], ['stand', 'bend'], { rootX: -0.1 })],
    [2, P(['clap', 'clap'], ['bend', 'out'], { rootX: 0.1, sway: 5, spS: -4, hdT: 4 })],
    [3, P(['low', 'low'], ['bend', 'stand'], { rootX: 0.1 })],
  ] },
  { id: 'sway', name: 'Big Sway', cue: 'Arms up, lean', beats: 4, energy: 1, keys: [
    [0, P(['vUp', 'vUp'], ['bend', 'out'], { spS: 14, sway: 6, rootX: 0.06, hdT: 8 })],
    [1, P(['up', 'up'], ['stand', 'stand'], { spS: 0 })],
    [2, P(['vUp', 'vUp'], ['out', 'bend'], { spS: -14, sway: -6, rootX: -0.06, hdT: -8 })],
    [3, P(['up', 'up'], ['stand', 'stand'], { spS: 0 })],
  ] },
  { id: 'heelTap', name: 'Heel Taps', cue: 'Hands on hips, heel out', beats: 4, energy: 1, keys: [
    [0, P(['hip', 'hip'], ['heel', 'bend'], { spF: -5, hdR: 10 })],
    [1, P(['hip', 'hip'], ['bend', 'bend'], {})],
    [2, P(['hip', 'hip'], ['bend', 'heel'], { spF: -5, hdR: -10 })],
    [3, P(['hip', 'hip'], ['bend', 'bend'], {})],
  ] },
  { id: 'shimmy', name: 'Shimmy', cue: 'Shake those shoulders', beats: 4, energy: 1, keys: [
    ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(['shimmy', 'shimmy'], ['bend', 'bend'], { spT: i % 2 ? -14 : 14, spF: 12, rootX: t < 2 ? 0.04 : -0.04, hdN: 5 })]),
  ] },
  { id: 'robot', name: 'Robot', cue: 'Stiff arms, sharp hits', beats: 4, energy: 1, feel: 'robot', keys: [
    [0, P(['robotUp', 'robot'], ['stand', 'stand'], { hdR: 25 })],
    [0.7, P(['robotUp', 'robot'], ['stand', 'stand'], { hdR: 25 })],
    [1, P(['robot', 'robotUp'], ['stand', 'stand'], { hdR: -25 })],
    [1.7, P(['robot', 'robotUp'], ['stand', 'stand'], { hdR: -25 })],
    [2, P(['robotUp', 'robotUp'], ['bend', 'bend'], { hdR: 0, yaw: 15 })],
    [2.7, P(['robotUp', 'robotUp'], ['bend', 'bend'], { yaw: 15 })],
    [3, P(['robot', 'robot'], ['stand', 'stand'], { yaw: -15 })],
    [3.7, P(['robot', 'robot'], ['stand', 'stand'], { yaw: -15 })],
  ] },

  // ---------- energy 2 ----------
  { id: 'disco', name: 'Disco Point', cue: 'Point up, then across', beats: 4, energy: 2, keys: [
    [0, P(['hip', 'diag'], ['bend', 'out'], { sway: -8, rootX: -0.05, hdR: -15, hdN: -15, spS: -6 })],
    [1, P(['hip', 'across'], ['out', 'bend'], { sway: 8, rootX: 0.05, hdR: 10, hdN: 15, spS: 6 })],
    [2, P(['hip', 'diag'], ['bend', 'out'], { sway: -8, rootX: -0.05, hdR: -15, hdN: -15, spS: -6 })],
    [3, P(['hip', 'across'], ['out', 'bend'], { sway: 8, rootX: 0.05, hdR: 10, hdN: 15, spS: 6 })],
  ] },
  { id: 'roof', name: 'Raise the Roof', cue: 'Push it up!', beats: 4, energy: 2, keys: [
    ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(i % 2 ? ['push', 'push'] : ['roof', 'roof'], i % 2 ? ['stand', 'stand'] : ['bend', 'bend'], { spS: t < 2 ? 6 : -6, rootX: t < 2 ? 0.05 : -0.05, hdN: i % 2 ? -10 : 0 })]),
  ] },
  { id: 'armRoll', name: 'Arm Roll', cue: 'Roll it in front', beats: 4, energy: 2, keys: [
    ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(i % 2 ? ['rollLo', 'rollHi'] : ['rollHi', 'rollLo'], ['bend', 'bend'], { spS: t < 2 ? 10 : -10, rootX: t < 2 ? 0.05 : -0.05, spF: 8 })]),
  ] },
  { id: 'reach', name: 'Reach Up', cue: 'Reach, switch!', beats: 4, energy: 2, keys: [
    [0, P(['up', 'fwd'], ['out', 'bend'], { spS: 8, hdN: -12, rootX: 0.05 })],
    [1, P(['fwd', 'up'], ['bend', 'out'], { spS: -8, hdN: -12, rootX: -0.05 })],
    [2, P(['up', 'fwd'], ['out', 'bend'], { spS: 8, hdN: -12, rootX: 0.05 })],
    [3, P(['vUp', 'vUp'], ['bend', 'bend'], { hdN: -15 })],
  ] },
  { id: 'grapevine', name: 'Grapevine', cue: 'Travel side to side', beats: 8, energy: 2, keys: [
    [0, P(['swing', 'swing'], ['stand', 'stand'], { rootX: 0.0 })],
    [1, P(['low', 'low'], ['cross', 'bend'], { rootX: -0.16, spS: -5 })],
    [2, P(['swing', 'swing'], ['bend', 'out'], { rootX: -0.32 })],
    [3, P(['clap', 'clap'], ['out', 'bend'], { rootX: -0.34, hdT: -6 })],
    [4, P(['swing', 'swing'], ['stand', 'stand'], { rootX: -0.32 })],
    [5, P(['low', 'low'], ['bend', 'cross'], { rootX: -0.16, spS: 5 })],
    [6, P(['swing', 'swing'], ['out', 'bend'], { rootX: 0.0 })],
    [7, P(['clap', 'clap'], ['bend', 'out'], { rootX: 0.02, hdT: 6 })],
  ] },
  { id: 'kneeLift', name: 'Knee Clap', cue: 'Knee up, clap under', beats: 4, energy: 2, keys: [
    [0, P(['clapLow', 'clapLow'], ['stand', 'kneeUp'], { spF: 10, hdN: 15 })],
    [1, P(['vUp', 'vUp'], ['stand', 'stand'], {})],
    [2, P(['clapLow', 'clapLow'], ['kneeUp', 'stand'], { spF: 10, hdN: 15 })],
    [3, P(['vUp', 'vUp'], ['stand', 'stand'], {})],
  ] },
  { id: 'airplane', name: 'Airplane', cue: 'Wings out, tilt', beats: 4, energy: 2, keys: [
    [0, P(['side', 'side'], ['bend', 'out'], { spS: 24, yaw: 10, rootX: 0.06, hdT: 10 })],
    [1, P(['side', 'side'], ['stand', 'stand'], { spS: 0 })],
    [2, P(['side', 'side'], ['out', 'bend'], { spS: -24, yaw: -10, rootX: -0.06, hdT: -10 })],
    [3, P(['side', 'side'], ['stand', 'stand'], { spS: 0 })],
  ] },
  { id: 'clapHigh', name: 'Clap High', cue: 'Clap above your head', beats: 4, energy: 2, keys: [
    ...[0, 1, 2, 3].map((t, i) => [t, P(i % 2 ? ['vUp', 'vUp'] : ['clapHi', 'clapHi'], t < 2 ? ['bend', 'out'] : ['out', 'bend'], { rootX: t < 2 ? 0.06 : -0.06, hdN: -15 })]),
  ] },

  // ---------- energy 3 ----------
  { id: 'jacks', name: 'Jumping Jacks', cue: 'Jump out, jump in', beats: 4, energy: 3, keys: [
    [0, P(['down', 'down'], ['stand', 'stand'], {})],
    [0.5, P(['side', 'side'], ['stand', 'stand'], { jump: 0.12 })],
    [1, P(['up', 'up'], ['wide', 'wide'], {})],
    [1.5, P(['side', 'side'], ['stand', 'stand'], { jump: 0.12 })],
    [2, P(['down', 'down'], ['stand', 'stand'], {})],
    [2.5, P(['side', 'side'], ['stand', 'stand'], { jump: 0.12 })],
    [3, P(['up', 'up'], ['wide', 'wide'], {})],
    [3.5, P(['side', 'side'], ['stand', 'stand'], { jump: 0.12 })],
  ] },
  { id: 'punch', name: 'Power Punch', cue: 'Punch the sky', beats: 4, energy: 3, keys: [
    [0, P(['chamber', 'upFist'], ['wide', 'wide'], { hdN: -15, spS: -6 })],
    [0.5, P(['chamber', 'chamber'], ['crouch', 'crouch'], { spF: 10 })],
    [1, P(['upFist', 'chamber'], ['wide', 'wide'], { hdN: -15, spS: 6 })],
    [1.5, P(['chamber', 'chamber'], ['crouch', 'crouch'], { spF: 10 })],
    [2, P(['chamber', 'upFist'], ['wide', 'wide'], { hdN: -15, spS: -6 })],
    [2.5, P(['chamber', 'chamber'], ['crouch', 'crouch'], { spF: 10 })],
    [3, P(['upFist', 'upFist'], ['wide', 'wide'], { hdN: -20, jump: 0.08 })],
    [3.5, P(['chamber', 'chamber'], ['crouch', 'crouch'], { spF: 10 })],
  ] },
  { id: 'jumpClap', name: 'Jump & Clap', cue: 'Crouch, clap, jump!', beats: 4, energy: 3, keys: [
    [0, P(['clapLow', 'clapLow'], ['crouch', 'crouch'], { spF: 25, hdN: 10 })],
    [1, P(['vUp', 'vUp'], ['wide', 'wide'], { jump: 0.18, hdN: -15 })],
    [2, P(['clapLow', 'clapLow'], ['crouch', 'crouch'], { spF: 25, hdN: 10 })],
    [3, P(['vUp', 'vUp'], ['wide', 'wide'], { jump: 0.18, hdN: -15 })],
  ] },
  { id: 'runningMan', name: 'Running Man', cue: 'Knee up, slide back', beats: 4, energy: 3, keys: [
    [0, P(['flex', 'swing'], ['kneeUp', 'bend'], { spF: 8 })],
    [0.5, P(['swing', 'swing'], ['bend', 'bend'], { bob: -0.02 })],
    [1, P(['swing', 'flex'], ['bend', 'kneeUp'], { spF: 8 })],
    [1.5, P(['swing', 'swing'], ['bend', 'bend'], { bob: -0.02 })],
    [2, P(['flex', 'swing'], ['kneeUp', 'bend'], { spF: 8 })],
    [2.5, P(['swing', 'swing'], ['bend', 'bend'], { bob: -0.02 })],
    [3, P(['swing', 'flex'], ['bend', 'kneeUp'], { spF: 8 })],
    [3.5, P(['swing', 'swing'], ['bend', 'bend'], { bob: -0.02 })],
  ] },

  // ---------- flowing moves (spline "flow" feel) ----------
  { id: 'twist', name: 'The Twist', cue: 'Twist those hips', beats: 4, energy: 1, feel: 'flow', keys: [
    ...[0, 1, 2, 3].map(t => [t, P(['shimmy', 'shimmy'], ['bend', 'bend'], { yaw: t % 2 ? -22 : 22, spT: t % 2 ? 26 : -26, bob: -0.03, rootX: t < 2 ? 0.03 : -0.03, lKnee: t % 2 ? 30 : 18, rKnee: t % 2 ? 18 : 30 })]),
  ] },
  { id: 'hipRoll', name: 'Hip Roll', cue: 'Circle the hips', beats: 4, energy: 1, feel: 'flow', keys: [
    [0, P(['wave', 'wave'], ['bend', 'bend'], { rootX: 0.07, sway: 8, spS: -10, hdT: -5 })],
    [1, P(['wave', 'wave'], ['bend', 'bend'], { rootZ: 0.06, spF: -8, hdN: 8 })],
    [2, P(['wave', 'wave'], ['bend', 'bend'], { rootX: -0.07, sway: -8, spS: 10, hdT: 5 })],
    [3, P(['wave', 'wave'], ['bend', 'bend'], { rootZ: -0.05, spF: 10, hdN: -6 })],
  ] },
  { id: 'snake', name: 'Snake Arms', cue: 'Ripple your arms', beats: 4, energy: 1, feel: 'flow', keys: [
    [0, P(['side', 'side'], ['out', 'bend'], { lTw: 90, lElb: 45, rTw: -90, rElb: 45, spS: 8, rootX: 0.05 })],
    [1, P(['side', 'side'], ['bend', 'bend'], { lTw: -90, lElb: 45, rTw: 90, rElb: 45, lAbd: 75, rAbd: 105, spS: -4 })],
    [2, P(['side', 'side'], ['bend', 'out'], { lTw: 90, lElb: 45, rTw: -90, rElb: 45, spS: -8, rootX: -0.05 })],
    [3, P(['side', 'side'], ['bend', 'bend'], { lTw: -90, lElb: 45, rTw: 90, rElb: 45, lAbd: 105, rAbd: 75, spS: 4 })],
  ] },
  { id: 'bodyWave', name: 'Body Wave', cue: 'Roll chest to knees', beats: 4, energy: 2, feel: 'flow', keys: [
    [0, P(['vUp', 'vUp'], ['stand', 'stand'], { spF: -12, hdN: -12 })],
    [1, P(['fwd', 'fwd'], ['bend', 'bend'], { spF: 18, hdN: 10, lKnee: 40, rKnee: 40, lLFlx: 20, rLFlx: 20 })],
    [2, P(['low', 'low'], ['bend', 'bend'], { spF: 6, rootZ: 0.04 })],
    [3, P(['up', 'up'], ['stand', 'stand'], { spF: -8, hdN: -15 })],
  ] },
  { id: 'sideKick', name: 'Side Kick', cue: 'Kick out to the side', beats: 4, energy: 2, keys: [
    [0, P(['side', 'side'], ['stand', 'out'], { rLAbd: 42, rKnee: 6, spS: 14, hdT: 6 })],
    [1, P(['clap', 'clap'], ['bend', 'bend'], {})],
    [2, P(['side', 'side'], ['out', 'stand'], { lLAbd: 42, lKnee: 6, spS: -14, hdT: -6 })],
    [3, P(['clap', 'clap'], ['bend', 'bend'], {})],
  ] },
  { id: 'spin', name: 'Spin!', cue: 'Turn all the way round', beats: 4, energy: 2, feel: 'flow', spin: [0, 2], keys: [
    [0, P(['chamber', 'chamber'], ['bend', 'bend'], { hdN: 5 })],
    [1, P(['chamber', 'chamber'], ['stand', 'bend'], {})],
    [2, P(['vUp', 'vUp'], ['out', 'bend'], { hdN: -12 })],
    [3, P(['diag', 'hip'], ['bend', 'out'], { sway: 6, hdN: -10 })],
  ] },
  { id: 'charleston', name: 'Charleston', cue: 'Kick front, step back', beats: 4, energy: 2, keys: [
    [0, P(['swing', 'fwd'], ['bend', 'heel'], { rLFlx: 50, rKnee: 0, lFlx: -30, spF: -6 })],
    [1, P(['fwd', 'swing'], ['bend', 'stand'], { rLFlx: -25, rKnee: 30, rFlx: -30, spF: 12 })],
    [2, P(['swing', 'fwd'], ['bend', 'heel'], { rLFlx: 50, rKnee: 0, lFlx: -30, spF: -6 })],
    [3, P(['fwd', 'swing'], ['bend', 'stand'], { rLFlx: -25, rKnee: 30, rFlx: -30, spF: 12 })],
  ] },
  { id: 'lasso', name: 'Lasso', cue: 'Swing it overhead, gallop', beats: 4, energy: 3, feel: 'flow', keys: [
    ...[0, 1, 2, 3].map(t => [t, P(['hip', 'up'], t % 2 ? ['bend', 'stand'] : ['stand', 'bend'], { rFlx: [30, 0, -30, 0][t], rAbd: [160, 175, 160, 145][t], rTw: [0, 60, 0, -60][t], rElb: 25, jump: t % 2 ? 0.05 : 0, bob: t % 2 ? 0 : -0.03, hdN: -10, sway: t % 2 ? 4 : -4 })]),
  ] },
];

// simple arm-led moves from the shared move list
MOVES.push(...EXTRA_MOVES);

// precompute full poses
function prepare(m) {
  m.full = m.keys.map(([t, p]) => [t, fullPose(p)]);
  // signature pose for pictograms: the key that is furthest from rest
  let best = 0, bi = 0;
  m.full.forEach(([, p], i) => { const d = Math.abs(p.lAbd - 10) + Math.abs(p.rAbd - 10) + Math.abs(p.lFlx) + Math.abs(p.rFlx) + 2 * Math.abs(p.lLFlx) + 2 * Math.abs(p.rLFlx) + Math.abs(p.spS) * 2; if (d > best) { best = d; bi = i; } });
  m.sig = bi;
  // uniform key spacing (mocap) -> O(1) key lookup
  const dt = m.full.length > 1 ? m.full[1][0] - m.full[0][0] : 0;
  m.uniformDt = m.full.length > 8 && m.full.every(([t], i) => Math.abs(t - i * dt) < 1e-3) ? dt : 0;
}
MOVES.forEach(prepare);
export const MOVE_BY_ID = Object.fromEntries(MOVES.map(m => [m.id, m]));

// ---- difficulty (1 easy .. 3 hard) ----
// hand-made: rated by hand (coordination, footwork, turns). mocap: speed percentile + freestyle + footwork/turn/jump.
const HAND_DIFF = { stepClap: 1, sway: 1, heelTap: 1, clapHigh: 1, airplane: 1, reach: 1, disco: 1.3, kneeLift: 1.5, shimmy: 1.6, robot: 1.6,
  roof: 1.4, armRoll: 1.5, twist: 1.7, hipRoll: 1.8, snake: 2, sideKick: 1.8, jacks: 1.7, punch: 1.8, jumpClap: 2, lasso: 2.2,
  grapevine: 2.3, runningMan: 2.6, bodyWave: 2.5, spin: 2.6, charleston: 2.7,
  // moves-extra.js (simple arm-led moves)
  pointSide: 1, pointFwd: 1, pointLow: 1.1, pointCross: 1.4, skyPoint: 1.2, bowPull: 1.5, fistPump: 1.1,
  sidePunch: 1.6, pushFront: 1.2, pushSide: 1.5, pushDown: 1, helloWave: 1, wiper: 1.2, rainbow: 1.3,
  openClose: 1.1, xBlock: 1.2, shrug: 1, vCheer: 1, birdFlap: 1.2, windmill: 1.6, armCircles: 1.5, sideClap: 1.3,
  heartReach: 1.2, handsHead: 1, elbowUp: 1.3, shoutOut: 1.4, lookout: 1.1, frameFace: 1.3, listen: 1.2,
  thumbOver: 1.3, chickenWing: 1.5, swim: 2, lawnmower: 2.1, sprinkler: 2.2, churn: 1.3, paddle: 1.3, scoop: 1.7,
  lowReach: 1.5, thighSlap: 1.3, hipBump: 1.4, muscle: 1.3 };
for (const m of MOVES) m.difficulty = m.pose || m.energy === 0 ? 1 : (HAND_DIFF[m.id] ?? 2);
function rateMocap() {
  const mc = MOVES.filter(m => m.mocap), sp = mc.map(m => m.tags.speed).sort((a, b) => a - b);
  const pct = (v) => sp.findIndex(x => x >= v) / Math.max(1, sp.length - 1);
  for (const m of mc) {
    const d = 1 + 1.3 * pct(m.tags.speed) + (m.style === 'advanced' ? 0.45 : 0) + (['turn', 'footwork', 'jump'].includes(m.tags.dom) ? 0.35 : 0) + (m.tags.turn > 120 ? 0.25 : 0);
    m.difficulty = +Math.min(3, d).toFixed(2);
  }
}
export const LEVELS = {
  easy: { max: 1.6, steps: 2, vocab: 5, label: 'Easy' },
  normal: { max: 2.3, prefMin: 1.45, steps: 3, vocab: 7, label: 'Normal' },
  hard: { max: 3, min: 2.0, steps: 5, vocab: 12, label: 'Hard' },
};

/**
 * Steps = number of distinct key poses in what actually plays (first ≤4 beats): find the moments where
 * hands+feet settle (speed minima), then merge poses that look alike (≤12 cm mean limb distance).
 * A step-touch is 2, a clap–point–clap 2–3, a freestyle mocap phrase often 4–6.
 */
const STEP_J = ['lHa', 'rHa', 'lEl', 'rEl', 'lAn', 'rAn', 'lKn', 'rKn'];
export function moveSteps(m) {
  const len = Math.min(4, m.beats), N = Math.max(8, Math.round(len * 12)), J = [];
  for (let i = 0; i <= N; i++) J.push(solve(sampleMove(m, (i / N) * len * 0.999, false)));
  const sp = []; for (let i = 1; i <= N; i++) { let s = 0; for (const k of STEP_J) s += Math.hypot(J[i][k][0] - J[i - 1][k][0], J[i][k][1] - J[i - 1][k][1], J[i][k][2] - J[i - 1][k][2]); sp.push(s); }
  const mean = sp.reduce((a, b) => a + b, 0) / sp.length;
  if (mean < 1e-4) return 1;
  const keys = [0];
  for (let i = 1; i < sp.length - 1; i++) if (sp[i] <= sp[i - 1] && sp[i] <= sp[i + 1] && sp[i] < 0.6 * mean && i - keys[keys.length - 1] >= 5) keys.push(i);
  const dist = (a, b) => STEP_J.reduce((s, k) => s + Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1], a[k][2] - b[k][2]), 0) / STEP_J.length;
  const reps = []; for (const i of keys) if (!reps.some(r => dist(r, J[i]) < 0.12)) reps.push(J[i]);
  return Math.max(1, reps.length);
}
/** lazily computed + cached (module load order: sampleMove's tables aren't ready at this point) */
export function stepsOf(m) { if (m.steps == null) m.steps = moveSteps(m); return m.steps; }

/**
 * How busy a move is to follow, over its first 4 beats: arm direction changes per beat, hand travel (m/beat per
 * hand) and foot travel (m/beat). Small wobbles under 14 cm don't count as a direction change.
 */
export function busyness(m) {
  if (m.busy) return m.busy;
  const len = Math.min(4, m.beats), N = Math.round(len * 16), J = [];
  for (let i = 0; i <= N; i++) J.push(solve(sampleMove(m, (i / N) * len * 0.999, false)));
  let travel = 0, turns = 0, foot = 0;
  for (const h of ['lHa', 'rHa']) {
    let acc = [0, 0, 0], last = null;
    for (let i = 1; i <= N; i++) {
      const s = J[i][h].map((v, j) => (v - J[i].chest[j]) - (J[i - 1][h][j] - J[i - 1].chest[j]));
      travel += Math.hypot(...s); acc = acc.map((v, j) => v + s[j]);
      const L = Math.hypot(...acc); if (L < 0.14) continue;
      const u = acc.map(v => v / L); if (last && u[0] * last[0] + u[1] * last[1] + u[2] * last[2] < 0.3) turns++;
      last = u; acc = [0, 0, 0];
    }
  }
  for (const f of ['lAn', 'rAn']) for (let i = 1; i <= N; i++) foot += Math.hypot(...J[i][f].map((v, j) => v - J[i - 1][f][j]));
  return (m.busy = { turns: turns / len, travel: travel / len / 2, foot: foot / len });
}
// hand-made moves that are hard to copy from a screen: Hard only
const TRICKY = new Set(['charleston', 'runningMan', 'snake', 'bodyWave', 'lawnmower', 'shimmy', 'swim', 'grapevine', 'armRoll']);
/** True when a player can't be expected to follow this move at this level. A 'keep' verdict in the gallery overrides it. */
export function tooBusy(m, level = 'normal') {
  if (!m.mocap) return level !== 'hard' && TRICKY.has(m.id);
  const b = busyness(m), hard = level === 'hard';
  return b.turns > (hard ? 1.5 : 1) || b.travel > 0.9 || b.foot > (hard ? 1.2 : 0.8) || stepsOf(m) > (hard ? 3 : 2);
}

const ARM_KEYS = ['lAbd', 'lFlx', 'lTw', 'lElb', 'rAbd', 'rFlx', 'rTw', 'rElb', ...HAND_KEYS.flatMap(k => ['l' + k, 'r' + k])];
/**
 * Combine two moves: footwork/groove (legs, hips, spine, travel) from `base`, arm pattern from `donor`.
 * Lets a feet-only mocap clip become a dance-game-style arm-led move without losing its real groove.
 */
export function makeCombo(base, donor) {
  const id = base.id + '+' + donor.id;
  if (MOVE_BY_ID[id]) return MOVE_BY_ID[id];
  const m = {
    id, name: donor.name + ' · ' + base.name.replace(/\s*\d+$/, ''), cue: donor.cue + (base.cue ? ' — ' + base.cue.toLowerCase() : ''),
    combo: [base, donor], beats: base.beats, energy: Math.max(base.energy, donor.energy), feel: base.feel,
    difficulty: +Math.min(3, Math.max(base.difficulty, donor.difficulty) + 0.15).toFixed(2),
    mocap: base.mocap, genre: base.genre, tags: base.tags ? { ...base.tags } : undefined, srcBpm: base.srcBpm,
  };
  const N = 8; m.full = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * m.beats * 0.999; return [t, sampleMove(m, t, false)]; });
  let best = 0, bi = 0;
  m.full.forEach(([, p], i) => { const d = Math.abs(p.lAbd - 10) + Math.abs(p.rAbd - 10) + Math.abs(p.lFlx) + Math.abs(p.rFlx) + 2 * Math.abs(p.lLFlx) + 2 * Math.abs(p.rLFlx); if (d > best) { best = d; bi = i; } });
  m.sig = bi;
  MOVE_BY_ID[id] = m;
  return m;
}

/**
 * Arm activity: how far the hands travel relative to the chest per beat (m/beat), plus how far the hands get
 * from their hanging rest spot on average (reach, m). Dance-game moves are arm-led: a clip whose hands just
 * swing at the sides scores low even if the feet are busy.
 */
export function armActivity(m) {
  if (m.armAct != null) return m.armAct;
  const len = Math.min(4, m.beats), N = 24; let travel = 0, reach = 0, prev = null;
  const rest = solve(fullPose({}));
  const rel = (J, k) => [J[k][0] - J.chest[0], J[k][1] - J.chest[1], J[k][2] - J.chest[2]];
  const R = { lHa: rel(rest, 'lHa'), rHa: rel(rest, 'rHa') };
  for (let i = 0; i <= N; i++) {
    const J = solve(sampleMove(m, (i / N) * len * 0.999, false)), cur = { lHa: rel(J, 'lHa'), rHa: rel(J, 'rHa') };
    for (const k of ['lHa', 'rHa']) {
      reach += Math.hypot(...cur[k].map((v, j) => v - R[k][j])) / (2 * (N + 1));
      if (prev) travel += Math.hypot(...cur[k].map((v, j) => v - prev[k][j])) / 2;
    }
    prev = cur;
  }
  m.armReach = +reach.toFixed(3);
  return (m.armAct = +(travel / len).toFixed(3));
}

/** Load mocap-derived moves (data/mocap-moves.json) and register them. Returns the loaded list. */
export let MOCAP_INFO = null;
export async function loadMocap(url = 'data/mocap-moves.json') {
  if (MOCAP_INFO) return MOVES.filter(m => m.mocap);
  const d = await (await fetch(url)).json();
  for (const m of d.moves) { prepare(m); MOVES.push(m); MOVE_BY_ID[m.id] = m; }
  rateMocap();
  MOCAP_INFO = { source: d.source, attribution: d.attribution, count: d.moves.length };
  return d.moves;
}

const ease = u => 0.5 - 0.5 * Math.cos(Math.PI * u);
// Tangent scale per feel: 0 = stop at every key (old robotic look), 1 = full Catmull-Rom flow.
const FEEL = { robot: 0, hit: 0.45, groove: 0.7, flow: 1 };
// Snap: how much each feel waits on a pose and then hits the next one (1 = full effect of the Snap slider).
const SNAP = { robot: 0, hit: 1, groove: 0.75, flow: 0.3 };
const HIT_KEYS = ['lAbd', 'lFlx', 'lElb', 'rAbd', 'rFlx', 'rElb', 'spS', 'spT', 'hdR', 'hdT'];
/** Re-time one key-to-key segment: linger near the old pose, then travel fast and arrive on the key. */
function snapU(u, amt, h) {
  const wait = 0.42 * Math.min(1, h), v = Math.max(0, (u - wait) / (1 - wait));
  return u + (v * v * (3 - 2 * v) - u) * amt;
}
/** The last key pose of a move that is cut off after `beats` (hand-made moves only). */
export const lastKey = (m, beats) => { let k = 0; for (const [t] of m.full) if (t < Math.min(beats, m.beats) - 1e-6) k = t; return k; };
/** Sample a move at local beat t (loops). After `holdFrom` it stays on the key pose it has reached. `snap` 0..1 adds hit-and-settle timing to hand-made moves. Cubic Hermite through the keys, so limbs keep momentum between hits. */
export function sampleMove(move, t, mirror = false, snap = 0, holdFrom = Infinity) {
  if (move.combo) { // layered move: legs/body from the base clip, arms from the donor (donor loops / holds itself)
    const p = sampleMove(move.combo[0], t, false, snap, holdFrom), a = sampleMove(move.combo[1], t, false, snap, holdFrom);
    for (const k of ARM_KEYS) p[k] = a[k];
    return mirror ? mirrorPose(p) : p;
  }
  const n = move.beats, ks = move.full, K = ks.length;
  // mocap clips don't loop cleanly: hold the last frame instead of wrapping (crossfades read past the end)
  if (move.mocap) t = Math.max(0, Math.min(ks[K - 1][0], t)); else t = ((t % n) + n) % n;
  let i = K - 1;
  if (move.uniformDt) i = Math.min(K - 1, Math.floor(t / move.uniformDt));
  else for (let k = 0; k < K; k++) if (ks[k][0] <= t) i = k;
  const at = (j) => { const w = Math.floor(j / K), r = ((j % K) + K) % K; return [ks[r][0] + w * n, ks[r][1]]; };
  const [t0, p0] = at(i), [tm, pm] = at(i - 1); let [t1, p1] = at(i + 1), [t2, p2] = at(i + 2);
  // the move is about to hand over: settle on this pose instead of starting back towards our own first key
  if (t0 >= holdFrom - 1e-6) { p1 = p0.jump ? { ...p0, jump: 0 } : p0; p2 = p1; } // (a jump still comes down)
  const h = (t1 - t0) || 1, amt = move.mocap ? 0 : snap * SNAP[move.feel || 'groove'], raw = (t - t0) / h, u = amt ? snapU(raw, amt, h) : raw;
  let p;
  const tension = FEEL[move.feel || 'groove'];
  if (tension === 0) p = lerpPose(p0, p1, ease(u));
  else {
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    p = {};
    for (const k in p0) {
      const m0 = tension * (p1[k] - pm[k]) / ((t1 - tm) || 1) * h, m1 = tension * (p2[k] - p0[k]) / ((t2 - t0) || 1) * h;
      p[k] = h00 * p0[k] + h10 * m0 + h01 * p1[k] + h11 * m1;
    }
    if (amt) {
      // jumps follow gravity, not the snap timing
      if (p0.jump || p1.jump) p.jump = p0.jump + (p1.jump - p0.jump) * ease(Math.max(0, Math.min(1, raw)));
      // follow-through: limbs carry a little past the pose they just hit, then settle back
      const tau = (t - t0) / (0.45 * Math.min(1, h));
      if (tau < 1) { const os = 0.07 * amt * Math.min(1, t0 - tm) * Math.sin(Math.PI * tau) ** 2 * (1 - tau * 0.5); for (const k of HIT_KEYS) p[k] += os * Math.max(-90, Math.min(90, p0[k] - pm[k])); }
    }
  }
  if (move.spin) { // full turn between spin[0]..spin[1] beats (yaw wraps, so no un-spin at loop)
    const [s0, s1] = move.spin;
    if (t >= s0 && t <= s1) p.yaw += 360 * ease((t - s0) / (s1 - s0));
  }
  return mirror ? mirrorPose(p) : p;
}
export function signaturePose(move, mirror = false) { const p = move.full[move.sig][1]; return mirror ? mirrorPose(p) : p; }

/**
 * Direction arrows for a cue card: for the hands/feet that travel most during the move (over `beats`),
 * return their world-space path from the move's start to where they end up furthest away
 * ("go from here to there"). Paths are ready for drawPictogram's `arrows` option.
 */
const ARROW_CACHE = new Map();
/** returns { pose, arrows:[{joint, path:[[x,y,z]...]}] } — pose = where the main limb ends up (card shows this) */
export function moveArrows(move, mirror = false, beats = move.beats) {
  const key = move.id + mirror + beats; if (ARROW_CACHE.has(key)) return ARROW_CACHE.get(key);
  const N = 16, len = Math.min(beats, move.beats) * 0.999, poses = [], samples = [];
  for (let i = 0; i <= N; i++) { const p = sampleMove(move, (i / N) * len, mirror); poses.push(p); samples.push(solve(p)); }
  const LIMBS = [['lHa', 0.22], ['rHa', 0.22], ['lAn', 0.14], ['rAn', 0.14]];
  const disp = (k, i) => { const a = samples[0][k], b = samples[i][k]; return Math.hypot(b[0] - a[0], b[1] - a[1]); };
  // the moment the most-travelling limb is furthest from its start
  let best = 0, endI = N;
  for (const [k] of LIMBS) for (let i = 2; i <= N; i++) if (disp(k, i) > best) { best = disp(k, i); endI = i; }
  const arrows = LIMBS.filter(([k, min]) => disp(k, endI) >= min).map(([k]) => ({ joint: k, far: disp(k, endI), path: samples.slice(0, endI + 1).map(J => J[k]) }))
    .sort((a, b) => b.far - a.far).slice(0, 2);
  const res = { pose: best > 0.15 ? poses[endI] : signaturePose(move, mirror), arrows: best > 0.15 ? arrows : [] };
  ARROW_CACHE.set(key, res); return res;
}
