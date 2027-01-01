// moves-extra.js — simple, arm-led moves (1–2 key poses, big readable shapes).
// Same format and conventions as MOVES in moves.js: angles in degrees, "own left" = +X, keys [beat, partialPose]
// loop over `beats`; arm tuple [Abd, Flx, Tw, Elb], leg tuple [LAbd, LFlx, Knee]. Only generic, individual moves
// (points, punches, waves, claps, pushes …) — no routine or sequence from any song is encoded here.

import { hand } from './hands.js';

// arm presets (side-agnostic). The first block is copied from moves.js; the second block is new (hand targets
// solved by brute-force FK search, then checked for hand/head/torso clearance with tools/extra-moves-check.mjs).
const A = {
  down: [10, 0, 0, 15], low: [35, 0, 0, 30], side: [90, 0, 0, 5], vUp: [145, 15, 0, 5], up: [172, 5, 0, 5], upFist: [172, 5, 0, 5],
  fwd: [5, 90, 0, 5], hip: [50, -5, -90, 110], flex: [90, 0, 90, 95], clap: [-20, 42, -30, 84], clapLow: [0, 40, -90, 50],
  clapHi: [172, 10, 90, 45], chamber: [25, 10, 90, 135], across: [-25, 35, 0, 10], roof: [115, 0, 90, 80],
  push: [150, 0, 90, 20], wave: [150, 0, 0, 35], swing: [55, 20, 0, 25], diag: [150, 25, 0, 0],
  // --- new ---
  point: [90, 8, 0, 0],            // straight out to the side
  pointFwd: [42, 62, 0, 0],        // forward and a little out (a straight-at-camera arm vanishes in 3/4 view)
  pointLow: [42, 28, 0, 0],        // diagonal down and out
  pointUp: [178, 12, 0, 0],        // straight up
  lowV: [38, 8, 0, 4],             // cheer low V
  open: [55, 22, 0, 18],           // low and open, palms up (shrug)
  tee: [92, 12, 0, 6],             // T arms
  crossPt: [85, 130, 0, 0],        // straight arm pointing across the chest to the other side
  xArm: [-35, 55, -90, 90],        // forearm across the chest (X block)
  heart: [15, 35, -45, 135],       // hand on the heart
  headTop: [160, 10, 90, 90],      // hand on top of the head
  headBack: [125, -15, 90, 130],   // hand behind the head, elbow high
  mouth: [40, 90, 0, 120],         // hand cupped at the mouth
  salute: [150, 20, 75, 100],      // hand shading the eyes
  ear: [130, 0, 90, 120],          // hand cupped at the ear
  frame: [125, 45, 90, 120],       // hand beside the face
  guard: [0, 70, -30, 120],        // fist at the chin
  jab: [20, 118, 0, 4],            // punch forward and up (a level punch vanishes in 3/4 view)
  jabSide: [88, 10, 0, 4],         // punch out to the side
  upcut: [-5, 75, -30, 85],        // uppercut finish, fist at face height in front
  hiChamber: [40, 0, 15, 150],     // fist pulled in by the ribs
  wing: [60, 10, -15, 150],        // hand in the armpit, elbow out (chicken wing)
  wingUp: [115, 10, -15, 150],     // same, elbow flapped up
  wingDn: [40, 10, -15, 150],      // elbow tucked down
  thumb: [90, -10, 90, 140],       // thumb over the shoulder
  swimF: [180, 40, 30, 10],        // stroke: reach up and forward
  swimB: [-15, -30, 75, 45],       // stroke: pull down and back
  churnHi: [-5, 45, -45, 95],      // fist in front of the belly, high
  churnLo: [0, 30, -45, 85],       // fist in front of the belly, low
  churnBot: [5, 18, -45, 70],      // fist below the belly (bottom of the churn)
  churnXHi: [-30, 40, -75, 45],    // churn off to the other side: this (crossing) fist on top
  churnXLo: [-35, 30, -45, 20],    //   … pumped down
  churnNHi: [5, 15, -15, 65],      // churn on this side: this fist below
  churnNLo: [-5, 35, 0, 0],        //   … pumped down
  padTop: [45, 95, -15, 85],       // paddle: top hand across the chest
  padBot: [45, -20, -30, 80],      // paddle: bottom hand low on this side, pulling back
  pushF: [22, 80, 0, 10],          // palms pushed forward, hands apart
  rowFwd: [12, 70, 0, 10],         // reach forward, low
  rowBack: [30, -50, -30, 145],    // pull back, elbow behind
  mowLow: [-30, 40, 0, 0],         // reach down across
  mowHi: [55, -50, 90, 150],       // pull-cord finish, elbow high behind
  pressLo: [35, 30, -60, 20],      // palms pressing down, low and wide
  pressHi: [35, 55, -30, 110],     // palms lifted to the chest
  clapAcross: [85, 130, 0, 30],    // hands meet out on the OTHER side (this arm crosses)
  clapNear: [120, 25, 0, 100],     // hands meet out on THIS side
  bowPull: [70, 0, -60, 150],      // bow-string hand pulled back to the chest
  thigh: [14, 28, 0, 8],           // hand slapping the front of the thigh
  flapUp: [118, 6, 0, 10],         // bird flap, wings up
  flapDown: [62, 6, 0, 10],        // bird flap, wings down
  arch: [200, 8, 0, 20],           // arched over the head toward the other side
  wiperIn: [205, 10, 0, 5],        // arm tilted over to the other side (both arms parallel)
  wiperOut: [140, 10, 0, 5],       // arm tilted out to its own side
};
const L = { // leg presets: LAbd, LFlx, Knee
  stand: [4, 0, 4], out: [18, 0, 6], heel: [6, 30, 0], kneeUp: [6, 80, 95], cross: [-10, 12, 18], bend: [5, 12, 24],
  crouch: [12, 35, 70], wide: [16, 8, 20],
  // --- new ---
  tap: [20, 6, 10],     // toe touch out to the side
  lunge: [22, 4, 4],    // straight side leg of a side lunge
  lungeBent: [10, 20, 45], // bent standing leg of a side lunge
  squat: [18, 32, 62],  // wide squat
  soft: [6, 8, 14],     // soft knee bounce
  back: [6, -18, 30],   // toe behind (back lunge / rowing)
};
function arms(l, r) {
  const a = A[l], b = A[r];
  if (!a || !b) throw new Error('unknown arm preset ' + l + '/' + r);
  return { lAbd: a[0], lFlx: a[1], lTw: a[2], lElb: a[3], rAbd: b[0], rFlx: b[1], rTw: b[2], rElb: b[3], ...hand('l', l), ...hand('r', r) };
}
function legs(l, r) {
  const a = L[l], b = L[r];
  if (!a || !b) throw new Error('unknown leg preset ' + l + '/' + r);
  return { lLAbd: a[0], lLFlx: a[1], lKnee: a[2], rLAbd: b[0], rLFlx: b[1], rKnee: b[2] };
}
const P = (armsLR, legsLR, extra = {}) => ({ ...arms(...armsLR), ...legs(...legsLR), ...extra });
const mirrorArms = ([l, r]) => [r, l];
const mirrorLegs = ([l, r]) => [r, l];
// mirror a partial pose: swap l*/r* limb keys, negate the sided body keys (same rule as skeleton.mirrorPose)
const NEG = ['rootX', 'yaw', 'sway', 'spS', 'spT', 'hdT', 'hdR'];
const neg = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => {
  if (/^[lr][A-Z]/.test(k)) return [(k[0] === 'l' ? 'r' : 'l') + k.slice(1), v];
  return [k, NEG.includes(k) ? -v : v];
}));

/** Side-to-side move: pose on beat 0 (held through beat 1 with a knee settle), mirrored on beat 2 (held through 3).
 *  Two key poses → 2 "steps"; the hit lands on the beat, the settle keeps it alive. */
function alt(armsLR, legsLR, extra = {}, settle = { bob: -0.025 }) {
  const a2 = mirrorArms(armsLR), l2 = mirrorLegs(legsLR), e2 = neg(extra);
  return [
    [0, P(armsLR, legsLR, extra)], [1, P(armsLR, legsLR, { ...extra, ...settle })],
    [2, P(a2, l2, e2)], [3, P(a2, l2, { ...e2, ...neg(settle) })],
  ];
}
/** Two-pose move on the spot: A on beats 0 and 2, B on beats 1 and 3. */
function hitBack(a, b) { return [[0, a], [1, b], [2, a], [3, b]]; }

// step-touch helpers: weight to own left (+X) / own right
const SL = { rootX: 0.07, sway: 4 }, SR = { rootX: -0.07, sway: -4 };

export const EXTRA_MOVES = [
  // ---------- pointing ----------
  { id: 'pointSide', name: 'Side Point', cue: 'Point out to the side, switch', beats: 4, energy: 1,
    keys: alt(['point', 'hip'], ['tap', 'bend'], { ...SR, spS: -6, hdR: 30, hdT: 4 }) },
  { id: 'pointFwd', name: 'Point at You', cue: 'Point right at the screen', beats: 4, energy: 1,
    keys: alt(['pointFwd', 'hip'], ['bend', 'tap'], { ...SL, spT: 8, hdN: -4, hdR: 10 }) },
  { id: 'pointLow', name: 'Point Down', cue: 'Point down low, bend the knee', beats: 4, energy: 1,
    keys: alt(['pointLow', 'hip'], ['bend', 'out'], { ...SR, spS: 10, spF: 8, hdN: 14, hdR: 18, bob: -0.03 }) },
  { id: 'pointCross', name: 'Cross Point', cue: 'Point across your body', beats: 4, energy: 2,
    keys: alt(['crossPt', 'hip'], ['out', 'bend'], { ...SL, spS: -4, spT: -20, hdR: -40 }) },
  { id: 'skyPoint', name: 'Sky Point', cue: 'One finger up, switch!', beats: 4, energy: 2, feel: 'hit',
    keys: alt(['pointUp', 'down'], ['bend', 'out'], { ...SL, spS: -8, hdN: -16, hdR: 8 }, { bob: -0.03, lElb: 8 }) },
  { id: 'bowPull', name: 'Bow & Arrow', cue: 'Arm out, pull the string back', beats: 4, energy: 2,
    keys: alt(['point', 'bowPull'], ['lunge', 'lungeBent'], { rootX: -0.09, spS: -6, spT: 12, hdR: 40 }) },

  // ---------- punches & pushes ----------
  { id: 'fistPump', name: 'Fist Pump', cue: 'Pump it up on the beat', beats: 4, energy: 2, feel: 'hit',
    keys: hitBack(P(['upFist', 'hip'], ['soft', 'out'], { hdN: -14, spS: 6 }), P(['chamber', 'hip'], ['bend', 'out'], { bob: -0.03, hdN: 0 })) },
  { id: 'sidePunch', name: 'Side Punches', cue: 'Punch out to the side', beats: 4, energy: 2, feel: 'hit',
    keys: alt(['jabSide', 'hiChamber'], ['lunge', 'lungeBent'], { rootX: -0.08, spS: -6, hdR: 45 }, { lElb: 40, bob: -0.02 }) },
  { id: 'pushFront', name: 'Push Forward', cue: 'Both palms — push!', beats: 4, energy: 2, feel: 'hit',
    keys: hitBack(P(['pushF', 'pushF'], ['bend', 'back'], { spF: 10, rootZ: 0.04, hdN: 4 }), P(['chamber', 'chamber'], ['bend', 'bend'], { spF: -4, rootZ: -0.02 })) },
  { id: 'pushSide', name: 'Push Aside', cue: 'Push it all to one side', beats: 4, energy: 2,
    keys: alt(['side', 'clapAcross'], ['lunge', 'lungeBent'], { rootX: -0.08, spS: -8, spT: 10, hdR: 35 }) },
  { id: 'pushDown', name: 'Press Down', cue: 'Palms down, sink low', beats: 4, energy: 1,
    keys: hitBack(P(['pressLo', 'pressLo'], ['crouch', 'crouch'], { spF: 14, hdN: 14 }), P(['pressHi', 'pressHi'], ['stand', 'stand'], { hdN: -4 })) },

  // ---------- waves, open shapes ----------
  { id: 'helloWave', name: 'Hello Wave', cue: 'Wave hello up high', beats: 4, energy: 1,
    keys: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(['wave', 'hip'], t < 2 ? ['soft', 'out'] : ['out', 'soft'],
      { lAbd: i % 2 ? 160 : 135, lElb: i % 2 ? 10 : 40, rootX: t < 2 ? -0.04 : 0.04, hdT: i % 2 ? -4 : 4, spS: 6 })]) },
  { id: 'wiper', name: 'Windshield Wipers', cue: 'Both arms up, tip side to side', beats: 4, energy: 1, feel: 'flow',
    keys: alt(['wiperOut', 'wiperIn'], ['out', 'bend'], { ...SR, spS: 10, hdT: 8 }, {}) },
  { id: 'rainbow', name: 'Rainbow Reach', cue: 'Arc one arm over your head', beats: 4, energy: 1, feel: 'flow',
    keys: [
      [0, P(['arch', 'hip'], ['out', 'bend'], { spS: -18, sway: -4, rootX: -0.05, hdT: -10 })],
      [1, P(['side', 'hip'], ['stand', 'stand'], { spS: 0 })],
      [2, P(['hip', 'arch'], ['bend', 'out'], { spS: 18, sway: 4, rootX: 0.05, hdT: 10 })],
      [3, P(['hip', 'side'], ['stand', 'stand'], { spS: 0 })],
    ] },
  { id: 'openClose', name: 'Open & Close', cue: 'Arms wide, then cross', beats: 4, energy: 1, feel: 'hit',
    keys: hitBack(P(['tee', 'tee'], ['out', 'out'], { hdN: -8, spF: -4 }), P(['xArm', 'xArm'], ['bend', 'bend'], { rFlx: 70, rElb: 95, spF: 8, hdN: 8, bob: -0.02 })) },
  { id: 'xBlock', name: 'X Block', cue: 'Cross your arms, open low', beats: 4, energy: 1, feel: 'hit',
    keys: hitBack(P(['xArm', 'xArm'], ['bend', 'bend'], { rFlx: 70, rElb: 95, spF: 6, hdN: 10, bob: -0.03 }), P(['lowV', 'lowV'], ['out', 'out'], { hdN: -6 })) },
  { id: 'shrug', name: 'Shrug', cue: 'Palms up — who knows?', beats: 4, energy: 1,
    keys: alt(['open', 'open'], ['tap', 'bend'], { ...SR, spF: -6, hdT: 12, hdN: -4 }, { lAbd: 30, rAbd: 30, lElb: 30, rElb: 30 }) },
  { id: 'vCheer', name: 'High V, Low V', cue: 'Cheer it — up, then down', beats: 4, energy: 1, feel: 'hit',
    keys: hitBack(P(['vUp', 'vUp'], ['out', 'out'], { hdN: -14 }), P(['lowV', 'lowV'], ['bend', 'bend'], { bob: -0.03, hdN: 4 })) },
  { id: 'birdFlap', name: 'Bird Flap', cue: 'Flap those wings', beats: 4, energy: 1,
    keys: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(i % 2 ? ['flapDown', 'flapDown'] : ['flapUp', 'flapUp'], i % 2 ? ['bend', 'bend'] : ['soft', 'soft'],
      { bob: i % 2 ? -0.03 : 0, rootX: t < 2 ? 0.04 : -0.04, spF: 6, hdN: i % 2 ? 4 : -6 })]) },
  { id: 'windmill', name: 'Windmill', cue: 'Big straight arms, swap through', beats: 4, energy: 2, feel: 'flow',
    keys: alt(['up', 'down'], ['bend', 'out'], { ...SL, spS: -10, hdN: -10, hdT: -6 }, {}) },
  { id: 'armCircles', name: 'Arm Circles', cue: 'Arms out, circle them', beats: 4, energy: 1, feel: 'flow',
    keys: [0, 1, 2, 3].map(t => [t, P(['tee', 'tee'], t % 2 ? ['bend', 'bend'] : ['soft', 'soft'],
      { lAbd: [110, 92, 72, 92][t], rAbd: [110, 92, 72, 92][t], lFlx: [12, 45, 12, -20][t], rFlx: [12, 45, 12, -20][t], bob: t % 2 ? -0.02 : 0 })]) },
  { id: 'sideClap', name: 'Side Claps', cue: 'Clap out to the side', beats: 4, energy: 1, feel: 'hit',
    keys: alt(['clapNear', 'clapAcross'], ['tap', 'bend'], { ...SL, spT: 16, hdR: 20 }, { bob: -0.02 }) },
  { id: 'heartReach', name: 'Heart & Reach', cue: 'Hand on heart, reach out', beats: 4, energy: 1,
    keys: alt(['heart', 'diag'], ['bend', 'out'], { ...SL, spS: 6, hdN: -12, hdR: -14 }) },

  // ---------- hands to the head/face ----------
  { id: 'handsHead', name: 'Hands on Head', cue: 'Hands on your head, sway', beats: 4, energy: 1, tags: { dom: 'groove' },
    keys: alt(['headTop', 'headTop'], ['bend', 'out'], { ...SL, spS: -6, hdT: 6 }, {}) },
  { id: 'elbowUp', name: 'Elbow Up', cue: 'Hand behind the head, pop the hip', beats: 4, energy: 1,
    keys: alt(['headBack', 'hip'], ['out', 'bend'], { rootX: 0.08, sway: 8, spS: -10, hdT: -6 }) },
  { id: 'shoutOut', name: 'Shout Out', cue: 'Hands at your mouth — shout!', beats: 4, energy: 2, feel: 'hit',
    keys: hitBack(P(['mouth', 'mouth'], ['bend', 'bend'], { spF: 16, hdN: -6, bob: -0.02 }), P(['vUp', 'vUp'], ['out', 'out'], { spF: -6, hdN: -14 })) },
  { id: 'lookout', name: 'Lookout', cue: 'Shade your eyes, look around', beats: 4, energy: 1,
    keys: alt(['salute', 'hip'], ['out', 'bend'], { ...SR, yaw: 18, spT: 10, hdR: 16 }, {}) },
  { id: 'frameFace', name: 'Frame Your Face', cue: 'Frame your face, open wide', beats: 4, energy: 1, feel: 'hit',
    keys: hitBack(P(['frame', 'frame'], ['bend', 'bend'], { hdT: 8, spF: 4 }), P(['vUp', 'vUp'], ['out', 'out'], { hdT: -6, hdN: -10 })) },
  { id: 'listen', name: "Can't Hear You", cue: 'Hand to your ear, lean in', beats: 4, energy: 1,
    keys: alt(['ear', 'hip'], ['out', 'bend'], { rootX: 0.06, spS: 12, sway: 4, hdT: 10, hdR: -10 }) },
  { id: 'thumbOver', name: 'Thumb Over', cue: 'Thumb over the shoulder', beats: 4, energy: 1,
    keys: alt(['thumb', 'down'], ['bend', 'tap'], { ...SL, spT: 18, hdR: 30 }) },

  // ---------- novelty / everyday actions ----------
  { id: 'chickenWing', name: 'Chicken Wings', cue: 'Flap those elbows', beats: 4, energy: 2, tags: { dom: 'groove' },
    keys: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t, i) => [t, P(i % 2 ? ['wingDn', 'wingDn'] : ['wingUp', 'wingUp'], i % 2 ? ['bend', 'bend'] : ['soft', 'soft'],
      { bob: i % 2 ? -0.03 : 0, spF: 10, hdN: i % 2 ? 8 : -4, rootX: t < 2 ? 0.03 : -0.03 })]) },
  { id: 'swim', name: 'Swim', cue: 'Reach and pull — freestyle', beats: 4, energy: 2, feel: 'flow',
    keys: alt(['swimF', 'swimB'], ['bend', 'soft'], { spT: 18, spF: 6, hdR: -12, rootX: 0.03 }, { bob: -0.02 }) },
  { id: 'lawnmower', name: 'Lawnmower', cue: 'Reach low, pull the cord!', beats: 4, energy: 2, feel: 'hit',
    keys: hitBack(P(['hip', 'mowLow'], ['lungeBent', 'bend'], { spF: 34, spT: 20, spS: 6, hdN: 16, bob: -0.04 }),
      P(['hip', 'mowHi'], ['bend', 'soft'], { spF: 2, spT: -22, hdR: -20 })) },
  { id: 'sprinkler', name: 'Sprinkler', cue: 'Hand behind head, tick around', beats: 4, energy: 2, feel: 'robot',
    keys: [
      [0, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: 24, hdR: -8 })], [0.7, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: 24, hdR: -8 })],
      [1, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -2, bob: -0.02 })], [1.7, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -2, bob: -0.02 })],
      [2, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -28 })], [2.7, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -28 })],
      [3, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -2, bob: -0.02 })], [3.7, P(['headBack', 'fwd'], ['bend', 'out'], { yaw: -2, bob: -0.02 })],
    ] },
  { id: 'churn', name: 'Butter Churn', cue: 'Fists stacked at the side, pump', beats: 4, energy: 1, feel: 'hit',
    keys: [
      [0, P(['churnXHi', 'churnNHi'], ['soft', 'out'], { rootX: -0.05, sway: -4, spT: -14, spF: 8, hdN: 8, hdR: -14 })],
      [1, P(['churnXLo', 'churnNLo'], ['bend', 'out'], { rootX: -0.05, sway: -4, spT: -14, spF: 12, hdN: 12, hdR: -14, bob: -0.03 })],
      [2, P(['churnNHi', 'churnXHi'], ['out', 'soft'], { rootX: 0.05, sway: 4, spT: 14, spF: 8, hdN: 8, hdR: 14 })],
      [3, P(['churnNLo', 'churnXLo'], ['out', 'bend'], { rootX: 0.05, sway: 4, spT: 14, spF: 12, hdN: 12, hdR: 14, bob: -0.03 })],
    ] },
  { id: 'paddle', name: 'Paddle', cue: 'Paddle the canoe, switch sides', beats: 4, energy: 1,
    keys: alt(['padTop', 'padBot'], ['bend', 'out'], { rootX: -0.05, spT: -18, spS: -6, spF: 10, hdN: 8, hdR: -18 }) },
  { id: 'scoop', name: 'Scoop Up', cue: 'Reach down, scoop it up high', beats: 4, energy: 2, tags: { dom: 'groove' },
    keys: [
      [0, P(['clapLow', 'clapLow'], ['squat', 'squat'], { spF: 30, hdN: 18, lFlx: 60, rFlx: 60, lElb: 20, rElb: 20 })],
      [1, P(['clapLow', 'clapLow'], ['squat', 'squat'], { spF: 26, hdN: 16, lFlx: 55, rFlx: 55, lElb: 20, rElb: 20, bob: -0.01 })],
      [2, P(['vUp', 'vUp'], ['soft', 'soft'], { spF: -6, hdN: -16 })],
      [3, P(['vUp', 'vUp'], ['bend', 'bend'], { spF: -4, hdN: -14, bob: -0.02 })],
    ] },
  { id: 'lowReach', name: 'Low Reach', cue: 'Reach down and out, switch', beats: 4, energy: 1,
    keys: alt(['pointLow', 'chamber'], ['lunge', 'lungeBent'], { rootX: -0.08, spS: 14, spF: 10, hdR: 24, hdN: 10 }) },
  { id: 'thighSlap', name: 'Slap & Clap', cue: 'Slap your thighs, clap', beats: 4, energy: 1, feel: 'hit',
    keys: hitBack(P(['thigh', 'thigh'], ['bend', 'bend'], { spF: 22, hdN: 14, bob: -0.03 }), P(['clap', 'clap'], ['soft', 'soft'], { spF: 0, hdN: -4 })) },
  { id: 'hipBump', name: 'Hip Bump', cue: 'Bump the hip, swing the arm', beats: 4, energy: 1, tags: { dom: 'groove' },
    keys: alt(['low', 'swing'], ['out', 'bend'], { rootX: 0.1, sway: 10, spS: -14, hdT: -6, lAbd: 30, lElb: 10 }) },
  { id: 'muscle', name: 'Muscle Pose', cue: 'Flex those arms!', beats: 4, energy: 2, feel: 'hit',
    keys: hitBack(P(['flex', 'flex'], ['wide', 'wide'], { hdN: -6, spF: -4 }), P(['lowV', 'lowV'], ['crouch', 'crouch'], { spF: 12, bob: -0.02, hdN: 6 })) },
];
