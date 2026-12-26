import { test, expect } from '@playwright/test';
import { openBusinesses } from './business-saves';
const OUT = '/tmp/claude-0/s/549235183359/scratchpad/look/B1';
for (const [theme, width] of [['ledger', 1440], ['vault', 1440], ['ledger', 1280]] as const)
  test(`look ${theme} ${width}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
    await openBusinesses(page, 'group', { theme } as never);
    const go = async (line: string) => { await page.evaluate((l) => { location.hash = `#/play/businesses/catalog?line=${l}`; }, line); await expect(page.getByText('Being worked out')).toHaveCount(0); await page.waitForTimeout(400); };
    await page.evaluate(() => { location.hash = '#/play/businesses/catalog'; });
    await expect(page.getByRole('region', { name: 'Lines of business' })).toBeVisible();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${theme}-${width}-first.png` });
    for (const line of ['syndications', 'agency', 'estate', 'swapOffice', 'insurer']) { await go(line); await page.screenshot({ path: `${OUT}/${theme}-${width}-${line}.png` });
      const box = page.getByRole('button', { name: 'Back to the list' }); await box.evaluate((el) => { let b = el.parentElement; while (b && !(b.scrollHeight > b.clientHeight + 4 && getComputedStyle(b).overflowY === 'auto')) b = b.parentElement; b?.scrollTo({ top: 700 }); }); await page.screenshot({ path: `${OUT}/${theme}-${width}-${line}-2.png` }); }
  });

test('look large', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await openBusinesses(page, 'group', { theme: 'ledger' });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; location.hash = '#/play/businesses/catalog?line=abl'; });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/large-1.png` });
  await page.getByRole('button', { name: 'Asset-based lending', exact: true }).press('Enter');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/large-2.png` });
  console.log(await page.getByRole('main').evaluate((m) => [m.scrollWidth, m.clientWidth, [...m.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible').map((e) => e.className + ' ' + e.scrollWidth + '/' + e.clientWidth)]));
});
