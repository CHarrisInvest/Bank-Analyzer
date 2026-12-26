import { expect, test, type Page } from '@playwright/test';
import { bankConfig, businessesUi, businessHealthUi, performanceUi } from '@denovo/config';
import { createEngine, type HealthView, type PerformanceSpan } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { businessGame, openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { rail } from './support';

/** How each line does: both orders, what moved a result, how far a business is from covering its costs, and the way overhead is shared, signed and taken back (Stage 35, D2). */
const engine = marketAssets().then((assets) => createEngine(bankConfig, { checkInvariants: false, assets }));
async function kept(name: Parameters<typeof businessGame>[0], span: PerformanceSpan = 'month'): Promise<HealthView> {
  const view = (await engine).businessHealth((await businessGame(name)).game, span);
  if (view.why !== null) throw new Error(view.why);
  return view;
}
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? performanceUi.lines[line] ?? '';
const money = (cents: number) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moved = (cents: number) => (cents > 0 ? `+${money(cents)}` : money(cents));
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}—]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const lines = (page: Page) => page.getByRole('table', { name: 'The lines and their results' });
const sharing = (page: Page) => page.getByRole('region', { name: 'How overhead is shared', exact: true });
async function toHealth(page: Page) {
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Business health', exact: true }).press('Enter');
  await expect(page).toHaveTitle(/^Business health, Businesses/);
}
/** The lines of the table in the order they stand, each by its button. */
const order = (page: Page) => lines(page).locator('tbody').getByRole('button').allTextContents();
/** The lines as the engine has them, by one of the two orders. */
const ranked = (view: HealthView, value: (row: HealthView['rows'][number]) => number) => view.rows.filter((row) => row.kind === 'business' || row.kind === 'book').sort((a, b) => value(b) - value(a)).map((row) => nameOf(row.key));

test('sorts the lines by what they bring in and by their trend, by keyboard, and tells one to the cent and back', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await toHealth(page);
  const view = await kept('desks'), byContribution = ranked(view, (row) => row.figures.pretax), byTrend = ranked(view, (row) => row.change?.pretax ?? 0);
  expect(byContribution).not.toEqual(byTrend);
  await expect(lines(page)).toBeVisible();
  expect((await order(page)).slice(0, byContribution.length)).toEqual(byContribution);
  await expect(lines(page).getByRole('columnheader', { name: 'Before tax', exact: true })).toHaveAttribute('aria-sort', 'descending');
  await page.getByRole('radio', { name: 'Contribution', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Trend', exact: true })).toBeChecked();
  await expect(lines(page).getByRole('columnheader', { name: 'Change before tax', exact: true })).toHaveAttribute('aria-sort', 'descending');
  expect((await order(page)).slice(0, byTrend.length)).toEqual(byTrend);
  await plain(page);

  // One line in full: its parts are the engine's, and come to its change.
  const row = view.rows.find((one) => one.key === 'consumerDeposits'), change = row?.change;
  if (!row || !change) throw new Error('no deposits');
  const button = lines(page).getByRole('button', { name: nameOf('consumerDeposits'), exact: true });
  await button.press('Enter');
  const detail = page.getByRole('region', { name: nameOf('consumerDeposits'), exact: true });
  await expect(detail).toBeInViewport();
  for (const part of change.parts) await expect(detail.getByRole('row', { name: new RegExp(`^${businessHealthUi.parts[part.what].name} (Volume|Price|Neither)`) })).toContainText(moved(part.cents));
  await expect(detail.getByRole('row', { name: /^Change before tax/ })).toContainText(moved(change.pretax));
  await detail.getByRole('button', { name: 'Back to the list', exact: true }).press('Enter');
  await expect(button).toBeFocused();
  await plain(page);
});

test('tells one that cannot cover its costs, one that would and by how much, and gives the same result as the other two pages', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await toHealth(page);
  const view = await kept('desks'), { game } = await businessGame('desks'), studies = (await engine).breakEvens(game);
  const far = studies.find((one) => one.line === 'settlement'), never = studies.find((one) => one.line === 'ria');
  expect([never?.why, far?.why, (far?.distance?.count ?? 0) > 0]).toEqual(['never', null, true]);
  await expect(lines(page).getByRole('row', { name: new RegExp(`^${nameOf('ria')}`) })).toContainText(businessHealthUi.why.never.short);
  await expect(lines(page).getByRole('row', { name: new RegExp(`^${nameOf('settlement')}`) })).toContainText(`${String(far?.distance?.count)} more`);
  await lines(page).getByRole('button', { name: nameOf('ria'), exact: true }).press('Enter');
  const detail = page.getByRole('region', { name: nameOf('ria'), exact: true });
  await expect(detail).toContainText(businessHealthUi.readings.loses);
  await expect(detail).toContainText(businessHealthUi.why.never.says);
  await expect(detail.getByRole('link', { name: `Go to ${nameOf('ria')}`, exact: true })).toBeVisible();
  // Every business is in the table of distances, those not at work yet with why.
  const distances = page.getByRole('table', { name: 'How far each business is from covering its costs' });
  await expect(distances.getByRole('row')).toHaveCount(1 + studies.length);
  await expect(distances.getByRole('row', { name: new RegExp(`^${nameOf('abl')}`) })).toContainText(businessHealthUi.why.early.says);

  // The result after tax, on Health, on Performance and on Active businesses.
  const net = view.rows.find((row) => row.key === 'ria')?.figures.net ?? NaN;
  await expect(lines(page).getByRole('row', { name: new RegExp(`^${nameOf('ria')}`) }).getByTitle(money(net), { exact: true })).toHaveCount(2);
  const shown = (await lines(page).getByRole('row', { name: new RegExp(`^${nameOf('ria')}`) }).getByRole('cell').nth(1).textContent()) ?? '';
  await detail.getByRole('link', { name: 'See how each figure is reckoned under Performance', exact: true }).press('Enter');
  await expect(page.getByRole('grid', { name: 'What each part earned' }).getByRole('row', { name: new RegExp(`^${nameOf('ria')}`) })).toContainText(shown);
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Active businesses', exact: true }).press('Enter');
  await expect(page.getByRole('grid', { name: 'The bank’s businesses' }).getByRole('row', { name: new RegExp(nameOf('ria')) })).toContainText(shown);
});

test('compares both ways of sharing overhead, signs the other by keyboard, takes it back, and signs it again for the month to be played', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'desks');
  await toHealth(page);
  const { ways, money: noMoney } = businessHealthUi.sharing, view = await kept('desks'), panel = sharing(page);
  await expect(panel).toContainText(noMoney);
  const both = panel.getByRole('table', { name: 'Both ways of sharing overhead' }), lending = view.rows.find((row) => row.key === 'commercial');
  if (!lending) throw new Error('no lending');
  const row = both.getByRole('row', { name: new RegExp(`^${nameOf('commercial')}`) });
  await expect(row.getByTitle(money(lending.either.revenue), { exact: true })).toBeVisible();
  await expect(row.getByTitle(money(lending.either.rwa), { exact: true })).toBeVisible();
  await expect(both.getByRole('row', { name: /^The whole company/ })).toContainText('The same either way');

  // Drafted and discarded: nothing is signed.
  const sign = panel.getByRole('button', { name: 'Share it this way in June 2029', exact: true });
  await panel.getByRole('radio', { name: ways.revenue.name, exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(sign).toBeVisible();
  await expect(panel).toContainText('Over the next 12 months the bank’s net income changes by $0', { timeout: 20_000 });
  await page.keyboard.press('ArrowLeft');
  await expect(sign).toHaveCount(0);

  await page.keyboard.press('ArrowRight');
  await sign.press('Enter');
  const said = panel.getByText('Signed for June 2029: overhead is then shared by the risk each carries. It can be withdrawn until the month is played.');
  await expect(said).toBeVisible();
  await expect(said).toBeFocused();
  // Only the page has moved: the bar over it stays whole, and what was signed is in view.
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  await expect(said).toBeInViewport();
  await expect(panel.getByRole('radio')).toHaveCount(0);
  await plain(page);
  // Taken back where it was signed: the way in force stands, and can be changed again.
  const signed = page.getByRole('region', { name: 'Signed for June 2029', exact: true });
  await signed.getByRole('button', { name: /^Withdraw the order for How common costs are divided/ }).press('Enter');
  await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(signed.getByText(/^Withdrawn\. /)).toBeFocused();
  await expect(panel.getByRole('radio', { name: ways.revenue.name, exact: true })).toBeChecked();

  await panel.getByRole('radio', { name: ways.rwa.name, exact: true }).focus();
  await page.keyboard.press('Space');
  await sign.press('Enter');
  await expect(said).toBeVisible();
  const cash = await page.getByRole('banner').innerText();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(panel.getByRole('columnheader', { name: `${ways.rwa.name} In force`, exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await page.getByRole('banner').innerText()).not.toBe(cash);
  await expect(panel.getByRole('radio', { name: ways.rwa.name, exact: true })).toBeChecked();
  await expect(page.getByText(businessHealthUi.change.shared).first()).toBeVisible();
  await plain(page);
});

test('waits for the first month of a new bank, and begins the trend with the second', async ({ page }) => {
  await existingBank(page);
  await toHealth(page);
  await expect(page.getByText(performanceUi.gaps.none)).toBeVisible();
  await expect(lines(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(lines(page)).toBeVisible();
  await expect(page.getByText(businessHealthUi.change.first)).toBeVisible();
  await expect(lines(page).getByRole('row', { name: /^The whole company/ })).toContainText(businessHealthUi.change.none);
  await plain(page);
});
