import { expect, test, type Page } from '@playwright/test';
import { groupMoneyUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { playMonth } from './support';

/** Corporate > Structure: the group's companies and its money (Stage 35, F1b). */
const go = (page: Page, to: string) => page.evaluate((hash) => { location.hash = hash; }, `#/play/${to}`);
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[→_{}]|undefined|\bnull\b|NaN|\bcents\b/);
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
const { money, owed, group } = groupMoneyUi;

test('Structure has every company of the group, and pays two businesses in one month', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'desks');
  await go(page, 'corporate/structure');
  const companies = page.getByRole('table', { name: group.title });
  await expect(companies.getByRole('row', { name: /^Settlement company The holding company Open/ })).toBeVisible();
  await expect(companies.getByRole('row', { name: /^Swap company of the bank The bank Not formed yet/ })).toBeVisible();
  const form = page.getByRole('table', { name: money.title });
  await plain(page);
  await look(page, 'structure');
  await form.getByRole('combobox', { name: 'Asset-based lending: order' }).click();
  await page.getByRole('option', { name: money.acts.commit }).click();
  await form.getByRole('combobox', { name: 'Swap company of the bank: order' }).click();
  await page.getByRole('option', { name: money.acts.form }).click();
  const sum = form.getByRole('textbox', { name: 'Swap company of the bank: amount' });
  await sum.fill('1');
  await expect(form.getByRole('alert')).toContainText('or more');
  await expect(page.getByRole('button', { name: new RegExp(`^${money.sign}`) })).toBeDisabled();
  await sum.fill('1,000,000');
  await page.getByRole('button', { name: new RegExp(`^${money.sign}`) }).press('Enter');
  await expect(page.getByText(money.signed)).toBeVisible();
  await expect(page.getByRole('region', { name: /^Signed for / }).getByRole('button', { name: /^Withdraw the order/ })).toHaveCount(2);
  await plain(page);
  await playMonth(page);
  await go(page, 'corporate/structure');
  await expect(companies.getByRole('row', { name: /^Swap company of the bank The bank / })).toContainText('$1,000,000');
  await expect(form.getByRole('row', { name: /^Asset-based lending/ })).toHaveCount(0);
});

test('the page tells what the holding company owes and the order that pays it, and followed once the bar is gone', async ({ page }) => {
  test.setTimeout(150_000);
  await openBusinesses(page, 'ownerOwes');
  await go(page, 'corporate/structure');
  const panel = page.getByRole('region', { name: owed.title });
  await expect(panel).toContainText('of bills have found no cash since');
  await expect(panel).toContainText(owed.bars);
  await expect(panel).toContainText('it owes nothing past its date and is free again from');
  await plain(page);
  await look(page, 'owed');
  await panel.getByRole('combobox', { name: owed.choose }).click();
  await page.getByRole('option', { name: owed.ways.stock.name }).click();
  const review = page.getByRole('button', { name: 'Review terms' });
  await expect(review).toBeEnabled({ timeout: 30_000 });
  await review.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Authorize instruction' }).click();
  // In every month until it has come the panel tells the order as signed, with the month it frees the company, and no other way.
  for (let k = 0; k < 4; k++) {
    await go(page, 'corporate/structure');
    if (k < 3) {
      await expect(panel).toContainText('Signed: it offers');
      await expect(panel).toContainText('With what is signed it pays its own debts');
      await expect(panel).not.toContainText('close a company');
      await expect(panel.getByRole('combobox')).toHaveCount(0);
    }
    if (k === 0) await look(page, 'owed-signed');
    await playMonth(page);
  }
  await go(page, 'corporate/structure');
  await expect(panel).toContainText('The holding company owes nothing past its date.');
  await expect(page.getByRole('region', { name: groupMoneyUi.standing.title })).toHaveCount(0);
});

test('the records of Corporate open as tables in words and dollars on every page', async ({ page }) => {
  test.setTimeout(150_000);
  await openBusinesses(page, 'ownerOwes');
  for (const tab of ['corporate/capital', 'corporate/stock', 'corporate/dividends', 'corporate/debt', 'corporate/ratings', 'corporate/board', 'corporate/guidance', 'plan/capital']) {
    await go(page, tab);
    const main = page.getByRole('main'), records = main.locator('summary').filter({ hasNotText: 'directors, committees' });
    await expect(records.first()).toBeVisible({ timeout: 30_000 });
    for (let k = 0, all = await records.count(); k < all; k++) await records.nth(k).press('Enter');
    await expect(main.locator('details[open] table, details[open] [role="grid"], details[open] p').first()).toBeVisible();
    expect(await main.innerText(), tab).not.toMatch(/Source units|money in cents|[_{}]|undefined|NaN|\[object/);
    await look(page, tab.replace('/', '-'));
  }
});

test('a dealer too small for any issue leads from its page to its row, is paid as proposed there, and signs again', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'smallDealer');
  const main = page.getByRole('main'), cause = 'it can sign for none';
  await go(page, 'businesses/line/1');
  await expect(main).toContainText(cause);
  await look(page, 'small-dealer');
  await main.getByRole('link', { name: 'Pay in more capital' }).press('Enter');
  const row = page.getByRole('table', { name: money.title }).getByRole('row', { name: /^Municipal/ });
  await expect(row.getByRole('rowheader')).toBeFocused();
  await expect(row).toContainText('It can sign no issue its clients bring');
  await look(page, 'small-dealer-row');
  await row.getByRole('combobox').click();
  await page.getByRole('option', { name: money.acts.capitalize }).click();
  await expect(row.getByRole('textbox')).not.toHaveValue('');
  await page.getByRole('button', { name: new RegExp(`^${money.sign}`) }).press('Enter');
  await expect(page.getByText(money.signed)).toBeVisible();
  await playMonth(page);
  await go(page, 'businesses/line/1');
  await expect(main).toContainText('Room for more');
  await expect(main).not.toContainText(cause);
  await expect(main.getByRole('link', { name: 'Pay in more capital' })).toHaveCount(0);
});
