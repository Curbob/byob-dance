// stageset.js — the stage around the coach: LED wall, neon arches, light-up floor, speakers, confetti.
// Everything is driven by the song: section role and energy, the beat, and how close the next chorus is.
import * as THREE from 'three';

const WALL = { w: 17, h: 8, z: -5.2 };
// The wall picture as a function, so the floor can reflect it without rendering the scene twice.
const PICTURE = `
  uniform float uBeat, uTime, uVerse, uChorus, uBridge, uGold, uBuild, uEnergy, uFlash; uniform vec3 uA, uB, uD;
  float h1(float n){ return fract(sin(n * 91.7) * 43758.5453); }
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 picture(vec2 w){ // w = metres on the wall, origin behind the coach's chest
    float ph = fract(uBeat), hit = pow(1.0 - ph, 2.5), r = length(w), a = atan(w.y, w.x);
    vec3 deep = uD * 0.13 + uB * 0.02, c = deep * (1.15 - 0.12 * r);
    // verse: slow chevrons, and an equaliser along the bottom
    float chev = abs(fract(w.y * 0.42 - abs(w.x) * 0.30 - uTime * 0.07) - 0.5) * 2.0;
    vec3 v = mix(uA, uB, 0.5 + 0.5 * sin(w.x * 0.6 + uTime * 0.2)) * smoothstep(0.62, 0.72, chev) * 0.20;
    float col = floor(w.x * 2.2), lvl = 0.25 + (0.35 + 0.9 * h1(col + floor(uBeat))) * (0.35 + 0.65 * hit) * (0.5 + uEnergy);
    v += uB * step(w.y + 1.5, lvl) * step(0.16, fract(w.x * 2.2)) * 0.36;
    c += v * uVerse;
    // chorus: turning sunburst, rings leaving on every beat
    float ray = smoothstep(0.46, 0.54, abs(fract(a / 6.28318 * 9.0 + uTime * 0.045) - 0.5) * 2.0);
    vec3 k = mix(uA * 0.48, uB * 0.20, ray) * (0.62 + 0.38 * hit);
    float ring = smoothstep(0.16, 0.0, abs(r - 0.9 - ph * 3.6)) * (1.0 - ph); k += mix(uB, vec3(1.0), 0.35) * ring * 0.55;
    c = mix(c, k, uChorus);
    // bridge: dark, drifting discs and stars
    vec3 b = deep * 0.5; for (int i = 0; i < 6; i++) { float f = float(i); vec2 q = vec2(sin(uTime * 0.11 + f * 2.1) * 4.5, cos(uTime * 0.09 + f * 1.3) * 1.6 + 0.4); float d = length(w - q), R = 0.5 + 0.55 * h1(f + 3.0);
      b += mix(uA, uB, h1(f)) * (smoothstep(R, R - 0.03, d) * 0.10 + smoothstep(0.05, 0.0, abs(d - R)) * 0.34); }
    vec2 sg = floor(w * 5.0); b += vec3(step(0.975, h2(sg))) * (0.25 + 0.5 * sin(uTime * 2.0 + h2(sg.yx) * 40.0)) * 0.5;
    c = mix(c, b, uBridge);
    // build-up before a chorus: strobing bars closing in
    c += uB * uBuild * step(0.5, fract(uBeat * (uBuild > 0.6 ? 4.0 : 2.0))) * step(1.0 - 0.8 * uBuild, abs(fract(w.x * 0.5) - 0.5) * 2.0) * 0.4;
    // star move: gold burst
    float gr = smoothstep(0.35, 0.65, abs(fract(a / 6.28318 * 12.0 - uTime * 0.12) - 0.5) * 2.0);
    vec3 g = mix(vec3(0.26, 0.10, 0.03), vec3(0.72, 0.40, 0.03), gr) * (0.55 + 0.35 * hit) + vec3(1.0, 0.9, 0.5) * step(0.985, h2(floor(w * 7.0) + floor(uBeat * 4.0)));
    c = mix(c, g, uGold);
    c *= 1.0 - 0.5 * exp(-dot(w * vec2(1.0, 0.6), w * vec2(1.0, 0.6)) * 0.55);   // keep it darker right behind the coach
    return c + uFlash * mix(uB, vec3(1.0), 0.5) * 0.35;
  }`;

export class StageSet {
  constructor(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    const U = this.U = { uBeat: { value: 0 }, uTime: { value: 0 }, uVerse: { value: 1 }, uChorus: { value: 0 }, uBridge: { value: 0 }, uGold: { value: 0 }, uBuild: { value: 0 }, uEnergy: { value: 0.5 }, uFlash: { value: 0 },
      uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uD: { value: new THREE.Color() }, uFeet: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 99)) } };
    // ---- LED wall
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, WALL.h), new THREE.ShaderMaterial({ uniforms: U, depthWrite: false,
      vertexShader: 'varying vec2 vW; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xy - vec2(0.0, 1.35); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec2 vW; ${PICTURE}
        void main(){ vec2 cell = fract(vW * 12.0) - 0.5; float dot_ = smoothstep(0.5, 0.28, length(cell)); vec3 c = picture((floor(vW * 12.0) + 0.5) / 12.0);
          gl_FragColor = vec4(c * (0.58 + 0.5 * dot_), 1.0); #include <colorspace_fragment>
        }`.replace('#include <colorspace_fragment>', '\n#include <colorspace_fragment>\n') }));
    wall.position.set(0, WALL.h / 2 - 0.6, WALL.z); wall.renderOrder = -10; this.group.add(wall);
    // ---- floor: glowing tiles + a true mirror of the wall picture + soft shadows under the feet
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(WALL.w, 9.6), new THREE.ShaderMaterial({ uniforms: U, transparent: true,
      vertexShader: 'varying vec3 vP; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 vP; uniform vec3 uFeet[6]; ${PICTURE}
        void main(){
          vec3 d = normalize(vP - cameraPosition); d.y = -d.y; float s = (${WALL.z.toFixed(1)} - vP.z) / min(d.z, -0.001); vec3 hit = vP + d * s;
          float fres = mix(0.22, 0.75, pow(1.0 - abs(d.y), 3.0));
          vec3 c = vec3(0.012, 0.008, 0.03) + picture(vec2(hit.x, hit.y - 1.35)) * fres * smoothstep(7.0, 1.0, hit.y);
          vec2 t = vP.xz / 0.72, id = floor(t), f = abs(fract(t) - 0.5); float edge = smoothstep(0.455, 0.49, max(f.x, f.y)), inside = smoothstep(0.47, 0.40, max(f.x, f.y));
          float ph = fract(uBeat), pulse = pow(1.0 - ph, 2.0), dist = length((id + 0.5) * 0.72);
          float chk = mod(id.x + id.y + floor(uBeat), 2.0), wave = smoothstep(0.55, 0.0, abs(dist - ph * 3.4));
          float lit = mix(wave * 0.30 * uVerse + wave * 0.12 * uBridge, chk * (0.16 + 0.42 * pulse), uChorus); lit = mix(lit, chk * 0.35 + 0.35 * pulse, uGold);
          vec3 tc = mix(mix(uA, uB, mod(id.x + id.y, 2.0)), vec3(1.0, 0.72, 0.15), uGold);
          float fade = smoothstep(4.6, 1.2, length(vP.xz * vec2(0.8, 1.0)));
          c += tc * (lit * inside + edge * (0.10 + 0.22 * pulse)) * fade;
          for (int i = 0; i < 6; i++) { vec2 q = (vP.xz - uFeet[i].xz - vec2(0.0, 0.05)) * vec2(1.0, 0.8); float hgt = uFeet[i].y; c *= 1.0 - 0.72 * exp(-dot(q, q) / (0.045 + 0.08 * hgt)) / (1.0 + 4.0 * hgt); }
          gl_FragColor = vec4(c, 0.86);
          #include <colorspace_fragment>
        }` }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.004, WALL.z + 4.8); floor.renderOrder = -5; this.group.add(floor);
    // ---- neon arches, each with its mirror image under the see-through floor
    this.arches = []; const arch = (w, h) => { const P = [[-w, 0], [-w, h * 0.68], [-w * 0.62, h], [w * 0.62, h], [w, h * 0.68], [w, 0]].map(p => new THREE.Vector3(p[0], p[1], 0)), cp = new THREE.CurvePath(); for (let i = 1; i < P.length; i++) cp.add(new THREE.LineCurve3(P[i - 1], P[i])); return cp; };
    const dark = new THREE.MeshBasicMaterial({ color: 0x0b0716 });
    [[2.55, 2.95, -1.5], [2.75, 3.2, -2.4], [2.95, 3.45, -3.3], [3.15, 3.7, -4.2]].forEach(([w, h, z], i) => {
      const path = arch(w, h), mat = new THREE.MeshBasicMaterial({ toneMapped: false }), refl = new THREE.MeshBasicMaterial({ toneMapped: false });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 90, 0.026, 8), mat), back = new THREE.Mesh(new THREE.TubeGeometry(path, 90, 0.085, 6), dark);
      tube.position.z = z + 0.09; back.position.z = z; const m = new THREE.Mesh(tube.geometry, refl); m.scale.y = -1; m.position.z = tube.position.z; m.renderOrder = -8; refl.side = THREE.BackSide;
      this.group.add(tube, back, m); this.arches.push({ mat, refl, i });
    });
    // ---- speaker stacks
    this.cones = []; const box = new THREE.MeshBasicMaterial({ color: 0x120c22 }), rimM = this.rimM = new THREE.MeshBasicMaterial({ toneMapped: false });
    for (const sx of [-1, 1]) for (const [y, s] of [[0.33, 0.66], [0.91, 0.5]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(s, s * (y < 0.5 ? 1 : 1), 0.4), box); b.position.set(sx * 2.05, y, -2.0); b.rotation.y = -sx * 0.28;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(s * 0.33, 0.014, 8, 36), rimM), cone = new THREE.Mesh(new THREE.CircleGeometry(s * 0.27, 28), new THREE.MeshBasicMaterial({ color: 0x2a1c4a })); ring.position.z = cone.position.z = 0.205; b.add(ring, cone);
      b.add(new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: 0x3a2a66 }))); this.group.add(b); this.cones.push(cone, ring);
    }
    // ---- confetti and drifting lights
    this.N = 220; this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.045, 0.07), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), this.N); this.conf.frustumCulled = false; this.group.add(this.conf);
    this.bits = Array.from({ length: this.N }, () => ({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: Math.random() * 6, s: 4 + Math.random() * 6, life: 0 })); this.next = 0;
    this._o = new THREE.Object3D(); this._c = new THREE.Color(); this.mode = ''; this.w = { uVerse: 1, uChorus: 0, uBridge: 0, uGold: 0 }; this.flash = 0;
  }
  burst(n, colors) {
    for (let i = 0; i < n; i++) { const k = this.next++ % this.N, b = this.bits[k], sx = i % 2 ? 1 : -1;
      b.p.set(sx * (2.1 + Math.random() * 0.3), 0.9 + Math.random() * 0.3, -1.6 - Math.random() * 0.5); b.v.set(-sx * (0.4 + Math.random() * 2.0), 3.6 + Math.random() * 2.6, Math.random() * 0.9); b.life = 5;
      this.conf.setColorAt(k, this._c.set(colors[i % colors.length])); }
    if (this.conf.instanceColor) this.conf.instanceColor.needsUpdate = true;
  }
  /** info: { beat, color, role, energy, gold, build (0..1 run-up to a chorus), live (playing, so effects may fire) }; feet: [[x, height, z], ...] */
  update(info, feet, dt) {
    const U = this.U, role = info.gold ? 'gold' : info.role === 'chorus' ? 'chorus' : info.role === 'bridge' ? 'bridge' : 'verse';
    const col = U.uA.value.set(info.color), hsl = {}; col.getHSL(hsl); const warm = hsl.h > 0.04 && hsl.h < 0.2; // dark yellow turns to mud: warm sections get orange light on a purple room
    U.uB.value.setHSL(warm ? 0.87 : (hsl.h + 0.36) % 1, 0.95, 0.58); U.uD.value.setHSL(warm ? 0.76 : hsl.h, 0.9, 0.55); if (warm) col.setHSL(0.09, 1, 0.53);
    if (role !== this.mode) {
      if (this.mode && info.live) { if (role === 'chorus') { this.flash = 1; this.burst(110, ['#ff4fa3', '#33ddff', '#ffe14a', '#ffffff', '#b14dff']); } if (role === 'gold') { this.flash = 0.8; this.burst(110, ['#ffd54a', '#fff2b0', '#ffae00']); } }
      this.mode = role;
    }
    const k = 1 - Math.exp(-dt * (role === 'chorus' || role === 'gold' ? 14 : 4)), T = { uVerse: role === 'verse', uChorus: role === 'chorus', uBridge: role === 'bridge', uGold: role === 'gold' };
    for (const n in T) { this.w[n] += (+T[n] - this.w[n]) * k; U[n].value = this.w[n]; }
    this.flash *= Math.exp(-dt * 5); U.uFlash.value = this.flash; U.uBeat.value = Math.max(0, info.beat); U.uTime.value = Math.max(0, info.beat) * 0.5; U.uEnergy.value = info.energy; U.uBuild.value = role === 'chorus' || role === 'gold' ? 0 : info.build;
    U.uFeet.value.forEach((v, i) => feet[i] ? v.set(...feet[i]) : v.set(0, 0, 99));
    // arches: a light runs back to front on the beat; all on in the chorus
    const ph = ((info.beat % 1) + 1) % 1, hit = Math.pow(1 - ph, 2), step = ((Math.floor(info.beat) % 4) + 4) % 4, c = this._c;
    for (const a of this.arches) {
      const mine = (3 - a.i) === step ? hit : 0, full = this.w.uChorus + this.w.uGold, lvl = Math.max(0.16 + 0.9 * mine * (1 - full), full * (0.7 + 0.6 * hit), info.build * (Math.floor(info.beat * 4) % 2 ? 1 : 0.2)) * (1 - 0.45 * this.w.uBridge);
      c.copy(a.i % 2 ? U.uB.value : col).lerp(this._gold ||= new THREE.Color('#ffc93c'), this.w.uGold); a.mat.color.copy(c).multiplyScalar(lvl * 1.25); a.refl.color.copy(c).multiplyScalar(lvl * 0.6);
    }
    this.rimM.color.copy(U.uB.value).multiplyScalar(0.45 + 0.6 * hit); for (const m of this.cones) m.scale.setScalar(1 + 0.07 * hit * (0.5 + info.energy));
    for (let i = 0; i < this.N; i++) { const b = this.bits[i], o = this._o;
      if (b.life > 0) { b.life -= dt; b.v.y -= 5.2 * dt; b.v.multiplyScalar(Math.exp(-dt * 0.9)); if (b.v.y < -0.9) b.v.y = -0.9; b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.r + b.life * b.s) * 0.25 * dt; if (b.p.y < 0.01) { b.p.y = 0.01; b.v.set(0, 0, 0); } }
      o.position.copy(b.p); o.rotation.set(b.p.y > 0.02 ? b.r + b.life * b.s : -1.57, b.r * 2 + b.life * 2, b.r); o.scale.setScalar(b.life > 0 ? Math.min(1, b.life) : 0.0001); o.updateMatrix(); this.conf.setMatrixAt(i, o.matrix); }
    this.conf.instanceMatrix.needsUpdate = true;
  }
  set visible(v) { this.group.visible = v; }
}
