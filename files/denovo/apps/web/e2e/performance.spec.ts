import { expect, test, type Page } from '@playwright/test';
import { performanceUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { rail } from './support';

test('look', async ({ page }) => {
  test.setTimeout(60_000);
  const dir = process.env.D1_LOOK ?? '/tmp';
  await page.setViewportSize({ width: 1440, height: 900 });
  await openBusinesses(page, 'processing');
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Performance', exact: true }).press('Enter');
  await expect(page.getByRole('grid', { name: 'What each part earned' })).toBeVisible();
  await page.screenshot({ path: `${dir}/a.png` });
  await page.getByRole('combobox', { name: 'Period' }).click();
  await page.getByRole('option', { name: 'Last 12 months' }).click();
  await expect(page.getByRole('grid', { name: 'What each part earned' })).toBeVisible();
  await page.getByRole('rowheader', { name: 'Processing for other banks' }).first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/b.png` });
  const main = page.getByRole('main');
  const h = await main.evaluate((el) => el.scrollHeight);
  await page.setViewportSize({ width: 1440, height: h + 200 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dir}/c.png` });
});
