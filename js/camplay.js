// camplay.js — "Play" mode: camera check, hands up to start, live feedback, and the result at the end.
import { Camera } from './camera.js';
import { coachArms, playerArms, torso, armRatio, clampRatio, reach, scoreMove, liveMatch, rate, total } from './score.js';
import { solve } from './skeleton.js';

const $ = (id) => document.getElementById(id);
const COLOR = { Perfect: '#ffe14a', Great: '#33ddff', Good: '#88ff66', Miss: '#a99cc4' };
/** game: { S, songTime(), poseAt(t), timeOf(beat), play(), stop(), rewind(), leave() } */
export function createCamPlay(game) {
  const cam = new Camera(onPose), view = $('camView'), g = view.getContext('2d'), say = (t, bad) => { $('camSay').textContent = t; $('camSay').classList.toggle('bad', !!bad); };
  let phase = 'off', ratio = 1.05, scale = 0, held = 0, samples = [], log = [], results = [], next = 0, lastL = null, arms = { l: null, r: null }, live = { l: 0, r: 0 }, lastAt = 0, lostAt = 0, timer = 0, cache = new Map(), cacheFor = null, rateTimer = 0, torsos = [], reaches = [];
  const setPhase = (p) => { phase = p; document.body.dataset.cam = p; };
  setPhase('off');
  const coachAt = (t) => { const S = game.S; if (cacheFor !== S.routine) { cacheFor = S.routine; cache = new Map(); } const k = Math.round(t * 30) + (S.mirror ? 'm' : ''); let c = cache.get(k); if (!c) cache.set(k, c = coachArms(solve(game.poseAt(Math.round(t * 30) / 30)))); return c; };

  function onPose(L, at) {
    lastL = L; const a = cam.aspect, now = performance.now(), T = torso(L, a);
    if (T) { torsos.push(T); if (torsos.length > 20) torsos.shift(); scale = [...torsos].sort((x, y) => x - y)[torsos.length >> 1] * ratio; }
    if (phase === 'dance' && scale && L) { // the hands-up measurement is rough (bent arms): keep refining it
      const r = reach(L, a, scale / ratio); if (r) reaches.push(r); if (reaches.length % 30 === 0 && reaches.length >= 90) { const k = clampRatio([...reaches].sort((x, y) => x - y)[Math.floor(reaches.length * 0.93)]); scale *= k / ratio; ratio = k; } }
    arms = L && scale ? playerArms(L, a, scale) : { l: null, r: null };
    if (phase === 'check') check(L, a, T, Math.min(200, at - lastAt)); lastAt = at;
    if (phase === 'dance' && game.S.playing) {
      const t = game.songTime() - Math.max(0, Math.min(400, now - at)) / 1000, r3 = (v) => v && v.map(x => +x.toFixed(3)); // the song time when the picture was taken
      samples.push({ t, arms, ratio }); log.push([+t.toFixed(3), r3(arms.l), r3(arms.r), +ratio.toFixed(3)]);
      for (const k of ['l', 'r']) live[k] = live[k] * 0.6 + 0.4 * liveMatch(arms[k], k, t, coachAt);
      lostAt = arms.l || arms.r ? 0 : lostAt || now; $('camLost').hidden = !(lostAt && now - lostAt > 1500);
    }
    draw(L, a);
  }
  function check(L, a, T, dt) {
    const ok = (i) => L[i].visibility > 0.5 && L[i].y > 0.01 && L[i].y < 0.99;
    if (!L) { held = 0; return say("I can't see anyone yet. Step into view."); }
    if (!T || !ok(0)) { held = 0; return say('Step back until I can see your head and your hips.'); }
    const up = [15, 16].every(i => L[i].visibility > 0.4 && L[i].y < L[0].y); // both hands above the nose
    if (up && [15, 16].some(i => L[i].y < 0.02)) { held = 0; return say('Nearly. One more step back, so your hands fit in the picture.'); }
    held = up ? held + dt : Math.max(0, held - dt / 2); // one shaky reading doesn't start it over
    say(up ? 'Hold it…' : 'Good, I can see you. Put both hands up to start.'); $('camHold').style.width = Math.min(100, held / 8) + '%';
    if (held > 800) { const r = armRatio(L, a); if (r) { ratio = r; scale = T * r; } countdown(); }
  }
  function draw(L, a) {
    const W = view.width, H = view.height = Math.round(W / a); g.save(); g.translate(W, 0); g.scale(-1, 1); g.globalAlpha = 0.85; g.drawImage(cam.video, 0, 0, W, H); g.globalAlpha = 1;
    if (L) for (const [k, ids] of [['l', [12, 14, 16]], ['r', [11, 13, 15]]]) {
      if (phase !== 'check' && !arms[k]) continue; const m = phase === 'dance' ? live[k] : 1; g.strokeStyle = m > 0.7 ? '#88ff66' : m > 0.35 ? '#ffe14a' : '#ff4fa3'; g.lineWidth = W / 50; g.lineCap = g.lineJoin = 'round'; g.beginPath(); ids.forEach((i, n) => g[n ? 'lineTo' : 'moveTo'](L[i].x * W, L[i].y * H)); g.stroke(); }
    g.restore();
  }
  function countdown() { setPhase('count'); let n = 3; const tick = () => { if (phase !== 'count') return; if (!n) { setPhase('dance'); reset(); game.rewind(); game.play(); return; } say(String(n--)); timer = setTimeout(tick, 800); }; tick(); }
  function reset() { samples = []; reaches = []; log = []; results = []; next = 0; live = { l: 0, r: 0 }; lostAt = 0; $('camLost').hidden = true; $('camScore').textContent = ''; $('camRate').textContent = ''; }

  // called every frame: judge each move a moment after it ends (people are a little late)
  function update(t, ended) {
    if (phase !== 'dance') return; const tl = game.S.routine.timeline;
    for (; next < tl.length; next++) {
      const e = tl[next], from = game.timeOf(e.beat), to = game.timeOf(e.beat + e.beats); if (!ended && t < to + 0.6) break; if (ended && from > t - 0.5) break;
      if (e.seg < 0 || ['idle', 'ready', 'finish'].includes(e.moveId) || !samples.some(s => s.t > from && s.t < to)) continue;
      const fit = (v, k) => v && v.map(x => x * k), now = samples.map(s => ({ t: s.t, arms: { l: fit(s.arms.l, s.ratio / ratio), r: fit(s.arms.r, s.ratio / ratio) } }));
      const res = scoreMove(now, from, Math.min(to, t), coachAt); results.push({ id: e.moveId, mirror: !!e.mirror, from: +from.toFixed(2), to: +to.toFixed(2), res }); samples = samples.filter(s => s.t > to - 0.2);
      if (res && res.weight > 0.1) { const w = rate(res.score), el = $('camRate'); el.textContent = w === 'Miss' ? '' : w + '!'; el.style.color = COLOR[w]; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); clearTimeout(rateTimer); rateTimer = setTimeout(() => { el.textContent = ''; }, 1100); }
      $('camScore').textContent = Math.round(100 * total(results).score) + '%';
    }
    if (ended) finish();
  }
  function finish() {
    const fps = cam.fps, ms = cam.ms; cam.stop(); setPhase('result'); const r = total(results), pc = (v) => (v == null ? '–' : Math.round(100 * v) + '%');
    $('resScore').textContent = r.moves ? pc(r.score) : 'No score'; $('resSong').textContent = game.S.song.name;
    const line = []; if (r.moves) line.push(Object.entries(r.counts).map(([n, c]) => `${c} ${n}`).join(' · '), `Left arm ${pc(r.r)}, right arm ${pc(r.l)}`); if (r.lag != null) line.push(r.lag < 0.12 ? 'Right on the beat' : `About ${r.lag.toFixed(1)} seconds behind the coach`);
    if (r.unseen) line.push(`I couldn't see you for ${r.unseen} of the ${r.moves + r.unseen} moves`); $('resLines').replaceChildren(...line.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    last = { format: 'byob-camera-test/1', song: game.S.song.name, bpm: game.S.an.bpm, level: game.S.routine.level, camera: { fps: +fps.toFixed(1), ms: +ms.toFixed(1), width: cam.video.videoWidth, height: cam.video.videoHeight }, armRatio: +ratio.toFixed(3), total: r, moves: results, columns: ['songTime', "coach's left: elbow x,y, hand x,y", "coach's right", 'armRatio used'], samples: log }; $('resAgain').focus();
  }
  let last = null;
  async function begin() {
    clearTimeout(timer); reset(); held = 0; torsos = []; scale = 0; lastL = null; $('camHold').style.width = 0; g.clearRect(0, 0, view.width, view.height); setPhase('start'); $('camRetry').hidden = true; say('Starting the camera… your browser may ask for permission.');
    const slow = setTimeout(() => phase === 'start' && cam.stream && say('Loading the body tracker…'), 1200);
    try { if (await cam.start()) { setPhase('check'); say('Looking for you…'); } } catch (e) { if (phase !== 'start') return; cam.stop(); setPhase('error'); say(e.message, true); $('camRetry').hidden = false; } finally { clearTimeout(slow); }
  }
  function stop() { clearTimeout(timer); cam.stop(); setPhase('off'); }
  cam.onLost = () => { if (phase === 'off' || phase === 'result') return; game.stop(); cam.stop(); setPhase('error'); say('The camera was disconnected.', true); $('camRetry').hidden = false; };
  $('camRetry').onclick = begin; $('resAgain').onclick = () => { game.rewind(); begin(); }; $('camPractice').onclick = () => { stop(); game.play(); }; $('camBack').onclick = $('resBack').onclick = () => game.leave();
  $('resSave').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(last)], { type: 'application/json' })); a.download = `byob-camera-test-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  return { begin, stop, update, restart: () => { if (phase === 'dance') reset(); }, get phase() { return phase; }, get blocking() { return !['off', 'dance'].includes(phase); }, cam, get results() { return results; }, get last() { return last; } };
}
