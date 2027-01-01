// fit_ik.mjs — fit our semantic rig (js/skeleton.js) to retargeted AIST++ joint targets, frame by frame.
// Levenberg–Marquardt on root-relative joint positions, warm-started, joint limits + small smoothness prior.
// Then: QA (fit error), energy tiers, de-duplication per genre, naming. Writes data/mocap-moves.json.
//   node tools/mocap/fit_ik.mjs [maxClips]
import fs from 'node:fs';
import { PARAMS, REST, solve, mirrorPose } from '../../js/skeleton.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const src = JSON.parse(fs.readFileSync(ROOT + '_data/aist_clips.json', 'utf8'));
const SPB = src.spb;
const LIMIT = +process.argv[2] || Infinity;

const FIT = PARAMS.filter(p => !['rootX', 'rootZ', 'jump', 'bob'].includes(p));
const LIM = { lKnee: [0, 150], rKnee: [0, 150], lElb: [0, 160], rElb: [0, 160], lAbd: [-60, 200], rAbd: [-60, 200],
  lFlx: [-80, 180], rFlx: [-80, 180], lTw: [-120, 120], rTw: [-120, 120], lLAbd: [-35, 90], rLAbd: [-35, 90],
  lLFlx: [-60, 130], rLFlx: [-60, 130], lLTw: [-60, 70], rLTw: [-60, 70], spF: [-40, 70], spS: [-45, 45], spT: [-70, 70],
  hdN: [-50, 60], hdT: [-40, 40], hdR: [-80, 80], sway: [-30, 30] };
const TWISTY = new Set(['lTw', 'rTw', 'lLTw', 'rLTw', 'spT', 'hdR']);
const W = { lHa: 1.2, rHa: 1.2, lAn: 1.2, rAn: 1.2, head: 1, nose: 0.6 };

function residual(p, T, names, prev) {
  const J = solve(p), r = [], pj = J.pelvis, pt = T.pelvis;
  for (const n of names) {
    if (n === 'pelvis') continue;
    const w = W[n] || 1, a = J[n], b = T[n];
    r.push(w * ((a[0] - pj[0]) - (b[0] - pt[0])), w * ((a[1] - pj[1]) - (b[1] - pt[1])), w * ((a[2] - pj[2]) - (b[2] - pt[2])));
  }
  for (const k of FIT) {
    if (prev) r.push(0.0015 * (p[k] - prev[k]));
    if (TWISTY.has(k)) r.push(0.0006 * (p[k] - REST[k]));
  }
  return r;
}
const clamp = (p) => { for (const k in LIM) p[k] = Math.max(LIM[k][0], Math.min(LIM[k][1], p[k])); return p; };
const sq = (r) => r.reduce((s, v) => s + v * v, 0);

function solveLinear(A, b) { // Gaussian elimination with partial pivoting
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    const d = A[i][i] || 1e-12;
    for (let j = i + 1; j < n; j++) { const f = A[j][i] / d; if (!f) continue; for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / (A[i][i] || 1e-12); }
  return x;
}

function fitFrame(T, names, init, prev, iters) {
  let p = clamp({ ...init }), r = residual(p, T, names, prev), e = sq(r), lam = 1e-3;
  const n = FIT.length, h = 0.5;
  for (let it = 0; it < iters; it++) {
    const Jc = [];
    for (const k of FIT) { const q = { ...p }; q[k] += h; const rq = residual(q, T, names, prev); Jc.push(rq.map((v, i) => (v - r[i]) / h)); }
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => { let s = 0; const a = Jc[i], b = Jc[j]; for (let m = 0; m < r.length; m++) s += a[m] * b[m]; return s; }));
    const g = Jc.map(col => { let s = 0; for (let m = 0; m < r.length; m++) s += col[m] * r[m]; return -s; });
    let improved = false;
    for (let tries = 0; tries < 6; tries++) {
      const Al = A.map((row, i) => row.map((v, j) => i === j ? v * (1 + lam) + 1e-9 : v));
      const dx = solveLinear(Al, g.slice());
      const q = { ...p }; FIT.forEach((k, i) => { q[k] += Math.max(-25, Math.min(25, dx[i])); }); clamp(q);
      const rq = residual(q, T, names, prev), eq = sq(rq);
      if (eq < e) { p = q; r = rq; e = eq; lam = Math.max(1e-6, lam / 3); improved = true; break; }
      lam *= 5;
    }
    if (!improved || e < 1e-7) break;
  }
  return p;
}

function framesToTargets(clip) {
  const names = clip.joints, J = names.length;
  return clip.frames.map(f => { const T = {}; names.forEach((n, i) => { T[n] = [f[3 * i], f[3 * i + 1], f[3 * i + 2]]; }); return T; });
}

function fitClip(clip) {
  const targets = framesToTargets(clip), names = clip.joints;
  const v = targets[0].lHip.map((x, i) => x - targets[0].rHip[i]);
  let init = { ...REST, yaw: Math.atan2(-v[2], v[0]) * 180 / Math.PI };
  const poses = []; let prev = null, err = 0;
  targets.forEach((T, i) => {
    const p = fitFrame(T, names, prev || init, prev, i === 0 ? 40 : 8);
    // root + jump
    p.rootX = T.pelvis[0]; p.rootZ = T.pelvis[2]; p.bob = 0; p.jump = 0;
    const J = solve(p); p._dy = T.pelvis[1] - J.pelvis[1];
    let e = 0, c = 0; for (const n of names) { if (n === 'pelvis' || n === 'nose') continue; const a = J[n], b = T[n];
      e += Math.hypot((a[0] - J.pelvis[0]) - (b[0] - T.pelvis[0]), (a[1] - J.pelvis[1]) - (b[1] - T.pelvis[1]), (a[2] - J.pelvis[2]) - (b[2] - T.pelvis[2])); c++; }
    err += e / c; poses.push(p); prev = p;
  });
  const dys = poses.map(p => p._dy).sort((a, b) => a - b), d0 = dys[dys.length >> 1];
  for (const p of poses) { p.jump = Math.max(0, p._dy - d0 - 0.015); delete p._dy; }
  footLock(poses, clip);
  return { poses, fitErr: err / poses.length, slide: footSlide(poses, clip) };
}

// Foot locking: when a foot is planted (low + slow), shift the root so that foot stays put. AIST++ is
// reconstructed from video and skates; this removes most of it. Net drift is re-centred afterwards so
// clips still start/end near the stage centre (a little residual slide remains, spread over the clip).
function footLock(poses, clip) {
  const dt = (60 / clip.srcBpm) / SPB, N = poses.length;
  const A = poses.map(p => { const J = solve(p); return { l: J.lAn, r: J.rAn }; });
  const floor = {}; for (const f of ['l', 'r']) { const ys = A.map(a => a[f][1]).sort((x, y) => x - y); floor[f] = ys[Math.floor(ys.length * 0.05)]; }
  const planted = (i, f) => {
    if (i === 0) return false;
    const a = A[i][f], b = A[i - 1][f];
    return a[1] < floor[f] + 0.05 && Math.hypot(a[0] - b[0], a[2] - b[2]) / dt < 0.6;
  };
  const off = [[0, 0]];
  for (let i = 1; i < N; i++) {
    let dx = 0, dz = 0, c = 0;
    for (const f of ['l', 'r']) if (planted(i, f)) { dx += A[i][f][0] - A[i - 1][f][0]; dz += A[i][f][2] - A[i - 1][f][2]; c++; }
    const [ox, oz] = off[i - 1]; off.push(c ? [ox - dx / c, oz - dz / c] : [ox, oz]);
  }
  // smooth, then remove net drift + mean
  const sm = off.map((_, i) => { let sx = 0, sz = 0, w = 0; for (let k = -2; k <= 2; k++) { const j = Math.min(N - 1, Math.max(0, i + k)), g = Math.exp(-0.5 * k * k); sx += g * off[j][0]; sz += g * off[j][1]; w += g; } return [sx / w, sz / w]; });
  const ex = sm[N - 1][0] - sm[0][0], ez = sm[N - 1][1] - sm[0][1];
  const corr = sm.map(([x, z], i) => [x - ex * i / (N - 1), z - ez * i / (N - 1)]);
  const mx = corr.reduce((s, c) => s + c[0], 0) / N, mz = corr.reduce((s, c) => s + c[1], 0) / N;
  poses.forEach((p, i) => { p.rootX += corr[i][0] - mx; p.rootZ += corr[i][1] - mz; });
}

function footSlide(poses, clip) { // cm/s of planted ankles at source tempo
  const dt = (60 / clip.srcBpm) / SPB; let s = 0, n = 0, pj = null;
  for (const p of poses) { const J = solve(p); if (pj) for (const k of ['lAn', 'rAn']) if (J[k][1] < 0.075 && pj[k][1] < 0.075) { s += Math.hypot(J[k][0] - pj[k][0], J[k][2] - pj[k][2]) / dt; n++; } pj = J; }
  return 100 * s / Math.max(1, n);
}

// ---------- run ----------
const t0 = Date.now(); const fitted = [];
const clips = src.clips.slice(0, LIMIT);
clips.forEach((c, i) => {
  const { poses, fitErr, slide } = fitClip(c);
  fitted.push({ ...c, poses, fitErr, slide, frames: undefined });
  if (i % 200 === 0) console.log(`${i}/${clips.length} fitted (${((Date.now() - t0) / 1000).toFixed(0)}s) last err ${(fitErr * 100).toFixed(1)} cm`);
});
const errs = fitted.map(f => f.fitErr).sort((a, b) => a - b);
console.log(`fit error cm: median ${(errs[errs.length >> 1] * 100).toFixed(2)}, p90 ${(errs[Math.floor(errs.length * 0.9)] * 100).toFixed(2)}, max ${(errs[errs.length - 1] * 100).toFixed(2)}`);

// ---------- QA filter, de-dup, tiers ----------
const good = fitted.filter(f => f.fitErr < 0.045 && f.loopErr < 0.25 && f.slide < 30);
const sl = fitted.map(f => f.slide).sort((a, b) => a - b); console.log(`foot slide cm/s after lock: median ${sl[sl.length >> 1].toFixed(1)}, p75 ${sl[Math.floor(sl.length * 0.75)].toFixed(1)}`);
const feat = (f, mirror = false) => { const out = []; for (let i = 0; i < f.poses.length; i += SPB / 4) { let p = f.poses[i]; if (mirror) p = mirrorPose(p); for (const k of FIT) if (k !== 'yaw') out.push(p[k] / 45); } return out; };
const dist = (a, b) => { const n = Math.min(a.length, b.length); let s = 0; for (let i = 0; i < n; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / n); };
const CAP = { basic: 12, advanced: 24 }; const kept = [];
const byGenre = {}; for (const f of good) (byGenre[f.genre + '|' + f.style] = byGenre[f.genre + '|' + f.style] || []).push(f);
for (const [key, list] of Object.entries(byGenre)) {
  const style = key.split('|')[1];
  list.sort((a, b) => (a.fitErr + 0.3 * a.loopErr + 0.001 * a.slide) - (b.fitErr + 0.3 * b.loopErr + 0.001 * b.slide));
  const acc = [];
  for (const f of list) {
    if (acc.length >= CAP[style]) break;
    if (f.beats !== 4 && f.beats !== 8) continue;
    const fa = feat(f), fm = feat(f, true);
    if (acc.every(a => Math.min(dist(fa, a.f), dist(fm, a.f)) > 0.33)) acc.push({ f: fa, clip: f });
  }
  kept.push(...acc.map(a => a.clip));
}
const speeds = kept.map(k => k.tags.speed).sort((a, b) => a - b);
const q = (x) => speeds[Math.floor(x * (speeds.length - 1))];
const T1 = q(0.33), T2 = q(0.66);
const CUES = { BR: 'Toprock: step and bounce', PO: 'Hit it — pop on the beat', LO: 'Sharp points, then freeze', MH: 'Bounce and groove', LH: 'Groove from the chest',
  HO: 'Light feet, keep it bouncing', WA: 'Whip those arms', KR: 'Big, strong, stomp it', JS: 'Long lines, attitude', JB: 'Graceful — reach and extend' };
const counters = {};
const moves = kept.map(f => {
  const t = f.tags, dom = t.turn > 200 ? 'turn' : t.jump > 0.12 ? 'jump' : t.armRatio > 1.6 ? 'arms' : t.armRatio < 0.8 ? 'footwork' : 'groove';
  const base = `${f.genreName} ${dom}`; counters[base] = (counters[base] || 0) + 1;
  const keys = f.poses.map((p, i) => [+(i / SPB).toFixed(4), Object.fromEntries(PARAMS.map(k => [k, ['rootX', 'rootZ', 'jump'].includes(k) ? +p[k].toFixed(3) : +p[k].toFixed(1)]))]);
  return { id: 'mc-' + f.id, name: `${base} ${counters[base]}`, cue: CUES[f.genre], beats: f.beats, energy: t.speed < T1 ? 1 : t.speed < T2 ? 2 : 3,
    feel: 'flow', mocap: true, genre: f.genre, genreName: f.genreName, style: f.style, srcBpm: f.srcBpm, tags: { ...t, dom },
    fitErrCm: +(f.fitErr * 100).toFixed(2), slideCms: +f.slide.toFixed(1), src: f.src, keys };
});
const out = { format: 'dance-moves/0.1', source: 'AIST++ 3D keypoints (Google LLC, CC BY 4.0) — https://google.github.io/aistplusplus_dataset/ ; derived motion, retargeted + IK-fitted',
  attribution: 'Contains motion derived from the AIST++ dataset annotations © Google LLC, licensed CC BY 4.0. Original dances: AIST Dance Video Database.', spb: SPB, moves };
fs.mkdirSync(ROOT + 'data', { recursive: true });
fs.writeFileSync(ROOT + 'data/mocap-moves.json', JSON.stringify(out));
const byG = {}; moves.forEach(m => byG[m.genreName] = (byG[m.genreName] || 0) + 1);
console.log(`kept ${moves.length}/${fitted.length} (QA pass ${good.length}); energy tiers m/s <${T1.toFixed(2)} <${T2.toFixed(2)}; per genre`, byG);
console.log('size', (fs.statSync(ROOT + 'data/mocap-moves.json').size / 1e6).toFixed(1), 'MB; total', ((Date.now() - t0) / 1000).toFixed(0), 's');
