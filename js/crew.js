// crew.js — two backup dancers who walk in for each chorus, dance it in unison behind the coach, and walk off again.
import * as THREE from 'three';
import { VrmDancer, AVATARS } from './avatar.js';
import { sampleRoutine } from './choreo.js';
import { lerpPose } from './skeleton.js';

const SPOTS = [{ x: -1.3, z: -0.95, late: 0.03 }, { x: 1.3, z: -0.95, late: 0.05 }]; // a hair behind the coach, like real people
const STRIDE = 0.5, $tag = document.getElementById('rivalTag');
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
const mix = (a, b, u) => a + (b - a) * u;
const turn = (a, b, u) => a + ((((b - a) % 360) + 540) % 360 - 180) * u;

/** When the crew is on: runs of choruses, as beats. Gaps too short to leave and come back are danced through. */
export function crewSpans(an, walk) {
  const at = (bar) => (an.bars[bar] ? an.bars[bar].beatIdx : an.beats.length), out = [];
  for (const s of an.segments) {
    if (s.role !== 'chorus') continue;
    const from = at(s.startBar), to = at(s.endBar), last = out[out.length - 1];
    if (last && from - last.to < 2 * walk + 4) last.to = to; else out.push({ from, to });
  }
  for (const s of out) if (an.beats.length - s.to < walk + 4) s.to = Infinity; // last chorus: stay for the finish
  return out;
}

/** The dance pose moved to a spot on stage. */
function shifted(p, x, z) {
  const f = (q) => ({ ...q, x: q.x + x, z: q.z + z });
  return { ...p, rootX: p.rootX + x, rootZ: p.rootZ + z, feet: p.feet && { l: f(p.feet.l), r: f(p.feet.r) } };
}

/**
 * Walking, one step per beat, feet planted in between. t = 0..n beats.
 * still = the dance pose at the stage end of the walk; away = x in the wings; out = leaving instead of arriving.
 */
export function walkPose(t, n, still, away, out) {
  const S = still.feet, here = (S.l.x + S.r.x) / 2, zs = (S.l.z + S.r.z) / 2, x0 = out ? here : away, x1 = out ? away : here, dir = Math.sign(x1 - x0), face = dir * 78;
  const yawAt = (b) => (out ? face * ease(b / 1.4) : face * (1 - ease((b - n + 1.6) / 1.6)));
  const lane = (s) => zs + (s === 'l' ? -1 : 1) * dir * 0.06; // feet side by side across the walking direction
  const wing = (s, x) => ({ x, z: lane(s), yaw: face, lift: 0, pitch: 0 });
  const feet = { l: out ? { ...S.l } : wing('l', x0), r: out ? { ...S.r } : wing('r', x0) };
  const firstFoot = dir > 0 ? 'l' : 'r'; // the foot nearest to where we're going leads
  const order = (k) => ((k % 2 === 0) === (firstFoot === 'l') ? 'l' : 'r');
  for (let k = 0; k < n; k++) {
    const s = order(k), u = (t - k - 0.08) / 0.86; if (u <= 0) break;
    const a = feet[s], landed = !out && k >= n - 2 ? { ...S[s], lift: 0, pitch: 0 } : wing(s, x0 + (x1 - x0) * Math.min(1, (k + 1) / (n - (out ? 0 : 0.5))));
    if (out || k < n - 2) landed.yaw = yawAt(k + 1);
    const e = ease(u), c = Math.min(1, u), up = Math.sin(Math.PI * c);
    feet[s] = { x: mix(a.x, landed.x, e), z: mix(a.z, landed.z, e), yaw: turn(a.yaw, landed.yaw, e), lift: mix(a.lift, landed.lift, e) + (u < 1 ? 0.075 * up ** 1.4 : 0), pitch: mix(a.pitch, landed.pitch, e) + (u < 1 ? 18 * Math.sin(2 * Math.PI * Math.min(1, c * 0.85)) : 0) };
  }
  // body: between the feet, arms swinging against the legs
  const p = { ...still }; for (const k in p) if (typeof p[k] === 'number') p[k] = 0;
  const swing = Math.max(-1, Math.min(1, (feet.l.x - feet.r.x) * dir / 0.45));
  Object.assign(p, { yaw: yawAt(t), lAbd: 13, rAbd: 13, lElb: 32, rElb: 32, lFlx: 4 - 26 * swing, rFlx: 4 + 26 * swing, lKnee: 8, rKnee: 8, spT: -7 * swing, spF: 3, hdR: -dir * 22, lCurl: 0.45, rCurl: 0.45, bob: -0.012 - 0.018 * Math.abs(swing),
    sway: 3 * Math.sin(Math.PI * t), rootX: (feet.l.x + feet.r.x) / 2, rootZ: (feet.l.z + feet.r.z) / 2 });
  const w = out ? 1 - ease(t / 0.9) : ease((t - n + 0.9) / 0.9), { feet: _, ...a } = p, { feet: __, ...b } = still, q = lerpPose(a, b, w);
  q.feet = feet; return q;
}

export class Crew {
  constructor(stage) { this.stage = stage; this.members = []; this.on = true; this.present = 0; this.keys = ''; }
  /** Load the two dancers who aren't the coach. Safe to call again; only the last call counts. */
  async cast(coachKey, seed = 0) {
    const rest = Object.keys(AVATARS).filter(k => AVATARS[k].group === 'dancer' && k !== coachKey), skip = rest.length > 2 ? seed % rest.length : -1;
    const keys = rest.filter((_, i) => i !== skip).slice(0, 2), id = keys.join(); if (id === this.keys) return; this.keys = id;
    const made = [];
    try {
      for (const k of keys) { const v = new VrmDancer(this.stage.scene, this.stage.camera); made.push(v); v.noTrails = true; v.visible = false; await v.load(AVATARS[k].file); v.applyNeonLook(); v.dim(0.66); }
    } catch (e) { console.warn('backup dancers unavailable', e); made.forEach(v => v.dispose()); if (this.keys === id) this.keys = ''; return; }
    if (this.keys !== id) { made.forEach(v => v.dispose()); return; } // the coach changed while we were loading
    this.members.forEach(v => v.dispose()); this.members = made;
    // build their shaders now, not on the first chorus. (Not compileAsync: it polls materials that a coach change may dispose.)
    made.forEach(v => { v.visible = true; }); this.stage.renderer.compile(this.stage.scene, this.stage.camera); made.forEach(v => { v.visible = false; });
  }
  /** A challenger on stage instead of the crew. r: { key, arms(t), name } or null to go back to the crew. */
  async setRival(r, coachKey) {
    this.rivalAsk = (this.rivalAsk || 0) + 1; const ask = this.rivalAsk; this.rival = null; this.rivalBody?.dispose(); this.rivalBody = null; $tag.hidden = true; if (!r) return;
    const all = Object.keys(AVATARS).filter(k => AVATARS[k].group === 'dancer'), key = r.key === coachKey ? all.find(k => k !== coachKey) : r.key; this.rival = r; $tag.textContent = r.name; this.hide(); // never the coach's twin
    const v = new VrmDancer(this.stage.scene, this.stage.camera); v.noTrails = true; v.visible = false;
    try { await v.load(AVATARS[key].file); v.applyNeonLook(); v.dim(0.8); } catch (e) { console.warn('challenger unavailable', e); v.dispose(); return; }
    if (ask !== this.rivalAsk) return v.dispose(); this.rivalBody = v; this.fresh = true;
  }
  updateRival(show, color, dt) {
    const v = this.rivalBody, cam = this.stage.camera; for (const m of this.members) m.visible = false;
    if (!v || !show || cam.aspect <= 1) { if (v) v.visible = false; $tag.hidden = true; this.present *= 0.9; return []; }
    const pose = shifted(sampleRoutine(show.routine, show.an, show.b, show.opts).pose, -1.2, -0.55); pose.arms = this.rival.arms(show.opts.tSec);
    v.visible = true; v.update(pose, color, dt); if (this.fresh) { v.vrm.springBoneManager?.reset?.(); this.fresh = false; } this.present += (1 - this.present) * (1 - Math.exp(-dt * 2.2)); this.lastPose = [pose];
    const h = v.bone('head')?.getWorldPosition(new THREE.Vector3()); if (h) { h.y += 0.36; h.project(cam); $tag.hidden = false; $tag.style.transform = `translate(-50%, -100%) translate(${((h.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - h.y) / 2 * innerHeight).toFixed(1)}px)`; }
    const F = pose.feet; return F ? ['l', 'r'].map(s => [F[s].x, F[s].lift + Math.max(0, pose.jump || 0), F[s].z + 0.05]) : [];
  }
  /** x just outside the picture at the crew's depth, and how many beats the walk takes. */
  wings() {
    const c = this.stage.camera, tan = Math.tan(c.fov * Math.PI / 360), dist = Math.max(1.43 / tan, 1.12 / (tan * c.aspect)), away = tan * c.aspect * (dist + 0.95) + 1; // room to spare for when the controls are showing
    return { away, n: Math.max(4, Math.min(8, Math.ceil((away - 1.3) / STRIDE / 2) * 2)) };
  }
  /** show: { routine, an, b, opts }. Returns the floor-shadow positions of whoever is on stage. */
  update(show, color, dt, full = true) {
    if (this.rival) return this.updateRival(show, color, dt); if (!full) show = null;
    const feet = [], ready = this.on && show && this.members.length === 2 && this.stage.camera.aspect > 1.2;
    if (!ready) { this.hide(); return feet; }
    // the walk is measured once per song and window shape, so it doesn't change under someone's feet
    const size = this.stage.camera.aspect.toFixed(2) + (show.an.beats.length); if (this.sizeKey !== size || this.forRoutine !== show.routine) { this.sizeKey = size; this.forRoutine = show.routine; this.w = this.wings(); this.spans = crewSpans(show.an, this.w.n); this.still = new Map(); }
    const { away, n } = this.w; let seen = 0;
    this.members.forEach((v, i) => {
      const spot = SPOTS[i], b = show.b - spot.late, sp = this.spans.find(s => b >= s.from - n && b < s.to + n);
      if (!sp || b < 0) { v.visible = false; return; }
      const dance = (x) => shifted(sampleRoutine(show.routine, show.an, x, show.opts).pose, spot.x, spot.z);
      let pose;
      if (b >= sp.from && b < sp.to) pose = dance(b);
      else {
        const out = b >= sp.to, at = out ? sp.to : sp.from, key = [i, at, show.opts.mirror, show.opts.snap, show.opts.groove].join(); let still = this.still.get(key);
        if (!still) { still = dance(at); if (!still.feet) { v.visible = false; return; } this.still.set(key, still); }
        pose = walkPose(out ? b - at : b - (at - n), n, still, Math.sign(spot.x) * away, out);
      }
      if (!pose.feet) { v.visible = false; return; } // comparison modes without footwork: no crew
      const wasOn = v.group.visible; v.visible = true; v.update(pose, color, dt); if (!wasOn) v.vrm.springBoneManager?.reset?.();
      seen++; for (const s of ['l', 'r']) feet.push([pose.feet[s].x, pose.feet[s].lift + Math.max(0, pose.jump || 0), pose.feet[s].z + 0.05]);
      this.lastPose ||= []; this.lastPose[i] = pose;
    });
    const on = seen && this.spans.some(s => show.b >= s.from - 2 && show.b < s.to + 1); this.present += ((on ? 1 : 0) - this.present) * (1 - Math.exp(-dt * 2.2));
    return feet;
  }
  hide() { for (const v of this.members) v.visible = false; this.present *= 0.9; }
}
