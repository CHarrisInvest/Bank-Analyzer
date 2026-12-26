import { expect, test, type Page } from '@playwright/test';
import { communityUi, processingUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** Community development and processing for other banks, by the screens alone (Stage 35, E12): offers taken and the limit, terms, several things in one order, what a closing of the same month drops, the withdrawal, the change list, and what a launch says of its people. */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true }).first();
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

test('takes on an offer inside the limit, and sets a rule', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'development'), { orders, topics } = communityUi;
  await goToBusiness(page, game, 'communityDesk');
  await expect(panel(page, 'What it holds and has promised')).toContainText('Share of a homes tax credit fund');
  await expect(panel(page, communityUi.ahead.title)).toContainText('2030');
  await expect(order(page).getByRole('row', { name: /^At most/ })).toContainText('$3.78M');
  await walkPage(page, 'Community development desk', true);
  await expect(order(page).getByRole('row', { name: /^Development / }).first()).toContainText(communityUi.verdicts.unsetHead);
  await plain(page);
  // All that is offered is more than the limit leaves: said before it is signed.
  const offers = order(page).getByRole('checkbox', { name: /^Development / });
  for (const offer of await offers.all()) await offer.press('Space');
  await expect(order(page)).toContainText(communityUi.limit.over);
  await expect(order(page)).toContainText(communityUi.refused);
  await expect(button(page, orders.take.sign)).toBeDisabled();
  for (const offer of (await offers.all()).slice(1)) await offer.press('Space');
  await expect(order(page)).toContainText(communityUi.verdicts.signed);
  await expect(order(page)).not.toContainText(communityUi.limit.over);
  await button(page, orders.take.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`^Signed for .+: ${orders.take.name}\\.`));
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await order(page).getByRole('checkbox', { name: /^Development / }).first().press('Space');
  await button(page, orders.take.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await changed(page, /community development fund|Community development desk/i);
  await order(page).getByRole('radio', { name: orders.terms.name }).click();
  await order(page).getByRole('textbox', { name: topics.total.label }).fill('5000000');
  await order(page).getByRole('textbox', { name: topics.each.label }).fill('-1');
  await expect(order(page).getByRole('alert')).toHaveText('Enter whole dollars, $1.00B at most.');
  await order(page).getByRole('textbox', { name: topics.each.label }).fill('250000');
  await walkPage(page, 'Its terms', true);
  await plain(page);
  await button(page, orders.terms.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await plain(page);
});

test('tells what a closing drops of what was signed in the same month', async ({ page }) => {
  const game = await openBusinesses(page, 'development');
  await goToBusiness(page, game, 'communityDesk');
  await order(page).getByRole('checkbox', { name: /^Development / }).first().press('Space');
  await expect(order(page)).toContainText(communityUi.verdicts.signed);
  await button(page, communityUi.orders.take.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(panel(page, 'What stands in its way')).toContainText('The closing signed for this month drops what you signed for, one offer: it comes to nothing.');
  await play(page);
  await expect(panel(page, 'What stands in its way')).toHaveCount(0);
  await plain(page);
});

test('adds room, sets its people and stops a client in one order, and signs a contract when a bank asks', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openBusinesses(page, 'processing'), { orders, topics } = processingUi, tab = (name: string) => order(page).getByRole('radio', { name });
  await goToBusiness(page, game, 'processing');
  await expect(panel(page, processingUi.clients.title).getByRole('row', { name: /^Client bank 1/ })).toContainText('$3.44');
  await expect(panel(page, processingUi.charge.title).getByRole('row', { name: /^Billed for a person’s month/ })).toContainText('$9,885');
  await walkPage(page, 'Processing for other banks', true);
  await plain(page);
  await expect(panel(page, 'What stands in its way')).toContainText('With 2 people at most it never brings over 3 clients it has signed for: they are not served and pay nothing.');
  await tab(orders.terms.name).click();
  await expect(order(page)).toContainText('With 7 people all it has signed for would be served from ');
  await tab(orders.room.name).click();
  await order(page).getByRole('checkbox', { name: /^Order it in / }).press('Space');
  await tab(orders.terms.name).click();
  await order(page).getByRole('textbox', { name: topics.people.label }).fill('7');
  await tab(orders.stop.name).click();
  await order(page).getByRole('checkbox', { name: 'Client bank 3, not served yet' }).press('Space');
  await expect(order(page)).toContainText('This order holds: One more step of the platform, one client stopped, new terms.');
  await expect(order(page)).toContainText(/the step would be ordered\./);
  await expect(order(page)).toContainText(/it would aim for 7 people\./);
  await plain(page);
  await button(page, orders.stop.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await changed(page, /Processing for other banks/);
  await expect(panel(page, processingUi.clients.title)).not.toContainText('Client bank 3 ');
  await expect(panel(page, 'Its platform and its people')).toContainText(/One more step is ready in /);
  for (let month = 0; month < 12 && (await tab(orders.sign.name).count()) === 0; month++) await play(page);
  await tab(orders.sign.name).click();
  await order(page).getByRole('checkbox', { name: /^Client bank / }).first().press('Space');
  await expect(order(page)).toContainText('This order holds: One contract.');
  await plain(page);
  await button(page, orders.sign.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(panel(page, 'What stands in its way')).toContainText('drops what you signed, one contract: it comes to nothing.');
});

for (const [line, text] of [['communityDesk', 'inside the limit of 15% of the bank’s capital'], ['processing', 'One person serves 20,000 accounts.']] as const)
  test(`tells at the launch what the people cost and can do: ${line}`, async ({ page }) => {
    await openBusinesses(page, 'desks');
    await page.evaluate((to) => { location.hash = `#/play/businesses/start/${to}?way=build`; }, line);
    await button(page, 'Next: terms').click();
    await expect(page.getByRole('region', { name: 'What the business takes on' })).toContainText(text);
    await plain(page);
  });
