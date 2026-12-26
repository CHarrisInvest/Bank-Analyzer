import { expect, test, type Page } from '@playwright/test';
import { syndicationsUi } from '@denovo/config';
import { LATE } from '../../../packages/sim/src/kernels/loan-grid';
import type { GameState } from '@denovo/sim';
import { loanFiles, loanGame, thinned } from '../test/loan-games';
import { goToBusiness } from './business-saves';
import { openSave, prepare, walkPage } from './support';

/** Loans led with other banks, the rule for buying parts of loans, and the loan market, by the screens alone (Stage 35, E9; the checks STATUS items 13, 23 and 25 ask for). */
const words = syndicationsUi;
let made: ReturnType<typeof loanGame> | null = null;
/** Opens the game among seven banks, on their data: `change` alters a copy first. */
export async function openLoans(page: Page, change?: (game: GameState, engine: Awaited<ReturnType<typeof loanGame>>['engine']) => GameState): Promise<GameState> {
  const { engine, game: kept } = await (made ??= loanGame()), files = loanFiles(), copy = engine.load(engine.save(kept)), game = change?.(copy, engine) ?? copy;
  await prepare(page, { markets: true });
  // Over the data of `prepare`: the same three counties with three more banks.
  await page.route('**/game/de-novo/data/**', (route) => {
    const file = files.get(new URL(route.request().url()).pathname.split('/game/de-novo/data/')[1] ?? '');
    return file ? route.fulfill({ status: 200, contentType: file.contentType, body: Buffer.from(file.body) }) : route.fulfill({ status: 404, body: '' });
  });
  await openSave(page, Buffer.from(engine.save(game, '2026-12-26T00:00:00.000Z')));
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  return game;
}
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true }).first();
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}
async function choose(page: Page, name: string | RegExp, option: string | RegExp) {
  await page.getByRole('combobox', { name }).first().click();
  await page.getByRole('option', { name: option }).first().click();
}

test('sets the buying rule, signs what it proposes and more, and reads what became of each order', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openLoans(page);
  await goToBusiness(page, game, 'syndications');
  await expect(region(page, 'Loans it leads').getByRole('row')).toHaveCount(2);
  const buying = region(page, 'Buying parts of other banks’ loans');
  await expect(buying).toContainText('It buys nothing by itself.');
  await expect(buying).toContainText('Cash to pay for them');
  await expect(page.getByRole('link', { name: 'Renew it under Partnerships' })).toBeVisible();
  await plain(page);
  await walkPage(page, 'Syndications', true);
  // Its terms go no further than borrowers usually pay.
  const fee = order(page).getByRole('textbox', { name: words.topics.fee.label });
  await fee.fill('1.5');
  await expect(order(page).getByRole('alert')).toContainText('what borrowers usually pay.');
  await expect(page.getByRole('button', { name: words.orders.terms.apply })).toBeDisabled();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await order(page).getByRole('radio', { name: words.orders.rule.name }).click();
  await order(page).getByRole('textbox', { name: words.topics.amount.label }).fill('10');
  await page.getByRole('button', { name: words.orders.rule.apply }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set the buying rule\./);
  await buying.getByRole('link', { name: 'Sign orders under Participations' }).click();
  // Participations: what the rule proposes is one of the choices, and an order past it is taken and said to be.
  await choose(page, /how much to buy$/, /as the rule proposes$/);
  await page.getByRole('button', { name: 'Set participations' }).click();
  await expect(page.getByText('Within the rule')).toBeVisible();
  await page.getByRole('combobox', { name: /how much to buy$/ }).first().click();
  await page.getByRole('option').last().click();
  await choose(page, /how hard to look first$/, 'Look first: none');
  await page.getByRole('button', { name: 'Set participations' }).click();
  await expect(page.getByText(words.outside.Diligence).or(page.getByText(words.outside.Amount)).first()).toBeVisible();
  await plain(page);
  await play(page);
  const told = page.getByRole('region', { name: /^What became of your orders in / });
  await expect(told.getByRole('row')).toHaveCount(2);
  await expect(told).toContainText(/Bought in full\.|Filled in part\.|Other banks paid more|no more of it to sell|short of cash|walked away/);
  await plain(page);
});

test('sells on a loan the bank bought, and keeps the order when another screen changes the queue', async ({ page }) => {
  test.setTimeout(120_000);
  await openLoans(page);
  await page.evaluate(() => { location.hash = '#/play/lending/participations'; });
  const held = region(page, 'Loans bought from other banks');
  await expect(held).toContainText('Investors pay about');
  const loans = (await held.getByRole('combobox', { name: /: keep or sell$/ }).count());
  await choose(page, /: keep or sell$/, 'Sell it');
  await page.getByRole('button', { name: 'Set participations' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/play/lending/material-loans'; });
  await expect(page.getByRole('region', { name: 'Loans kept one by one', exact: true })).toBeVisible();
  await page.getByRole('main').getByText('Ironwood Hardware Inc.').first().click();
  await page.getByRole('checkbox', { name: /^Put on watch/ }).first().click();
  await page.getByRole('button', { name: 'Set loan actions' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/play/lending/participations'; });
  await expect(held.getByRole('combobox', { name: /: keep or sell$/ }).first()).toHaveText(/Sell it/);
  await play(page);
  const told = page.getByRole('region', { name: /^What became of your orders in / });
  await expect(told).toContainText('Sold in full.');
  await expect(held.getByRole('combobox', { name: /: keep or sell$/ })).toHaveCount(loans - 1);
  await plain(page);
});

test('says of a stopped desk that it is stopped, and not that an order is outside its rule', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openLoans(page, (s, engine) => { s.compliance.strength.fill(0); engine.advanceMonth(s); return s; });
  await goToBusiness(page, game, 'syndications');
  await expect(region(page, 'Buying parts of other banks’ loans')).toContainText('The rule proposes nothing now. It is stopped.');
  await expect(page.getByRole('main')).not.toContainText('outside your purchase rule');
  await expect(region(page, 'Its agreement and limits')).toContainText('It leads no new loans as things stand. It is stopped.');
  await plain(page);
});
test('says that a bank that is not well capitalized cannot lead, even by hand', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openLoans(page, (s, engine) => thinned(engine, s));
  await goToBusiness(page, game, 'syndications');
  await expect(order(page).getByRole('radio', { name: 'Manual' })).toBeChecked();
  await expect(order(page)).toContainText('The bank is not well capitalized. This holds whoever decides: by hand the desk cannot lead either.');
  await expect(region(page, 'Its agreement and limits')).toContainText('by hand the desk cannot lead either.');
  await plain(page);
});
test('says how a projection holds a loan led that is behind', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openLoans(page, (s, engine) => {
    // A borrower in certain trouble, until it is 60 days late.
    const piece = () => s.bank.loans.material.loans.find((loan) => loan.agent === 1);
    for (let k = 0; k < 12 && piece()?.stage !== LATE.days60; k++) { const loan = piece(); if (loan) loan.health = 30; engine.advanceMonth(s); }
    return s;
  });
  await goToBusiness(page, game, 'syndications');
  const led = region(page, 'Loans it leads');
  await expect(led).toContainText('60 days late');
  await expect(led).toContainText('It neither recovers nor is lost there. In a test over 24 months, that left net interest income 3.5% too low, and loan losses too low by 31% of the bank’s piece.');
  await plain(page);
});
