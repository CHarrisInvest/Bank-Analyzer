import { expect, test, type Page } from '@playwright/test';
import { bankConfig, businessesUi, performanceUi } from '@denovo/config';
import { createEngine, type PerformanceView } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { officeOwnText } from '../src/screens/businesses/performance-words';
import { businessGame, goToBusiness, openBusinesses } from './business-saves';
import { settled, textAt, tooWide } from './every-screen';

/** What the mortgage office of the holding company brings, where the bank books it: on its page, on Performance and on Business health, by keyboard, in both themes and with the text doubled (STATUS item 157). */
test.use({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const OFFICE = businessesUi.lines['mortgageOffice']?.name ?? '', BANK = businessesUi.lines['mortgage']?.name ?? '';
const engine = marketAssets().then((assets) => createEngine(bankConfig, { checkInvariants: false, assets }));
async function kept(span: 'month' | 'trailing'): Promise<PerformanceView> {
  const view = (await engine).performance((await businessGame('office')).game, { cut: 'line', span, books: 'company' });
  if (view.why !== null) throw new Error(view.why);
  return view;
}
const money = (cents: number) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}—]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name, exact: true });
/** The page as it stands in each theme, and with the text doubled: nothing runs over it. For whoever looks, a picture of each where a folder is named. */
async function look(page: Page, name: string) {
  const folder = process.env.SHOTS, was = page.viewportSize() ?? { width: 1280, height: 800 };
  for (const theme of ['vault', 'ledger'] as const) for (const size of ['100%', '200%'] as const) {
    await page.evaluate((to) => { document.documentElement.dataset['theme'] = to; }, theme);
    if (folder) await page.setViewportSize({ width: 1280, height: size === '200%' ? 5200 : 2600 });
    await textAt(page, size);
    expect(await tooWide(page), `${name}, ${theme}, text at ${size}`).toBeLessThanOrEqual(0);
    if (folder) await page.screenshot({ path: `${folder}/${name}-${theme}-${size.replace('%', '')}.png` });
  }
  await textAt(page, '100%');
  await page.setViewportSize(was);
}

test('a mortgage office’s result is on its page, on Performance and on Business health, where the bank counts it', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'office'), month = await kept('month'), year = await kept('trailing'), [work] = year.offices;
  const row = (view: PerformanceView) => view.rows.find((one) => one.key === 'mortgage')?.figures;
  const now = row(month), whole = row(year);
  if (!work || !now || !whole) throw new Error('no office at work');
  const says = officeOwnText(work);
  // Its page: the month's figures are the bank's row's, and it is said whose books they are in.
  await goToBusiness(page, game, 'mortgageOffice');
  const last = page.getByRole('region', { name: /^Its last month closed/ });
  await expect(last).toContainText(says);
  await expect(last.getByRole('definition').filter({ hasText: `$${Math.round(now.direct / 100).toLocaleString('en-US')}` }).first()).toBeVisible();
  await plain(page);
  await look(page, 'office-page');

  // Performance: the note under the list, its own row and the bank's, each from the keyboard.
  await tab(page, 'Performance').press('Enter');
  await page.getByRole('combobox', { name: 'Period', exact: true }).press('Enter');
  await page.keyboard.type(performanceUi.spans.trailing, { delay: 25 });
  await page.keyboard.press('Enter');
  const grid = page.getByRole('grid', { name: 'What each part earned' });
  await expect(page.getByRole('region', { name: 'What each part earned', exact: true })).toContainText(says);
  await grid.getByRole('rowheader', { name: OFFICE, exact: true }).focus();
  await page.keyboard.press('Enter');
  const own = page.getByRole('region', { name: OFFICE, exact: true });
  await expect(own).toBeInViewport();
  for (const cents of [work.fees + work.interest, work.direct, work.left, whole.pretax]) await expect(own).toContainText(money(cents));
  expect([work.fees, work.interest, work.direct]).toEqual([whole.fees, whole.interestIncome, whole.direct]);
  await plain(page);
  await look(page, 'office-performance');
  await own.getByRole('button', { name: 'Back to the list', exact: true }).press('Enter');
  await expect(grid.getByRole('rowheader', { name: OFFICE, exact: true })).toBeFocused();
  await grid.getByRole('rowheader', { name: BANK, exact: true }).focus();
  await page.keyboard.press('Enter');
  const bank = page.getByRole('region', { name: BANK, exact: true });
  await expect(bank).toContainText('is in this row: the bank makes, funds and sells the loans it finds.');
  await expect(bank.getByRole('link', { name: `Go to ${OFFICE}`, exact: true })).toBeVisible();

  // Business health: the row says where its result is, and the bank's row leads to the office.
  await tab(page, 'Business health').press('Enter');
  const lines = page.getByRole('table', { name: 'The lines and their results' });
  await expect(lines.getByRole('row', { name: new RegExp(`^${OFFICE}`) })).toContainText(performanceUi.offices.short.replace('{row}', BANK));
  await expect(lines.getByRole('row', { name: new RegExp(`^${BANK}`) })).toContainText(performanceUi.offices.far);
  await lines.getByRole('button', { name: OFFICE, exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: OFFICE, exact: true })).toContainText(says);
  await settled(page);
  await plain(page);
  await look(page, 'office-health');
  await lines.getByRole('button', { name: BANK, exact: true }).press('Enter');
  const detail = page.getByRole('region', { name: BANK, exact: true });
  await expect(detail).toContainText(performanceUi.offices.study);
  await detail.getByRole('link', { name: `Go to ${OFFICE}`, exact: true }).press('Enter');
  await expect(page.getByRole('heading', { name: OFFICE, exact: true })).toBeVisible();
});
