import { expect, test, type Page } from '@playwright/test';
import { poolsUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** Equipment leasing and securitization by the screens alone (Stage 35, E6). The invented data of these tests has nobody who leases: what leases bring is held by the unit tests. */
const words = poolsUi;
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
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

test('sells home loans in an issue: chooses them, sees why one would fail, signs and plays another, and hands over the collecting', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'securitization');
  await plain(page);
  await walkPage(page, 'Securitization', true);
  const mine = order(page), month = page.getByRole('region', { name: 'What the month would make of it' }), sign = page.getByRole('button', { name: words.orders.issue.apply });
  await expect(mine.getByRole('combobox', { name: 'Kind of loan' })).toHaveText('30-year fixed mortgages');
  await expect(mine).toContainText('Another company collects these loans once they are sold');
  await mine.getByRole('button', { name: 'Choose all that may go in' }).press('Enter');
  await expect(month).toContainText('Rating of the safest notes');
  await mine.getByRole('textbox', { name: words.topics.limit.label }).fill('1');
  await expect(month).toContainText(words.refused['Investor declined']);
  await expect(month).toContainText('would cost $600K all the same');
  await mine.getByRole('textbox', { name: words.topics.retain.label }).fill('2');
  await expect(mine.getByRole('alert')).toContainText('Enter a figure from 5% to 99%.');
  await mine.getByRole('textbox', { name: words.topics.retain.label }).fill('5');
  await mine.getByRole('textbox', { name: words.topics.limit.label }).fill('8');
  await expect(month).toContainText('Paid by investors');
  await plain(page);
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Sell loans in an issue\./);
  const signed = page.getByRole('region', { name: /^Signed for / });
  await expect(signed).toContainText('Sell a pool of loans.');
  await play(page);
  const deal = page.getByRole('region', { name: /^30-year fixed mortgages, / }).first();
  await expect(deal).toContainText('It has not paid yet.');
  await play(page);
  await expect(deal).toContainText('Last month the loans paid');
  await expect(deal.getByRole('row', { name: /^Safest notes/ })).toBeVisible();
  await close(page);
  await expect(order(page)).toContainText(words.orders.poolHandover.says);
  await page.getByRole('button', { name: words.orders.poolHandover.apply }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Hand over the collecting\./);
  await play(page);
  await expect(page.getByRole('region', { name: 'Its agreement and room' })).toContainText('Loan servicer 1');
  await plain(page);
});

test('sets how equipment leasing works, sees it withdrawn and in force, and closes it', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'equipment');
  await plain(page);
  await walkPage(page, 'Equipment leasing', true);
  const pace = order(page).getByRole('textbox', { name: words.topics.leasePace.label }), sign = page.getByRole('button', { name: words.orders.leaseTerms.apply });
  await pace.fill('120');
  await expect(order(page).getByRole('alert')).toContainText('Enter a figure from 0% to 100%.');
  await expect(sign).toBeDisabled();
  await pace.fill('50');
  await order(page).getByRole('checkbox', { name: words.topics.leaseModify.label }).press('Space');
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set how it works\./);
  await expect(page.getByRole('region', { name: 'What it signs' })).toContainText('Given no more time');
  await page.getByRole('region', { name: /^Signed for / }).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: 'What it signs' })).toContainText('Given more time');
  await close(page);
  await expect(page.getByText(/wound down|winding down/i).first()).toBeVisible();
  await plain(page);
});
