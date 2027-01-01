// playcheck.mjs — load a sample, press play, let it run, report errors/fps/time drift, grab frames.
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const [, , sample = 'Funkorama.mp3', secs = '6', outPrefix = '/tmp/pc'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && !m.text().includes('404') && errs.push(m.text()));
await page.goto('http://127.0.0.1:8742/index.html?sample=' + sample);
await page.waitForFunction(() => window.__ready===true, null, { timeout: 60000 });
await page.click('#play');
const t0 = Date.now(); const samples = [];
for (let i = 0; i < +secs; i++) {
  await page.waitForTimeout(1000);
  const d = await page.evaluate(() => window.__debug());
  samples.push({ wall: (Date.now() - t0) / 1000, ...d });
  if (i % 2 === 1) await page.screenshot({ path: `${outPrefix}-${i}.png` });
}
console.log(JSON.stringify({ errs, samples }, null, 1));
await browser.close();
