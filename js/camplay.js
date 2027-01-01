// camplay.js — "Play" mode: camera check, hands up to start, live feedback, and the result at the end.
import { Camera } from './camera.js';
import { coachArms, playerArms, torso, armRatio, clampRatio, reach, scoreMove, liveMatch, findLag, LAG0, MAX_LAG, NEAR, rate, total, shareOut, pointsOf, starsFor, starFill, STAR_AT } from './score.js';
import { addResult } from './best.js';
import { cleanName } from './challenge.js';
import { solve } from './skeleton.js';

const $ = (id) => document.getElementById(id);
const COLOR = { Perfect: '#ffe14a', Great: '#33ddff', Good: '#88ff66', Miss: '#a99cc4' };
/** game: { S, songTime(), poseAt(t), timeOf(beat), play(), stop(), rewind(), leave() } */
export function createCamPlay(game) {
  const cam = new Camera(onPose), view = $('camView'), g = view.getContext('2d'), say = (t, bad) => { $('camSay').textContent = t; $('camSay').classList.toggle('bad', !!bad); };
  let phase = 'off', ratio = 1.05, scale = 0, held = 0, samples = [], log = [], results = [], next = 0, lastL = null, arms = { l: null, r: null }, live = { l: 0, r: 0 }, lastAt = 0, lostAt = 0, timer = 0, cache = new Map(), cacheFor = null, rateTimer = 0, torsos = [], reaches = [], lag = null, all = [], plan = null, planFor = '', points = 0, stars = 0;
  const setPhase = (p) => { phase = p; cam.settling = p === 'check' || p === 'count'; // engine trials only while nobody is being scored
    document.body.dataset.cam = p; };
  setPhase('off');
  const coachAt = (t) => { const S = game.S; if (cacheFor !== S.routine) { cacheFor = S.routine; cache = new Map(); } const k = Math.round(t * 30) + (S.mirror ? 'm' : ''); let c = cache.get(k); if (!c) cache.set(k, c = coachArms(solve(game.poseAt(Math.round(t * 30) / 30)))); return c; };

  // the scored moves of this routine and what each is worth
  function scored() {
    const S = game.S, key = S.mirror + '|' + S.groove + '|' + S.snap; if (plan?.routine === S.routine && planFor === key) return plan; planFor = key;
    const list = S.routine.timeline.map((e, i) => ({ i, e, from: game.timeOf(e.beat), to: Math.min(S.song.duration, game.timeOf(e.beat + e.beats)) })).filter(({ e, from }) => e.seg >= 0 && !['idle', 'ready', 'finish'].includes(e.moveId) && from < S.song.duration - 0.5);
    const worth = shareOut(list.map(m => ({ from: m.from, to: m.to, gold: m.e.gold })), coachAt); return (plan = { routine: S.routine, worth: new Map(list.map((m, k) => [m.i, worth[k]])) });
  }
  const starRow = (box, p) => { if (box.children.length !== 5) box.replaceChildren(...Array.from({ length: 5 }, () => { const s = document.createElement('i'); s.textContent = '★'; return s; })); [...box.children].forEach((s, i) => s.style.setProperty('--f', Math.round(100 * starFill(p, i)) + '%')); };
  const num = (p) => Math.round(p).toLocaleString('en-US');
  const pop = (el) => { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); };
  function showPoints(p) {
    points = p; $('camScore').textContent = num(p); starRow($('camStars'), p); const n = starsFor(p); if (n > stars) pop($('camStars').children[n - 1]); stars = n;
  }

  function onPose(L, at) {
    lastL = L; const a = cam.aspect, now = performance.now(), T = torso(L, a);
    if (T) { torsos.push(T); if (torsos.length > 20) torsos.shift(); scale = [...torsos].sort((x, y) => x - y)[torsos.length >> 1] * ratio; }
    if (phase === 'dance' && scale && L) { // the hands-up measurement is rough (bent arms): keep refining it
      const r = reach(L, a, scale / ratio); if (r) reaches.push(r); if (reaches.length % 30 === 0 && reaches.length >= 90) { const k = clampRatio([...reaches].sort((x, y) => x - y)[Math.floor(reaches.length * 0.93)]); scale *= k / ratio; ratio = k; } }
    arms = L && scale ? playerArms(L, a, scale) : { l: null, r: null };
    if (phase === 'check') check(L, a, T, Math.min(200, at - lastAt)); lastAt = at;
    if (phase === 'dance' && game.S.playing) {
      const t = game.songTime() - Math.max(0, Math.min(400, now - at)) / 1000, r3 = (v) => v && v.map(x => +x.toFixed(3)); // the song time when the picture was taken
      const s = { t, arms, ratio }; samples.push(s); all.push(s); log.push([+t.toFixed(3), r3(arms.l), r3(arms.r), +ratio.toFixed(3)]);
      for (const k of ['l', 'r']) live[k] = live[k] * 0.6 + 0.4 * liveMatch(arms[k], k, t, coachAt, lag ?? LAG0);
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
  function countdown() { setPhase('count'); scored(); let n = 3; const tick = () => { if (phase !== 'count') return; if (!n) { setPhase('dance'); reset(); game.rewind(); game.play(); return; } say(String(n--)); timer = setTimeout(tick, 800); }; tick(); }
  function reset() { samples = []; all = []; lag = null; reaches = []; log = []; results = []; next = 0; live = { l: 0, r: 0 }; lostAt = 0; $('camLost').hidden = true; $('camRate').textContent = ''; stars = 0; showPoints(0); }

  const fit = (v, k) => v && v.map(x => x * k), fitted = (S) => S.map(s => ({ t: s.t, arms: { l: fit(s.arms.l, s.ratio / ratio), r: fit(s.arms.r, s.ratio / ratio) } }));
  // called every frame: judge each move once the player has had time to finish it too
  function update(t, ended) {
    if (phase !== 'dance') return; const tl = game.S.routine.timeline; rivalScore(t);
    for (; next < tl.length; next++) {
      const e = tl[next], from = game.timeOf(e.beat), to = game.timeOf(e.beat + e.beats); if (!ended && t < to + Math.min(MAX_LAG, (lag ?? 0.6) + NEAR)) break; if (ended && from > t - 0.5) break;
      if (e.seg < 0 || ['idle', 'ready', 'finish'].includes(e.moveId) || !samples.some(s => s.t > from && s.t < to)) continue;
      const m = { index: next, id: e.moveId, mirror: !!e.mirror, gold: !!e.gold, worth: scored().worth.get(next) || 0, from, to: Math.min(to, t) }; lag = findLag(fitted(all.filter(s => s.t > to - 30)), coachAt) ?? lag;
      m.res = scoreMove(fitted(samples), m.from, m.to, coachAt, lag); results.push(m); samples = samples.filter(s => s.t > to - 0.2);
      if (m.res && m.res.weight > 0.1) {
        const w = rate(m.res.score), el = $('camRate'), star = m.gold && m.res.score >= 0.6; el.textContent = w === 'Miss' ? '' : star ? '★ Star Move!' : w + '!'; el.style.color = star ? COLOR.Perfect : COLOR[w]; pop(el); clearTimeout(rateTimer); rateTimer = setTimeout(() => { el.textContent = ''; }, star ? 1800 : 1100);
        if (star) game.celebrate();
      }
      showPoints(points + (m.res ? m.res.score * m.worth : 0));
    }
    if (ended) finish();
  }
  /** The friend's points so far: each move counts once it has been judged for you too. */
  function rivalScore(t) {
    const c = game.S.challenge, el = $('camRival'); el.hidden = !c; if (!c) return; let p = 0; const late = (lag ?? 0.6) + NEAR;
    for (const [i, v] of c.worth) { const e = c.routine.timeline[i]; if (game.timeOf(e.beat + e.beats) + late <= t) p += v; }
    el.textContent = `${c.from} ${num(Math.min(p, c.points))}`; el.classList.toggle('ahead', p > points);
  }
  /** At the end we know the player's delay and arm length best: judge the whole dance again with those. */
  function rejudge() { const S = fitted(all); lag = findLag(S, coachAt) ?? lag; for (const m of results) m.res = scoreMove(S, m.from, m.to, coachAt, lag); }
  function finish() {
    const camera = { fps: +cam.fps.toFixed(1), ms: +cam.ms.toFixed(1), width: cam.video.videoWidth, height: cam.video.videoHeight, engine: cam.engine, gameFps: game.fps() }; cam.stop(); rejudge(); setPhase('result');
    const p = Math.round(Math.max(points, pointsOf(results))), n = starsFor(p); // the final look never takes away points already shown
    const ch = game.S.challenge, old = !ch && results.length ? addResult(game.S.song.key, game.S.routine.level, p, n) : null, r = total(results), pc = (v) => (v == null ? '–' : Math.round(100 * v) + '%');
    $('resScore').textContent = r.moves ? num(p) : 'No score'; $('resStars').hidden = !r.moves; $('resStars').setAttribute('aria-label', `${n} out of 5 stars`); starRow($('resStars'), n ? STAR_AT[n - 1] : 0);
    $('resBest').textContent = !r.moves || !p ? '' : !old ? 'First score for this song' : p > old.points ? `New best! It was ${num(old.points)}` : `Your best is ${num(old.points)}`; $('resBest').classList.toggle('new', !!r.moves && !!old && p > old.points); if (n >= 4) game.celebrate();
    if (ch) { // head to head
      const gap = p - ch.points; $('resBest').textContent = !r.moves ? '' : gap > 0 ? `You beat ${ch.from} by ${num(gap)}!` : gap < 0 ? `${ch.from} wins by ${num(-gap)}` : `A tie with ${ch.from}!`; $('resBest').classList.toggle('new', !!r.moves && gap > 0); if (gap > 0 && r.moves) game.celebrate(); }
    $('resSend').hidden = !r.moves || !p || !game.canSend(); $('sendGo').textContent = ch ? `Send yours to ${ch.from}` : 'Challenge a friend'; $('sendSaid').textContent = ''; dance = { samples: fitted(all), lag, moves: results.map(m => ({ index: m.index, points: m.res ? m.res.score * m.worth : 0 })), points: p }; $('resRecap').hidden = !ch || !r.moves; if (ch && r.moves) game.challengeDone(p, dance); $('resSong').textContent = game.S.song.name;
    const line = []; if (r.moves && n < 5) line.push(`${num(STAR_AT[n] - p)} more points for ${n ? 'the next' : 'your first'} star`); if (r.moves) line.push(Object.entries(r.counts).map(([n, c]) => `${c} ${n}`).join(' · '), `Left arm ${pc(r.r)}, right arm ${pc(r.l)}`);
    if (r.unseen) line.push(`I couldn't see you for ${r.unseen} of the ${r.moves + r.unseen} moves, so they earned nothing`); $('resLines').replaceChildren(...line.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
    last = { format: 'byob-camera-test/3', song: game.S.song.name, bpm: game.S.an.bpm, level: game.S.routine.level, pace: game.S.routine.pace, camera, delay: lag, armRatio: +ratio.toFixed(3), points: p, stars: n, total: r, moves: results.map(m => ({ ...m, worth: +m.worth.toFixed(1), from: +m.from.toFixed(2), to: +m.to.toFixed(2) })), columns: ['songTime', "coach's left: elbow x,y, hand x,y", "coach's right", 'armRatio used'], samples: log }; $('resAgain').focus();
  }
  let last = null, dance = null;
  try { $('sendName').value = cleanName(localStorage.getItem('byob.name')); } catch { /* fine */ }
  $('resSend').onsubmit = (e) => { e.preventDefault(); const name = cleanName($('sendName').value); if (!name) { $('sendSaid').textContent = 'Type a name first, so they know who to beat.'; $('sendName').focus(); return; }
    try { localStorage.setItem('byob.name', name); } catch { /* fine */ } try { $('sendSaid').textContent = `Saved "${game.send(name, dance)}" to your downloads. Send it to your friend: they drop it on their song page, or pick it with Add songs.`; } catch (err) { $('sendSaid').textContent = 'Could not make the file: ' + err.message; } };
  async function begin() {
    clearTimeout(timer); reset(); held = 0; torsos = []; scale = 0; lastL = null; $('camHold').style.width = 0; g.clearRect(0, 0, view.width, view.height); setPhase('start'); $('camRetry').hidden = true; say('Starting the camera… your browser may ask for permission.');
    const slow = setTimeout(() => phase === 'start' && cam.stream && say('Loading the body tracker…'), 1200);
    try { if (await cam.start()) { setPhase('check'); say('Looking for you…'); } } catch (e) { if (phase !== 'start') return; cam.stop(); setPhase('error'); say(e.message, true); $('camRetry').hidden = false; } finally { clearTimeout(slow); }
  }
  function stop() { clearTimeout(timer); cam.stop(); setPhase('off'); }
  cam.onLost = () => { if (['off', 'result', 'recap'].includes(phase)) return; game.stop(); cam.stop(); setPhase('error'); say('The camera was disconnected.', true); $('camRetry').hidden = false; };
  $('resRecap').onclick = () => game.recap(dance);
  $('camRetry').onclick = begin; $('resAgain').onclick = () => { game.rewind(); begin(); }; $('camPractice').onclick = () => { stop(); game.play(); }; $('camBack').onclick = $('resBack').onclick = () => game.leave();
  $('resSave').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(last)], { type: 'application/json' })); a.download = `byob-camera-test-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  return { begin, stop, update, enter: setPhase, worths: () => scored().worth, restart: () => { if (phase === 'dance') reset(); }, get phase() { return phase; }, get blocking() { return !['off', 'dance', 'recap'].includes(phase); }, cam, get results() { return results; }, get points() { return points; }, get last() { return last; } };
}
