// arms-up.mjs — find frames where BOTH hands are above the head (jumping jacks, "raise the roof") and shoot them.
// usage: node tools/arms-up.mjs <coach> <outPrefix> [extraQuery] [sample]
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const [, , coach = 'mh_priya', out = '/tmp/au', extra = '', sample = 'Enter_the_Party.mp3'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://127.0.0.1:8742/index.html?sample=${sample}&coach=${coach}&t=1${extra}`);
await page.waitForFunction(() => window.__ready===true, null, { timeout: 90000 });
let best = null;
for (let t = 2; t < 175; t += 0.3) {
  await page.evaluate((t) => window.__setT(t), t);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const v = await page.evaluate(() => { const c = window.__vrmCoach; const y = (n) => c.bone(n).getWorldPosition(c.bone(n).position.clone()).y; return Math.min(y('leftHand'), y('rightHand')) - y('head'); });
  if (!best || v > best.v) best = { t, v };
}
console.log('both-hands-up best t=' + best.t.toFixed(1), 'lower hand above head by', best.v.toFixed(2), 'm', errs.length ? errs : '');
await page.evaluate((t) => window.__setT(t), best.t); await page.waitForTimeout(500);
await page.screenshot({ path: `${out}.png`, clip: { x: 250, y: 60, width: 500, height: 560 } });
console.log('saved', `${out}.png`, 't', best.t);
await browser.close();
