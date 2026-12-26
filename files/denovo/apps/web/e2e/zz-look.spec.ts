import { expect, test } from '@playwright/test';
import { bankConfig } from '@denovo/config';
import { bench } from '../../../packages/sim/bin/capital-markets';
import { fixtureAssets, openSave, prepare, settle } from './support';
import { existingBank } from './opening';
const OUT = '/tmp/claude-0/s/549235183359/scratchpad/look/A1/';
let bytes: Buffer;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  const b = bench(bankConfig, true, await fixtureAssets());
  const s = b.working();
  bytes = Buffer.from(b.engine.save(s, '2026-12-16T00:00:00.000Z'));
});
for (const theme of ['vault', 'ledger'] as const)
  for (const [w, h] of [[1440, 900], [1280, 800]] as const)
    test(`${theme} ${w}`, async ({ browser }) => {
      test.setTimeout(120_000);
      const page = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })).newPage();
      const snap = async (n: string) => { await settle(page); await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}${theme}-${w}-${n}.png` }); };
      await prepare(page, { theme });
      await openSave(page, bytes);
      await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: /^Businesses/ }).click();
      await expect(page.getByRole('heading', { name: 'Lines of business' })).toBeVisible();
      await snap('catalog');
      await page.getByRole('link', { name: 'Active businesses' }).click();
      await expect(page.getByRole('heading', { name: 'The bank’s businesses' })).toBeVisible();
      await snap('active');
      await page.getByRole('main').getByRole('table').getByRole('link').first().click();
      await expect(page.getByRole('heading', { name: 'Can it do business' })).toBeVisible();
      await expect(page.getByText('Before tax')).toBeVisible();
      await snap('page');
      await page.evaluate(() => { location.hash = '#/play/businesses/catalog?line=muniDealer'; });
      await expect(page.locator('tr th[aria-current]')).toBeFocused();
      await snap('asked');
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; location.hash = '#/play/businesses/line/1'; });
      await expect(page.getByText('Before tax')).toBeVisible();
      await snap('page-200');
      await page.evaluate(() => { location.hash = '#/play/businesses/catalog'; });
      await expect(page.getByRole('heading', { name: 'Lines of business' })).toBeVisible();
      await snap('catalog-200');
    });
test('empty and link', async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
  await existingBank(page, { theme: 'ledger' });
  await page.evaluate(() => { location.hash = '#/play/businesses/active'; });
  await expect(page.getByRole('link', { name: 'See the lines of business it could enter' })).toBeVisible();
  await page.screenshot({ path: `${OUT}empty.png` });
  await page.evaluate(() => { location.hash = '#/play/lending/products'; });
  await page.getByRole('link', { name: /Mortgage warehouse/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}products.png` });
  await page.evaluate(() => { location.hash = '#/play/deposits/rates'; });
  await page.getByRole('link', { name: /Health savings/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}deposits.png` });
});
