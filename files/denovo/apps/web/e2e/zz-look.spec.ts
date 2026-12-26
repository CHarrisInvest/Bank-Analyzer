import { test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
const DIR = '/tmp/claude-0/s/549235183359/scratchpad/look/D2';
const go = (page: Page, to: string) => page.evaluate((hash) => { location.hash = hash; }, `#${to}`);
const grown = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: 3600 });
  await page.waitForTimeout(500);
};
for (const [theme, width, game, size] of [['vault', 1440, 'desks', 100], ['ledger', 1440, 'processing', 100], ['ledger', 1280, 'desks', 100], ['vault', 1280, 'desks', 200]] as const)
  test(`look ${theme} ${width} ${game} ${size}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    await openBusinesses(page, game, { theme });
    if (size === 200) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await go(page, '/play/businesses/health');
    await page.getByRole('region', { name: 'How overhead is shared', exact: true }).waitFor();
    await page.waitForTimeout(800);
    await grown(page, width);
    await page.screenshot({ path: `${DIR}/${theme}-${width}-${game}-${size}-a.png` });
    await page.getByRole('table', { name: 'The lines and their results' }).getByRole('button').nth(game === 'desks' ? 3 : 1).click();
    await page.getByRole('radio', { name: 'By the risk each carries' }).check({ force: true });
    await page.waitForTimeout(3500);
    await grown(page, width);
    await page.screenshot({ path: `${DIR}/${theme}-${width}-${game}-${size}-b1.png`, clip: { x: 0, y: 0, width, height: 1500 } });
    await page.screenshot({ path: `${DIR}/${theme}-${width}-${game}-${size}-b2.png`, clip: { x: 0, y: 1400, width, height: 1100 } });
    await page.screenshot({ path: `${DIR}/${theme}-${width}-${game}-${size}-b3.png`, clip: { x: 0, y: 2400, width, height: 1200 } });
  });

test('look charts', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'processing', { theme: 'ledger' });
  for (const [to, name] of [['/play/economy/rates', 'rates'], ['/play/economy/national', 'national'], ['/play/plan/forecast', 'forecast'], ['/play/lending/portfolio', 'portfolio']] as const) {
    await go(page, to);
    await page.waitForTimeout(3000);
    const chart = page.locator('.uplot').first();
    if (await chart.count()) await chart.locator('xpath=ancestor::*[3]').screenshot({ path: `${DIR}/chart-${name}.png` });
    else console.log('no chart', name, page.url());
  }
  await go(page, '/play/businesses/performance');
  await page.getByRole('combobox', { name: 'Period', exact: true }).press('Enter');
  await page.keyboard.type('Last');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  await page.locator('.uplot').first().locator('xpath=ancestor::*[3]').screenshot({ path: `${DIR}/chart-performance.png` });
});
