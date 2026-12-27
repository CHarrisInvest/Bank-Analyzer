import { expect, test, type Page } from '@playwright/test';
import { cardsUi, poolsUi, swapsUi } from '@denovo/config';
import { borrowerFiles, dealerFails, floating, officesGame } from '../test/loan-games';
import { ticketFor } from '../src/screens/businesses/family/swaps-words';
import type { SwapsView } from '@denovo/sim';
import { goToBusiness, openBusinesses } from './business-saves';
import { openOn } from './loan-saves';

/** The families' pages in the states in which the review of part E found them wrong (Stage 35, round 1). */
test.use({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name, exact: true }).first();
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function look(page: Page, name: string) {
  const folder = process.env.SHOTS;
  if (!folder) return;
  for (const theme of ['vault', 'ledger']) {
    await page.setViewportSize({ width: theme === 'vault' ? 1440 : 1280, height: 4400 });
    await page.evaluate((to) => { document.documentElement.dataset.theme = to; }, theme);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${folder}/${name}-${theme}.png` });
  }
}

test('an agent card program says that the bank’s own cards ended its intake, and so does the launch of own cards', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'issuing');
  await goToBusiness(page, game, 'agentCards');
  await expect(region(page, 'Its agreement')).toContainText(cardsUi.replaced);
  await plain(page);
  await look(page, 'agent');
});
test('the launch of own cards says that the agent program will win nobody new', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'providerDown');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/ownCards'; });
  await expect(page.getByRole('main')).toBeVisible();
  for (let step = 0; step < 4 && !(await page.getByText(cardsUi.launch.replaces).isVisible()); step++) await page.getByRole('button', { name: /^(Next|Continue to|Go on)/ }).first().click();
  await expect(page.getByText(cardsUi.launch.replaces)).toBeVisible();
  await look(page, 'own-launch');
});
test('prepaid cards beside a sponsor bank are stopped where they are drawn up', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'partnered');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/prepaid_payroll'; });
  await expect(page.getByRole('main')).toContainText('It would use the same kind of deposit account as another business of the bank: Sponsor bank. The bank can have one of the two.');
  await plain(page);
  await look(page, 'prepaid');
});
test('terms nobody touched are nothing to sign: securitization', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'securitization');
  await page.getByRole('radio', { name: poolsUi.orders.poolTerms.name }).click();
  await expect(page.getByText('No changes to apply.').first()).toBeVisible();
  await expect(page.getByRole('button', { name: poolsUi.orders.poolTerms.apply })).toBeDisabled();
  await look(page, 'pool-terms');
});
test('a swap business whose dealer failed says that nothing new can be signed, and offers it nowhere', async ({ page }) => {
  test.setTimeout(150_000);
  const { engine, play, game } = await officesGame('customerSwaps'), view = () => engine.familyView(game, 1) as SwapsView;
  play(game, 6);
  for (let k = 0; k < 18 && !floating(engine, game).some((loan) => loan.left >= 8); k++) play(game);
  engine.submitDecisions(game, { swaps: { id: 1, month: game.meta.monthIndex, tickets: [...view().loans].sort((a, b) => b.left - a.left).slice(0, 3).map((loan) => ticketFor(view(), loan, 1)) } });
  play(game);
  const after = dealerFails(engine, game);
  await openOn(page, borrowerFiles(), engine, after);
  await goToBusiness(page, after, 'customerSwaps');
  const limits = region(page, 'Its agreement and limits');
  await expect(limits).toContainText(swapsUi.dealerFailed);
  await expect(limits).toContainText('Failed. It takes no swap any more.');
  await expect(limits).toContainText('None, with its dealer gone.');
  await expect(limits.getByText(/is to come back from/)).toHaveCount(1);
  await expect(page.getByRole('radio', { name: swapsUi.orders.sign.name })).toHaveCount(0);
  // The first panels say the same, and the order to start it again says what it leads to.
  const answers = region(page, 'Can it do business');
  await expect(answers.getByRole('row', { name: /^Room for more/ })).toContainText('The swap dealer of its agreement has failed, and the agreement can name no other');
  await expect(answers).not.toContainText('What stopped it is cleared.');
  await expect(region(page, 'What waits')).toContainText('It is to be closed: nothing new can be signed under its agreement');
  const again = region(page, 'Orders for this business').getByRole('button', { name: 'Start it again' });
  await again.press('Enter');
  await expect(region(page, 'Orders for this business')).toContainText('started again or not, nothing new can be signed under it.');
  await again.press('Enter');
  await plain(page);
  await look(page, 'dealer');
  await page.evaluate(() => { location.hash = '#/play/businesses/partnerships?with=b1.swapDealer'; });
  await expect(page.getByRole('main')).toContainText('It cannot be renewed: a failed company signs nothing.');
  await expect(page.getByRole('main')).not.toContainText('An order in any month makes it longer');
  await expect(page.getByRole('region', { name: 'Renew it' })).toHaveCount(0);
  await plain(page);
  await look(page, 'partnerships');
});
test('a leasing company of the holding company speaks of itself, at work and closing', async ({ page }) => {
  test.setTimeout(150_000);
  const { engine, play, game } = await officesGame('leasingCompany');
  play(game, 6);
  engine.submitDecisions(game, { business: { id: 1, month: game.meta.monthIndex, action: 'runoff' } });
  play(game);
  await openOn(page, borrowerFiles(), engine, game);
  await goToBusiness(page, game, 'leasingCompany');
  await expect(region(page, 'How it works')).toContainText('This company buys equipment a customer has chosen');
  await expect(region(page, 'How it works')).not.toContainText('The bank buys');
  await expect(region(page, 'What it signed')).toBeVisible();
  await expect(region(page, 'What it signed')).not.toContainText('Expected to bring');
  await plain(page);
  await look(page, 'leasing-closing');
});

test('a municipal dealer of the holding company is told what its first capital carries before it is signed', async ({ page }) => {
  await openBusinesses(page, 'group');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/muniDealerCompany?way=build'; });
  await page.getByRole('button', { name: /^Next: terms/i }).click();
  const issues = page.getByRole('region', { name: 'The issues it could take on' });
  await expect(issues).toContainText('Clients bring issues of $1.50M to $45.0M, most often of about $3.00M.');
  await look(page, 'muni-terms');
  await page.getByRole('button', { name: /^Next: approvals/i }).click();
  await page.getByRole('button', { name: /^Next: projection/i }).click();
  await page.getByLabel('First capital').fill('2,000,000');
  await expect(issues).toContainText('smaller than any of them: it could not take on one.');
  await expect(page.getByRole('region', { name: 'What it must reach to pay' })).toContainText('What this bank could bring it today');
  await plain(page);
  await look(page, 'muni-projection');
  await expect(page.getByRole('region', { name: 'What it must reach to pay' })).toContainText('This counts issues of $10.0M each. The company’s capital carries no issue over $475K, so it can take on none of these and cannot cover its costs that way.');
});

test('the catalog says what the study of a dealer counts in, way by way', async ({ page }) => {
  await openBusinesses(page, 'group');
  await page.evaluate(() => { location.hash = '#/play/businesses/catalog?line=muniDealerCompany'; });
  await expect(page.getByRole('main')).toContainText('Build it: this counts issues of $10.0M each. The company’s capital carries no issue over $2.10M');
  await plain(page);
  await look(page, 'muni-catalog');
});

test('Business health says what a dealer’s break-even is counted in, and that its equity cannot take that', async ({ page }) => {
  await openBusinesses(page, 'dealerCompany');
  await page.evaluate(() => { location.hash = '#/play/businesses/health'; });
  await expect(page.getByRole('table', { name: 'How far each business is from covering its costs' })).toContainText(/This counts issues of \$[\d.]+M each\./);
  await plain(page);
  await look(page, 'muni-health');
});
