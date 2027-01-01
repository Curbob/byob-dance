// steps-report.mjs — distribution of the per-move "steps" metric (distinct key poses per ≤1 bar).
import fs from 'node:fs';
import { MOVES, loadMocap, stepsOf } from '../js/moves.js';
globalThis.fetch = async () => ({ json: async () => JSON.parse(fs.readFileSync(new URL('../data/mocap-moves.json', import.meta.url))) });
await loadMocap();
MOVES.forEach(stepsOf);
const hand = MOVES.filter(m => !m.mocap && !m.pose && m.energy > 0), mc = MOVES.filter(m => m.mocap);
console.log('hand:', hand.map(m => `${m.id}=${m.steps}`).join(' '));
const hist = (arr) => { const h = {}; for (const m of arr) h[m.steps] = (h[m.steps] || 0) + 1; return JSON.stringify(h); };
console.log('hand steps histogram', hist(hand));
console.log('mocap steps histogram', hist(mc));
