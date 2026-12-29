/** debt-screens.mts TREE URL SAVE...: opens each save in the production build and times Corporate > Structure and Home: until the page's first panel is drawn, and until the last word of it has come (nothing changes for three seconds after). CHROMIUM names the browser. */
import { createRequire } from 'node:module';
import { basename, resolve } from 'node:path';
const [tree = '', url = '', ...saves] = process.argv.slice(2);
const { chromium } = createRequire(resolve(tree, 'apps/web/package.json'))('@playwright/test');
const browser = await chromium.launch({ ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}), args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
console.log('PLAY browser', browser.version());
let bad = 0;
for (const save of saves) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
  await context.addInitScript('globalThis.__name = (one) => one');
  page.on('console', (m: any) => { if (m.type() === 'error') { bad++; console.log('BAD console', m.text().slice(0, 300)); } });
  page.on('pageerror', (e: any) => { bad++; console.log('BAD page', String(e).slice(0, 300)); });
  await page.goto(url);
  await page.locator('input[type=file]').setInputFiles(save);
  await page.getByRole('banner').getByText('Saved', { exact: true }).waitFor({ timeout: 120_000 });
  const all: Record<string, [number, number][]> = { 'corporate/structure': [], home: [] }, says: Record<string, string> = {};
  for (let i = 0; i < 7; i++) for (const path of Object.keys(all)) {
    await page.evaluate(() => { location.hash = '#/play/settings/display'; });
    await page.getByRole('radio', { name: /^Vault/ }).waitFor();
    await page.waitForTimeout(500);
    const [first, last, text] = await page.evaluate((to: string) => new Promise<[number, number, string]>((done) => {
      const t0 = performance.now(), read = () => (document.querySelector('main > div:last-child') as HTMLElement | null)?.innerText ?? '';
      let first = 0, last = 0, was = read();
      location.hash = `#/play/${to}`;
      const look = () => {
        const now = performance.now() - t0, text = read();
        if (text !== was && text.trim()) { was = text; last = now; if (!first && document.querySelector('main section h2, main section h3')) first = now; }
        if (first && now - last > 3000) done([Math.round(first), Math.round(last), text]); else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }), path);
    all[path]!.push([first, last]);
    says[path] = text;
  }
  for (const [path, times] of Object.entries(all)) {
    const mid = (k: 0 | 1) => [...times].map((t) => t[k]).sort((a, b) => a - b)[3];
    console.log(`PLAY ${basename(save)} ${path}: drawn ms ${times.map((t) => t[0]).join(' ')} (median ${String(mid(0))}); whole ms ${times.map((t) => t[1]).join(' ')} (median ${String(mid(1))})`);
    console.log(`PLAY ${basename(save)} ${path} says: ${(says[path] ?? '').replace(/\s+/g, ' ').match(/(What the holding company owes past its date|Waits for you).{0,300}/)?.[0] ?? 'nothing of it'}`);
  }
  await context.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
