// arms-report.mjs — arm activity per move source / genre / dominant body part.
import fs from 'node:fs';
import { MOVES, loadMocap, armActivity } from '../js/moves.js';
import { GENRES } from '../js/choreo.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
const live = MOVES.filter(m => !m.pose && m.energy > 0); live.forEach(armActivity);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const row = (label, arr) => console.log(`${label.padEnd(22)} n=${String(arr.length).padStart(3)}  arm travel ${med(arr.map(m => m.armAct)).toFixed(2)} m/beat  reach ${med(arr.map(m => m.armReach)).toFixed(2)} m  low-arm(<0.25 reach) ${Math.round(100 * arr.filter(m => m.armReach < 0.25).length / arr.length)}%`);
row('hand-authored', live.filter(m => !m.mocap));
row('mocap (all)', live.filter(m => m.mocap));
for (const g in GENRES) row('  ' + GENRES[g], live.filter(m => m.genre === g));
for (const d of ['arms', 'groove', 'jump', 'turn', 'footwork']) row('  dom=' + d, live.filter(m => m.mocap && m.tags.dom === d));
const hand = live.filter(m => !m.mocap).sort((a, b) => a.armReach - b.armReach);
console.log('hand, lowest reach:', hand.slice(0, 6).map(m => `${m.id} ${m.armReach}`).join(', '));
console.log('hand, highest reach:', hand.slice(-6).map(m => `${m.id} ${m.armReach}`).join(', '));
