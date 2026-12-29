import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bankConfig, businessesUi, performanceUi } from '@denovo/config';
import { createEngine, type PerformanceRequest, type PerformanceView } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { businessGame, openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { rail } from './support';

/** What each part of the company earned: that the parts are the income statement's, what a processor's clients pay, and the page by keyboard (Stage 35, D1). */
const engine = marketAssets().then((assets) => createEngine(bankConfig, { checkInvariants: false, assets }));
/** What the engine has of the same books and months. */
async function kept(name: Parameters<typeof businessGame>[0], request: Partial<PerformanceRequest>): Promise<PerformanceView> {
  const view = (await engine).performance((await businessGame(name)).game, { cut: 'line', span: 'month', books: 'company', ...request });
  if (view.why !== null) throw new Error(view.why);
  return view;
}
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const money = (cents: number) => `${cents < 0 ? '−' : ''}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const grid = (page: Page) => page.getByRole('grid', { name: 'What each part earned' });
const parts = (page: Page) => page.getByRole('region', { name: 'What each part earned', exact: true });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}—]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function toPerformance(page: Page) {
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Performance', exact: true }).press('Enter');
  await expect(page).toHaveTitle(/^Performance, Businesses/);
}
/** Chooses by keyboard alone: the list opens, the option is found by typing, and the focus is back on the control. */
async function pick(page: Page, control: string, option: string) {
  const box = page.getByRole('combobox', { name: control, exact: true });
  await box.press('Enter');
  await expect(page.getByRole('option').first()).toBeVisible();
  // At a person's pace: the list moves the focus a moment after each key, and letters that all come before it leave it on the first match.
  await page.keyboard.type(option, { delay: 25 });
  await expect(page.getByRole('option', { name: option, exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(box).toHaveText(option);
  await expect(box).toBeFocused();
}
/** The figures the table exports, by the name of their row. */
async function exported(page: Page): Promise<Map<string, Record<string, string>>> {
  const download = page.waitForEvent('download');
  await parts(page).getByRole('button', { name: 'Export CSV', exact: true }).press('Enter');
  const file = await (await download).path();
  const [head = [], ...rows] = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '').trim().split('\r\n').map((row) => [...`${row},`.matchAll(/("(?:[^"]|"")*"|[^,]*),/g)].map((cell) => (cell[1] ?? '').replace(/^"|"$/g, '')));
  return new Map(rows.map((row) => [row[0] ?? '', Object.fromEntries(head.map((name, i) => [name, row[i] ?? '']))]));
}

test('the parts add up to the income statement, in two scopes and two periods, on the page and in the file', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'processing');
  await toPerformance(page);
  for (const [books, choice] of [['company', performanceUi.books.company], ['bank', performanceUi.books.bank]] as const) {
    await pick(page, 'Books of', choice);
    for (const span of ['month', 'trailing'] as const) {
      await pick(page, 'Period', performanceUi.spans[span]);
      const view = await kept('processing', { books, span });
      await expect(parts(page).getByRole('status').first()).toContainText(`The parts add up to a net income of ${money(view.statement)}, as the income statement`);
      const rows = await exported(page);
      expect(rows.size).toBe(view.rows.length);
      const sum = (column: string) => Math.round([...rows.values()].reduce((total, row) => total + Number(row[column]) * 100, 0));
      expect([sum('Net income'), sum('Before tax'), sum('Direct costs'), sum('Funds transfer'), sum('Shared costs')]).toEqual([view.statement, view.totals.pretax, view.totals.direct, 0, 0]);
      expect([...rows.values()].flatMap(Object.values)).not.toContain('');
      await plain(page);
    }
  }
  // What is counted twice within the group is a row of the company's books, and of no single company's.
  await expect(grid(page).getByRole('rowheader', { name: performanceUi.eliminated })).toHaveCount(0);
  await pick(page, 'Books of', performanceUi.books.company);
  await expect(grid(page).getByRole('rowheader', { name: performanceUi.eliminated })).toBeVisible();
});

test('tells what clients pay a processor apart from the bank’s charge, and how each figure of its line is reckoned', async ({ page }) => {
  await openBusinesses(page, 'processing');
  await toPerformance(page);
  const view = await kept('processing', {}), part = view.services[0], line = view.rows.find((row) => row.key === 'processing');
  if (!part || !line) throw new Error('no processor');
  const apart = page.getByRole('region', { name: 'What clients pay a processor, and what the bank charges it' });
  await expect(apart.getByRole('definition').filter({ hasText: money(part.clients) }).first()).toBeVisible();
  await expect(apart.getByRole('definition').filter({ hasText: money(part.charge) }).first()).toBeVisible();
  await expect(apart).toContainText(`$${(part.clients / part.transactions / 100).toFixed(4)}`);

  // From the row to what is behind it and back, by the keyboard.
  const row = grid(page).getByRole('rowheader', { name: nameOf('processing'), exact: true });
  await row.focus();
  await page.keyboard.press('Enter');
  const detail = page.getByRole('region', { name: nameOf('processing'), exact: true });
  await expect(detail).toBeInViewport();
  await expect(detail.getByRole('row', { name: /^Fees \$/ })).toContainText(money(line.figures.fees));
  await expect(detail.getByRole('row', { name: /^Fees for each/ })).toContainText(performanceUi.services.price);
  await expect(detail.getByRole('row', { name: /^Net income/ })).toContainText(`${money(line.figures.pretax)} less ${money(line.figures.tax)} of tax.`);
  await expect(detail).toContainText('A trend needs two months or more');
  await detail.getByRole('button', { name: 'Back to the list', exact: true }).press('Enter');
  await expect(row).toBeFocused();

  // Over a year there is a trend, whose figures stand in a table too.
  await pick(page, 'Period', performanceUi.spans.trailing);
  const all = page.getByRole('region', { name: 'All of them together', exact: true });
  await all.getByRole('button', { name: 'Show data table', exact: true }).press('Enter');
  await expect(all.getByRole('table', { name: /month by month$/ }).getByRole('row')).toHaveCount(13);
  await plain(page);
});

test('cuts the books every way, and says why there is nothing to show', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await toPerformance(page);
  for (const cut of ['entity', 'segment', 'product', 'channel', 'partner'] as const) {
    await pick(page, 'Rows', performanceUi.cuts[cut].name);
    const view = await kept('desks', { cut });
    await expect(grid(page)).toHaveAttribute('aria-rowcount', String(view.rows.length + 2));
    await expect(parts(page).getByRole('status').first()).toContainText(money(view.statement));
    await plain(page);
  }
  // A company's own books begin with it.
  await pick(page, 'Rows', performanceUi.cuts.line.name);
  await pick(page, 'Books of', nameOf('settlement'));
  await expect(grid(page).getByRole('row')).toHaveCount(3);
  await expect(parts(page)).toContainText('They carry no part of the bank’s common costs.');
  await pick(page, 'Up to and with', 'August 2026');
  await expect(page.getByText(/^This company was formed in [A-Z][a-z]+ 20\d\d\. Choose that month or a later one\.$/)).toBeVisible();
  await expect(grid(page)).toHaveCount(0);
  await pick(page, 'Books of', performanceUi.books.company);
  await expect(grid(page)).toBeVisible();
});

test('waits for the first month of a new bank', async ({ page }) => {
  await existingBank(page);
  await toPerformance(page);
  await expect(page.getByText(performanceUi.gaps.none)).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(parts(page).getByRole('status').first()).toContainText('The parts add up to a net income of');
  await expect(page.getByRole('region', { name: 'Other banks, and what is not told apart' })).toContainText(performanceUi.peers.none);
  await plain(page);
});

test('sets a line’s own result beside the company’s: what the other books take back is told', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  const id = game.businesses.cases.find((one) => one.terms.line === 'treasury')?.id;
  await page.evaluate((to) => {
    location.hash = to;
  }, `#/play/businesses/line/${String(id)}`);
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  const effect = page.getByRole('region', { name: 'Effect on lines of business' });
  await expect(effect).toContainText(nameOf('treasury'), { timeout: 20_000 });
  await expect(effect).toContainText(/The company’s other books change by −\$[\d.]+K\. With the lines above that makes the change in net income, [+−]\$[\d.]+K\./);
  await expect(effect).toContainText(/Of the common costs these lines carried, \$[\d.]+K before tax stays, and now falls on those books/);
});
