// dancer.js — three.js stage + stylised "coach" figure driven by skeleton.solve() joint positions.
// Look: tapered limbs, shaped torso, two-tone outfit, ponytail with spring physics, hand light trails, bloom.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { solve, REST } from './skeleton.js';
import { StageSet } from './stageset.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class Stage {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 0.95;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    this.camera.position.set(0, 1.15, 6.4); this.camera.lookAt(0, 1.0, 0);

    // background gradient (redrawn when the section colour changes)
    this.bgCanvas = document.createElement('canvas'); this.bgCanvas.width = 4; this.bgCanvas.height = 256;
    this.bgTex = new THREE.CanvasTexture(this.bgCanvas); this.bgTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.bgTex; this._bgColor = null;

    this.scene.add(this.hemi = new THREE.HemisphereLight(0xffffff, 0x2a1840, 1.1));
    const key = this.key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(1.8, 3.5, 4); this.scene.add(key);
    this.rimL = new THREE.DirectionalLight(0xffffff, 2.5); this.rimL.position.set(-3, 2.5, -2.5); this.scene.add(this.rimL);
    this.rimR = new THREE.DirectionalLight(0xffffff, 2.5); this.rimR.position.set(3, 2.5, -2.5); this.scene.add(this.rimR);

    // floor: glow disc + ring
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 8, 128, 128, 128); grd.addColorStop(0, 'rgba(255,255,255,0.85)'); grd.addColorStop(0.45, 'rgba(255,255,255,0.22)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    this.floorMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), this.floorMat); this.floor.rotation.x = -Math.PI / 2; this.scene.add(this.floor);
    this.ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.1, 96), this.ringMat); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.002; this.scene.add(this.ring);

    // stage light beams
    const beamTex = (() => { const k = document.createElement('canvas'); k.width = 2; k.height = 128; const q = k.getContext('2d'); const gr = q.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 2, 128); return new THREE.CanvasTexture(k); })();
    this.beams = [-2.6, -1.2, 1.2, 2.6].map((x, i) => {
      const m = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const geo = new THREE.CylinderGeometry(0.03, 0.4, 6, 24, 1, true); geo.translate(0, -3, 0);
      const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, 5.4, -2.2); this.scene.add(mesh);
      return { mesh, phase: i * 1.7, alt: i % 2 };
    });

    this.set = new StageSet(this.scene); this.full = true; this.ui = 1; this.uiTarget = 1; this.push = 0;
    this.dancer = new Dancer(this.scene);
    this.setStage('full');

    this.composer = new EffectComposer(this.renderer);
    for (const t of [this.composer.renderTarget1, this.composer.renderTarget2]) t.samples = 4; // smooth edges
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.18, 0.4, 0.96); // toon: keep bloom for lights/trails, not skin
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._last = performance.now();
  }
  resize() {
    const el = this.renderer.domElement, w = el.clientWidth, h = el.clientHeight;
    this.renderer.setSize(w, h, false); this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 32 / Math.max(0.55, w / h) : 32; // keep full figure in frame on portrait screens
    this.camera.updateProjectionMatrix();
  }
  /** 'full' = the song-driven set, 'simple' = the plain beams-and-disc stage (lighter on slow machines). */
  setStage(kind) { this.full = kind !== 'simple'; this.set.visible = this.full; for (const m of [this.floor, this.ring, ...this.beams.map(b => b.mesh)]) m.visible = !this.full; this._bgColor = null; }
  /** Keep the whole dancer in frame, as large as fits; make room for the controls while they are showing. */
  frameCoach(dt, info) {
    this.ui += (this.uiTarget - this.ui) * (1 - Math.exp(-dt * 5));
    const gold = info.gold ? 1 : 0; this.push += (gold - this.push) * (1 - Math.exp(-dt * (gold ? 3 : 1.5)));
    const crew = this.crew?.present || 0; // three on stage: a step back, and over to the left of the cue cards
    const cam = this.camera, el = this.renderer.domElement, w = el.clientWidth, h = el.clientHeight, tan = Math.tan(cam.fov * Math.PI / 360);
    const D = Math.max(1.43 / tan, 1.12 / (tan * Math.max(0.3, w / h))) * (1 + 0.24 * this.ui) * (1 - 0.05 * this.push) * (1 + 0.06 * crew), sway = Math.sin((info.beat || 0) * Math.PI / 32);
    cam.position.set(0.28 * sway, 1.02, D); cam.lookAt(0, 1.13, 0);
    const wide = w / h > 1.25; cam.setViewOffset(w, h, wide ? w * (0.03 + 0.035 * crew) : 0, h * (0.085 * this.ui), w, h); // a little left of centre: the cue cards are on the right
  }
  /** Drop the render resolution when the machine can't keep up, rather than dropping frames. */
  autoQuality(dt) {
    this._avg = (this._avg ?? 0.016) * 0.97 + dt * 0.03; this._since = (this._since || 0) + dt; if (this._since < 2.5 || document.hidden) return;
    const r = this.renderer.getPixelRatio(), max = Math.min(2, window.devicePixelRatio); let to = r;
    if (this._avg > 0.0215) to = Math.max(0.7, r - 0.25); else if (this._avg < 0.0172 && r < max && !this._capped) to = Math.min(max, r + 0.25);
    // already at the lowest resolution and still under ~28 fps for 10 s: fall back to the simple stage
    this._slow = r <= 0.75 && this._avg > 0.036 ? (this._slow || 0) + 1 : 0; if (this._slow >= 2 && this.crew?.on && this.crew.present > 0.5) { this._slow = 0; this.crew.on = false; this.onCrewDropped?.(); }
    else if (this._slow >= 4 && this.full && this.onTooSlow) { this._slow = 0; this.onTooSlow(); }
    if (to !== r) { if (to > r) this._tried = to; else if (this._tried === r) this._capped = true; this.renderer.setPixelRatio(to); this.composer.setPixelRatio(to); this.resize(); } this._since = 0;
  }
  setBackground(color) {
    if (this._bgColor === color) return; this._bgColor = color;
    const g = this.bgCanvas.getContext('2d'), c = new THREE.Color(color);
    const top = c.clone().multiplyScalar(0.05), mid = c.clone().multiplyScalar(0.17);
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(0.55, '#' + mid.getHexString()); gr.addColorStop(1, '#07040d');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256); this.bgTex.needsUpdate = true;
  }
  /** Light rig per coach type. MToon (VRM) shades as a toon ramp, so the toon-figure rig (key 2 + rims 2.5)
   *  clips pale outfits to white; VRM gets softer key/rims and a little less exposure. */
  setLook(kind) {
    const L = kind === 'vrm' ? (this.vrmLook || { hemi: 0.55, key: 1.15, rim: 0.9, exp: 0.85, bloom: 0.1 })
      : kind === 'neon' ? { hemi: 1.1, key: 2.0, rim: 2.5, exp: 1.0, bloom: 0.35, thr: 1.05, rad: 0.08, tm: THREE.NoToneMapping }
      : kind === 'jd' ? (this.jdLook || { hemi: 0.55, key: 0.45, rim: 0.15, exp: 1.0, bloom: 0.35, thr: 1.05, rad: 0.08, tm: THREE.NoToneMapping })
      : { hemi: 1.1, key: 2.0, rim: 2.5, exp: 0.95, bloom: 0.18 };
    this.bloom.threshold = L.thr ?? 0.96; this.bloom.radius = L.rad ?? 0.4;
    this.renderer.toneMapping = L.tm ?? THREE.ACESFilmicToneMapping; // neon: flat, saturated colour blocks
    this.hemi.intensity = L.hemi; this.key.intensity = L.key; this.rimL.intensity = this.rimR.intensity = L.rim;
    this.renderer.toneMappingExposure = L.exp; this.bloom.strength = L.bloom; this.look = kind;
  }
  render(pose, { beatPhase = 0, color = '#ff66cc', beat = 0, role = 'verse', energy = 0.4, gold = false, build = 0, live = false, show = null } = {}) {
    const now = performance.now(), raw = (now - this._last) / 1000, dt = Math.min(0.05, raw); this._last = now;
    this.autoQuality(Math.min(0.2, raw)); this.frameCoach(dt, { gold: this.full && gold, beat });
    const crewFeet = this.crew ? this.crew.update(this.full ? show : null, color, dt) : [];
    if (this.full) { const J = solve(pose); this.set.update({ beat, color, role, energy, gold, build, live }, [...['l', 'r'].map(s => [(J[s + 'An'][0] + J[s + 'Toe'][0]) / 2, Math.max(0, J[s + 'Toe'][1] - 0.035), (J[s + 'An'][2] + J[s + 'Toe'][2]) / 2]), ...crewFeet], dt); }
    this.setBackground(color);
    if (this.coach) this.coach.update(pose, color, dt); else this.dancer.update(pose, color, dt);
    const pulse = Math.pow(1 - beatPhase, 3), col = new THREE.Color(color), comp = col.clone().offsetHSL(0.5, 0, 0);
    this.floorMat.color.copy(col).multiplyScalar(0.5 + 0.6 * pulse); this.floor.scale.setScalar(0.9 + 0.2 * pulse);
    this.ringMat.color.copy(col); this.ringMat.opacity = 0.25 + 0.5 * pulse; this.ring.scale.setScalar(1 + 0.06 * pulse);
    this.rimL.color.copy(col); this.rimR.color.copy(comp);
    if (this.look === 'vrm') { this.rimL.color.lerp(new THREE.Color(1, 1, 1), 0.5); this.rimR.color.lerp(new THREE.Color(1, 1, 1), 0.5); } // keep skin/outfit colours true
    for (const b of this.beams) {
      b.mesh.rotation.z = 0.35 * Math.sin(beat * Math.PI / 4 + b.phase); b.mesh.rotation.x = 0.2 + 0.1 * Math.sin(beat * Math.PI / 8 + b.phase);
      b.mesh.material.color.copy(b.alt ? comp : col); b.mesh.material.opacity = 0.06 + 0.08 * pulse;
    }
    this.composer.render();
  }
}

// tapered capsule from y=0 (radius r0) to y=len (radius r1)
function taper(r0, r1, len, seg = 14) {
  const pts = [];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r0 * Math.cos(a)), r0 * Math.sin(a))); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, r1 * Math.cos(a)), len + r1 * Math.sin(a))); }
  return new THREE.LatheGeometry(pts, seg);
}

// unit-height lathe from [radius, y] profile points; scaled per-axis at runtime
function torsoLathe(profile) { return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y)), 28); }

// ---- toon look: cel-shading ramp + inverted-hull ink outline (constant width in view space) ----
function toonRamp() {
  const d = new Uint8Array([60, 60, 60, 255, 135, 135, 135, 255, 200, 200, 200, 255, 232, 232, 232, 255]);
  const t = new THREE.DataTexture(d, 4, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const OUTLINE = new THREE.ShaderMaterial({
  uniforms: { thickness: { value: 0.018 }, color: { value: new THREE.Color(0x140a26) } },
  vertexShader: `uniform float thickness; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * thickness; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color,1.0); }`,
  side: THREE.BackSide,
});
function inked(mesh) { const o = new THREE.Mesh(mesh.geometry, OUTLINE); o.renderOrder = -1; mesh.add(o); return mesh; }

// [from, to, radiusFrom, radiusTo, material]
const LIMB_SPEC = [
  ['lSh', 'lEl', 0.056, 0.044, 'skin'], ['lEl', 'lHa', 0.042, 0.032, 'skin'],
  ['rSh', 'rEl', 0.056, 0.044, 'skin'], ['rEl', 'rHa', 0.042, 0.032, 'skin'],
  ['lHip', 'lKn', 0.088, 0.062, 'outfit2'], ['lKn', 'lAn', 0.058, 0.04, 'skin'],
  ['rHip', 'rKn', 0.088, 0.062, 'outfit2'], ['rKn', 'rAn', 0.058, 0.04, 'skin'],
  ['chest', 'neck', 0.05, 0.045, 'skin'],
];

class Dancer {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const ramp = toonRamp();
    const mk = (opts) => new THREE.MeshToonMaterial({ gradientMap: ramp, ...opts });
    this.mat = { skin: mk({ color: 0xffe0cf }), outfit: mk({ emissiveIntensity: 0.12 }), outfit2: mk({}), accent: mk({ emissiveIntensity: 0.35 }), hair: mk({ emissiveIntensity: 0.15 }) };
    const J = solve(REST);
    this.limbs = LIMB_SPEC.map(([a, b, r0, r1, m]) => {
      const len = V(J[a]).distanceTo(V(J[b]));
      const mesh = inked(new THREE.Mesh(taper(r0, r1, len), this.mat[m])); this.group.add(mesh); return { a, b, mesh };
    });
    const sphere = new THREE.SphereGeometry(1, 28, 20);
    const ell = (sx, sy, sz, m, ink = true) => { const mesh = new THREE.Mesh(sphere, this.mat[m]); mesh.scale.set(sx, sy, sz); if (ink) inked(mesh); this.group.add(mesh); return mesh; };
    // torso = two lathe pieces (hips->waist, waist->shoulders) so the spine can bend without a 'snowman' look
    const lowGeo = torsoLathe([[0.0, 0.0], [0.62, 0.0], [0.86, 0.18], [0.84, 0.5], [0.7, 1.0]]);
    const upGeo = torsoLathe([[0.7, 0.0], [0.8, 0.35], [0.95, 0.68], [0.9, 0.9], [0.62, 1.1], [0.28, 1.2], [0.0, 1.23]]);
    this.torsoLow = inked(new THREE.Mesh(lowGeo, this.mat.outfit2)); this.torsoUp = inked(new THREE.Mesh(upGeo, this.mat.outfit)); this.group.add(this.torsoLow, this.torsoUp);
    this.lShoulder = ell(0.058, 0.058, 0.058, 'outfit'); this.rShoulder = ell(0.058, 0.058, 0.058, 'outfit');
    this.lKnee = ell(0.06, 0.06, 0.06, 'outfit2'); this.rKnee = ell(0.06, 0.06, 0.06, 'outfit2');
    // anime head: bigger, with big eyes, blush, small mouth, and spiky hair (all children of the head, in its unit-sphere space)
    this.head = ell(0.12, 0.138, 0.124, 'skin');
    const face = (m, x, y, z, sx, sy, sz) => { const f = new THREE.Mesh(sphere, m); f.position.set(x, y, z); f.scale.set(sx, sy, sz); this.head.add(f); return f; };
    const eyeM = new THREE.MeshBasicMaterial({ color: 0x241640 }), whiteM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.irisM = new THREE.MeshBasicMaterial({ color: 0x6a4cff });
    const blushM = new THREE.MeshBasicMaterial({ color: 0xff7aa8, transparent: true, opacity: 0.45, depthWrite: false });
    for (const s of [-1, 1]) {
      face(eyeM, 0.36 * s, -0.06, 0.88, 0.2, 0.3, 0.1);
      face(this.irisM, 0.36 * s, -0.12, 0.93, 0.13, 0.17, 0.06);
      face(whiteM, 0.31 * s, 0.03, 0.97, 0.06, 0.07, 0.03);
      face(eyeM, 0.36 * s, 0.25, 0.86, 0.2, 0.03, 0.05).rotation.z = -0.25 * s; // brow
      face(blushM, 0.58 * s, -0.34, 0.72, 0.16, 0.07, 0.05);
    }
    face(eyeM, 0, -0.5, 0.86, 0.09, 0.025, 0.03); // mouth
    this.hairCap = new THREE.Mesh(sphere, this.mat.hair); this.hairCap.position.set(0, 0.12, -0.08); this.hairCap.scale.set(1.08, 0.98, 1.06); inked(this.hairCap); this.head.add(this.hairCap);
    const cone = new THREE.ConeGeometry(1, 1, 10), Yv = new THREE.Vector3(0, 1, 0);
    const spike = (dir, base, r, len) => { const d = dir.clone().normalize(), c = new THREE.Mesh(cone, this.mat.hair); c.quaternion.setFromUnitVectors(Yv, d); c.position.copy(base).addScaledVector(d, len * 0.5); c.scale.set(r, len, r); inked(c); this.head.add(c); };
    // bangs over the forehead (pointing down) + spikes around the sides/back
    for (const x of [-0.5, -0.2, 0.12, 0.42]) spike(new THREE.Vector3(x * 0.3, -1, 0.35), new THREE.Vector3(x, 0.62, 0.72), 0.2, 0.55);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.35 + 1.3 * i / 8), el = 0.25 + 0.25 * (i % 2); const d = new THREE.Vector3(Math.sin(a), el - 0.55, Math.cos(a)); spike(d, new THREE.Vector3(Math.sin(a) * 0.85, 0.35 + el * 0.4, Math.cos(a) * 0.85), 0.24, 0.75); }
    this.lHand = ell(0.045, 0.055, 0.03, 'skin'); this.rHand = ell(0.045, 0.055, 0.03, 'skin');
    this.lFoot = ell(0.05, 0.045, 0.1, 'accent'); this.rFoot = ell(0.05, 0.045, 0.1, 'accent');
    // ponytail chain (verlet) — free secondary motion that reacts to every move
    this.tail = []; this.tailMeshes = [];
    for (let i = 0; i < 6; i++) { this.tail.push({ p: new THREE.Vector3(), q: new THREE.Vector3() }); const r = 0.05 - i * 0.006; this.tailMeshes.push(ell(r, r, r, 'hair')); }
    this.tailInit = false;
    // hand light trails
    this.trailLen = 22; this.trails = [[], []];
    this.trailMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.trailMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), this.trailMat, this.trailLen * 2);
    this.group.add(this.trailMesh);
    this._up = new THREE.Vector3(0, 1, 0); this._v = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._o = new THREE.Object3D();
  }
  orient(mesh, center, yAxis, xHint) {
    const y = yAxis.clone().normalize(), x = xHint.clone().sub(y.clone().multiplyScalar(xHint.dot(y))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    this._m.makeBasis(x, y, z); mesh.quaternion.setFromRotationMatrix(this._m); mesh.position.copy(center);
    return { x, y, z };
  }
  update(pose, color, dt) {
    const c = new THREE.Color(color);
    this.mat.outfit.color.copy(c); this.mat.outfit.emissive.copy(c);
    this.mat.outfit2.color.set(0x2b2350); this.mat.outfit2.emissive.set(0x000000);
    this.mat.skin.emissive.set(0x000000);
    const acc = c.clone().offsetHSL(0.45, 0, 0.05); this.mat.accent.color.copy(acc); this.mat.accent.emissive.copy(acc);
    const hairC = c.clone().offsetHSL(0.58, -0.1, 0.1); this.mat.hair.color.copy(hairC); this.mat.hair.emissive.copy(hairC);
    this.irisM.color.copy(acc).offsetHSL(0, 0, -0.15);
    this.trailMat.color.copy(acc);

    const J = solve(pose), P = {}; for (const k in J) P[k] = V(J[k]);
    for (const L of this.limbs) {
      L.mesh.position.copy(P[L.a]);
      this._v.subVectors(P[L.b], P[L.a]).normalize(); L.mesh.quaternion.setFromUnitVectors(this._up, this._v);
    }
    const side = P.lSh.clone().sub(P.rSh), hipSide = P.lHip.clone().sub(P.rHip);
    const lowBase = P.pelvis.clone().add(P.mid.clone().sub(P.pelvis).multiplyScalar(-0.28));
    this.orient(this.torsoLow, lowBase, P.mid.clone().sub(P.pelvis), hipSide);
    this.torsoLow.scale.set(0.175, lowBase.distanceTo(P.mid), 0.115);
    this.orient(this.torsoUp, P.mid, P.chest.clone().sub(P.mid), side);
    this.torsoUp.scale.set(0.19, P.mid.distanceTo(P.chest), 0.12);
    this.lShoulder.position.copy(P.lSh); this.rShoulder.position.copy(P.rSh);
    this.lKnee.position.copy(P.lKn); this.rKnee.position.copy(P.rKn);
    const hb = this.orient(this.head, P.head.clone().add(P.head.clone().sub(P.neck).normalize().multiplyScalar(0.025)), P.head.clone().sub(P.neck), side);
    for (const [h, el, ha] of [[this.lHand, 'lEl', 'lHa'], [this.rHand, 'rEl', 'rHa']]) {
      const dir = P[ha].clone().sub(P[el]); this.orient(h, P[ha].clone().addScaledVector(dir.clone().normalize(), 0.03), dir, side);
    }
    for (const [f, an, toe] of [[this.lFoot, 'lAn', 'lToe'], [this.rFoot, 'rAn', 'rToe']]) {
      f.position.copy(P[an]).lerp(P[toe], 0.55); f.position.y -= 0.01; f.lookAt(P[toe].clone().addScaledVector(P[toe].clone().sub(P[an]), 1));
    }
    // ponytail: verlet chain hanging from the back of the head
    const anchor = P.head.clone().addScaledVector(hb.y, 0.1).addScaledVector(hb.z, -0.12), seg = 0.06;
    if (!this.tailInit || this.tail[0].p.distanceTo(anchor) > 0.5) {
      this.tail.forEach((n, i) => { n.p.copy(anchor).add(new THREE.Vector3(0, -seg * i, -0.02 * i)); n.q.copy(n.p); }); this.tailInit = true;
    }
    const g = -9.8 * dt * dt;
    this.tail.forEach((n, i) => {
      if (i === 0) { n.q.copy(n.p); n.p.copy(anchor); return; }
      const vel = n.p.clone().sub(n.q).multiplyScalar(0.9); n.q.copy(n.p); n.p.add(vel); n.p.y += g;
    });
    for (let it = 0; it < 3; it++) for (let i = 1; i < this.tail.length; i++) {
      const a = this.tail[i - 1].p, b = this.tail[i].p, d = b.clone().sub(a), L = d.length() || 1e-6;
      b.copy(a).addScaledVector(d, seg / L);
      const back = b.clone().sub(P.head).dot(hb.z); if (back > -0.06) b.addScaledVector(hb.z, -0.06 - back); // stay behind the head
    }
    this.tail.forEach((n, i) => this.tailMeshes[i].position.copy(n.p));
    // hand trails
    [P.lHa, P.rHa].forEach((p, k) => { const tr = this.trails[k]; tr.unshift(p.clone()); if (tr.length > this.trailLen) tr.pop(); });
    let idx = 0;
    for (const tr of this.trails) for (let i = 0; i < this.trailLen; i++) {
      const p = tr[Math.min(i, tr.length - 1)], s = 0.034 * Math.pow(1 - i / this.trailLen, 1.5);
      this._o.position.copy(p); this._o.scale.setScalar(Math.max(1e-4, s)); this._o.updateMatrix(); this.trailMesh.setMatrixAt(idx++, this._o.matrix);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
  }
}

// =============================================================================================
// Neon coach — dance-game-style readable silhouette on the rig's exact proportions (what the mocap was fitted
// to, so claps meet and hands land where the move intends). Flat colour-blocked costume with a fresnel rim,
// contrasting gloves + boots so arms read from across a room, thick glowing outline (bloom does the glow).
// =============================================================================================
const neonMat = (base) => new THREE.ShaderMaterial({
  uniforms: { base: { value: new THREE.Color(base) }, rim: { value: new THREE.Color(0xffffff) }, rimStr: { value: 0.35 } },
  vertexShader: `varying vec3 vN; varying vec3 vV;
    void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform vec3 base; uniform vec3 rim; uniform float rimStr; varying vec3 vN; varying vec3 vV;
    void main(){ vec3 n = normalize(vN); float f = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
      float shade = 0.72 + 0.28 * (0.5 + 0.5 * n.y);           // soft top light so volumes read, still flat
      gl_FragColor = vec4(min(base * shade + rim * f * rimStr, vec3(0.92)), 1.0); }` // capped < bloom threshold: only the outline glows,
});
const NEON_GLOW = new THREE.ShaderMaterial({
  uniforms: { thickness: { value: 0.02 }, color: { value: new THREE.Color(0xff66cc) } },
  vertexShader: OUTLINE.vertexShader,
  fragmentShader: `uniform vec3 color; void main(){ gl_FragColor = vec4(color * 1.35, 1.0); }`, // >1 so bloom picks only the outline
  side: THREE.BackSide,
});

export class NeonDancer extends Dancer {
  constructor(scene) {
    super(scene);
    this.neon = { top: neonMat(0xff66cc), pants: neonMat(0x2b2350), glove: neonMat(0xffe14a), head: neonMat(0x1d1436), hair: neonMat(0x1d1436) };
    const N = this.neon;
    // limb order follows LIMB_SPEC: l upper arm, l forearm, r upper arm, r forearm, l thigh, l shin, r thigh, r shin, neck
    const limbMat = [N.top, N.glove, N.top, N.glove, N.pants, N.pants, N.pants, N.pants, N.head];
    this.limbs.forEach((L, i) => { L.mesh.material = limbMat[i]; });
    const set = (mesh, m) => { mesh.material = m; };
    set(this.torsoUp, N.top); set(this.torsoLow, N.pants);
    [this.lShoulder, this.rShoulder].forEach(m => set(m, N.top));
    [this.lKnee, this.rKnee].forEach(m => set(m, N.pants));
    [this.lHand, this.rHand].forEach(m => { set(m, N.glove); m.scale.set(0.055, 0.066, 0.04); }); // mitts: big, bright hands
    [this.lFoot, this.rFoot].forEach(m => { set(m, N.glove); m.scale.set(0.056, 0.05, 0.11); });
    this.tailMeshes.forEach(m => { set(m, N.hair); m.scale.multiplyScalar(1.4); }); // overlap -> reads as one ponytail
    // realistic head size (the anime head was 1.2x), smooth hair cap, no face / spikes — a silhouette, like a pictogram
    set(this.head, N.head); this.head.scale.set(0.098, 0.117, 0.104);
    for (const c of [...this.head.children]) { if (c === this.hairCap) continue; if (c.material !== OUTLINE) c.visible = false; }
    set(this.hairCap, N.hair);
    // elbows were bare joins on the toon figure; neon blocks need caps there too
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    this.elbows = [0, 1].map(() => { const e = new THREE.Mesh(sphere, N.top); e.scale.setScalar(0.046); this.group.add(e); return e; });
    // swap every ink hull for the glow hull
    this.group.traverse(o => { if (o.material === OUTLINE) o.material = NEON_GLOW; });
    for (const e of this.elbows) inked(e).children[0].material = NEON_GLOW;
    this.group.visible = false;
  }
  update(pose, color, dt) {
    super.update(pose, color, dt);
    const c = new THREE.Color(color), hsl = {}; c.getHSL(hsl);
    const N = this.neon;
    N.top.uniforms.base.value.copy(c);
    N.pants.uniforms.base.value.setHSL((hsl.h + 0.62) % 1, 0.55, 0.16);
    N.glove.uniforms.base.value.setHSL((hsl.h + 0.5) % 1, 1, 0.5);      // complementary, high-key: arms pop
    N.hair.uniforms.base.value.setHSL((hsl.h + 0.62) % 1, 0.5, 0.12);
    N.head.uniforms.base.value.setHSL((hsl.h + 0.62) % 1, 0.45, 0.14);
    for (const k in N) N[k].uniforms.rim.value.copy(c).lerp(new THREE.Color(1, 1, 1), 0.2);
    NEON_GLOW.uniforms.color.value.copy(c);
    this.trailMat.color.copy(N.glove.uniforms.base.value);
    const J = solve(pose);
    this.elbows[0].position.copy(V(J.lEl)); this.elbows[1].position.copy(V(J.rEl));
  }
  set visible(v) { this.group.visible = v; }
}
