// title.js — the front page: add songs, pick one, pick a dancer and a level. Talks to the game only through `game`.
import { unpack, EXT, MAX_BYTES } from './challenge.js';
import { listChallenges, saveChallenge, removeChallenge, listSongs, addSong, updateSong, removeSong, readTags, fromFileName } from './library.js';

const $ = (id) => document.getElementById(id);
const AUDIO = /\.(mp3|m4a|aac|flac|ogg|oga|opus|wav|webm|mp4)$/i, MAX_MB = 250, MAX_MIN = 20, MIN_S = 20;
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

/** game: { analyse(ab, onStatus) -> {sha, duration, an}, play(song), starters: [{file,title,credit,bpm}], palette, shaOf(ab), busy() } */
export function createTitle(game) {
  let duels = [], songs = [], openId = null, queue = Promise.resolve(), waiting = 0;
  const root = $('start'), list = $('songs'), note = $('status');
  const say = (t, bad) => { note.textContent = t; note.classList.toggle('bad', !!bad); };

  // ---- adding songs
  async function importFiles(files) {
    files = [...files]; const sent = files.filter(f => f.name.toLowerCase().endsWith(EXT)); files = files.filter(f => !sent.includes(f)); const told = [];
    for (const f of sent) {
      try {
        if (f.size > MAX_BYTES) throw new Error('This file is too big to be a BYOB Dance challenge.'); const text = await f.text(), ch = unpack(text), id = await game.shaOf(new TextEncoder().encode(text)); let d = duels.find(x => x.id === id);
        if (!d) { const rec = { id, text, added: Date.now() }, kept = await saveChallenge(rec); duels.unshift(d = { ...rec, ch }); if (!kept) told.push("This browser wouldn't save it, so it's only here until you close the page."); } told.push(ch.versus ? `${ch.from} answered ${ch.versus.from}'s challenge to ${ch.song.title}.` : `${ch.from} challenges you to ${ch.song.title}.`);
      } catch (e) { told.push(`${f.name}: ${e.message}`); }
    }
    if (sent.length) { say(told.join(' ')); draw(); if (!files.length) return; }
    const good = files.filter(f => f.type.startsWith('audio/') || AUDIO.test(f.name)); const problems = files.filter(f => !good.includes(f)).map(f => `${f.name}: not an audio file`);
    waiting += good.length; let added = 0, known = 0, temp = 0, last = null;
    for (const f of good) await (queue = queue.then(async () => {
      try {
        if (f.size > MAX_MB * 1e6) throw new Error(`over ${MAX_MB} MB`);
        say(`Adding ${f.name}${waiting > 1 ? ` (${waiting} to go)` : ''}…`);
        const ab = await f.arrayBuffer(), id = await game.shaOf(ab), old = songs.find(s => s.id === id); if (old) { known++; last = id; return; }
        const { duration, an } = await game.analyse(ab, (t) => say(`${f.name}: ${t}${waiting > 1 ? ` (${waiting} to go)` : ''}`));
        if (duration > MAX_MIN * 60) throw new Error(`longer than ${MAX_MIN} minutes`); if (duration < MIN_S) throw new Error(`shorter than ${MIN_S} seconds`);
        const tags = readTags(ab), name = fromFileName(f.name), meta = { id, title: tags.title || name.title, artist: tags.artist || (tags.title ? '' : name.artist) || '', duration, bpm: an.bpm, an, size: f.size, added: Date.now(), played: 0, plays: 0 };
        if (!await addSong(meta, new Blob([ab], { type: f.type || 'audio/mpeg' }))) { temp++; meta.temp = true; } songs.push(meta); added++; last = id; draw();
      } catch (e) { problems.push(`${f.name}: ${/decode/i.test(e.message + e.name) ? "this browser can't read the file" : e.message}`); } finally { waiting--; }
    }));
    const parts = []; if (added) parts.push(`Added ${added} song${added > 1 ? 's' : ''}.`); if (known) parts.push(known > 1 ? `${known} were already in your list.` : 'That song is already in your list.');
    if (temp) parts.push("This browser wouldn't save it, so it's only here until you close the page."); if (problems.length) parts.push('Skipped: ' + problems.slice(0, 3).join('; ') + (problems.length > 3 ? `; and ${problems.length - 3} more.` : '.'));
    say(parts.join(' '), problems.length || temp); draw(); if (last) list.querySelector(`[data-id="${last}"]`)?.classList.add('fresh');
  }
  $('file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importFiles(f); };
  $('addSongs').onclick = () => $('file').click();
  let depth = 0; const drag = (on) => root.classList.toggle('over', on), hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { e.preventDefault(); depth++; drag(true); } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) drag(false); });
  window.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; drag(false); const files = [...e.dataTransfer.files]; if (!isOpen()) game.home(); importFiles(e.dataTransfer.files); });

  // ---- the list
  function shape(an) { // the song's sections as a thin strip: you can see where the choruses are
    const bar = el('span', 'shape'); if (!an?.segments?.length) return bar; const end = an.segments[an.segments.length - 1].end || 1;
    for (const s of an.segments) { const i = el('i', s.role === 'chorus' ? 'cho' : s.role === 'bridge' ? 'bri' : ''); i.style.flexGrow = Math.max(0.001, (s.end - s.start) / end); i.style.opacity = s.role === 'chorus' ? 1 : 0.35 + 0.4 * (s.energy ?? 0.5); bar.append(i); } bar.title = 'Song sections; the bright ones are choruses'; return bar;
  }
  function row(s, mine) {
    const li = el('li', 'song'); li.dataset.id = s.id;
    const go = el('button', 'go'); go.type = 'button'; const nm = el('span', 'nm'); nm.append(el('b', '', s.title), el('small', '', s.artist || (mine ? 'Unknown artist' : ''))); if (s.temp) nm.lastChild.textContent += ' · not saved';
    const b = game.best(s), best = el('span', 'best'); if (b) { best.append(el('i', '', '★'.repeat(b.stars)), el('i', 'off', '★'.repeat(5 - b.stars)), el('small', '', b.points.toLocaleString('en-US'))); best.setAttribute('aria-label', `Best: ${b.stars} stars, ${b.points} points`); best.title = 'Your best at this level'; }
    go.append(nm, best, shape(s.an), el('span', 'num', s.duration ? fmt(s.duration) : ''), el('span', 'num', s.bpm ? Math.round(s.bpm) + ' BPM' : '')); go.onclick = () => choose(s, li); li.append(go);
    if (mine) {
      const ed = el('button', 'act', 'Rename'), rm = el('button', 'act', 'Remove'); ed.type = rm.type = 'button'; ed.setAttribute('aria-label', 'Rename ' + s.title); rm.setAttribute('aria-label', 'Remove ' + s.title);
      ed.onclick = () => edit(s, li); let arm = 0; rm.onclick = async () => {
        if (!arm) { rm.textContent = 'Really?'; rm.classList.add('arm'); arm = setTimeout(() => { arm = 0; rm.textContent = 'Remove'; rm.classList.remove('arm'); }, 3000); return; }
        clearTimeout(arm); try { await removeSong(s.id); game.forget(s.id); songs = songs.filter(x => x !== s); draw(); say(`Removed ${s.title}.`); $('addSongs').focus(); } catch (e) { say('Could not remove it: ' + e.message, true); } };
      li.append(ed, rm);
    }
    return li;
  }
  function duelRow(d) {
    const c = d.ch, li = el('li', 'song duel'), go = el('button', 'go'), nm = el('span', 'nm'), rm = el('button', 'act', 'Remove'); go.type = rm.type = 'button'; li.dataset.id = d.id;
    const v = c.versus, beat = (a, b) => (a.points === b.points ? 'A tie' : `${(a.points > b.points ? a : b).from} won`);
    const more = el('button', 'act', v ? 'Dance' : 'Recap'); more.type = 'button'; more.onclick = () => choose(d, li, v ? undefined : 'recap'); more.setAttribute('aria-label', v ? `Dance against ${c.from}` : `Watch the recap of ${c.from}'s challenge`);
    nm.append(el('b', '', v ? `${v.from} vs ${c.from}: ${c.song.title}` : `${c.from}: ${c.song.title}`), v ? el('small', '', `Watch the recap · ${beat(v, c)}, ${Math.max(v.points, c.points).toLocaleString('en-US')} to ${Math.min(v.points, c.points).toLocaleString('en-US')}${d.result ? ' · your rematch ' + d.result.toLocaleString('en-US') : ''}`) : el('small', '', `${c.routine.level[0].toUpperCase() + c.routine.level.slice(1)} · ${d.result ? (d.result > c.points ? 'You won' : d.result < c.points ? 'Not beaten yet' : 'Tied') + ', your best ' + d.result.toLocaleString('en-US') : 'Not danced yet'}`));
    const best = el('span', 'best'); best.append(el('i', '', '★'.repeat(c.stars)), el('i', 'off', '★'.repeat(5 - c.stars)), el('small', '', c.points.toLocaleString('en-US') + ' to beat')); go.append(nm, best, shape(c.an), el('span', 'num', fmt(c.song.duration)), el('span', 'num', Math.round(c.an.bpm) + ' BPM')); go.onclick = () => choose(d, li, v ? 'recap' : undefined);
    rm.setAttribute('aria-label', `Remove ${c.from}'s challenge`); let arm = 0; rm.onclick = async () => { if (!arm) { rm.textContent = 'Really?'; rm.classList.add('arm'); arm = setTimeout(() => { arm = 0; rm.textContent = 'Remove'; rm.classList.remove('arm'); }, 3000); return; } clearTimeout(arm); try { await removeChallenge(d.id); duels = duels.filter(x => x !== d); draw(); say('Challenge removed.'); } catch (e) { say('Could not remove it: ' + e.message, true); } };
    li.append(go, ...(v || d.mine ? [more] : []), rm); return li;
  }
  function edit(s, li) {
    const f = el('form', 'edit'), t = el('input'), a = el('input'), ok = el('button', 'act', 'Save'), no = el('button', 'act', 'Cancel'); t.value = s.title; a.value = s.artist; t.maxLength = a.maxLength = 200; t.setAttribute('aria-label', 'Title'); a.setAttribute('aria-label', 'Artist'); a.placeholder = 'Artist'; no.type = 'button';
    f.append(t, a, ok, no); no.onclick = draw; f.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); draw(); } };
    f.onsubmit = async (e) => { e.preventDefault(); const patch = { title: t.value.trim() || s.title, artist: a.value.trim() }; try { await updateSong(s.id, patch); Object.assign(s, patch); } catch (err) { say('Could not save the name: ' + err.message, true); } draw(); };
    li.replaceChildren(f); t.select();
  }
  function draw() {
    const q = $('find').value.trim().toLowerCase(), by = $('sort').value, hit = (s) => !q || (s.title + ' ' + s.artist).toLowerCase().includes(q);
    const cmp = { recent: (a, b) => Math.max(b.played, b.added) - Math.max(a.played, a.added), title: (a, b) => a.title.localeCompare(b.title), artist: (a, b) => (a.artist || '~').localeCompare(b.artist || '~') || a.title.localeCompare(b.title), bpm: (a, b) => a.bpm - b.bpm }[by];
    const mine = songs.filter(hit).sort(cmp); list.replaceChildren(...mine.map(s => row(s, true)));
    $('duelHead').hidden = !duels.length; $('duels').replaceChildren(...duels.map(duelRow));
    $('tools').hidden = songs.length < 2; $('none').hidden = songs.length > 0; $('nohit').hidden = !songs.length || mine.length > 0; $('kept').hidden = !songs.length;
    $('starters').replaceChildren(...game.starters().map(m => row({ id: m.file, title: m.title, artist: m.credit.replace(/ \(.*$/, ''), bpm: m.bpm, starter: m.file }, false)));
  }
  $('find').oninput = draw; $('sort').onchange = draw;

  async function choose(s, li, how) {
    root.querySelectorAll('.opening').forEach(x => x.classList.remove('opening')); li.classList.add('opening'); openId = s.id; if (s.ch) s.title = `${s.ch.from}'s challenge`; say(`Opening ${s.title}…`);
    try { const ok = await game.play(s, (t) => openId === s.id && say(t), how); if (!ok) return; say(''); if (!s.starter && !s.ch) { s.played = Date.now(); s.plays = (s.plays || 0) + 1; updateSong(s.id, { played: s.played, plays: s.plays }).catch(() => {}); } }
    catch (e) { say(`Could not open ${s.title}: ${e.message}`, true); } finally { li.classList.remove('opening'); }
  }

  // ---- dancer and level: the same settings as in the control bar, kept in step
  function choices(id, sel, keep) {
    const box = $(id), paint = () => { box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === sel.value)); };
    box.replaceChildren(...[...sel.options].filter(o => keep(o.value)).map(o => { const b = el('button', '', o.text); b.type = 'button'; b.value = o.value; b.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('change')); paint(); }; return b; })); paint(); sel.addEventListener('change', paint); return paint;
  }
  // practice (no camera) or play (camera + score); remembered
  let mode = 'practice'; try { if (localStorage.getItem('byob.mode') === 'play') mode = 'play'; } catch { /* fine */ }
  const modeBtns = [...$('pickMode').children], paintMode = () => modeBtns.forEach(b => b.setAttribute('aria-pressed', b.value === mode));
  modeBtns.forEach(b => { b.onclick = () => { mode = b.value; try { localStorage.setItem('byob.mode', mode); } catch { /* fine */ } paintMode(); }; }); paintMode();
  const paints = [];
  const isOpen = () => !root.classList.contains('hidden');
  function show() { root.classList.remove('hidden'); document.body.classList.add('titling'); paints.forEach(f => f()); draw(); }
  function hide() { root.classList.add('hidden'); document.body.classList.remove('titling'); }
  return { show, hide, isOpen, say, get mode() { return mode; }, async start() { songs = await listSongs(); duels = (await listChallenges()).flatMap(d => { try { return [{ ...d, ch: unpack(d.text) }]; } catch (e) { console.warn('stored challenge skipped', e); return []; } }); paints.push(choices('pickCoach', $('coach'), v => v !== 'file'), choices('pickLevel', $('level'), () => true)); $('level').addEventListener('change', () => isOpen() && draw()); draw(); } };
}
