import { expect, test, type Page } from '@playwright/test';
import { businessesUi, linesBeyondUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { rail } from './support';

/** Plan > Forecast with the lines of business, and Industry > Businesses (Stage 35, F3). */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|\bnull\b|NaN|\bcents\b/);
async function look(page: Page, name: string) {
  const folder = process.env['SHOTS'];
  if (!folder) return;
  await page.setViewportSize({ width: 1440, height: 2000 });
  for (const theme of ['vault', 'ledger']) {
    await page.evaluate((one) => { document.documentElement.dataset['theme'] = one; }, theme);
    await page.screenshot({ path: `${folder}/${name}-${theme}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('the forecast has each line of business beside everything else, one that is over told as that, and one not open yet', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'windingDown');
  await rail(page, 'Plan').press('Enter');
  const lines = page.getByRole('table', { name: linesBeyondUi.forecast.title });
  await expect(lines.getByRole('row', { name: /^Settlement company .* Over Over/ })).toBeVisible();
  await expect(lines.getByRole('row', { name: /^Net income / })).toBeVisible();
  await expect(page.getByRole('region', { name: linesBeyondUi.forecast.turns })).toContainText('it is over after');
  await expect(page.getByRole('region', { name: linesBeyondUi.forecast.turns })).toContainText('is not open yet');
  await expect(page.getByText(businessesUi.projection)).toBeVisible();
  await plain(page);
  await look(page, 'forecast');
  // Five years, by the year.
  await page.getByRole('radio', { name: '60 months' }).click();
  await expect(lines.getByRole('columnheader', { name: /^2030$/ })).toBeVisible();
  await plain(page);
});

test('Industry has the other banks’ businesses: what they bring, who starts and closes, whose clients they win, and what is estimated', async ({ page }) => {
  await openBusinesses(page, 'served');
  await rail(page, 'Industry').press('Enter');
  await page.getByRole('link', { name: 'Businesses', exact: true }).last().press('Enter');
  const brings = page.getByRole('table', { name: linesBeyondUi.industry.title });
  await expect(brings.getByRole('row')).toHaveCount(6);
  await expect(page.getByRole('table', { name: linesBeyondUi.industry.ways }).getByRole('row', { name: /^Trading/ })).toContainText(linesBeyondUi.industry.never);
  await expect(page.getByRole('region', { name: linesBeyondUi.industry.clients, exact: true })).toContainText('change provider in a year');
  await page.getByText(linesBeyondUi.industry.restLines).press('Enter');
  await expect(page.getByText('Own card issuing', { exact: true })).toBeVisible();
  await plain(page);
  await look(page, 'industry');
});
