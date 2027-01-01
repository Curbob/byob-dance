// recap.js — after a challenge: both players side by side on stage, with their points and words as they earned them.
import { rate } from './score.js';
import { armsAt, flipArms } from './challenge.js';

const $ = (id) => document.getElementById(id), COLOR = { Perfect: '#ffe14a', Great: '#33ddff', Good: '#88ff66', Miss: '#a99cc4' };
const num = (p) => Math.round(p).toLocaleString('en-US'), clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** What each player had earned by time t, and the word to show. Worked out fresh each time, so skipping around just works. */
export function standing(p, moves, t, end) {
  let sum = 0, word = ''; for (const m of moves) { if (m.to > t) break; const got = p.worth.get(m.index) || 0; sum += got; if (t - m.to < 1.2 && m.counts) { const s = got / m.worth, w = rate(s); word = m.gold && s >= 0.6 ? '★ Star Move!' : w === 'Miss' ? 'Miss' : w + '!'; } }
  return { points: t >= end - 0.5 ? p.points : Math.min(p.points, sum), word };
}
/** Moments worth jumping to: Star Moves and the moves that separated the two players most, at most six, in song order. */
export function highlights(a, b, moves) {
  const out = [], far = (m) => out.every(o => Math.abs(o.at - m.from) > 6), gap = (m) => (b.worth.get(m.index) || 0) - (a.worth.get(m.index) || 0);
  for (const m of moves.filter(m => m.gold)) if (out.length < 3 && far(m)) out.push({ at: m.from, text: '★ Star Move' });
  for (const m of moves.filter(m => !m.gold && Math.abs(gap(m)) > 0.3 * m.worth && m.counts).sort((x, y) => Math.abs(gap(y)) - Math.abs(gap(x)))) if (out.length < 6 && far(m)) out.push({ at: m.from, text: `${gap(m) > 0 ? b.from : a.from} +${num(Math.abs(gap(m)))}` });
  return out.sort((x, y) => x.at - y.at);
}
/** game: { S, crew, worths() -> Map(index -> points), timeOf(beat), seek(t), play(), stop(), leave(), wake() } */
export function createRecap(game) {
  const { S, crew } = game, tags = [0, 1].map(i => { const d = document.createElement('div'); d.className = 'tag2'; d.append(...['b', 'span', 'i'].map(t => document.createElement(t))); d.hidden = true; $('bottom').before(d); return d; });
  let now = null, ask = 0;
  const verdict = ([a, b]) => { const d = b.points - a.points; const who = (d > 0 ? b : a).from; return d ? `${who} ${who === 'You' ? 'win' : 'wins'} by ${num(Math.abs(d))}` : 'A tie!'; };
  /** c: a checked challenge with versus (the challenger); offset: how much later your copy of the song starts; done(): where to go afterwards */
  async function open(c, offset, done) {
    const mine = ++ask, two = [c.versus, c], W = game.worths(), avg = [...W.values()].reduce((x, y) => x + y, 0) / (W.size || 1);
    const moves = [...W].map(([index, worth]) => { const e = S.routine.timeline[index]; return { index, worth, gold: !!e.gold, counts: worth > 0.12 * avg, from: game.timeOf(e.beat), to: game.timeOf(e.beat + e.beats) }; }).sort((x, y) => x.to - y.to);
    now = { two, moves, done }; $('recapWho').textContent = `${two[0].from} vs ${two[1].from}`; $('recapSaid').textContent = S.song.name; $('recapSaid').classList.remove('win');
    $('recapHi').replaceChildren(...highlights(two[0], two[1], moves).map(h => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${h.text} · ${clock(h.at)}`; b.onclick = () => { b.blur(); game.seek(Math.max(0, h.at - 2)); if (!S.playing) game.play(); }; return b; }));
    try { await crew.setDuo(two.map(p => ({ key: p.dancer, arms: (t) => { const a = armsAt(p, t - offset); return S.mirror === p.mirror ? a : flipArms(a); } }))); } catch (e) { if (mine === ask) { const d = now.done; close(); d(); } throw new Error('the dancers did not load: ' + e.message); }
    if (mine !== ask) return; game.seek(0); game.play();
  }
  function frame(t) {
    if (!now) return; const end = S.song.duration, st = now.two.map(p => standing(p, now.moves, t, end));
    tags.forEach((d, i) => { const h = crew.heads?.[i]; d.hidden = !h; if (!h) return; const [n, p, w] = d.children; n.textContent = now.two[i].from; p.textContent = num(st[i].points); if (w.textContent !== st[i].word) { w.textContent = st[i].word; w.style.color = COLOR[st[i].word.replace('!', '')] || COLOR.Perfect; w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); }
      d.classList.toggle('lead', st[i].points > st[1 - i].points); d.style.left = (h[0] * innerWidth).toFixed(1) + 'px'; d.style.top = Math.max(150, h[1] * innerHeight).toFixed(1) + 'px'; });
    const over = t >= end - 0.5; if (over !== $('recapSaid').classList.contains('win')) { $('recapSaid').classList.toggle('win', over); $('recapSaid').textContent = over ? verdict(now.two) : S.song.name; if (over) game.wake(); }
  }
  function close() { ask++; now = null; tags.forEach(d => { d.hidden = true; }); crew.setDuo(null); }
  $('recapAgain').onclick = () => { game.seek(0); if (!S.playing) game.play(); }; $('recapDone').onclick = () => { const d = now?.done; game.stop(); close(); d?.(); };
  return { open, frame, close, get on() { return !!now; } };
}
