// extra-moves-check.mjs — sanity report for the simple arm-led moves in js/moves-extra.js:
// steps, arm reach, cue arrows, and body clearance (hand/forearm through head or torso, hands through each
// other, feet/knees crossing). usage: node tools/extra-moves-check.mjs [id ...]
import { MOVE_BY_ID, sampleMove, moveArrows, stepsOf, armActivity } from '../js/moves.js';
import { EXTRA_MOVES } from '../js/moves-extra.js';
import { solve } from '../js/skeleton.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(...a);
function segDist(p, a, b) { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t])); }
// body-local x (undo the root yaw so "left foot stays left" is yaw-independent)
const localX = (J, k, yaw) => { const v = sub(J[k], J.pelvis), c = Math.cos(yaw * Math.PI / 180), s = Math.sin(yaw * Math.PI / 180); return v[0] * c - v[2] * s; };

const ids = process.argv.slice(2);
const list = (ids.length ? ids.map(i => MOVE_BY_ID[i]) : EXTRA_MOVES.map(m => MOVE_BY_ID[m.id]));
let bad = 0, noArrow = 0;
const rows = [];
for (const m of list) {
  const N = 48, issues = new Set();
  let headMin = 9, torsoMin = 9, handsMin = 9, feetMin = 9, kneeMin = 9;
  for (let i = 0; i < N; i++) {
    const p = sampleMove(m, (i / N) * m.beats, false), J = solve(p);
    for (const s of ['l', 'r']) {
      const ha = J[s + 'Ha'], el = J[s + 'El'];
      // head sphere r≈0.11 + hand 0.045: <0.10 centre distance = hand inside the head
      headMin = Math.min(headMin, len(sub(ha, J.head)));
      for (let k = 0; k <= 4; k++) { const q = [el[0] + (ha[0] - el[0]) * k / 4, el[1] + (ha[1] - el[1]) * k / 4, el[2] + (ha[2] - el[2]) * k / 4]; torsoMin = Math.min(torsoMin, segDist(q, J.pelvis, J.chest)); }
    }
    handsMin = Math.min(handsMin, len(sub(J.lHa, J.rHa)));
    feetMin = Math.min(feetMin, localX(J, 'lAn', p.yaw) - localX(J, 'rAn', p.yaw));
    kneeMin = Math.min(kneeMin, localX(J, 'lKn', p.yaw) - localX(J, 'rKn', p.yaw));
  }
  if (headMin < 0.1) issues.add(`hand in head (${headMin.toFixed(2)})`);
  if (torsoMin < 0.085) issues.add(`arm through torso (${torsoMin.toFixed(2)})`);
  if (feetMin < 0.08) issues.add(`feet cross (${feetMin.toFixed(2)})`);
  if (kneeMin < 0.08) issues.add(`knees cross (${kneeMin.toFixed(2)})`);
  const arrows = moveArrows(m).arrows.length;
  if (!arrows) noArrow++;
  armActivity(m);
  if (issues.size) bad++;
  rows.push({ id: m.id, name: m.name, beats: m.beats, energy: m.energy, difficulty: m.difficulty, steps: stepsOf(m), armReach: m.armReach, armAct: m.armAct, arrows,
    headMin: +headMin.toFixed(2), torsoMin: +torsoMin.toFixed(2), handsMin: +handsMin.toFixed(2), issues: [...issues].join('; ') });
}
for (const r of rows) console.log(`${r.id.padEnd(12)} steps ${r.steps} reach ${r.armReach.toFixed(2)} act ${r.armAct.toFixed(2)} arrows ${r.arrows} | head ${r.headMin} torso ${r.torsoMin} hands ${r.handsMin} ${r.issues ? '  !! ' + r.issues : ''}`);
const reach = rows.map(r => r.armReach).sort((a, b) => a - b);
console.log(`\n${rows.length} moves, ${bad} with clearance issues, ${noArrow} without cue arrows, median arm reach ${reach[reach.length >> 1]} m, steps hist ${JSON.stringify(rows.reduce((h, r) => (h[r.steps] = (h[r.steps] || 0) + 1, h), {}))}`);
if (process.env.JSON_OUT) { const fs = await import('node:fs'); fs.writeFileSync(process.env.JSON_OUT, JSON.stringify(rows, null, 1)); }
process.exit(bad ? 1 : 0);
