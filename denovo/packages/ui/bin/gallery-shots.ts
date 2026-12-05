/**
 * Screenshots of the gallery in both themes and three densities, using a browser already on the
 * machine (Edge or Chrome). Start the gallery first: `pnpm --filter @denovo/ui gallery`.
 *
 *   pnpm --filter @denovo/ui gallery:shots <output folder> [base url]
 */
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const out = resolve(process.argv[2] ?? 'gallery-shots');
const base = process.argv[3] ?? 'http://localhost:5199';
mkdirSync(out, { recursive: true });

let browser;
for (const channel of ['msedge', 'chrome'] as const) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {
    // Try the next browser.
  }
}
if (!browser) {
  console.error('gallery:shots: no Edge or Chrome found on this machine.');
  process.exit(1);
}
const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1 });
for (const theme of ['vault', 'ledger']) {
  for (const density of ['compact', 'comfortable', 'touch']) {
    await page.goto(`${base}/?theme=${theme}&density=${density}`);
    await page.evaluate(() => document.fonts.ready);
    const file = resolve(out, `${theme}-${density}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
  }
}
// Close-ups: the form tab, the dialog, and the seals at twice the size.
for (const theme of ['vault', 'ledger']) {
  await page.goto(`${base}/?theme=${theme}&tab=form`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('section', { hasText: 'Controls' }).first().screenshot({ path: resolve(out, `${theme}-form.png`) });
  await page.goto(`${base}/?theme=${theme}&dialog=1`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(out, `${theme}-dialog.png`) });
}
const close = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
for (const theme of ['vault', 'ledger']) {
  await close.goto(`${base}/?theme=${theme}`);
  await close.evaluate(() => document.fonts.ready);
  await close.locator('section').first().screenshot({ path: resolve(out, `${theme}-seal.png`) });
}
await browser.close();
