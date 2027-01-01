// avatar-lineup.mjs — render each coach at the same song moment; report how washed-out it is.
// usage: node tools/avatar-lineup.mjs out.png coach1,coach2,... [extraQuery]
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
import { execFileSync } from 'node:child_process';
const [, , out = '/tmp/lineup.png', list = 'shino,vivi,victoria', extra = ''] = process.argv;
const FF = execFileSync('/bin/sh', ['-c', 'command -v ffmpeg']).toString().trim();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 760 } });
const tiles = [];
for (const c of list.split(',')) {
  await page.goto(`http://127.0.0.1:8742/index.html?sample=Enter_the_Party.mp3&t=64.1&coach=${c}${extra}`);
  await page.waitForFunction(() => window.__ready===true, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const f = out.replace(/\.png$/, `-${c}.png`); await page.screenshot({ path: f, clip: { x: 260, y: 40, width: 380, height: 640 } });
  // washed-out metric over the figure area: share of near-white pixels and of pixels with low saturation+high luma
  const raw = execFileSync(FF, ['-loglevel', 'error', '-i', f, '-vf', 'crop=200:520:90:60', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  let white = 0, fig = 0;
  for (let i = 0; i < raw.length; i += 3) { const r = raw[i], g = raw[i + 1], b = raw[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx > 70) { fig++; if (mn > 235) white++; } }
  console.log(`${c.padEnd(10)} ${(await page.evaluate(() => JSON.stringify(window.__coach)))}  near-white ${(100 * white / Math.max(1, fig)).toFixed(1)}% of lit pixels`);
  tiles.push(f);
}
execFileSync(FF, ['-loglevel', 'error', '-y', ...tiles.flatMap(t => ['-i', t]), '-filter_complex', tiles.map((_, i) => `[${i}]`).join('') + `hstack=${tiles.length}`, out]);
console.log('saved', out);
await browser.close();
