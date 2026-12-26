import { test } from '@playwright/test';
import { goToBusiness, openBusinesses } from './business-saves';
const DIR = '/tmp/claude-0/s/549235183359/scratchpad/look/b2a';
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
for (const scheme of ['light', 'dark'] as const)
  test('look ' + scheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const game = await openBusinesses(page, 'restarting');
    await page.evaluate((t) => { document.documentElement.dataset.theme = t === 'dark' ? 'ledger' : document.documentElement.dataset.theme ?? ''; }, scheme);
    await goToBusiness(page, game, 'settlement');
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${DIR}/page-${scheme}.png` });
    await page.getByRole('button', { name: /^Withdraw the order/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/ask-${scheme}.png` });
  });
test('look changes', async ({ page }) => {
  await openBusinesses(page, 'proposing');
  await page.getByRole('button', { name: /^Changes/ }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${DIR}/changes.png` });
  await page.getByRole('button', { name: /^Withdraw the order/ }).first().click();
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/refused.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/refused-200.png` });
});
