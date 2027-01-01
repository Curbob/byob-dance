// hands.js — what the hands do in each arm preset: finger shape + where the palm faces.
// Pose params per hand (all blend and mirror like any other pose param):
//   Curl 0 open .. 1 fist   Idx 0 index follows the curl .. 1 index stays straight (pointing)   Spr finger spread
//   WF wrist flex in degrees (+ = towards the palm)
//   Pm / Pu / Pf = palm direction in chest space: towards the body's midline / up / forward. Zero = natural.
export const HAND_KEYS = ['Curl', 'Idx', 'Spr', 'WF', 'Pm', 'Pu', 'Pf'];
export const HAND_REST = { Curl: 0.32, Idx: 0, Spr: 0.1, WF: 0, Pm: 0, Pu: 0, Pf: 0 };
const S = {
  relaxed: {},
  fist: { Curl: 1, Spr: 0 },
  point: { Curl: 1, Idx: 1, Spr: 0, Pu: -0.8 },
  pointUp: { Curl: 1, Idx: 1, Spr: 0, Pf: 1 },
  flatDown: { Curl: 0.04, Spr: 0.35, Pu: -1 },       // arms out to the side, wings
  openFwd: { Curl: 0.02, Spr: 0.9, Pf: 1 },          // arms up, "jazz hands"
  push: { Curl: 0.05, Spr: 0.5, Pf: 1, WF: -55 },    // palms shoved at the screen
  pushUp: { Curl: 0.05, Spr: 0.5, Pu: 1, WF: -50 },  // raise the roof
  press: { Curl: 0.05, Spr: 0.5, Pu: -1, WF: -45 },  // palms to the floor
  clap: { Curl: 0.06, Spr: 0.1, Pm: 1, WF: -24 },     // wrists bend back so the palms meet flat instead of crossing
  clapLow: { Curl: 0.06, Spr: 0.1, Pm: 1, WF: -42 },
  clapHi: { Curl: 0.06, Spr: 0.1, Pm: 1, WF: -38 },
  palmUp: { Curl: 0.12, Spr: 0.5, Pu: 1, WF: -20 },  // shrug
  onBody: { Curl: 0.2, Spr: 0.25, WF: 15 },          // hand resting on hip / heart / head
  flatIn: { Curl: 0.06, Spr: 0.1, Pm: 0.7 },
};
const PRESET = {
  side: 'flatDown', tee: 'flatDown', flapUp: 'flatDown', flapDown: 'flatDown',
  vUp: 'openFwd', up: 'openFwd', upFist: 'fist', wave: 'openFwd', arch: 'openFwd', wiperIn: 'openFwd', wiperOut: 'openFwd', lowV: 'openFwd',
  fwd: 'flatDown', hip: 'onBody', flex: 'fist', clap: 'clap', clapLow: 'clapLow', clapHi: 'clapHi', clapAcross: 'clapLow', clapNear: 'clapLow',
  chamber: 'fist', across: 'point', roof: 'pushUp', push: 'pushUp', robot: 'flatIn', robotUp: 'flatIn',
  rollHi: 'fist', rollLo: 'fist', diag: 'pointUp', shimmy: 'openFwd',
  point: 'point', pointFwd: 'point', pointLow: 'point', pointUp: 'pointUp', crossPt: 'point', open: 'palmUp', xArm: 'fist',
  heart: 'onBody', headTop: 'onBody', headBack: 'onBody', mouth: 'flatIn', salute: 'flatDown', ear: 'flatIn', frame: 'openFwd',
  guard: 'fist', jab: 'fist', jabSide: 'fist', upcut: 'fist', hiChamber: 'fist', wing: 'fist', wingUp: 'fist', wingDn: 'fist',
  swimF: 'flatDown', swimB: 'flatDown', churnHi: 'fist', churnLo: 'fist', churnBot: 'fist', churnXHi: 'fist', churnXLo: 'fist',
  churnNHi: 'fist', churnNLo: 'fist', padTop: 'fist', padBot: 'fist', pushF: 'push', rowFwd: 'fist', rowBack: 'fist',
  mowLow: 'fist', mowHi: 'fist', pressLo: 'press', pressHi: 'press', bowPull: 'fist', thigh: 'onBody', thumb: 'fist',
};
/** hand params for one side, e.g. hand('l', 'vUp') -> { lCurl: 0.02, ... } */
export function hand(side, preset) { return shape(side, PRESET[preset] || 'relaxed'); }
export function shape(side, name) {
  const h = { ...HAND_REST, ...S[name] }, o = {};
  for (const k of HAND_KEYS) o[side + k] = h[k];
  return o;
}
