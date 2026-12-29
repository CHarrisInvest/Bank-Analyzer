import { expect, test, type Page } from '@playwright/test';
import { sponsorUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The sponsor lines and correspondent banking by the screens alone (Stage 35, E3). A program whose records differ and a client bank that fails are draws of the game's own: the unit tests hold them. */
const words = sponsorUi;
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}
async function close(page: Page) {
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
}

test('bids for a program within what its company takes, spends on finding customers, ends a program and hands one over', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'partnered');
  await goToBusiness(page, game, 'baas_sponsor');
  const mine = page.getByRole('region', { name: 'Orders for its programs' }), programs = page.getByRole('region', { name: 'Its programs', exact: true }).first();
  await expect(programs).toContainText('asks the bank to carry its program');
  await expect(mine).toContainText('Its records agree with the bank’s: there is nothing to check.');
  await expect(mine).toContainText('No program ends this month. The next to end is in');
  await plain(page);
  await walkPage(page, 'Sponsor bank', false);

  await mine.getByRole('button', { name: words.orders.bid.name }).press('Enter');
  const fee = mine.getByRole('textbox', { name: 'Fee for each active account a month' });
  await fee.fill('9');
  await expect(mine.getByRole('alert')).toContainText('Enter an amount from');
  await expect(mine.getByRole('button', { name: /^Bid for the program in / })).toBeDisabled();
  await fee.fill('1.00');
  await expect(mine.getByText(/^Over the next 12 months/)).toBeVisible();
  await mine.getByRole('button', { name: /^Bid for the program in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Bid for the program that asks\./);
  await expect(mine).toContainText('An order for one of its programs is signed this month already.');
  await expect(signed(page)).toContainText('Give an order for one of its programs.');
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');

  // What is spent on finding customers stands beside an order for a program.
  await mine.getByRole('button', { name: words.orders.search.name }).press('Enter');
  await mine.getByRole('textbox', { name: 'Spent a month' }).fill('2,000');
  await mine.getByRole('button', { name: /^Set this amount in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set what is spent to find customers online\./);
  await expect(page.getByRole('region', { name: 'Its limits and oversight' })).toContainText('$2,000 a month');
  await mine.getByRole('button', { name: words.orders.bid.name }).press('Enter');
  await mine.getByRole('button', { name: /^Bid for the program in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Bid for the program that asks\./);
  await play(page);
  await expect(programs.getByRole('row')).toHaveCount(3);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Your bid: approved. Onboarding.');
  await page.keyboard.press('Escape');

  await mine.getByRole('button', { name: words.orders.end.name }).press('Enter');
  await expect(mine.getByRole('combobox', { name: 'Program' })).toBeVisible();
  await mine.getByRole('button', { name: /^End the program in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: End a program\./);
  await play(page);
  await expect(programs).toContainText(words.programStages.leaving);

  await close(page);
  await expect(mine).toContainText('It is winding down and looks for no new customers.');
  await mine.getByRole('button', { name: words.orders.handover.name }).press('Enter');
  await mine.getByRole('button', { name: /^Hand it over in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Hand a program to another bank\./);
  await play(page);
  await plain(page);
});

test('calls back what is placed with client banks, and hands them over once it closes', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'clientBanks');
  await goToBusiness(page, game, 'correspondent_banking');
  const mine = page.getByRole('region', { name: 'Orders for its client banks' }), banks = page.getByRole('region', { name: 'Its client banks', exact: true }).first();
  await expect(banks).toContainText('Client bank 1');
  await expect(mine).toContainText('No bank that failed left a draw waiting to be paid.');
  await plain(page);
  await walkPage(page, 'Correspondent banking', false);
  await mine.getByRole('button', { name: words.orders.recall.name }).press('Enter');
  await expect(mine.getByText(/^Over the next 12 months/)).toBeVisible();
  await mine.getByRole('button', { name: /^Call it back in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Call back what is placed with client banks\./);
  await expect(signed(page)).toContainText('Give orders for its client banks.');
  await play(page);
  await expect(mine).toContainText('Nothing is placed with client banks now.');
  await close(page);
  await mine.getByRole('button', { name: words.orders.handoverBanks.name }).press('Enter');
  await mine.getByRole('button', { name: /^Hand them over in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Hand its client banks to another bank\./);
  await play(page);
  await expect(mine).toContainText('It has no client banks left to hand over.');
  await plain(page);
});
