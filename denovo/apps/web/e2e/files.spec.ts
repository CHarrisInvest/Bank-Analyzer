import { expect, test, type Page } from '@playwright/test';
import { filesUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The desks that lend against collateral by the screens alone (Stage 35, E5). The invented data of these tests has businesses that borrow, and no funds and no mortgage companies: what those bring is held by the unit tests. */
const words = filesUi;
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}

test('gives orders for its borrowers together, sees them withdrawn and played, and hands the service over once it closes', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'collateral');
  await goToBusiness(page, game, 'abl');
  const mine = page.getByRole('region', { name: 'Orders for its borrowers' }), borrowers = page.getByRole('region', { name: 'Its borrowers', exact: true }).first();
  await expect(borrowers).toContainText('of bills and goods');
  await expect(mine).toContainText('Its service is handed over only while the business winds down. Close it first.');
  await plain(page);
  await walkPage(page, 'Asset-based lending', false);

  await mine.getByRole('button', { name: words.orders.files.name }).press('Enter');
  await expect(mine.getByRole('button', { name: /^Sign these orders in / })).toBeDisabled();
  await mine.getByRole('button', { name: words.acts.audit.all }).press('Enter');
  await expect(mine.getByRole('region', { name: 'What it does' })).toContainText(words.topics.audit.label);
  await expect(mine).toContainText('2 to be looked at.');
  await mine.getByRole('combobox', { name: 'Order for borrower 2' }).press('Enter');
  await page.getByRole('option', { name: 'Nothing', exact: true }).press('Enter');
  await expect(mine).toContainText('1 to be looked at.');
  await expect(mine.getByText(/^Over the next 12 months/)).toBeVisible();
  await mine.getByRole('button', { name: /^Sign these orders in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Give orders for its borrowers\./);
  await expect(mine).toContainText('Orders for its borrowers are signed this month already.');
  const signed = page.getByRole('region', { name: /^Signed for / });
  await expect(signed).toContainText('Give orders for its files.');
  await signed.getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await mine.getByRole('button', { name: words.orders.files.name }).press('Enter');
  await mine.getByRole('button', { name: words.acts.audit.all }).press('Enter');
  await mine.getByRole('button', { name: /^Sign these orders in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Give orders for its borrowers\./);
  await play(page);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Asset-based lending');
  expect(await page.getByRole('dialog').innerText()).not.toMatch(/[·→_{}]|undefined|\bcents\b/);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await mine.getByRole('button', { name: words.orders.handover.name }).press('Enter');
  await mine.getByRole('button', { name: /^Hand the service over in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Hand its service to another bank\./);
  await play(page);
  await expect(page.getByRole('region', { name: 'Its agreement and limits' })).toContainText('Successor bank 1');
  await expect(mine).toContainText('Its service is handed over already.');
  await plain(page);
});

test('says of a desk nobody has borrowed from that there is nothing to order', async ({ page }) => {
  const game = await openBusinesses(page, 'collateral');
  for (const [line, name] of [['fund_finance', 'Fund finance'], ['warehouse_lending', 'Mortgage warehouse']] as const) {
    await goToBusiness(page, game, line);
    await expect(page.getByRole('region', { name: 'Orders for its borrowers' }), name).toContainText('It has no borrowers yet.');
    await plain(page);
  }
});
