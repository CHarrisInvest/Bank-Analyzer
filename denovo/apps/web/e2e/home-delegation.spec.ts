import { businessOrdersUi, homeUi } from '@denovo/config';
import { expect, test, type Page } from '@playwright/test';
import { marketAssets } from '../test/business-games';
import { ownerGame } from '../test/owner-game';
import { openBusinesses } from './business-saves';
import { openSave, playMonth, prepare, rail, walkPage } from './support';

/** Home and Delegation by the screen alone (Stage 35, G2): what waits for the player, the businesses' results and dates, news told apart by what it asks, and each business's own mode under Staffing. */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|#\d|undefined|NaN|\bcents\b/);
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name, ...(typeof name === 'string' ? { exact: true } : {}) }).first();
const { delegation, waits, businesses, alerts, board } = homeUi;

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

test('names money left in a company that is over until it is sent home, and says what the board agreed to', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'windingDown');
  await rail(page, 'Home').click();
  const list = region(page, waits.title), left = list.getByRole('listitem').filter({ hasText: waits.left });
  for (let month = 0; month < 12 && (await left.count()) === 0; month++) await playMonth(page);
  await expect(left).toHaveCount(1);
  await expect(left).not.toContainText('$');
  await plain(page);
  await left.getByRole('link', { name: 'Go to Settlement company' }).press('Enter');
  // The one sum there is stands on the page it leads to, with the order.
  await page.getByRole('button', { name: /^Order it sent home in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await rail(page, 'Home').click();
  await expect(page.getByRole('main')).not.toContainText(waits.left);
  // Of the order the board says what it was, and of which company.
  const agreed = /the board agreed to sending \$[\d,.]+ home from Settlement company\./;
  await expect(region(page, /^Done for you in /)).toContainText(agreed);
  await playMonth(page);
  await expect(region(page, /^Done for you in /)).toContainText(agreed);
  await expect(page.getByRole('main')).not.toContainText('a new line of business');
  await plain(page);
  // The board's own record says it by the same words, with the sum.
  await page.evaluate(() => { location.hash = '#/play/corporate/board'; });
  const row = region(page, 'Consent and shareholder votes').getByRole('row').filter({ hasText: /Sending \$[\d,.]+ home from Settlement company/ });
  await expect(row).toContainText(board.outcomes.agreed);
  await row.click();
  await expect(region(page, 'Consent and shareholder votes')).toContainText(/The board agreed to sending \$[\d,.]+ home from Settlement company\./);
  await expect(region(page, 'Consent and shareholder votes')).not.toContainText(/Withdrawn|Within mandate/);
});

test('says on Home, on its page and in the order alike what does it where an owner has not the money for a company’s bills', async ({ page }) => {
  test.setTimeout(150_000);
  const { engine, game, id } = ownerGame(await marketAssets(true)), of = (where: string) => waits.owner.replace('{by}', where), { payIn } = businessOrdersUi;
  await prepare(page, { markets: true, clients: true });
  await openSave(page, Buffer.from(engine.save(game, '2026-12-16T00:00:00.000Z')));
  await rail(page, 'Home').click();
  const item = region(page, waits.title).getByRole('listitem').filter({ hasText: of(waits.by.page) });
  await expect(item).toHaveCount(1);
  await item.getByRole('link').press('Enter');
  await expect(page).toHaveURL(new RegExp(`businesses/line/${String(id)}$`));
  await expect(region(page, 'What waits')).toContainText(of(waits.by.here));
  await page.getByRole('button', { name: payIn.name, exact: true }).press('Enter');
  for (const says of [payIn.ways.parent, payIn.ways.closing]) await expect(page.getByRole('main')).toContainText(says);
  await expect(page.getByRole('main')).not.toContainText('Its owner can pay in what it lacks');
  await plain(page);
});
