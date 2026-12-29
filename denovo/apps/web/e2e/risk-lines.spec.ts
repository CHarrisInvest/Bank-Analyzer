import { expect, test, type Page } from '@playwright/test';
import { riskLinesUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { openOn } from './loan-saves';
import { looksRight } from './looks';
import { stormAssets, stormFiles, stormGame } from '../test/storm-games';

/** Risk, Capital and Disasters with the lines of business in (Stage 35, F2). */
const go = (page: Page, to: string) => page.evaluate((hash) => { location.hash = hash; }, `#/play/${to}`);
const table = (page: Page, name: string) => page.getByRole('table', { name, exact: true });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|\bnull\b|NaN|\bcents\b/);
async function look(page: Page, name: string) {
  const folder = process.env['SHOTS'];
  if (!folder) return;
  await page.setViewportSize({ width: 1440, height: 2600 });
  for (const theme of ['vault', 'ledger']) {
    await page.evaluate((one) => { document.documentElement.dataset['theme'] = one; }, theme);
    await page.screenshot({ path: `${folder}/${name}-${theme}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

test('Capital names what the businesses weigh, and Risk has their limits, holdings and reviews', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'mandates');
  await go(page, 'bank/capital');
  await expect(page.getByRole('row', { name: /^Clients’ bonds and shares not sold yet/ })).toBeVisible();
  await plain(page);
  await look(page, 'capital');
  await go(page, 'risk/limits');
  await expect(table(page, 'Limits of the businesses').getByRole('row', { name: /Bonds and shares not sold yet/ })).toContainText('Inside');
  await expect(page.getByRole('row', { name: /^Economic value of equity, a move of 1 point / })).toBeVisible();
  await plain(page);
  await look(page, 'limits');
  await go(page, 'risk/concentrations');
  await expect(table(page, 'What the businesses have at risk').getByRole('row')).not.toHaveCount(0);
  await plain(page);
  await go(page, 'risk/applications');
  const name = await table(page, 'Reviews of the businesses').or(page.getByText(riskLinesUi.reviews.none)).first().innerText();
  expect(name.length).toBeGreaterThan(10);
  await plain(page);
});

test('Applications shows the reviews of a business from the month it is proposed', async ({ page }) => {
  await openBusinesses(page, 'insured');
  await go(page, 'risk/applications');
  const licenses = table(page, 'Licenses of the businesses');
  await expect(licenses.getByRole('row', { name: /Insurer|insurance/ }).first()).toContainText(/Runs out in|Ran out in/);
  await plain(page);
  await look(page, 'applications');
  await licenses.getByRole('link').first().press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toBeVisible();
});

test('Disasters tells what struck, which offices are shut, who is down and what is to be started again', async ({ page }) => {
  test.setTimeout(120_000);
  const assets = await stormAssets(), made = stormGame(assets, 'STORM-28', (engine, s) => engine.shocks(s).shut.length > 0);
  if (!made) throw new Error('no storm');
  await openOn(page, stormFiles(), made.engine, made.game);
  await go(page, 'economy/disasters');
  const struck = table(page, riskLinesUi.storms.title), shut = table(page, riskLinesUi.shut.title);
  await expect(struck.getByRole('row', { name: /Hurricane/ }).first()).toContainText('still to come, the last in');
  await expect(shut.getByRole('row', { name: /The main office/ })).toContainText('Opens again in');
  await expect(page.getByText('The storm shut the main office too. The head office’s people are back at work in January 2030')).toBeVisible();
  await plain(page);
  await looksRight(page, 'economy/disasters');
  await look(page, 'storm');
});

test('Disasters names a company that is down and the business that waits for it, which its page then starts again', async ({ page }) => {
  test.setTimeout(120_000);
  const made = stormGame(await stormAssets(), 'STORM-28', (engine, s) => engine.partnerships(s).relied.some((one) => one.back !== null && one.waiting.length > 0));
  if (!made) throw new Error('nobody failed');
  await openOn(page, stormFiles(), made.engine, made.game);
  await go(page, 'economy/disasters');
  await expect(page.getByRole('region', { name: 'Companies the bank relies on' }).getByRole('row', { name: /^Clearing firm 1/ })).toContainText('Down until');
  const asks = table(page, riskLinesUi.asks.title);
  await expect(asks.getByRole('row', { name: /^Municipal dealer/ })).toContainText('Stopped until Clearing firm 1 is replaced in');
  await plain(page);
  await look(page, 'down');
  await asks.getByRole('link').press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Stopped');
});
