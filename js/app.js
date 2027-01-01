// app.js — wiring: load song -> analyse -> choreograph -> play with dancer, cues, timeline, click track.
import { audioCtx, decodeArrayBuffer, sha256Hex, analyzePCM } from './audio.js';
import { buildRoutine, beatPosition, sampleRoutine } from './choreo.js';
import { loadCuration } from './curation.js';
import { MOVE_BY_ID, signaturePose, moveArrows, LEVELS } from './moves.js';
import { drawPictogram } from './skeleton.js';
import { Stage, NeonDancer } from './dancer.js';
import { VrmDancer, AVATARS } from './avatar.js';
import { Crew } from './crew.js';
import { createTitle } from './title.js';
import { getAudio } from './library.js';
import { createCamPlay } from './camplay.js';
import { getBest, forget } from './best.js';
import { fingerprint, align } from './match.js';
import { pack, unpack, missingMoves, shifted, cleanName, EXT } from './challenge.js';
import { createRecap } from './recap.js';
import { listSongs, saveChallenge } from './library.js';

const $ = (id) => document.getElementById(id);
const stage = new Stage($('stage')); window.__stage = stage;
// ---------- coach: VRM anime avatar (default) or the procedural toon figure ----------
const vrmCoach = new VrmDancer(stage.scene, stage.camera); window.__vrmCoach = vrmCoach;
const neonCoach = new NeonDancer(stage.scene);
const crew = stage.crew = new Crew(stage); window.__crew = crew;
const castCrew = () => { if (crew.on && S.song) return crew.cast($('coach').value, S.seed); };
// One load at a time, and only the latest choice: otherwise whichever file finishes last would win.
let coachJob = Promise.resolve(), coachAsk = 0;
function setCoach(v, buf = null) { const ask = ++coachAsk; return (coachJob = coachJob.then(() => (ask === coachAsk ? loadCoach(v, buf) : undefined))); }
async function loadCoach(v, buf) {
  const useToon = () => { stage.coach = null; stage.dancer.group.visible = true; vrmCoach.visible = false; neonCoach.visible = false; stage.setLook('toon'); };
  if (v === 'toon') return useToon();
  if (v === 'neon') { stage.coach = neonCoach; stage.dancer.group.visible = false; vrmCoach.visible = false; neonCoach.visible = true; stage.setLook('neon'); window.__coach = { ok: true, name: 'Neon' }; return; }
  try {
    const meta = await vrmCoach.load(buf || AVATARS[v].file);
    vrmCoach.applyNeonLook();
    stage.dancer.group.visible = false; neonCoach.visible = false; vrmCoach.visible = true; stage.coach = vrmCoach; stage.setLook('coach');
    window.__coach = { ok: true, name: meta?.name || meta?.title, license: meta?.licenseName || meta?.licenseUrl }; castCrew();
  } catch (e) { console.error('coach load failed', e); window.__coach = { ok: false, err: String(e) }; pickCoach('toon'); useToon(); status('That dancer failed to load: ' + e.message); showBanner('Dancer failed to load', '#ffb37a'); }
}
// Coach menu: our four dancers. The earlier coaches (neon and toon figures, anime avatars) still work but stay out of the
// menu; ?coaches=all brings them back, and ?coach=<key> opens one directly.
const ALL_COACHES = { ...Object.fromEntries(Object.entries(AVATARS).map(([k, a]) => [k, a.name])), neon: 'Neon dancer', toon: 'Toon (procedural)' };
function pickCoach(v) { // select a coach in the menu, adding it first if it's one of the hidden ones
  const sel = $('coach'); if (!ALL_COACHES[v]) v = 'mh_lena';
  if (![...sel.options].some(o => o.value === v)) sel.insertBefore(new Option(ALL_COACHES[v], v), sel.lastElementChild);
  sel.value = v; return v;
}
{
  const sel = $('coach'), all = new URLSearchParams(location.search).get('coaches') === 'all';
  const keys = Object.keys(AVATARS).filter(k => AVATARS[k].group === 'dancer').sort((a, b) => (b === 'mh_lena') - (a === 'mh_lena'));
  for (const k of all ? [...keys, ...Object.keys(ALL_COACHES).filter(k => !keys.includes(k))] : keys) sel.appendChild(new Option(ALL_COACHES[k], k));
  sel.appendChild(new Option('Load your own .vrm…', 'file'));
  // Essentia.js (AGPL) is a dev-only comparison and isn't shipped
  fetch('vendor/essentia-wasm.web.js', { method: 'HEAD' }).then(r => { if (r.ok) $('engineRow').hidden = false; }).catch(() => {});
}
$('coach').onchange = () => { if ($('coach').value === 'file') $('vrmFile').click(); else setCoach($('coach').value); };
$('vrmFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 80e6) { status('That .vrm is over 80 MB'); return; } setCoach('file', await f.arrayBuffer()); };
const PALETTE = ['#ff66cc', '#33ddff', '#ffcc33', '#88ff66', '#b388ff', '#ff8855', '#66ffd9', '#ff5577'];
const ROLE_NAME = { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', outro: 'Outro' };

const S = { song: null, an: null, routine: null, playing: false, startAt: 0, offset: 0, src: null,
  click: false, mirror: false, groove: 1, snap: 0.7, avOffset: 0, lastSeg: -2, nextClickBeat: 0, previewT: null };

// ---------- loading ----------
const status = (s) => title.say(s, true);
const AN_V = 'v3'; // bump when the analysis changes: saved songs are then analysed again
async function analyse(ab, say = () => {}) {
  const sha = await sha256Hex(ab), method = $('method').value, key = `dg:an:${AN_V}:${sha}:${method}`;
  say('reading the file…'); const { buffer, pcm, sr } = await decodeArrayBuffer(ab);
  let an = null; try { an = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
  if (!an) { say('finding the beat…'); an = await analyzePCM(pcm, sr, method); delete an.onset; an.key = `${AN_V}:${method}`; }
  return { sha, buffer, duration: buffer.duration, an, key };
}
let openAsk = 0;
/** Load a song and build its dance. Returns false if something else was opened meanwhile. saved = analysis from the library. */
async function loadSong(name, ab, sub = '', saved = null, say = () => {}) {
  const ask = ++openAsk; stop(); S.offset = 0; S.previewT = null;
  let r; if (saved?.an?.key === `${AN_V}:${$('method').value}`) { const buffer = await audioCtx.decodeAudioData(ab); r = { sha: saved.id, buffer, an: saved.an }; } else r = await analyse(ab, say);
  if (ask !== openAsk) return false;
  if (!saved && r.key) try { localStorage.setItem(r.key, JSON.stringify(r.an)); } catch (_) { /* quota: fine, just don't cache */ }
  S.seed = parseInt(r.sha.slice(0, 8), 16); S.lastSeg = -2; S.lastGold = null;
  S.song = { name, sub, sha: r.sha, key: r.sha, buffer: r.buffer, duration: r.buffer.duration };
  S.challenge = null; S.an = r.an; rebuild();
  title.hide(); drawTimelineBase(); castCrew(); wakeUI();
  return true;
}

let manifest = [];
async function loadSample(file, say) {
  const m = manifest.find(x => x.file === file); if (!m) return false;
  const r = await fetch('music/' + encodeURIComponent(m.file)); if (!r.ok) throw new Error('the file is missing');
  const ok = await loadSong(m.title, await r.arrayBuffer(), m.credit, null, say); if (ok) S.song.key = 'starter:' + m.file; return ok;
}
// ---------- challenges ----------
const channels = (b) => Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
/** Find your copy of the challenge's song, line it up with theirs, and load their routine onto it. rec = { ch, songId, ... } */
async function openChallenge(rec, say, ch = rec.ch) {
  const ask = ++openAsk; stop(); S.offset = 0; S.previewT = null; say('Looking for the song…');
  const starter = manifest.find(m => m.file === ch.song.starter), mine = (await listSongs()).filter(s => s.id === ch.song.sha || Math.abs(s.duration - ch.song.duration) < 25);
  const rank = (s) => (s.id === ch.song.sha ? 0 : s.id === rec.songId ? 1 : s.title.toLowerCase() === ch.song.title.toLowerCase() ? 2 : 3 + Math.abs(s.duration - ch.song.duration)); mine.sort((a, b) => rank(a) - rank(b));
  const tries = [...(starter ? [{ title: starter.title, sub: starter.credit, key: 'starter:' + starter.file, get: () => fetch('music/' + encodeURIComponent(starter.file)).then(r => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); }) }] : []), ...mine.map(s => ({ title: s.title, sub: s.artist, key: s.id, id: s.id, get: () => getAudio(s.id) }))];
  for (const c of tries) {
    let buffer, sha; try { const ab = await c.get(); sha = c.id || await sha256Hex(ab); buffer = await audioCtx.decodeAudioData(ab); } catch { continue; }
    if (ask !== openAsk) return false; const print = fingerprint(channels(buffer), buffer.sampleRate), m = align(ch.print, print); if (!m.same) continue;
    S.seed = 0; S.lastSeg = -2; S.lastGold = null; S.song = { name: c.title, sub: `${ch.from}'s challenge`, sha, key: c.key, buffer, duration: buffer.duration, print };
    S.challenge = { ...ch, offset: m.offset, rec }; S.an = shifted(ch.an, m.offset); rebuild(); rec.songId = c.id || null;
    title.hide(); drawTimelineBase(); castCrew(); wakeUI(); return true;
  }
  throw new Error(`you need your own copy of "${ch.song.title}" (${fmt(ch.song.duration)}). Add it to your songs, then pick the challenge again. It has to be the same recording`);
}
/** The dance just finished, as the text of a challenge file. Answering a challenge keeps the challenger's dance in it. */
function packDance(from, dance) {
  const song = S.song, print = song.print ||= fingerprint(channels(song.buffer), song.buffer.sampleRate);
  return pack({ from, dancer: $('coach').value, level: S.routine.level, pace: S.routine.pace, mirror: S.mirror, song: { title: song.name, sha: song.sha, starter: song.key.startsWith('starter:') ? song.key.slice(8) : null, duration: song.duration }, an: S.an, timeline: S.routine.timeline, print, versus: S.challenge, ...dance });
}
const myName = () => { try { return cleanName(localStorage.getItem('byob.name')) || 'You'; } catch { return 'You'; } };
function sendChallenge(from, dance) {
  const song = S.song, text = packDance(from, dance);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' })); a.download = `${cleanName(from) || 'dance'} - ${cleanName(song.name, 60)}`.replace(/[^\p{L}\p{N} _-]/gu, '') + EXT; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return a.download;
}

// ---------- front page ----------
const title = createTitle({
  analyse, home: leaveDance, forget, best: (s) => getBest(s.starter ? 'starter:' + s.starter : s.id, $('level').value), shaOf: sha256Hex, starters: () => manifest.filter(m => !m.truth),
  async play(s, say, how) {
    audioCtx.resume(); const ask = openAsk; // (called from a click, so the browser lets us start sound)
    const seen = s.ch && how === 'recap' ? (s.ch.versus ? s.ch : unpack(s.mine)) : null; // both dances: in the file, or saved after answering it
    const ok = s.ch ? await openChallenge(s, say, seen || s.ch) : s.starter ? await loadSample(s.starter, say) : await getAudio(s.id).then(ab => ask === openAsk && loadSong(s.title, ab, s.artist || 'your song', s, say));
    if (ok) { if (history.state?.view !== 'dance') history.pushState({ view: 'dance' }, ''); if (seen) { camPlay.enter('recap'); await recap.open(seen, S.challenge.offset, leaveDance); } else if (s.ch || title.mode === 'play') camPlay.begin(); else play(); } return ok;
  },
});
function toTitle() { openAsk++; stop(); if (recap.on) recap.close(); camPlay.stop(); S.previewT = null; document.exitFullscreen?.().catch?.(() => {}); title.show(); }
function leaveDance() { if (history.state?.view === 'dance') history.back(); else toTitle(); }
window.addEventListener('popstate', (e) => { if (e.state?.view === 'dance' && S.song) title.hide(); else if (!title.isOpen()) toTitle(); });
fetch('music/manifest.json').then(r => r.json()).then(list => { manifest = list; }).catch(() => {}).then(() => boot());
function rebuild() {
  if (!S.an) return;
  S.routine = S.challenge ? { ...S.challenge.routine } : buildRoutine(S.an, S.seed, { source: 'hand', level: $('level').value, phrasing: $('phrasing').value, combos: new URLSearchParams(location.search).get('combos') === '1' });
  camPlay.restart();
  S.routine.song = { title: S.song.name, sha256: S.song.sha, duration: +S.song.duration.toFixed(2), bpm: S.an.bpm };
  $('songTitle').textContent = S.song.name; $('songSub').textContent = `${S.an.bpm.toFixed(1)} BPM · ${S.an.segments.length} sections · ${LEVELS[S.routine.level].label} · ${S.song.sub}`;
  cueEls.forEach(c => c.key = ''); updateDebug();
}
$('crewOn').onchange = () => { crew.on = $('crewOn').checked; stage.onCrewDropped = null; castCrew(); };
stage.onCrewDropped = () => { $('crewOn').checked = false; showBanner('Solo: smoother here', '#ffffff'); };
$('stageKind').onchange = () => { stage.setStage($('stageKind').value); stage.onTooSlow = null; }; // an explicit choice sticks
stage.onTooSlow = () => { if (!S.playing) return; $('stageKind').value = 'simple'; stage.setStage('simple'); showBanner('Simple stage: smoother here', '#ffffff'); };
$('level').onchange = rebuild; $('phrasing').onchange = rebuild;
$('btnNew').onclick = leaveDance;

// ---------- play with the camera ----------
const danceOpts = (t) => ({ mirror: S.mirror, groove: S.groove, tSec: t, old: $('motion').value === 'old', steps: $('motion').value === 'new', snap: S.snap });
const timeOfBeat = (b) => { const B = S.an.beats, i = Math.max(0, Math.min(B.length - 2, Math.floor(b))); return B[i] + (b - i) * (B[i + 1] - B[i]); };
const camPlay = createCamPlay({ S, songTime: () => songTime(), play: () => play(), stop: () => stop(), rewind: () => { stop(); S.offset = 0; }, fps: () => fps, send: sendChallenge, canSend: () => !missingMoves(S.routine.timeline), recap: (dance) => { const c = unpack(packDance(myName(), dance)); camPlay.enter('recap'); wakeUI(); recap.open(c, 0, () => camPlay.enter('result')).catch(e => { camPlay.enter('result'); $('sendSaid').textContent = 'Could not show the recap: ' + e.message; }); },
  challengeDone: (points, dance) => { const r = S.challenge.rec; if (!r.mine || points > (r.result || 0)) { r.result = points; r.mine = packDance(myName(), dance); const { ch, ...rec } = r; saveChallenge(rec); } }, celebrate: () => { if (stage.full) stage.set.burst(110, ['#ffd54a', '#fff2b0', '#ffae00']); }, leave: () => leaveDance(),
  poseAt: (t) => sampleRoutine(S.routine, S.an, beatPosition(S.an.beats, t), danceOpts(t)).pose,
  timeOf: timeOfBeat });
const recap = createRecap({ S, crew, worths: () => camPlay.worths(), timeOf: (b) => timeOfBeat(b), seek: (t) => seek(t), play: () => play(), stop: () => stop(), wake: () => wakeUI() });
window.__cam = camPlay; window.__send = sendChallenge; window.__recap = recap;

// ---------- transport ----------
const latency = () => (audioCtx.outputLatency || audioCtx.baseLatency || 0);
function songTime() {
  if (S.previewT != null) return S.previewT;
  if (!S.playing) return S.offset;
  return audioCtx.currentTime - S.startAt - latency() - S.avOffset / 1000;
}
function play() {
  if (!S.song) return;
  audioCtx.resume();
  if (S.offset >= S.song.duration - 0.05) S.offset = 0;
  const src = audioCtx.createBufferSource(); src.buffer = S.song.buffer; src.connect(audioCtx.destination);
  src.onended = () => { if (S.src === src && S.playing) { S.playing = false; S.offset = S.song.duration; $('play').textContent = '▶ Play'; camPlay.update(S.song.duration, true); } };
  const when = audioCtx.currentTime + 0.05;
  src.start(when, S.offset); S.src = src; S.startAt = when - S.offset; S.playing = true;
  S.nextClickBeat = Math.max(0, Math.ceil(beatPosition(S.an.beats, S.offset)));
  $('play').textContent = '❚❚ Pause';
}
function stop() {
  if (S.src) { try { S.src.onended = null; S.src.stop(); } catch (_) {} S.src = null; }
  if (S.playing) S.offset = Math.max(0, audioCtx.currentTime - S.startAt);
  S.playing = false; $('play').textContent = '▶ Play';
}
function seek(t) { const was = S.playing; stop(); S.offset = Math.max(0, Math.min(S.song.duration, t)); camPlay.restart(); if (was) play(); } // (skipping starts the score again)
$('play').onclick = () => (S.playing ? stop() : play());

// metronome on detected beats — scheduled on the audio clock so it is sample-accurate against the music
function scheduleClicks() {
  if (!S.click || !S.playing || !S.an) return;
  const horizon = audioCtx.currentTime + 0.15, beats = S.an.beats;
  const downbeats = new Set(S.an.bars.map(b => b.beatIdx));
  while (S.nextClickBeat < beats.length) {
    const t = S.startAt + beats[S.nextClickBeat];
    if (t > horizon) break;
    if (t >= audioCtx.currentTime) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = downbeats.has(S.nextClickBeat) ? 1760 : 1100;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.06);
    }
    S.nextClickBeat++;
  }
}
const toggle = (btn, key) => { S[key] = !S[key]; $(btn).classList.toggle('on', S[key]); if (key === 'click' && S.an) S.nextClickBeat = Math.max(0, Math.ceil(beatPosition(S.an.beats, songTime()))); };
$('btnClick').onclick = () => toggle('btnClick', 'click');
$('btnMirror').onclick = () => toggle('btnMirror', 'mirror');
$('groove').oninput = (e) => { S.groove = +e.target.value; };
$('snap').oninput = (e) => { S.snap = +e.target.value; };
$('offset').oninput = (e) => { S.avOffset = +e.target.value; $('offsetVal').textContent = `${S.avOffset} ms`; };
$('btnDebug').onclick = () => $('debug').classList.toggle('show');
$('btnExport').onclick = () => {
  if (!S.routine) return;
  const out = { ...S.routine, beats: S.an.beats, bars: S.an.bars.map(b => b.beatIdx), segments: S.an.segments.map(({ startBar, endBar, label, role, energy }) => ({ startBar, endBar, label, role, energy })), analysis: { method: S.an.method, bpm: S.an.bpm, version: S.an.version } };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
  a.download = `${S.song.name.replace(/[^\w\- ]+/g, '_')}.routine.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
window.addEventListener('keydown', (e) => {
  if (title.isOpen() || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'Escape') { if (!document.fullscreenElement) leaveDance(); return; }
  if (camPlay.blocking || (recap.on && e.key === 'r')) return; // camera check or result on screen
  if (e.code === 'Space') { e.preventDefault(); S.playing ? stop() : play(); }
  else if (e.code === 'ArrowRight' && S.song) seek(songTime() + 5);
  else if (e.code === 'ArrowLeft' && S.song) seek(songTime() - 5);
  else if (e.key === 'c') $('btnClick').click();
  else if (e.key === 'm') $('btnMirror').click();
  else if (e.key === 'n') { const m = $('motion'); m.selectedIndex = (m.selectedIndex + 1) % m.options.length; showBanner(m.selectedOptions[0].text, '#ffffff'); }
  else if (e.key === 'r' && !e.metaKey && !e.ctrlKey) { const m = $('phrasing'); m.selectedIndex = 1 - m.selectedIndex; rebuild(); showBanner(m.selectedOptions[0].text, '#ffffff'); }
  else if (e.key === 'd') $('btnDebug').click();
  else if (e.key === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
});

// ---------- timeline ----------
const tl = $('timeline'); let tlBase = null;
function drawTimelineBase() {
  const dpr = Math.min(2, devicePixelRatio), w = tl.clientWidth, h = tl.clientHeight;
  tl.width = w * dpr; tl.height = h * dpr;
  tlBase = document.createElement('canvas'); tlBase.width = tl.width; tlBase.height = tl.height;
  const g = tlBase.getContext('2d'); g.scale(dpr, dpr);
  const D = S.song.duration, X = t => (t / D) * w;
  g.fillStyle = '#ffffff10'; g.fillRect(0, 0, w, h);
  const labels = [...new Set(S.an.segments.map(s => s.label))];
  S.an.segments.forEach(sg => {
    const x0 = X(sg.start), x1 = X(sg.end), c = PALETTE[labels.indexOf(sg.label) % PALETTE.length];
    g.fillStyle = c + '55'; g.fillRect(x0, 0, x1 - x0, h);
    g.fillStyle = c; g.fillRect(x0, h - 4 - 10 * sg.energy, x1 - x0, 4 + 10 * sg.energy);
    g.fillStyle = '#fff'; g.font = '600 11px system-ui'; g.fillText(`${sg.label} ${ROLE_NAME[sg.role] || ''}`, x0 + 4, 13);
    g.fillStyle = '#0008'; g.fillRect(x0, 0, 1, h);
  });
  g.fillStyle = '#ffffff40'; for (const b of S.an.bars) g.fillRect(X(b.start), h - 3, 1, 3);
}
window.addEventListener('resize', () => S.song && drawTimelineBase());
tl.addEventListener('click', (e) => { if (!S.song) return; const r = tl.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * S.song.duration); });
function drawTimeline(t) {
  if (!tlBase) return; const g = tl.getContext('2d'); g.clearRect(0, 0, tl.width, tl.height); g.drawImage(tlBase, 0, 0);
  const x = (t / S.song.duration) * tl.width; g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 3, tl.height);
}

// ---------- cues: dance-game-style scrolling strip ----------
// Every timeline entry gets its own card (repeats included) scrolling right→left onto a fixed target,
// arriving exactly on the move's first beat; cards appear LEAD beats ahead. Star Moves get a gold card.
const LEAD = 4.5, PX_PER_BEAT = 54, TARGET_X = 18; // 2-beat cards are 108 px apart > 96 px card width
const cueBox = $('cues'), cuePool = [];
const cueNow = document.createElement('div'); cueNow.id = 'cueNow'; cueBox.appendChild(cueNow);
const cueTarget = document.createElement('div'); cueTarget.id = 'cueTarget'; cueBox.appendChild(cueTarget);
function cueCard(i) {
  if (cuePool[i]) return cuePool[i];
  const d = document.createElement('div'); d.className = 'cue';
  const c = document.createElement('canvas'); c.width = 96; c.height = 112;
  const nm = document.createElement('div'); nm.className = 'nm';
  d.append(c, nm); cueBox.appendChild(d); return (cuePool[i] = { d, c, nm, key: '' });
}
const cueEls = cuePool; // rebuild() clears keys through this
function drawCues(b, s) {
  const tl = S.routine.timeline, start = Math.max(0, s.idx);
  let n = 0;
  for (let k = start; k < tl.length && n < 9; k++) {
    const e = tl[k], dx = e.beat - b; if (dx > LEAD) break;
    const isCur = k === s.idx;
    if ((!isCur && dx < -0.6) || e.moveId === 'ready') continue;
    const el = cueCard(n++), mirror = e.mirror !== S.mirror, m = MOVE_BY_ID[e.moveId];
    const key = k + ':' + mirror;
    if (el.key !== key) {
      el.key = key;
      const card = moveArrows(m, mirror, e.beats);
      drawPictogram(el.c.getContext('2d'), card.pose, 96, 112, e.gold ? '#ffd54a' : '#ffffff', 28, { arrows: card.arrows, arrowColor: e.gold ? '#ff8a00' : '#ff4fa3' });
      el.nm.textContent = e.gold ? '★ STAR' : (e.beats <= 2 ? m.name + ' ·2' : m.name);
      el.d.classList.toggle('gold', !!e.gold);
    }
    // the current move stays pinned in the target box (bright for its first beat, then dimmed)
    const x = TARGET_X + (isCur ? 0 : Math.max(-0.6, dx) * PX_PER_BEAT);
    el.d.style.transform = `translateX(${x.toFixed(1)}px)`;
    el.d.style.opacity = isCur ? (-dx < 1 ? 1 : 0.6) : dx < 0 ? Math.max(0, 1 + dx / 0.6) : Math.min(1, (LEAD - dx) / 0.8);
    el.d.style.display = '';
  }
  for (let i = n; i < cuePool.length; i++) cuePool[i].d.style.display = 'none';
  const ph = ((b % 1) + 1) % 1; cueTarget.style.boxShadow = `0 0 ${6 + 18 * Math.pow(1 - ph, 3)}px var(--accent)`;
  const cur = s.entry, m = cur && MOVE_BY_ID[cur.moveId];
  cueNow.textContent = m ? (cur.gold ? '★ STAR MOVE — ' : '') + m.cue : '';
  cueNow.classList.toggle('gold', !!(cur && cur.gold));
}
// combo name, 1-8 count and what's coming: "again", "other side" or the next combo
const comboEl = $('combo'), countEls = [...$('counts').children];
function drawCombo(b, s) {
  const tl = S.routine.timeline; let i = s.idx; while (i > 0 && tl[i]?.combo && !tl[i].start) i--;
  const c = tl[i]; comboEl.style.display = c?.combo && s.entry?.combo ? '' : 'none'; if (!c?.combo) return;
  let n = s.idx + 1; while (n < tl.length && tl[n].combo && !tl[n].start) n++;
  const next = tl[n], count = Math.floor(b - c.beat + 1e-6);
  $('comboName').textContent = c.comboName;
  const prev = tl.slice(0, i).reverse().find(e => e.start);
  $('comboNote').textContent = next?.combo && next.beat - b <= 4 ? (next.combo !== c.combo ? 'next: ' + next.comboName : next.mirror !== c.mirror ? 'next: other side' : 'next: same again')
    : prev?.combo === c.combo ? (prev.mirror !== c.mirror ? 'other side' : 'again') : '';
  countEls.forEach((el, k) => el.classList.toggle('hit', k === count % 8));
}
function fmt(t) { t = Math.max(0, t); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }

// controls step aside while you dance: any mouse move, tap or key brings them back
let uiTimer = 0;
function wakeUI() { document.body.classList.remove('dancing'); stage.uiTarget = 1; clearTimeout(uiTimer); uiTimer = setTimeout(sleepUI, 2600); }
function sleepUI() {
  if (!S.playing || $('debug').classList.contains('show') || ['SELECT', 'INPUT'].includes(document.activeElement?.tagName) && $('bottom').matches(':hover')) { uiTimer = setTimeout(sleepUI, 1500); return; }
  document.activeElement?.blur?.(); document.body.classList.add('dancing'); stage.uiTarget = 0;
}
let mx = 0, my = 0; window.addEventListener('pointermove', (e) => { if (Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) > 4) wakeUI(); mx = e.clientX; my = e.clientY; });
window.addEventListener('pointerdown', wakeUI); window.addEventListener('keydown', wakeUI); wakeUI();
let bannerTimer = 0;
function showBanner(text, color) { const b = $('banner'); b.textContent = text; b.style.color = color; b.classList.add('show'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => b.classList.remove('show'), 1600); }

// ---------- main loop ----------
let fpsN = 0, fpsT = performance.now(), fps = 0;
function frame() {
  requestAnimationFrame(frame);
  if (title.isOpen()) return; // nothing to draw behind the front page
  fpsN++; if (performance.now() - fpsT > 1000) { fps = fpsN; fpsN = 0; fpsT = performance.now(); }
  if (!S.song) { stage.render(idlePose(performance.now() / 500), { beatPhase: (performance.now() / 500) % 1, beat: performance.now() / 500 }); return; }
  scheduleClicks();
  const t = songTime(), an = S.an;
  const b = beatPosition(an.beats, t);
  const opts = danceOpts(t); camPlay.update(t); recap.frame(t);
  const s = sampleRoutine(S.routine, an, b, opts);
  const labels = [...new Set(an.segments.map(x => x.label))];
  const seg = s.segIdx >= 0 ? an.segments[s.segIdx] : null;
  const color = seg ? PALETTE[labels.indexOf(seg.label) % PALETTE.length] : '#ff66cc';
  const goldNow = s.entry && s.entry.gold;
  // run-up: the last 4 beats before a chorus
  const ns = an.segments[s.segIdx + 1], toChorus = ns?.role === 'chorus' && seg?.role !== 'chorus' && an.bars[ns.startBar] ? an.bars[ns.startBar].beatIdx - b : 99;
  stage.render(s.pose, { beatPhase: ((b % 1) + 1) % 1, color: goldNow ? '#ffc93c' : color, beat: b, role: seg?.role || 'intro', energy: seg?.energy ?? 0.3, gold: !!goldNow, build: Math.max(0, Math.min(1, 1 - toChorus / 4)), live: S.playing || S.previewT != null, show: { routine: S.routine, an, b, opts } });
  document.documentElement.style.setProperty('--accent', color);
  if (goldNow && S.lastGold !== s.idx) { S.lastGold = s.idx; if (S.playing || S.previewT != null) showBanner('★ Star Move ★', '#ffd54a'); }
  if (s.segIdx !== S.lastSeg) {
    S.lastSeg = s.segIdx;
    $('section').textContent = seg ? `${ROLE_NAME[seg.role] || seg.role} · ${seg.label}` : 'intro';
    if (seg && (S.playing || S.previewT != null)) showBanner(ROLE_NAME[seg.role] || seg.label, color);
  }
  drawCues(b, s); drawCombo(b, s); $('cuePanel').style.display = 'block';
  $('time').textContent = `${fmt(t)} / ${fmt(S.song.duration)}`;
  drawTimeline(Math.max(0, t));
}
import { sampleMove } from './moves.js';
const idlePose = (b) => sampleMove(MOVE_BY_ID.idle, b);
requestAnimationFrame(frame);

function updateDebug() {
  const an = S.an, r = S.routine;
  const segs = an.segments.map(s => `  ${s.label} ${s.role.padEnd(6)} bars ${String(s.startBar).padStart(3)}-${String(s.endBar).padEnd(3)} ${fmt(s.start)}  energy ${s.energy.toFixed(2)}`).join('\n');
  const phr = Object.entries(r.phrases).map(([L, p]) => `  ${L}: ` + p.map(x => (MOVE_BY_ID[x.moveId]?.name || x.moveId) + (x.mirror ? "'" : '')).join(' | ')).join('\n');
  $('debug').textContent = `method   ${an.method}\nbpm      ${an.bpm}\nbeats    ${an.beats.length} (first ${an.beats[0]?.toFixed(3)} s)\nbars     ${an.bars.length}, downbeat phase ${an.downbeatPhase}\ntimings  ${JSON.stringify(an.timings)}\nlatency  ${(latency() * 1000).toFixed(0)} ms (audio output)\nseed     ${r.seed}\n\nsections\n${segs}\n\nphrases (8-bar templates; ' = mirrored, ★ = gold)\n${phr}\n\ngold move  ${MOVE_BY_ID[r.gold]?.name} × ${r.timeline.filter(e => e.gold).length}`;
}

// debug hook + URL params for headless checks: ?sample=<file>&t=<sec>
window.__debug = () => S.an ? { bpm: S.an.bpm, segments: S.an.segments.length, timeline: S.routine.timeline.length, t: +songTime().toFixed(3), playing: S.playing, fps, ctxState: audioCtx.state } : null;
window.__setT = (t) => { S.previewT = t; };
window.__S = S; // debug/test hook
async function boot() {
  const q = new URLSearchParams(location.search);
  await loadCuration();
  $('credit').textContent = '';
  if (q.get('stage')) { $('stageKind').value = q.get('stage'); stage.setStage(q.get('stage')); }
  if (q.get('crew') === '0') { $('crewOn').checked = false; crew.on = false; }
  if (q.get('motion')) $('motion').value = q.get('motion');
  if (q.get('snap')) { S.snap = +q.get('snap'); $('snap').value = S.snap; }
  if (q.get('phrasing')) $('phrasing').value = q.get('phrasing');
  if (q.get('level')) $('level').value = q.get('level');
  // dancer and level are remembered; the address bar wins over that
  let was = {}; try { was = JSON.parse(localStorage.getItem('byob.settings') || '{}'); } catch { /* fine */ }
  if (!q.get('level') && ['easy', 'normal', 'hard'].includes(was.level)) $('level').value = was.level;
  pickCoach(q.get('coach') || (AVATARS[was.coach]?.group === 'dancer' ? was.coach : 'mh_lena'));
  const keep = () => { try { localStorage.setItem('byob.settings', JSON.stringify({ coach: $('coach').value, level: $('level').value })); } catch { /* fine */ } };
  $('coach').addEventListener('change', keep); $('level').addEventListener('change', keep);
  history.replaceState(null, '');
  await setCoach($('coach').value);
  $('credit').textContent += 'Coach avatars: made with MakeHuman/MPFB2 (CC0)';
  if (q.get('method')) $('method').value = q.get('method');
  await title.start();
  if (q.get('sample')) {
    await loadSample(q.get('sample'));
    if (q.get('t')) S.previewT = +q.get('t');
    if (q.get('debug')) $('debug').classList.add('show');
  }
  else title.show();
  window.__ready = true;
}
