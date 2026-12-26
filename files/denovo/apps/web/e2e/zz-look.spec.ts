import { test } from '@playwright/test';
import { openBusinesses } from './business-saves';
const DIR = '/tmp/claude-0/s/549235183359/scratchpad/s35/D2-look', LOOK = '/tmp/claude-0/s/549235183359/scratchpad/look/D2';
test.use({ deviceScaleFactor: 2 });
for (const [theme, width, height, size, dir] of [['vault', 1440, 1000, 100, DIR], ['ledger', 1440, 1000, 100, DIR], ['ledger', 1280, 900, 200, LOOK]] as const)
  test(`look ${theme} ${size}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    await openBusinesses(page, 'desks', { theme });
    if (size === 200) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.evaluate(() => { location.hash = '#/play/businesses/health'; });
    await page.getByRole('table', { name: 'How far each business is from covering its costs' }).waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/list-${theme}-${size}.png` });
    await page.getByRole('button', { name: 'Settlement company', exact: true }).click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dir}/line-${theme}-${size}.png` });
    await page.getByRole('radio', { name: 'By the risk each carries' }).check({ force: true });
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: /^Share it this way/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${dir}/sharing-${theme}-${size}.png` });
    await page.getByRole('button', { name: /^Share it this way/ }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${LOOK}/signed-${theme}-${size}.png` });
  });
