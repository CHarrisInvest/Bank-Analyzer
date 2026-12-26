import { expect, test, type Page } from '@playwright/test';
import { swapsUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** Customers' swaps by the screens alone (Stage 35, E9). Nobody borrows at a floating rate in the invented data of these tests: what swaps bring is held by the unit tests. */
const words = swapsUi;
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}

test('sets the terms of the swap desk within what customers pay, sees them withdrawn and in force, and closes it', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'swapping');
  await goToBusiness(page, game, 'customerSwaps');
  await expect(order(page)).toContainText('None of the bank’s floating loans can carry a swap now.');
  await expect(page.getByRole('link', { name: 'Renew it under Partnerships' })).toBeVisible();
  await plain(page);
  await walkPage(page, 'Customer swaps', true);
  const fee = order(page).getByRole('textbox', { name: words.topics.fee.label }), sign = page.getByRole('button', { name: words.orders.terms.apply }), stands = page.getByRole('region', { name: 'Its swaps', exact: true }).first();
  await fee.fill('1.5');
  await expect(order(page).getByRole('alert')).toContainText('what customers usually pay.');
  await expect(sign).toBeDisabled();
  await fee.fill('0.5');
  await order(page).getByRole('textbox', { name: words.topics.utilization.label }).fill('60');
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set how it works\./);
  await expect(stands).toContainText('Its fee is 0.5% of each new swap, and it may use 60% of its room.');
  await page.getByRole('region', { name: /^Signed for / }).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(stands).toContainText('Its fee is 0.35% of each new swap');
  await fee.fill('0.5');
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set how it works\./);
  await play(page);
  await expect(stands).toContainText('Its fee is 0.5% of each new swap');
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('of new swaps.');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await expect(page.getByText(/wound down|winding down/i).first()).toBeVisible();
  await plain(page);
});
