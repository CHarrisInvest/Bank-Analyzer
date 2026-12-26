import { expect, test, type Page } from '@playwright/test';
import { swapsUi } from '@denovo/config';
import { borrowerFiles, dealerFails, floating, officesGame } from '../test/loan-games';
import { ticketFor } from '../src/screens/businesses/family/swaps-words';
import type { GameState, SwapsView } from '@denovo/sim';
import { goToBusiness } from './business-saves';
import { openOn } from './loan-saves';

/** Swaps and leases in counties that have the borrowers for them (Stage 35, E6 and E9): `test/loan-games.ts`. */
test.use({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/);
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name, exact: true }).first();
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}
/** A picture for whoever looks, where a folder is named: the page whole, in both themes. */
async function look(page: Page, name: string) {
  const folder = process.env.SHOTS;
  if (!folder) return;
  for (const theme of ['vault', 'ledger']) {
    await page.setViewportSize({ width: theme === 'vault' ? 1440 : 1280, height: 5200 });
    await page.evaluate((to) => { document.documentElement.dataset.theme = to; }, theme);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${folder}/${name}-${theme}.png` });
  }
}

test('signs swaps for customers, reads what the month will make of them, and sees both sides once it is played', async ({ page }) => {
  test.setTimeout(150_000);
  const { engine, play: on, game } = await officesGame('customerSwaps');
  // Until its people are there.
  on(game, 6);
  await openOn(page, borrowerFiles(), engine, game);
  await goToBusiness(page, game, 'customerSwaps');
  const mine = region(page, /^Its order for /);
  await mine.getByRole('button', { name: 'Choose all of them' }).click();
  await expect(mine).toContainText(/as things stand: \$[\d.]+[KM] would be signed, for \$[\d.]+K of fees\./);
  await expect(mine).toContainText('It would be signed');
  const foretold = /as things stand: (\S+) would be signed, for (\S+) of fees\./.exec(await mine.innerText());
  await plain(page);
  await look(page, 'sign');
  await page.getByRole('button', { name: swapsUi.orders.sign.apply }).press('Enter');
  await expect(region(page, /^Signed for /)).toContainText('Sign the swaps chosen.');
  await play(page);
  const stands = region(page, 'Its swaps'), figures = region(page, 'Its figures');
  await expect(stands.getByRole('row').nth(1)).toContainText('Swap dealer 1');
  await expect(stands.getByRole('row').nth(1)).toContainText(/owe/);
  // What was foretold is what was signed.
  await expect(figures.getByRole('row', { name: /^New swaps/ })).toContainText(foretold?.[1] ?? 'none');
  await expect(figures.getByRole('row', { name: /^Fees/ })).toContainText(foretold?.[2] ?? 'none');
  await plain(page);
  await look(page, 'signed');
});

test('shows a swap whose dealer failed as open on one side, and finds it another', async ({ page }) => {
  test.setTimeout(150_000);
  const made = await officesGame('customerSwaps'), { engine } = made; made.play(made.game, 6);
  const view = () => engine.familyView(made.game, 1) as SwapsView;
  // The longest that the desk has room for, one at a time: the dealer is to fail while it still runs.
  for (let k = 0; k < 18 && !floating(engine, made.game).some((loan) => loan.left >= 8); k++) made.play(made.game);
  const loans = [...view().loans].sort((a, b) => b.left - a.left).slice(0, 2);
  engine.submitDecisions(made.game, { swaps: { id: 1, month: made.game.meta.monthIndex, tickets: loans.map((loan) => ticketFor(view(), loan, 1)) } });
  made.play(made.game);
  const game: GameState = dealerFails(engine, made.game);
  await openOn(page, borrowerFiles(), engine, game);
  await goToBusiness(page, game, 'customerSwaps');
  await expect(region(page, 'Its swaps')).toContainText('Failed. Open on one side');
  await plain(page);
  const mine = region(page, /^Its order for /);
  await mine.getByRole('radio', { name: swapsUi.orders.replace.name }).click();
  await expect(mine).toContainText('It would be signed as the month is played.');
  await look(page, 'failed');
  await page.getByRole('button', { name: swapsUi.orders.replace.apply }).press('Enter');
  await expect(region(page, /^Signed for /)).toContainText('Replace an outside dealer.');
  await play(page);
  await expect(region(page, 'Its swaps')).toContainText('Swap dealer 2');
  await plain(page);
});

for (const [line, heading, figure, others] of [
  ['swapOffice', 'Its agreement and limits', /^Its people −\$15\.0K/, ['Its swaps', 'Its figures', 'How it works']],
  ['leasing', 'Its figures', /^New leases \$\d/, ['How it works']],
  ['leasingCompany', 'Its figures', /^New leases \$\d/, ['How it works']],
  ['securitizationOffice', 'Its figures', /^Its people −\$17\.0K/, ['How it works']],
] as const)
  test(`opens the page of a company of its own at work: ${line}`, async ({ page }) => {
    test.setTimeout(120_000);
    const { engine, play: on, game } = await officesGame(line);
    on(game, 6);
    await openOn(page, borrowerFiles(), engine, game);
    await goToBusiness(page, game, line);
    for (const name of [heading, ...others]) await expect(region(page, name)).toBeVisible();
    await expect(region(page, 'Its figures').getByRole('row', { name: figure })).toBeVisible();
    await plain(page);
    await look(page, line);
  });
