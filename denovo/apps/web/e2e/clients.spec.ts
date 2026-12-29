import { expect, test, type Page } from '@playwright/test';
import { cardsUi, treasuryUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';

/** Treasury management and merchant services with clients (Stage 35, E1 and E2): on the invented counties that have some. */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}
/** The last month's figure in the table of figures, as it is written. */
const figure = (page: Page, name: string) => page.getByRole('region', { name: 'Its figures' }).getByRole('row', { name: new RegExp(`^${name} `) }).getByRole('cell').first();
async function close(page: Page) {
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
}

test('treasury management brings fees and sweeps from its customers, and hands them over once it closes', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'served');
  await goToBusiness(page, game, 'treasury');
  await expect(figure(page, treasuryUi.figures.customers.name)).toHaveText(/^[1-9]/);
  await expect(figure(page, treasuryUi.figures.fees.name)).toHaveText(/^\$[\d.,]*[1-9]/);
  await plain(page);
  const mine = page.getByRole('region', { name: 'Orders for its clients' });
  await mine.getByRole('button', { name: treasuryUi.orders.terms.name }).press('Enter');
  await mine.getByRole('combobox', { name: treasuryUi.topics.sweep.label }).press('Enter');
  await page.getByRole('option', { name: treasuryUi.sweeps.mmf, exact: true }).press('Enter');
  await mine.getByRole('textbox', { name: treasuryUi.topics.fraction.label }).fill('40');
  await mine.getByRole('button', { name: /^Set these terms in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its terms for clients\./);
  await play(page);
  await expect(figure(page, treasuryUi.figures.swept.name)).toHaveText(/^\$[\d.,]*[1-9]/);
  await close(page);
  await mine.getByRole('button', { name: treasuryUi.orders.handover.name }).press('Enter');
  await mine.getByRole('button', { name: new RegExp(`^${treasuryUi.orders.handover.sign} in `) }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`: ${treasuryUi.orders.handover.name}\\.`));
  await play(page);
  await expect(mine).toContainText('It has no customers left to hand over.');
  await plain(page);
});

test('merchant companies of the bank and of the holding company pass on card sales, and one hands its merchants over', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'served');
  for (const line of ['merchantCompany', 'merchantSub']) {
    await goToBusiness(page, game, line);
    await expect(figure(page, cardsUi.figures.merchants.name)).toHaveText(/^[1-9]/);
    await expect(figure(page, cardsUi.figures.sales.name)).toHaveText(/^\$[\d.,]*[1-9]/);
    await expect(page.getByRole('region', { name: 'Merchants’ money it holds' })).toContainText('Kept back against disputes');
    await plain(page);
  }
  const mine = page.getByRole('region', { name: 'Orders for its merchants' });
  await close(page);
  await mine.getByRole('button', { name: cardsUi.orders.handoverMerchants.name }).press('Enter');
  await mine.getByRole('button', { name: /^Hand them over in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Hand its merchants to another processor\./);
  await play(page);
  await expect(mine).toContainText('left to hand over');
  await plain(page);
});
