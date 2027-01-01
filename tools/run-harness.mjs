// run-harness.mjs — drive test.html in headless Chrome and print results.
// usage: node tools/run-harness.mjs [query]   e.g. "methods=custom&only=Synth"
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const q = process.argv[2] || '';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });
page.on('pageerror', e => console.error('[pageerror]', e.message));
await page.goto('http://127.0.0.1:8742/test.html?' + q);
await page.waitForFunction(() => window.__done === true, null, { timeout: 15 * 60 * 1000, polling: 1000 });
console.log(JSON.stringify(await page.evaluate(() => window.__results), null, 1));
await browser.close();
