import { test } from '@playwright/test';
import { openBusinesses } from './business-saves';
const out = '/tmp/claude-0/s/549235183359/scratchpad/look/C1/';
for (const [name, theme, width, scale, step] of [['a', 'vault', 1440, 1, 'brokerMargin'], ['b', 'ledger', 1440, 1, 'integratedPayables'], ['c', 'vault', 1280, 1, 'ginnie'], ['d', 'ledger', 1280, 2, 'lockbox'], ['e', 'ledger', 1440, 1, 'treasury']] as const)
  test(`look ${name}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await openBusinesses(page, name === 'b' || name === 'e' ? 'desks' : 'referring', { theme } as never);
    await page.evaluate((to) => { location.hash = to; }, `#/play/businesses/add-ons?step=${step}`);
    await page.getByRole('region', { name: 'Trees of add-ons' }).waitFor();
    if (scale === 2) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}${name}.png` });
  });
