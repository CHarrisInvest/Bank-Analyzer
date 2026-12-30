import { expect, test, type Page } from '@playwright/test';
import { agencyUi, bankConfig, clientsUi, wealthUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { feeNow, walkPage } from './support';

/** The broker-dealer and the insurance agencies, by the screens alone (Stage 35, E8): net capital, accounts brought over from the outside broker, a license that ran out and its new one, a launch with what it sells and a second insurer, and why an order is not open. */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for its clients' });
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await button(page, 'Continue').click();
  await expect(month).not.toHaveText(was);
}
async function changed(page: Page, text: string | RegExp) {
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText(text);
  await page.keyboard.press('Escape');
}

test('shows a broker-dealer’s net capital and orders accounts over from the outside broker, by the keyboard', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'brokers'), { delivery } = wealthUi;
  await goToBusiness(page, game, 'brokerDealer');
  const capital = page.getByRole('region', { name: 'Its net capital, and clients’ money' }).first();
  await expect(capital.getByRole('row', { name: /^Has to be kept/ })).toContainText('$250K');
  await expect(capital).toContainText(/are at the clearing firm, Clearing firm 1, apart from the company’s own\./);
  await expect(orders(page)).toContainText('Trades, loans to clients or cash of theirs are not settled yet.');
  await orders(page).getByRole('button', { name: delivery.name }).press('Enter');
  await walkPage(page, 'Broker-dealer', true);
  await plain(page);
  const sign = orders(page).getByRole('button', { name: new RegExp(`^${delivery.sign} in `) });
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`: ${delivery.name}\\.`));
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await expect(signed(page)).toHaveCount(0);
  await orders(page).getByRole('button', { name: delivery.name }).press('Enter');
  await sign.press('Enter');
  await play(page);
  await expect(page.getByRole('region', { name: 'What moved clients’ assets' }).first()).toContainText('Assets at the end');
  await plain(page);
});

test('files for a new license of a stopped agency, waits for the answer and starts it again', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openBusinesses(page, 'licensed'), { license } = agencyUi.orders;
  await goToBusiness(page, game, 'agency');
  await expect(page.getByRole('region', { name: 'What it sells' }).first().getByRole('row', { name: /^Home and car insurance/ })).toContainText('13.5%');
  await expect(orders(page)).toContainText('Its customers are handed over only while it winds down. Close it first.');
  // The reasons at the head of the page lead to the order, as often as they are followed.
  for (let time = 0; time < 2; time++) {
    await page.getByRole('region', { name: 'Can it do business' }).getByRole('link', { name: `Go to “${license.name}”` }).click();
    await expect(orders(page).getByRole('button', { name: license.name })).toBeFocused();
  }
  await expect(page.getByRole('region', { name: 'Orders for this business' }).getByRole('link', { name: `Go to “${license.name}”` })).toBeVisible();
  await orders(page).getByRole('button', { name: license.name }).press('Enter');
  await expect(orders(page)).toContainText(`and costs ${await feeNow(page, bankConfig.agency.filing)}`);
  await walkPage(page, 'Full insurance agency', true);
  await plain(page);
  await orders(page).getByRole('button', { name: new RegExp(`^${license.sign} in `) }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`: ${license.name}\\.`));
  await plain(page);
  await play(page);
  await changed(page, /license/i);
  await expect(orders(page)).toContainText(/A new license is filed for, and is decided in [A-Z][a-z]+ 20\d\d\./);
  for (let month = 0; month < 3; month++) await play(page);
  await expect(page.getByText(/A new one was granted in [A-Z][a-z]+ 20\d\d\. Start the business again to use it\./)).toBeVisible();
  await button(page, 'Start it again').press('Enter');
  await button(page, /^Order the restart in |^Start it again in /).press('Enter');
  await play(page);
  await expect(orders(page)).toContainText(/The license runs until [A-Z][a-z]+ 20\d\d\. A new one can be filed for once it has run out\./);
  await plain(page);
});

test('closes an agency without a license, and tells why its policies cannot go to another yet', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'licensed');
  await goToBusiness(page, game, 'agency');
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await play(page);
  await orders(page).getByRole('button', { name: clientsUi.handing.name }).press('Enter');
  await expect(orders(page)).toContainText(/The successor is paid \$[\d,]+: \$15 for each of \d+ policies/);
  await expect(orders(page)).toContainText(/As things stand nothing would come of it in [A-Z][a-z]+ 20\d\d: its license has run out/);
  await orders(page).getByRole('button', { name: new RegExp(`^${clientsUi.handing.sign} in `) }).press('Enter');
  await expect(signed(page)).toContainText('Insurance agency 1');
  await play(page);
  await changed(page, 'Its customers were not handed over: the terms were not met.');
  await plain(page);
});

test('draws up an agency that sells every kind of cover for two insurers', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/protection?way=build'; });
  await expect(page.getByRole('main')).toContainText(/Credit/);
  await plain(page);
  await page.evaluate(() => { location.hash = '#/play/businesses/start/agency?way=build'; });
  await button(page, 'Next: terms').click();
  await expect(page.getByRole('region', { name: 'What the business takes on' })).toContainText('It opens with');
  await walkPage(page, 'Terms', true);
  await page.getByRole('checkbox', { name: /second insurer/i }).press('Space');
  await expect(page.getByRole('textbox', { name: /second insurer/i })).toBeVisible();
  await plain(page);
});
