import { test } from '@playwright/test';
import { openBusinesses } from './business-saves';
const out = '/tmp/claude-0/s/549235183359/scratchpad/look/C1/';
for (const [name, theme, width, scale, step] of [['b2', 'ledger', 1440, 1, 'internationalWire'], ['m2', 'vault', 1440, 1, 'merchantIso'], ['d2', 'ledger', 1280, 2, 'internationalWire'], ['d3', 'vault', 1440, 2, 'coBrand']] as const)
  test(`look ${name}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await openBusinesses(page, 'desks', { theme });
    if (scale === 2) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.evaluate((to) => { location.hash = to; }, `#/play/businesses/add-ons`);
    await page.getByRole('region', { name: 'Trees of add-ons' }).waitFor();
    if (scale === 2) await page.locator(`#line-${step}`).press('Enter');
    else await page.evaluate((to) => { location.hash = to; }, `#/play/businesses/add-ons?step=${step}`);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}${name}.png` });
  });
