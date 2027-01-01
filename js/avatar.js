// avatar.js — VRM anime coach. Retargets skeleton.solve()'s bone rotations onto a VRM humanoid
// (normalized bones), ground-snaps the feet, and lets the model's own spring bones animate hair/skirt.
// Same update(pose, color, dt) interface as the procedural toon Dancer in dancer.js.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../vendor/three-vrm.module.min.js';
import { solve, footTargets, kneeYaw } from './skeleton.js';
import { ANKLE, legIK, maxHipY } from './steps.js';

export const AVATARS = {
  shino: { file: 'assets/avatars/Sendagaya_Shino.vrm', name: 'Shino', sex: 'f' },
  vivi: { file: 'assets/avatars/Vivi.vrm', name: 'Vivi', sex: 'f' },
  victoria: { file: 'assets/avatars/Victoria_Rubin.vrm', name: 'Victoria', sex: 'f' },
  shibu: { file: 'assets/avatars/Sendagaya_Shibu.vrm', name: 'Shibu', sex: 'f' },
  fumiriya: { file: 'assets/avatars/Sakurada_Fumiriya.vrm', name: 'Fumiriya', sex: 'm' },
  darkshibu: { file: 'assets/avatars/Darkness_Shibu.vrm', name: 'Dark Shibu', sex: 'f' },
  hairmale: { file: 'assets/avatars/HairSample_Male.vrm', name: 'Kai', sex: 'm' },
  // MakeHuman/MPFB2-based athletic dancers (CC0; built by tools/makehuman/build_dancer.py)
  mh_jay: { file: 'assets/avatars/mh_jay.vrm', name: 'Jay', sex: 'm', group: 'dancer' },
  mh_kenji: { file: 'assets/avatars/mh_kenji.vrm', name: 'Kenji', sex: 'm', group: 'dancer' },
  mh_lena: { file: 'assets/avatars/mh_lena.vrm', name: 'Lena', sex: 'f', group: 'dancer' },
  mh_priya: { file: 'assets/avatars/mh_priya.vrm', name: 'Priya', sex: 'f', group: 'dancer' },
};

const TQ = (a) => new THREE.Quaternion(a[0], a[1], a[2], a[3]);
const SIDES = [['l', 'left'], ['r', 'right']];

export class VrmDancer {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.group = new THREE.Group(); scene.add(this.group);
    this.vrm = null; this.ready = false;
    // hand light trails (same look as the toon coach)
    this.trailLen = 22; this.trails = [[], []];
    this.trailMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.trailMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.trailMat, this.trailLen * 2);
    this.trailMesh.frustumCulled = false; scene.add(this.trailMesh);
    this._o = new THREE.Object3D(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3();
    this._sq = new THREE.Quaternion(); this._zAxis = new THREE.Vector3(0, 0, 1);
    this.shrug = +(new URLSearchParams(globalThis.location?.search || '').get('shrug') ?? 28);
    this.blinkT = 2; this.t = 0;
  }

  /** src: URL string or ArrayBuffer (user-supplied .vrm). Resolves with the VRM meta. */
  async load(src) {
    const loader = new GLTFLoader(); loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = typeof src === 'string' ? await loader.loadAsync(src) : await new Promise((res, rej) => loader.parse(src, '', res, rej));
    const vrm = gltf.userData.vrm; if (!vrm || !vrm.humanoid) throw new Error('not a VRM humanoid model');
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    (VRMUtils.combineSkeletons || VRMUtils.removeUnnecessaryJoints)?.(gltf.scene);
    VRMUtils.rotateVRM0(vrm); // VRM0 faces -Z; make every model face +Z like our rig
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    // material normalisation for our bright stage: some VRoid models (Victoria) have glowing hair emission and
    // shade colours ≈ lit colour on white cloth, so under key light + bloom they clip to flat white.
    // Cap emission and guarantee a cel-shade step (shade ≤ ~72 % of lit) on every MToon material.
    const lum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    if (!new URLSearchParams(location.search).has('rawmat')) vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const mt of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!mt || !mt.isMToonMaterial) continue;
        if (mt.emissive && lum(mt.emissive) * (mt.emissiveIntensity ?? 1) > 0.08) { mt.emissive.multiplyScalar(0.08 / Math.max(1e-3, lum(mt.emissive))); }
        const lit = mt.color, sh = mt.shadeColorFactor;
        if (lit && sh && lum(sh) > 0.72 * lum(lit) && !/EYE|FaceMouth/i.test(mt.name)) sh.copy(lit).multiplyScalar(0.72).lerp(new THREE.Color(0.55, 0.5, 0.8).multiply(lit), 0.25);
        if (lit && lum(lit) > 0.9 && /CLOTH|HAIR/i.test(mt.name)) lit.multiplyScalar(0.9 / lum(lit)); // pure-white cloth -> 90 %
      }
    });
    if (this.vrm) { this.group.remove(this.vrm.scene); VRMUtils.deepDispose(this.vrm.scene); }
    this.vrm = vrm; this.group.add(vrm.scene);
    const H = vrm.humanoid;
    if (!H.normalizedHumanBonesRoot.parent) vrm.scene.add(H.normalizedHumanBonesRoot);
    this.bone = (n) => H.getNormalizedBoneNode(n);
    // --- calibrate in rest (T-pose, identity normalized rotations) ---
    H.resetNormalizedPose(); this.group.scale.setScalar(1); this.group.updateMatrixWorld(true);
    const wp = (n) => { const b = this.bone(n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
    // scale so leg length matches our rig (root motion, jumps and foot lock are in our metres)
    const legLen = wp('leftUpperLeg').distanceTo(wp('leftLowerLeg')) + wp('leftLowerLeg').distanceTo(wp('leftFoot'));
    this.scale = (0.45 + 0.44) / legLen * 0.97;
    this.group.scale.setScalar(this.scale); this.group.updateMatrixWorld(true);
    this.sceneQ = vrm.scene.getWorldQuaternion(new THREE.Quaternion());
    // per-bone rest alignment R: rotates the model's rest bone direction onto our rig's rest direction
    const ours = { UA: [0, -1, 0], LA: [0, -1, 0], UL: [0, -1, 0], LL: [0, -1, 0], Ft: new THREE.Vector3(0, -0.03, 0.13).normalize().toArray() };
    const vrmPair = { UA: ['UpperArm', 'LowerArm'], LA: ['LowerArm', 'Hand'], UL: ['UpperLeg', 'LowerLeg'], LL: ['LowerLeg', 'Foot'], Ft: ['Foot', 'Toes'] };
    this.R = {};
    for (const [s, side] of SIDES) for (const k in vrmPair) {
      const a = wp(side + vrmPair[k][0]), b = wp(side + vrmPair[k][1]);
      const d = new THREE.Vector3(...ours[k]); if (s === 'r') d.x = -d.x;
      this.R[s + k] = a && b ? new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), d.normalize()) : new THREE.Quaternion();
    }
    this.restHipsY = wp('hips').y;
    this.restFootMin = this.footMin();
    // leg measurements for the step IK (metres, after scaling)
    const D = (a, b) => wp(a).distanceTo(wp(b));
    this.leg = { thigh: D('leftUpperLeg', 'leftLowerLeg'), shin: D('leftLowerLeg', 'leftFoot'), ankle: wp('leftFoot').y, hipW: Math.abs(wp('leftUpperLeg').x - wp('rightUpperLeg').x) / 2,
      foot: wp('leftToes') ? Math.hypot(wp('leftToes').z - wp('leftFoot').z, wp('leftToes').x - wp('leftFoot').x) : 0.13 };
    // map: VRM bone -> [our rotation key, rest-alignment key]; order = parents before children
    this.map = [['hips', 'root'], ['spine', 's1'], ['chest', 's2'], ['upperChest', 's2'], ['neck', 'neck'], ['head', 'head']];
    for (const [s, side] of SIDES) this.map.push(
      [side + 'Shoulder', s + 'Sh'], [side + 'UpperArm', s + 'UA', s + 'UA'], [side + 'LowerArm', s + 'LA', s + 'LA'], [side + 'Hand', s + 'Hd', s + 'LA'],
      [side + 'UpperLeg', s + 'UL', s + 'UL'], [side + 'LowerLeg', s + 'LL', s + 'LL'], [side + 'Foot', s + 'Ft', s + 'Ft']);
    this.map = this.map.filter(([n]) => this.bone(n));
    // fingers: curl each joint from its rest direction towards the palm (which faces down in the T-pose)
    this.fingers = [];
    for (const [s, side] of SIDES) {
      const hand = this.bone(side + 'Hand'); if (!hand) continue;
      const hq = hand.getWorldQuaternion(new THREE.Quaternion()).invert(), dirOf = (a, b) => b.sub(a).applyQuaternion(hq).normalize();
      const down = new THREE.Vector3(0, -1, 0).applyQuaternion(hq), at = (n) => wp(side + n);
      const across = at('IndexProximal') && at('LittleProximal') ? dirOf(at('IndexProximal'), at('LittleProximal')) : null;
      for (const [f, spread] of [['Index', -1], ['Middle', -0.25], ['Ring', 0.5], ['Little', 1.2], ['Thumb', 0]]) {
        const joints = (f === 'Thumb' ? ['Metacarpal', 'Proximal', 'Intermediate', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']).map(j => side + f + j).filter(n => this.bone(n));
        if (joints.length < 2) continue;
        const dir = dirOf(wp(joints[0]), wp(joints[joints.length - 1]));
        const to = f === 'Thumb' && across ? across.clone().addScaledVector(down, 0.9).normalize() : down;
        const axis = dir.clone().cross(to).normalize();
        joints.forEach((n, i) => this.fingers.push({ b: this.bone(n), s, f, i, axis, spreadAxis: across ? dir.clone().cross(across).normalize() : null, spread: i ? 0 : spread }));
      }
    }
    vrm.lookAt && (vrm.lookAt.target = this.camera);
    // spring-bone tuning for a dance game: VRoid skirts ship bouncy (drag 0.05, no gravity) and fly up on
    // every kick/turn. Make cloth heavy + damped; calm the bust jiggle too. Hair keeps its own settings.
    for (const j of (new URLSearchParams(location.search).has('rawcloth') ? [] : vrm.springBoneManager?.joints) || []) {
      const n = j.bone.name, s = j.settings; if (/BYOB Dance/.test(vrm.meta?.author || '')) break; // ours ship tuned
      if (/Skirt/i.test(n)) { s.stiffness = Math.max(s.stiffness, 2.2); s.dragForce = 0.7; s.gravityPower = 0.8; s.gravityDir.set(0, -1, 0); }
      else if (/Bust/i.test(n)) { s.stiffness = Math.max(s.stiffness, 2.5); s.dragForce = 0.7; }
      else if (/Sleeve/i.test(n)) { s.dragForce = Math.max(s.dragForce, 0.4); }
    }
    vrm.springBoneManager?.reset?.();
    this.setupKeepOut(vrm);
    this.ready = true; this.lastRoot = null; this.neon = false; this.glowMat = null;
    return vrm.meta;
  }

  /** Our coaches' skirt and ponytail: the chains, and the limbs they must stay outside of. */
  setupKeepOut(vrm) {
    this.soft = []; const H = (n) => vrm.humanoid.getRawBoneNode(n), by = {};
    vrm.scene.traverse((o) => { const m = /^(skirt_\d+|hair_tail)_(\d+)$/.exec(o.name); if (m) (by[m[1]] ||= [])[+m[2] - 1] = o; });
    const hips = H('hips'), wp = (o) => o.getWorldPosition(new THREE.Vector3()), legs = ['left', 'right'].map(s => [H(s + 'UpperLeg'), H(s + 'LowerLeg'), 0.122, 0.1]);
    const hq = hips && hips.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const k in by) {
      const bones = by[k], skirt = k[0] === 's', last = bones[bones.length - 1];
      const out = wp(bones[0]).sub(wp(hips)).setY(0).normalize().applyQuaternion(hq); // which way this strip of skirt faces, in hip space
      // the chain ends one bone length past its last joint
      const tip = new THREE.Object3D(); tip.position.copy(last.position); last.add(tip);
      this.soft.push({ bones: [...bones, tip], skirt, out, caps: skirt ? legs : [[H('neck'), H('head'), 0.13, 0.15], [H('leftUpperArm'), H('leftLowerArm'), 0.125, 0.11], [H('upperChest') || H('chest'), H('neck'), 0.17, 0.13], [H('rightUpperArm'), H('rightLowerArm'), 0.125, 0.11], [H('hips'), H('upperChest') || H('chest'), 0.16, 0.17]] });
    }
    this.hipsRaw = hips; this.faceQ = new THREE.Quaternion(); this.hipsFaceInv = hq ? hq.clone() : new THREE.Quaternion();
  }
  /** Spring bones only collide at their joints and lag fast kicks: push whatever is still inside a limb back out. */
  keepOut() {
    if (!this.soft?.length) return;
    const V = THREE.Vector3, a = new V(), b = new V(), ab = new V(), c = new V(), e = new V(), near = new V(), dir = new V(), s = new V(), q = new THREE.Quaternion(), hq = this.hipsRaw.getWorldQuaternion(new THREE.Quaternion()), pq = new THREE.Quaternion();
    const down = new V(0, -1, 0).applyQuaternion(hq);
    // the strips of skirt in front of a moving thigh swing with it, fading out round the other side
    const hp = this.hipsRaw.getWorldPosition(new V()), o = new V(), sw = new THREE.Quaternion(), I = new THREE.Quaternion(), ramp = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    for (const ch of this.soft) {
      if (!ch.skirt) continue;
      o.copy(ch.out).applyQuaternion(hq); sw.identity();
      for (const [A, B] of ch.caps) {
        A.getWorldPosition(a); B.getWorldPosition(b); ab.subVectors(b, a).normalize();
        c.copy(ab).addScaledVector(down, -ab.dot(down)); const amount = c.length(); if (amount < 0.02) continue; // leg straight down
        const toward = o.dot(c) / amount, side = o.dot(dir.subVectors(a, hp).addScaledVector(down, -dir.dot(down)).normalize());
        q.setFromUnitVectors(down, ab); pq.copy(I).slerp(q, 0.97 * ramp((toward + 0.15) / 0.75) * (0.3 + 0.7 * ramp((side + 0.75) / 0.6))); sw.premultiply(pq);
      }
      const bone = ch.bones[0]; bone.getWorldQuaternion(q).premultiply(sw); bone.parent.getWorldQuaternion(pq); bone.quaternion.copy(pq.invert().multiply(q)); bone.updateMatrix(); bone.updateMatrixWorld(true);
    }
    for (const ch of this.soft) for (let i = 0; i < ch.bones.length - 1; i++) {
      const bone = ch.bones[i], child = ch.bones[i + 1]; bone.getWorldPosition(s); child.getWorldPosition(e); const len = e.distanceTo(s); let moved = false;
      for (const [A, B, r0, r1] of ch.caps) {
        A.getWorldPosition(a); B.getWorldPosition(b); ab.subVectors(b, a); const L2 = ab.lengthSq();
        const t = Math.max(0, Math.min(1, c.subVectors(e, a).dot(ab) / L2)), R = r0 + (r1 - r0) * t; near.copy(a).addScaledVector(ab, t);
        const d = e.distanceTo(near); if (d >= R) continue;
        ab.normalize(); dir.subVectors(e, near);
        // the skirt goes over the thigh: its outward side turns with the leg (front of the skirt -> top of a raised thigh)
        if (ch.skirt) { c.copy(ch.out).applyQuaternion(hq).applyQuaternion(q.setFromUnitVectors(down, ab)); dir.multiplyScalar(0.25 / R).addScaledVector(c, 1.2); }
        else dir.multiplyScalar(1 / R).addScaledVector(c.set(0, 0, -1).applyQuaternion(this.faceQ.copy(hq).multiply(this.hipsFaceInv)), 0.8); // hair goes behind the arm / neck
        dir.addScaledVector(ab, -dir.dot(ab)); if (dir.lengthSq() < 1e-8) continue;
        const k = Math.min(1, (R - d) / (0.35 * R)); e.lerp(near.addScaledVector(dir.normalize(), R), k * (2 - k)); moved = true;
      }
      if (!moved) continue;
      child.getWorldPosition(c).sub(s).normalize(); e.sub(s).normalize(); q.setFromUnitVectors(c, e); // turn the bone so its end sits outside
      bone.getWorldQuaternion(pq); q.multiply(pq); bone.parent.getWorldQuaternion(pq); bone.quaternion.copy(pq.invert().multiply(q)); bone.updateMatrix(); bone.updateMatrixWorld(true); // (spring bones have matrixAutoUpdate off)
    }
  }

  footMin() {
    let m = Infinity;
    for (const n of ['leftFoot', 'rightFoot', 'leftToes', 'rightToes']) { const b = this.bone(n); if (b) m = Math.min(m, b.getWorldPosition(this._v).y); }
    return m;
  }

  /** Finger curl / spread, palm direction and wrist flex from the pose's hand params (js/hands.js). */
  applyHands(pose, Q, J) {
    const q = this._q, neutral = pose.old;
    for (const j of this.fingers) {
      let curl = neutral ? 0 : Math.max(0, Math.min(1, pose[j.s + 'Curl'] || 0));
      if (j.f === 'Index') curl *= 1 - Math.max(0, Math.min(1, pose[j.s + 'Idx'] || 0));
      const deg = j.f === 'Thumb' ? [22, 38, 45, 45][j.i] * curl : [78, 98, 62][j.i] * curl;
      j.b.quaternion.setFromAxisAngle(j.axis, deg * Math.PI / 180);
      if (j.spread && j.spreadAxis && !neutral) j.b.quaternion.premultiply(q.setFromAxisAngle(j.spreadAxis, j.spread * 11 * (pose[j.s + 'Spr'] || 0) * Math.PI / 180));
    }
    const v = this._v, inv = new THREE.Quaternion();
    for (const s of ['l', 'r']) {
      const sg = s === 'l' ? 1 : -1, fore = TQ(Q[s + 'LA']);
      if (neutral) { Q[s + 'Hd'] = Q[s + 'LA']; continue; }
      // forearm frame: -Y runs to the hand; the natural palm faces the body's midline (-X on the left arm)
      v.set(-sg * (pose[s + 'Pm'] || 0), pose[s + 'Pu'] || 0, pose[s + 'Pf'] || 0).applyQuaternion(TQ(Q.s2)).applyQuaternion(inv.copy(fore).invert());
      const len = Math.hypot(v.x, v.z), full = Math.min(1, Math.max(0, (len - 0.15) / 0.45));
      let twist = len > 1e-4 ? Math.atan2(sg * v.z, -sg * v.x) : 0; // angle from the natural palm
      twist = Math.max(-1.75, Math.min(1.75, twist)) * full;
      const Y = new THREE.Vector3(0, 1, 0);
      // skin: the forearm takes part of the twist, the wrist the rest
      Q[s + 'LA'] = fore.clone().multiply(q.setFromAxisAngle(Y, twist * 0.5)).toArray();
      // wrist flex bends about the axis across the palm
      const hand = fore.clone().multiply(q.setFromAxisAngle(Y, twist));
      hand.multiply(q.setFromAxisAngle(this._zAxis, -sg * (pose[s + 'WF'] || 0) * Math.PI / 180));
      Q[s + 'Hd'] = hand.toArray();
    }
  }

  /** Real footwork: put the hips at our rig's height, then bend this model's own legs to the planned feet. */
  plantFeet(p, J, hips, target) {
    const L = this.leg, F = footTargets(p, J.pelvis, L.ankle, L.foot), at = (n) => this.bone(n).getWorldPosition(new THREE.Vector3()).toArray();
    target.y = this.restHipsY + (J.lHip[1] + J.rHip[1]) / 2 - (ANKLE + 0.89); // straight standing leg = this model's rest height
    const place = () => { hips.position.copy(hips.parent.worldToLocal(target.clone())); hips.updateMatrixWorld(true); };
    place();
    let drop = 0;
    for (const [s, side] of SIDES) { const h = at(side + 'UpperLeg'); drop = Math.max(drop, h[1] - maxHipY(h, F[s].at, L.thigh + L.shin)); }
    if (drop > 0) { target.y -= drop; place(); }
    const W = new THREE.Quaternion();
    const set = (n, q, r) => { const b = this.bone(n); if (!b) return; W.copy(TQ(q)); if (r) W.multiply(this.R[r]); W.multiply(this.sceneQ); b.parent.getWorldQuaternion(this._q); b.quaternion.copy(this._q.invert().multiply(W)); b.updateMatrixWorld(true); };
    for (const [s, side] of SIDES) {
      const ik = legIK(at(side + 'UpperLeg'), F[s].at, L.thigh, L.shin, kneeYaw(p, F[s], s));
      set(side + 'UpperLeg', ik.qUL, s + 'UL'); set(side + 'LowerLeg', ik.qLL, s + 'LL');
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F[s].yaw * Math.PI / 180);
      set(side + 'Foot', yaw.multiply(this._sq.setFromAxisAngle(new THREE.Vector3(1, 0, 0), F[s].pitch * Math.PI / 180)).toArray()); // flat foot = the model's own standing foot
      // heel up: the toes stay flat on the floor
      const toes = this.bone(side + 'Toes');
      if (toes) { const up = p.feet[s].lift < 0.02 ? Math.max(0, F[s].pitch) : 0; toes.parent.getWorldQuaternion(this._q); W.copy(this._q); const ax = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), F[s].yaw * Math.PI / 180).applyQuaternion(W.clone().invert()); toes.quaternion.setFromAxisAngle(ax, -up * Math.PI / 180); }
    }
  }

  update(pose, color, dt) {
    if (!this.ready) return;
    this.t += dt;
    // VRM bodies are wider at the hips/chest than our stick rig: open the arms a little so hands don't sink in
    const p = { ...pose, lAbd: pose.lAbd + 6, rAbd: pose.rAbd + 6 };
    const Q = {}; const J = solve(p, Q); this.lastJ = J;
    Q.neck = TQ(Q.s2).slerp(TQ(Q.head), 0.4).toArray();
    // shoulder girdle: real shoulders shrug up as the arm rises (clavicle/scapula elevation, ~25° at full
    // overhead). Without it the deltoid pinches and the arm looks like it grows out of the neck. The upper arm's
    // WORLD direction is still exact (its local rotation is solved against this new parent).
    for (const s of ['l', 'r']) {
      const d = [J[s + 'El'][0] - J[s + 'Sh'][0], J[s + 'El'][1] - J[s + 'Sh'][1], J[s + 'El'][2] - J[s + 'Sh'][2]];
      const up = d[1] / (Math.hypot(...d) || 1), t = Math.min(1, Math.max(0, (up + 0.15) / 1.15));
      const elev = this.shrug * Math.pow(t, 1.4) * Math.PI / 180;
      Q[s + 'Sh'] = TQ(Q.s2).multiply(this._sq.setFromAxisAngle(this._zAxis, s === 'l' ? elev : -elev)).toArray();
    }
    this.applyHands(pose, Q, J);
    // 1) rotations: world W = ours * R * sceneQ, local = parentWorld^-1 * W
    const W = new THREE.Quaternion();
    for (const [n, k, r] of this.map) {
      const b = this.bone(n);
      W.copy(TQ(Q[k])); if (r) W.multiply(this.R[r]); W.multiply(this.sceneQ);
      b.parent.getWorldQuaternion(this._q);
      b.quaternion.copy(this._q.invert().multiply(W));
      b.updateMatrixWorld(true);
    }
    // 2) root: follow our pelvis x/z, then ground-snap so the lowest foot stays on the floor (+ jump)
    const hips = this.bone('hips');
    const target = new THREE.Vector3(J.pelvis[0], this.restHipsY, J.pelvis[2]);
    hips.position.copy(hips.parent.worldToLocal(target.clone())); hips.updateMatrixWorld(true);
    if (pose.feet) this.plantFeet(p, J, hips, target);
    else {
      target.y += this.restFootMin + Math.max(0, pose.jump || 0) - this.footMin();
      hips.position.copy(hips.parent.worldToLocal(target.clone()));
    }
    // big jumps (seek / rebuild) would make spring bones explode
    if (this.lastRoot && this.lastRoot.distanceTo(target) > 0.6) this.vrm.springBoneManager?.reset?.();
    this.lastRoot = target.clone();
    // 3) face: gentle smile, blinks
    const em = this.vrm.expressionManager;
    if (em) {
      this.blinkT -= dt; let blink = 0;
      if (this.blinkT < 0) { blink = Math.max(0, 1 - Math.abs(this.blinkT + 0.08) / 0.08); if (this.blinkT < -0.16) this.blinkT = 2 + Math.random() * 3; }
      em.setValue('happy', 0.35); em.setValue('blink', blink);
    }
    // sub-step physics so low frame rates don't fling the cloth
    const n = Math.min(4, Math.ceil(dt / (1 / 60))); for (let i = 0; i < n; i++) this.vrm.update(dt / n);
    this.keepOut();
    // hand trails
    const acc = new THREE.Color(color).offsetHSL(0.45, 0, 0.05); this.trailMat.color.copy(acc);
    if (this.glowMat) this.setGlow(color);
    ['leftHand', 'rightHand'].forEach((n, k) => { const tr = this.trails[k]; tr.unshift(this.bone(n).getWorldPosition(new THREE.Vector3())); if (tr.length > this.trailLen) tr.pop(); });
    let idx = 0;
    for (const tr of this.trails) for (let i = 0; i < this.trailLen; i++) {
      const q = tr[Math.min(i, tr.length - 1)], s = 0.03 * Math.pow(1 - i / this.trailLen, 1.5);
      this._o.position.copy(q); this._o.scale.setScalar(Math.max(1e-4, s)); this._o.updateMatrix(); this.trailMesh.setMatrixAt(idx++, this._o.matrix);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
  }
  set visible(v) { this.group.visible = v; this.trailMesh.visible = v && !this.noTrails; }
  /** Backup dancers: darker than the coach, so it's always clear who to follow. */
  dim(k) {
    this.glowGain = k * 0.8; const done = new Set();
    this.vrm.scene.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) if (m.isMeshToonMaterial && !done.has(m)) { done.add(m); m.color.multiplyScalar(k); m.emissive.multiplyScalar(k); } });
  }
  dispose() { this.ready = false; this.scene.remove(this.group, this.trailMesh); if (this.vrm) VRMUtils.deepDispose(this.vrm.scene); this.trailMesh.geometry.dispose(); this.trailMat.dispose(); }

  /**
   * Flat neon coach look on any VRM: pale skin, each garment flat + saturated (average of its texture),
   * hair dark-tinted, face/eyes untouched, plus a glowing back-face outline that follows the skinning.
   * Material classes by name: VRoid (…_SKIN / …_CLOTH / …_HAIR) or our Blender exports (Skin / Cloth_* / Hair).
   */
  applyNeonLook(glowColor = 0xff4fd8) {
    const vrm = this.vrm; if (!vrm || this.neon) return;
    const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
    const avg = (tex, fallback) => {
      try {
        const img = tex?.image; if (!img) return fallback.clone();
        const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
        return n ? new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace).multiply(fallback) : fallback.clone();
      } catch { return fallback.clone(); }
    };
    const cls = (name) => /(^|_)skin|SKIN/i.test(name) ? 'skin' : /CLOTH|^Cloth/i.test(name) ? 'cloth' : /HAIR|^Hair/i.test(name) ? 'hair' : 'other';
    const ours = /BYOB Dance/.test(vrm.meta?.author || ''); // our own coaches: the colours are already designed, keep them
    const nameStr = String(vrm.meta?.name || vrm.meta?.title || 'coach'); let hs = 0; for (const ch of nameStr) hs = (hs * 31 + ch.charCodeAt(0)) >>> 0;
    const hue0 = [0.83, 0.5, 0.08, 0.33, 0.75, 0.58][hs % 6]; // magenta, cyan, orange, lime, purple, azure
    this.glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(glowColor).multiplyScalar(1.35), side: THREE.BackSide, toneMapped: false });
    this.glowMat.onBeforeCompile = (sh) => {
      sh.uniforms.thick = { value: 0.017 };
      sh.vertexShader = 'uniform float thick;\nattribute float hullThin;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_SKINNING\ntransformed += normalize(normal) * thick * (1.0 - hullThin); // bind-pose normal: skinning then rotates the offset with the limb\n#endif')
        // depth bias: push the hull slightly behind the surface so it only shows at the silhouette, not through
        // concave spots (eye sockets, lips, armpits) where back faces would otherwise poke in front
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z += 0.0003 * gl_Position.w;');
    };
    const meshes = []; vrm.scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const HIDDEN = new THREE.MeshBasicMaterial({ visible: false }); let skinLike = null;
    for (const mesh of meshes) this.blankFace(mesh, ours);
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      let anyBody = false;
      const out = mats.map((mt) => {
        const k = cls(mt.name || '');
        if (/\(Outline\)/.test(mt.name || '') || mt.isOutline) return new THREE.MeshBasicMaterial({ visible: false }); // our glow hull replaces MToon outlines
        // coaches read as a blank pale mask: brows, lashes, mouth, teeth go (they also made glow rings on the face).
        // Eyes are painted skin instead of hidden: MakeHuman heads have open eye sockets the eyeballs fill.
        if (/EYE|Eye/.test(mt.name || '') && k === 'other') { skinLike ||= new THREE.MeshToonMaterial({ color: new THREE.Color(0xf6f0ff).multiplyScalar(0.5), emissive: new THREE.Color(0xf6f0ff).multiplyScalar(0.6), gradientMap: ramp, name: 'EyesAsSkin' }); return skinLike; }
        if (k === 'other' && /FACE|Face|Brow|Lash|Mouth|Teeth|Tongue/i.test(mt.name || '')) return HIDDEN;
        if (k === 'other') return mt;
        anyBody = true;
        const base = mt.color ? mt.color.clone() : new THREE.Color(1, 1, 1);
        let col;
        if (k === 'skin') col = new THREE.Color(0xf6f0ff);
        else if (k === 'hair') { col = avg(mt.map, base); const h = {}; col.getHSL(h); if (!ours) col.setHSL(h.h, Math.min(1, h.s * 1.2), Math.min(0.32, h.l)); }
        else if (ours) col = base;
        else { col = avg(mt.map, base); const h = {}; col.getHSL(h);
          // dull garments (VRoid denim/navy/grey) get a per-coach neon palette by garment type, 
          if (h.s < 0.55 || h.l < 0.3) { const slot = /Top|Shirt|Vest|Jacket|Hood/i.test(mt.name) ? 0 : /Bottom|Pant|Skirt|Short|Legg/i.test(mt.name) ? 1 : /Shoe|Sock|Boot/i.test(mt.name) ? 2 : 3;
            col.setHSL((hue0 + [0, 0.5, 0.17, 0.75][slot]) % 1, 0.95, [0.55, 0.45, 0.6, 0.55][slot]); }
          else col.setHSL(h.h, Math.max(0.8, h.s), Math.min(0.62, Math.max(0.38, h.l))); }
        // mostly self-lit flat colour (reads as flat paint) + a little real light for volume; total ≤ ~0.93 so only the glow blooms
        const nm = new THREE.MeshToonMaterial({ color: col.clone().multiplyScalar(0.6), emissive: col.clone().multiplyScalar(0.66), gradientMap: ramp, name: mt.name, transparent: mt.transparent, alphaTest: mt.alphaTest || (mt.transparent ? 0.5 : 0), side: mt.side });
        if (mt.transparent || mt.alphaTest) nm.alphaMap = null, nm.map = mt.map; // keep cut-outs (hair strands) via the texture's alpha
        if (nm.map) { nm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#ifdef USE_MAP\n  diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif'); }; }
        return nm;
      });
      mesh.material = Array.isArray(mesh.material) ? out : out[0];
      if (!anyBody) continue;
      // glow hull: same geometry + skeleton, back faces pushed out along the skinned normal.
      // Per material group: only body/cloth/hair groups glow (no rings around hidden eyes / brows).
      const hullMat = Array.isArray(mesh.material) ? out.map(m => (m === HIDDEN || m === skinLike || !m.visible || !m.isMeshToonMaterial) ? HIDDEN : this.glowMat) : this.glowMat;
      const hull = new THREE.SkinnedMesh(mesh.geometry, hullMat);
      hull.bind(mesh.skeleton, mesh.bindMatrix); hull.bindMode = mesh.bindMode;
      hull.position.copy(mesh.position); hull.quaternion.copy(mesh.quaternion); hull.scale.copy(mesh.scale);
      hull.frustumCulled = false; hull.renderOrder = -1; mesh.parent.add(hull);
    }
    this.neon = true;
  }
  /** Blank-mask face: no outline on the front of the face (it leaks through eye sockets and lips) and egg-smooth shading. */
  blankFace(mesh, ours) {
    const g = mesh.geometry, P = g.attributes.position, n = P.count, thin = new Float32Array(n); g.setAttribute('hullThin', new THREE.BufferAttribute(thin, 1));
    const head = this.vrm.humanoid.getRawBoneNode('head'), hi = mesh.skeleton.bones.indexOf(head); if (!ours || hi < 0) return;
    const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, N = g.attributes.normal, mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material], face = new Set();
    for (const gr of g.groups.length ? g.groups : [{ start: 0, count: g.index.count, materialIndex: 0 }]) if (/^Skin|^Eyes|^Face_Eye/.test(mats[gr.materialIndex].name || '')) for (let i = gr.start; i < gr.start + gr.count; i++) {
      const v = g.index.getX(i); let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(v, k) === hi) w += SW.getComponent(v, k); if (w > 0.6) face.add(v); }
    if (!face.size) return;
    const lo = new THREE.Vector3(1e9, 1e9, 1e9), up = lo.clone().negate(), v = new THREE.Vector3(), m = new THREE.Vector3(), c = new THREE.Vector3();
    for (const i of face) { v.fromBufferAttribute(P, i); lo.min(v); up.max(v); } c.addVectors(lo, up).multiplyScalar(0.5);
    const toes = this.bone('leftToes'), foot = this.bone('leftFoot'), f = toes && foot ? Math.sign(mesh.worldToLocal(toes.getWorldPosition(new THREE.Vector3())).z - mesh.worldToLocal(foot.getWorldPosition(new THREE.Vector3())).z) || 1 : 1; // which way she faces in mesh space
    for (const i of face) {
      v.fromBufferAttribute(P, i).sub(c); const front = v.z * f / ((up.z - lo.z) / 2), k = Math.max(0, Math.min(1, (front + 0.05) / 0.35)), edge = Math.abs(v.x) / ((up.x - lo.x) / 2);
      thin[i] = k * (edge > 0.86 ? 0 : 1);
      m.fromBufferAttribute(N, i).lerp(v.normalize(), 0.92 * k).normalize(); N.setXYZ(i, m.x, m.y, m.z);
    }
  }
  setGlow(color) { if (this.glowMat) this.glowMat.color.set(color).multiplyScalar(1.35 * (this.glowGain ?? 1)); }
}
