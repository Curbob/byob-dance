// closeup.mjs — screenshots of one coach at chosen song times, or auto-picked key poses:
// clap (hands closest), cross (wrists crossed), kick (highest foot), high (highest hand), squat (lowest hips).
// usage: node tools/makehuman/closeup.mjs <coach> <outPrefix> [t1,t2,...|auto] [extraQuery] [sample]
import { chromium } from '../../_npm/node_modules/playwright-core/index.mjs';
const [, , coach = 'mh_jay', out = '/tmp/cu', ts = 'auto', extra = '', sample = 'Enter_the_Party.mp3'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));
await page.goto(`http://127.0.0.1:8742/index.html?sample=${sample}&coach=${coach}&t=1${extra}`);
await page.waitForFunction(() => window.__ready===true, null, { timeout: 90000 });
let shots = [];
if (ts === 'auto') {
  const rows = [];
  for (let t = 2; t < 175; t += 0.6) {
    await page.evaluate((t) => window.__setT(t), t);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await page.evaluate(() => {
      const c = window.__vrmCoach; if (!c?.bone) return null;
      const wp = (n) => c.bone(n).getWorldPosition(c.bone(n).position.clone());
      const lh = wp('leftHand'), rh = wp('rightHand'), lf = wp('leftFoot'), rf = wp('rightFoot'), hips = wp('hips'), ch = wp('chest');
      return { hd: lh.distanceTo(rh), cross: (lh.x - rh.x) * Math.sign(wp('leftUpperArm').x - wp('rightUpperArm').x), handFront: Math.min(lh.z, rh.z) - ch.z,
        foot: Math.max(lf.y, rf.y) - Math.min(lf.y, rf.y), hand: Math.max(lh.y, rh.y), hips: hips.y };
    });
    if (r) rows.push({ t, ...r });
  }
  const pick = (f) => rows.reduce((a, b) => (f(b) > f(a) ? b : a));
  shots = [['clap', pick(r => -r.hd)], ['cross', pick(r => -r.cross)], ['kick', pick(r => r.foot)], ['high', pick(r => r.hand)], ['squat', pick(r => -r.hips)]];
  for (const [k, r] of shots) console.log(k, 't=' + r.t.toFixed(1), JSON.stringify(Object.fromEntries(Object.entries(r).map(([a, b]) => [a, +b.toFixed(3)]))));
} else shots = ts.split(',').map(t => ['t' + t, { t: +t }]);
for (const [k, r] of shots) {
  await page.evaluate((t) => window.__setT(t), r.t); await page.waitForTimeout(700);
  const f = `${out}-${k}.png`; await page.screenshot({ path: f, clip: { x: 250, y: 60, width: 500, height: 760 } }); console.log('saved', f);
}
console.log('errors', JSON.stringify(errs));
await browser.close();
