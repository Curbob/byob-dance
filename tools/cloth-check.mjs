// cloth-check.mjs — play a song and measure how far skirt bones swing away from hanging down.
// usage: node tools/cloth-check.mjs [coach] [extraQuery] [seconds]
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const [, , coach = 'shino', extra = '', secs = '20'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto(`http://127.0.0.1:8742/index.html?sample=Enter_the_Party.mp3&coach=${coach}${extra}`);
await page.waitForFunction(() => window.__ready===true, null, { timeout: 90000 });
await page.evaluate(() => window.__setT(null));
await page.click('#play');
await page.evaluate((secs) => new Promise((res) => {
  const c = window.__vrmCoach, js = [...c.vrm.springBoneManager.joints].filter(j => /Skirt/i.test(j.bone.name) && j.child);
  const A = [], t0 = performance.now(), a = j => { const p = j.bone.getWorldPosition(j.bone.position.clone()), q = j.child.getWorldPosition(j.bone.position.clone()); const d = q.sub(p).normalize(); return Math.acos(Math.max(-1, Math.min(1, -d.y))) * 180 / Math.PI; };
  (function tick() { if (performance.now() - t0 > secs * 1000) { window.__cloth = A; res(); return; } A.push(Math.max(...js.map(a))); requestAnimationFrame(tick); })();
}), +secs);
const A = await page.evaluate(() => window.__cloth); A.sort((x, y) => x - y);
const p = (q) => A[Math.floor(q * (A.length - 1))];
console.log(`${coach}${extra || ''}: frames ${A.length}  worst skirt angle from vertical: median ${p(0.5).toFixed(0)}°  p95 ${p(0.95).toFixed(0)}°  max ${A[A.length - 1].toFixed(0)}°`);
await browser.close();
