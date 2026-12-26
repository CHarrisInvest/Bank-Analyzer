import { test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
const out = '/tmp/claude-0/s/549235183359/scratchpad/look/B2b/';
test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
test.setTimeout(120_000);
const to = (page: Page, hash: string) => page.evaluate((h) => { location.hash = h; }, hash);
const whole = async (page: Page, name: string) => { await page.waitForTimeout(1500); await page.screenshot({ path: `${out}${name}.png` }); const h = await page.evaluate(() => { const main = document.querySelector('main'); let most = 0; for (const el of [main, ...(main?.querySelectorAll('*') ?? [])]) if (el && /auto|scroll/.test(getComputedStyle(el as Element).overflowY)) most = Math.max(most, (el as Element).scrollHeight); return most; }); await page.setViewportSize({ width: 1440, height: Math.min(4000, Math.max(900, h + 260)) }); await page.waitForTimeout(400); await page.screenshot({ path: `${out}${name}-tall.png` }); await page.setViewportSize({ width: 1440, height: 900 }); };
test('look at the steps', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await to(page, '#/play/businesses/catalog?line=syndications');
  await whole(page, 'catalog');
  await to(page, '#/play/businesses/start/syndications?way=build');
  await whole(page, '1-way');
  for (const [i, name] of ['2-terms', '3-approvals', '4-projection', '5-sign'].entries()) {
    await page.getByRole('button', { name: /^Next: / }).click();
    if (i === 2) await page.getByRole('radio', { name: '5 years' }).click();
    await whole(page, name);
  }
  await page.getByRole('button', { name: 'Sign the proposal' }).click();
  await whole(page, '6-signed');
});
