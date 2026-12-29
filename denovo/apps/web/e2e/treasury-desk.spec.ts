import { expect, test, type Page } from '@playwright/test';
import { businessesUi, treasuryUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** Treasury management, its services and the safe boxes, by the screens alone (Stage 35, E1). The invented data of these tests has no customers for it: what customers bring is held by the unit tests. */
const words = treasuryUi;
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for its clients' });
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}

test('reads the price list, sets the terms for clients, sees them refused, withdrawn and in force, and closes the desk', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'payments');
  await goToBusiness(page, game, 'treasury');
  const prices = page.getByRole('region', { name: 'Services and prices' }).first();
  await expect(prices.getByRole('row', { name: new RegExp(`^${nameOf('remoteCapture')}`) })).toContainText(words.waits.remoteDeposit.says);
  await expect(prices.getByRole('row', { name: new RegExp(`^${nameOf('achOrigin')}`) })).toContainText('$0.20');
  await expect(prices.getByRole('row')).toHaveCount(10);
  await plain(page);
  await walkPage(page, 'Treasury management', false);
  // What is not open says why, and the form opens under its name.
  await expect(orders(page)).toContainText('Its customers are handed over only while it winds down. Close it first.');
  await orders(page).getByRole('button', { name: words.orders.terms.name }).press('Enter');
  const field = (topic: 'middle' | 'adoption' | 'concession') => orders(page).getByRole('textbox', { name: words.topics[topic].label });
  await field('concession').focus();
  await expect(orders(page).getByRole('region', { name: 'What it does' })).toContainText(words.topics.concession.what);
  await expect(orders(page)).toContainText('The sweep service is not at work, so nothing can be swept yet.');
  await field('adoption').fill('90');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter a figure from 0% to 75%, what customers usually do.');
  await expect(orders(page).getByRole('button', { name: /^Set these terms in / })).toBeDisabled();
  await field('adoption').fill('60');
  await field('concession').fill('10');
  await expect(orders(page).getByText(/^Over the next 12 months/)).toBeVisible();
  await orders(page).getByRole('button', { name: /^Set these terms in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its terms for clients\./);
  await expect(orders(page)).toContainText('An order for its clients is signed this month already.');
  await expect(prices.getByRole('row', { name: new RegExp(`^${nameOf('achOrigin')}`) })).toContainText('$0.18');
  const signed = page.getByRole('region', { name: /^Signed for / });
  await expect(signed).toContainText('Set its terms for clients.');
  await signed.getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(prices.getByRole('row', { name: new RegExp(`^${nameOf('achOrigin')}`) })).toContainText('$0.20');
  await orders(page).getByRole('button', { name: words.orders.terms.name }).press('Enter');
  await field('concession').fill('10');
  await orders(page).getByRole('button', { name: /^Set these terms in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its terms for clients\./);
  await play(page);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('services offered');
  await page.keyboard.press('Escape');
  // A service's own page leads back to the desk.
  await prices.getByRole('link', { name: nameOf('positivePay'), exact: true }).click();
  await expect(page.getByRole('region', { name: 'What it does at the treasury desk' })).toBeVisible();
  await plain(page);
  await page.getByRole('link', { name: 'Go to Treasury management' }).click();
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(orders(page)).toContainText('It is to be closed, handed over or started again this month');
  await play(page);
  await expect(page.getByText(/wound down|winding down/i).first()).toBeVisible();
  await plain(page);
});

test('rents out boxes in a branch, with what a rent comes to and what is out of bounds', async ({ page }) => {
  await openBusinesses(page, 'payments');
  await page.evaluate(() => { location.hash = '#/play/network/boxes'; });
  await expect(page.getByRole('row', { name: /Main office/ })).toContainText('None');
  await walkPage(page, 'Safe boxes', true);
  await page.getByRole('textbox', { name: 'Boxes' }).fill('500');
  await expect(page.getByRole('alert')).toHaveText('Enter a whole number from 1 to 200.');
  await page.getByRole('textbox', { name: 'Boxes' }).fill('120');
  await page.getByRole('textbox', { name: 'Rent a month' }).fill('12');
  await expect(page.getByText(/^At that rent about 80 are let in time/)).toBeVisible();
  await page.getByRole('button', { name: words.boxes.sign }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Set the number of boxes an office rents out, and their rent.');
  await expect(page.getByText('An order for the boxes of this office is signed this month already.')).toBeVisible();
  await play(page);
  await expect(page.getByRole('row', { name: /Main office/ })).toContainText(/\d+ of 120 let/);
  await plain(page);
});
