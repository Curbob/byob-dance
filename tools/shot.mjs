// shot.mjs — screenshot a page in headless Chrome. usage: node tools/shot.mjs <path?query> <out.png> [w] [h] [waitJs] [delayMs]
import { chromium } from '../_npm/node_modules/playwright-core/index.mjs';
const [, , path, out, w = '1400', h = '900', waitJs = 'window.__ready===true', delay = '500'] = process.argv;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
const errs = [];
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('[console.' + m.type() + '] ' + m.text()); });
page.on('pageerror', e => errs.push('[pageerror] ' + e.message));
await page.goto('http://127.0.0.1:8742/' + path);
try { await page.waitForFunction(waitJs, null, { timeout: 60000, polling: 250 }); } catch (e) { errs.push('wait timeout: ' + waitJs); }
await page.waitForTimeout(+delay);
await page.screenshot({ path: out, fullPage: true });
if (errs.length) console.log(errs.join('\n'));
const info = await page.evaluate(() => window.__debug ? JSON.stringify(window.__debug()) : '');
if (info) console.log(info);
console.log('saved', out);
await browser.close();
