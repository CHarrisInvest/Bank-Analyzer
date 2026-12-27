import { homeUi } from '@denovo/config';
import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { playMonth, rail, walkPage } from './support';

/** Home and Delegation by the screen alone (Stage 35, G2): what waits for the player, the businesses' results and dates, news told apart by what it asks, and each business's own mode under Staffing. */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|#\d|undefined|NaN|\bcents\b/);
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name, ...(typeof name === 'string' ? { exact: true } : {}) }).first();
const { delegation, waits, businesses, alerts } = homeUi;

test('shows on Home what waits for the player, leads to it, and lets it go once it is done', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'suspended');
  await rail(page, 'Home').click();
  const list = region(page, waits.title), item = list.getByRole('listitem').filter({ hasText: 'It is to be restarted, or wound down' });
  await expect(item).toHaveCount(1);
  await expect(region(page, /^Alerts in /).getByRole('listitem').first()).toContainText(alerts.serious);
  await expect(region(page, businesses.title).getByRole('row', { name: /^Settlement company Stopped/ })).toBeVisible();
  await plain(page);
  await walkPage(page, 'Home', false);
  await item.getByRole('link', { name: 'Go to Settlement company' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Settlement company' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await rail(page, 'Home').click();
  await expect(region(page, waits.title)).not.toContainText('It is to be restarted, or wound down');
  await playMonth(page);
  await expect(region(page, businesses.title).getByRole('row', { name: /^Settlement company Winding down/ })).toBeVisible();
  // The closing is news and asks nothing.
  await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: 'Settlement company' }).first()).toContainText(alerts.news);
  await plain(page);
});

test('gives each business a mode of its own under staffing, all at once or one by one, until it is applied', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'group');
  await rail(page, 'Delegation').click();
  const panel = region(page, delegation.title), mode = (name: string, to: string) => panel.getByRole('radiogroup', { name: `Who decides on ${name}` }).getByRole('radio', { name: to });
  await expect(mode('Settlement company', 'Delegated')).toBeChecked();
  await panel.getByRole('button', { name: 'Set every business to Policy' }).press('Enter');
  await expect(mode('Settlement company', 'Policy')).toBeChecked();
  await mode('Settlement company', 'Manual').click();
  await expect(panel).toContainText('Delegated is in force until you apply this.');
  await page.getByRole('button', { name: 'Set control modes' }).click();
  await expect(panel).not.toContainText('is in force until you apply this.');
  // A business of this kind takes one order a month: what is signed stands, with why it cannot be changed again yet.
  await expect(panel.getByRole('row', { name: /^Settlement company Manual An order of its own is signed this month/ })).toBeVisible();
  await expect(panel.getByRole('row', { name: /^Swap company of the bank Policy An order of its own is signed this month/ })).toBeVisible();
  await plain(page);
  await playMonth(page);
  await rail(page, 'Delegation').click();
  await expect(mode('Settlement company', 'Manual')).toBeChecked();
  await expect(mode('Swap company of the bank', 'Policy')).toBeChecked();
  // Staffing in other hands takes every business with it, and the page says so before.
  await region(page, 'Who decides each area').getByRole('radiogroup', { name: 'Who decides staffing' }).getByRole('radio', { name: 'Policy' }).click();
  await expect(panel).toContainText(delegation.following);
  await page.getByRole('button', { name: 'Set control modes' }).click();
  await expect(mode('Settlement company', 'Policy')).toBeChecked();
  await walkPage(page, 'Delegation', false);
});

test('says which area decides on a business that has no mode of its own', async ({ page }) => {
  await openBusinesses(page, 'lenders');
  await rail(page, 'Delegation').click();
  const row = region(page, delegation.title).getByRole('row', { name: /^Mortgage servicing/ });
  await expect(row).toContainText(/decides on it: Manual\./);
  await expect(row.getByRole('link', { name: /^Go to mortgage/i })).toHaveAttribute('href', '#/play/lending/sales');
  await plain(page);
});
