import { expect, test, type Page } from '@playwright/test';
import { capitalMarketsUi } from '@denovo/config';
import { askedIn } from '../src/game-months';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The municipal dealer and the investment bank, by the screens alone (Stage 35, E10): a launch's terms, the month's order of each kind, its refusals, its withdrawal, and the closing. */
const words = capitalMarketsUi;
const guide = (page: Page) => page.getByRole('complementary', { name: 'Guidance' });
const form = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const kind = (page: Page, id: keyof typeof words.orders) => form(page).getByRole('radio', { name: words.orders[id].name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await button(page, 'Continue').click();
  await expect(month).not.toHaveText(was);
}
const projected = (page: Page) => expect(guide(page).getByText(/^Change in book net income/)).toBeVisible();

test('tells what a team costs and can do before a launch is signed, and follows the terms', async ({ page }) => {
  await openBusinesses(page, 'referring');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/muniDealer?way=build'; });
  await button(page, 'Next: terms').click();
  const takes = page.getByRole('region', { name: 'What the business takes on' });
  await expect(takes).toContainText('A team of 3 people for one banker, paid $');
  await expect(page.getByRole('textbox', { name: 'How long the agreement runs' })).toBeVisible();
  await expect(page.getByText(/An order renews it|renew/i).first()).toBeVisible();
  await page.getByRole('textbox', { name: /^People/ }).first().fill('2');
  await expect(takes).toContainText('A team of 6 people for 2 bankers');
  await plain(page);
  await button(page, 'Next: approvals and dates').click();
  await expect(page.getByText(/Registration as a municipal securities dealer/)).toBeVisible();
});

test('takes on work, by the keyboard: what the month would make of it, over its limits, signed, withdrawn, signed again and played; then closes', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'mandates');
  await goToBusiness(page, game, 'muniDealer');
  await expect(form(page)).toBeVisible();
  await expect(page.getByText('3 people worked there in the month last closed.')).toBeVisible();
  await walkPage(page, 'Take on work', true);
  await plain(page);
  const offers = form(page).locator('tr[data-client]'), many = await offers.count(), tick = (i: number) => offers.nth(i).getByRole('checkbox');
  expect(many).toBeGreaterThan(3);
  // More than the team has room for: one is left, with the reason, before anything is signed.
  for (let i = 0; i < 4; i++) await tick(i).press('Space');
  await expect(form(page).getByText(/^4 pieces of work chosen/)).toBeVisible();
  await expect(form(page).getByRole('row', { name: /^Pieces of work the team has room for/ })).toContainText('4, too much');
  await expect(offers.filter({ hasText: 'Left. ' }).filter({ has: page.getByRole('checkbox', { checked: true }) }).first()).toBeVisible();
  for (const i of [0, 2, 3]) await tick(i).press('Space');
  await expect(offers.nth(1)).toContainText(words.verdicts.order);
  await projected(page);
  const client = (await offers.nth(1).getAttribute('data-client')) ?? '';
  await button(page, words.orders.take.apply).press('Enter');
  // It is said where the focus then is; the form gives way to the reason, and nothing scrolled away.
  await expect(page.locator(':focus')).toHaveText(/^Signed for [A-Z][a-z]+ 20\d\d: Take on work\./);
  await expect(button(page, words.orders.take.apply)).toHaveCount(0);
  const signed = page.getByRole('region', { name: /^Signed for / });
  await expect(signed).toContainText('Take on the business chosen.');
  await expect(page.locator(`tr[data-client="${client}"]`)).toContainText(words.verdicts.order);
  await signed.getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await expect(kind(page, 'take')).toBeChecked();
  await expect(tick(1)).not.toBeChecked();
  await tick(1).press('Space');
  await button(page, words.orders.take.apply).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Take on work\./);
  await play(page);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText(`municipal issuer ${askedIn(Number(client))}`);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('banner').getByRole('button', { name: /^Changes/ })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Its figures' }).first()).toContainText('1 of ');

  // It is closed from the same page, with what follows told first; from then on it takes no order.
  await button(page, 'Close it').press('Enter');
  await expect(page.getByText('The bonds it still holds are sold off.')).toBeVisible();
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(form(page)).toContainText('It is to be closed, handed over or started again this month');
  await play(page);
  await expect(page.getByText(/It is winding down: it sells all it holds|It has wound down/).first()).toBeVisible();
  await expect(page.getByRole('radio', { name: words.orders.take.name })).toHaveCount(0);
  await plain(page);
});

test('sets its terms and holds its rule for a month, with a figure outside its bounds told beside it', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'mandates');
  await goToBusiness(page, game, 'muniDealer');
  await kind(page, 'terms').check({ force: true });
  await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText(words.topics.mode.label);
  await expect(form(page).getByText(words.notes.idle)).toBeVisible();
  await walkPage(page, 'Its terms', true);
  const field = (topic: keyof typeof words.topics) => form(page).getByRole('textbox', { name: words.topics[topic].label });
  await field('spread').fill('6');
  await expect(form(page).getByRole('alert')).toHaveText('Enter a figure from 0% to 5%.');
  await expect(button(page, words.orders.terms.apply)).toBeDisabled();
  await field('spread').fill('0.4');
  await field('commitment').fill('5,000,000');
  await field('inventory').fill('4,000,000');
  await expect(form(page).getByText(words.notes.smaller)).toBeVisible();
  await field('inventory').fill('10,000,000');
  await projected(page);
  await button(page, words.orders.terms.apply).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its terms\./);
  // Its head would now sign inside them.
  await expect(page.getByText(words.verdicts.delegated).first()).toBeVisible();
  await play(page);
  await kind(page, 'terms').check({ force: true });
  await expect(field('commitment')).toHaveValue('5,000,000');
  await kind(page, 'none').check({ force: true });
  await form(page).getByRole('checkbox').press('Space');
  await projected(page);
  await button(page, words.orders.none.apply).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Sign nothing\./);
  await plain(page);
});

test('sells what it holds, in full, in place of a part', async ({ page }) => {
  const game = await openBusinesses(page, 'mandates');
  await goToBusiness(page, game, 'muniDealer');
  await kind(page, 'clear').check({ force: true });
  await walkPage(page, 'What it holds', true);
  const first = form(page).getByRole('row').filter({ has: page.getByRole('checkbox') }).first();
  await expect(first).toContainText('of it sold, the rest kept');
  await first.getByRole('checkbox').press('Space');
  await expect(first).toContainText(/Sold for \$/);
  await button(page, words.orders.clear.apply).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Sell what is left of an issue.');
});

test('shows an investment bank’s sales in hand, its net capital and what each kind of work needs', async ({ page }) => {
  const game = await openBusinesses(page, 'bankers');
  await goToBusiness(page, game, 'investmentBank');
  await expect(page.getByRole('region', { name: 'Sales of companies in hand' }).first()).toContainText('%');
  await expect(page.getByText('Net capital to spare')).toBeVisible();
  await kind(page, 'terms').check({ force: true });
  await walkPage(page, 'Its terms', true);
  await expect(form(page).getByRole('checkbox', { name: 'Its rule may sign for revenue bonds' })).toHaveCount(0);
  await form(page).getByRole('checkbox', { name: 'Its rule may place debt and advise on sales' }).press('Space');
  await expect(form(page).getByText(words.notes.idle)).toHaveCount(0);
  await projected(page);
  await plain(page);
  await page.getByRole('link', { name: 'Renew it under Partnerships' }).click();
  await expect(page.getByRole('region', { name: 'Renew it' })).toBeVisible();
});

test('opens the page of a dealer the holding company owns, on the company’s own equity', async ({ page }) => {
  const game = await openBusinesses(page, 'dealerCompany');
  await goToBusiness(page, game, 'muniDealerCompany');
  await expect(page.getByText(/of the company’s own equity\.$/).first()).toBeVisible();
  await kind(page, 'terms').check({ force: true });
  await walkPage(page, 'Its terms', true);
  await plain(page);
});
