// vrm-check.mjs — does the VRM coach actually do what our rig does? Scrubs a song and compares each VRM limb
// direction with the rig's limb direction (angle error), plus foot-on-floor and facing. Saves worst frames.
// usage: node tools/vrm-check.mjs [sample] [coach] [outPrefix]
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const [, , sample = 'Enter_the_Party.mp3', coach = 'shino', out = '/tmp/vrm'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));
await page.goto(`http://127.0.0.1:8742/index.html?sample=${sample}&coach=${coach}&t=1`);
await page.waitForFunction(() => window.__ready===true, null, { timeout: 90000 });
const coachInfo = await page.evaluate(() => window.__coach);
const dur = await page.evaluate(() => document.getElementById('time')?.textContent || '');
const res = [];
for (let t = 2; t < 175; t += 0.9) {
  await page.evaluate((t) => window.__setT(t), t);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  res.push(await page.evaluate(() => {
    const c = window.__vrmCoach, J = c.lastJ; if (!J) return null;
    const wp = (n) => { const b = c.bone(n); const v = b.getWorldPosition(b.position.clone()); return [v.x, v.y, v.z]; };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, nrm(a).reduce((s, x, i) => s + x * nrm(b)[i], 0)))) * 180 / Math.PI;
    const pairs = [['leftUpperArm', 'leftLowerArm', 'lSh', 'lEl'], ['leftLowerArm', 'leftHand', 'lEl', 'lHa'], ['rightUpperArm', 'rightLowerArm', 'rSh', 'rEl'], ['rightLowerArm', 'rightHand', 'rEl', 'rHa'],
      ['leftUpperLeg', 'leftLowerLeg', 'lHip', 'lKn'], ['leftLowerLeg', 'leftFoot', 'lKn', 'lAn'], ['rightUpperLeg', 'rightLowerLeg', 'rHip', 'rKn'], ['rightLowerLeg', 'rightFoot', 'rKn', 'rAn'],
      ['hips', 'head', 'pelvis', 'head']];
    const e = {}; for (const [a, b, ja, jb] of pairs) e[a] = ang(sub(wp(b), wp(a)), sub(J[jb], J[ja]));
    // facing: chest left->right vs rig shoulders
    e.facing = ang(sub(wp('leftUpperArm'), wp('rightUpperArm')), sub(J.lSh, J.rSh));
    const footY = Math.min(wp('leftFoot')[1], wp('rightFoot')[1]);
    return { e, footY, handY: Math.max(wp('leftHand')[1], wp('rightHand')[1]) };
  }));
  res[res.length - 1] && (res[res.length - 1].t = t);
}
const ok = res.filter(Boolean), keys = Object.keys(ok[0].e);
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))]; };
console.log('coach', JSON.stringify(coachInfo), 'frames', ok.length, 'errors', errs.length ? errs.slice(0, 5) : 'none');
for (const k of keys) { const v = ok.map(r => r.e[k]); console.log(`${k.padEnd(14)} angle err  median ${pct(v, 0.5).toFixed(1)}°  p95 ${pct(v, 0.95).toFixed(1)}°  max ${Math.max(...v).toFixed(1)}°`); }
const fy = ok.map(r => r.footY); console.log(`lowest foot bone y: min ${Math.min(...fy).toFixed(3)} median ${pct(fy, 0.5).toFixed(3)} max ${Math.max(...fy).toFixed(3)} m`);
// screenshots: worst arm frame + highest hands
const worst = ok.reduce((a, b) => (Math.max(b.e.leftUpperArm, b.e.rightUpperArm, b.e.leftLowerArm, b.e.rightLowerArm) > Math.max(a.e.leftUpperArm, a.e.rightUpperArm, a.e.leftLowerArm, a.e.rightLowerArm) ? b : a));
const high = ok.reduce((a, b) => b.handY > a.handY ? b : a);
for (const [nm, r] of [['worst', worst], ['high', high]]) { await page.evaluate((t) => window.__setT(t), r.t); await page.waitForTimeout(400); await page.screenshot({ path: `${out}-${nm}.png` }); console.log(nm, 't=' + r.t.toFixed(1), JSON.stringify(Object.fromEntries(Object.entries(r.e).map(([k, v]) => [k, +v.toFixed(0)])))); }
await browser.close();
