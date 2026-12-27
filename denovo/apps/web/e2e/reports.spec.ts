import { readFile } from 'node:fs/promises';
import { reportsUi } from '@denovo/config';
import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { rail, walkPage } from './support';

/** Reports by the screen alone (Stage 35, G1): each company's own statements, the tax returns that add up to income tax, the results of the lines and their schedules, and each as a file. */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b/);
const grid = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const choose = (page: Page, label: string, option: string) => page.getByLabel(label, { exact: true }).selectOption({ label: option });
async function file(page: Page, name: string): Promise<string[]> {
  const download = page.waitForEvent('download');
  await grid(page, name).getByRole('button', { name: 'Export CSV' }).click();
  return (await readFile(await (await download).path(), 'utf8')).trim().split('\r\n');
}

test('has the statements of a company of the group, by its own books, and of each period', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'group');
  await rail(page, 'Reports').click();
  await expect(grid(page, reportsUi.pages.balance)).toContainText('Assets');
  await choose(page, 'Reporting scope', 'Settlement company');
  await expect(page.getByRole('main')).toContainText('One company by its own books');
  await choose(page, 'Period', reportsUi.spans.trailing);
  for (const name of ['income', 'equity', 'flows', 'returns', 'lines'] as const) {
    await choose(page, 'Statement', reportsUi.pages[name]);
    await expect(page.getByRole('main').getByRole('region').filter({ has: page.getByRole('grid') }).first()).toBeVisible();
    await plain(page);
  }
  await expect(page.getByLabel('Statement', { exact: true }).getByRole('option', { name: reportsUi.pages.forms })).toHaveCount(0);
  const lines = await file(page, reportsUi.pages.lines);
  expect(lines[0]).toMatch(/^Line,Net income.*,Revenue/);
  expect(lines.length).toBeGreaterThan(1);
  // A month before it was formed has no books of its own, and says so.
  await page.getByLabel('Through', { exact: true }).selectOption({ index: 20 });
  await expect(page.getByRole('main')).toContainText(/This company was formed in [A-Z][a-z]+ 20\d\d\. Choose that month or a later one\./);
});

test('shows returns that add up to income tax, with the cost of a tax credit fund, and what the desk holds', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'development');
  await rail(page, 'Reports').click();
  await choose(page, 'Statement', reportsUi.pages.returns);
  await choose(page, 'Period', reportsUi.spans.trailing);
  const table = grid(page, reportsUi.pages.returns);
  await expect(table).toContainText('Tax credit funds');
  const said = (await page.getByText(/^Current tax, deferred tax and .* add up to an income tax of /).innerText()).replace(/^.*income tax of (\$[\d,.]+),.*$/, '$1');
  const rows = (await file(page, reportsUi.pages.returns)).map((row) => row.split(',')), at = (name: string) => (rows[0] ?? []).findIndex((one) => one.startsWith(name));
  const total = (name: string) => rows.slice(1).reduce((n, row) => n + Number(row[at(name)] ?? 0), 0);
  expect(total('Tax credit funds')).toBeGreaterThan(0);
  expect(total('Income tax')).toBeCloseTo(Number(said.replace(/[$,]/g, '')), 2);
  expect(total('Current tax') + total('Deferred tax') + total('Tax credit funds')).toBeCloseTo(total('Income tax'), 2);
  await plain(page);
  await choose(page, 'Statement', reportsUi.pages.businesses);
  await expect(grid(page, reportsUi.pages.businesses)).toContainText(reportsUi.schedules.community.items.funds);
  await choose(page, 'Statement', reportsUi.pages.forms);
  await plain(page);
  await choose(page, 'Statement', reportsUi.pages.metrics);
  await plain(page);
  await walkPage(page, 'Reports', false);
});

test('shows a year of returns whole above their total, says where columns go on, and has the holding company’s record', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'group');
  await rail(page, 'Reports').click();
  await choose(page, 'Reporting scope', reportsUi.scopes.bank);
  await choose(page, 'Statement', reportsUi.pages.returns);
  await choose(page, 'Period', reportsUi.spans.trailing);
  const table = page.getByRole('grid', { name: reportsUi.pages.returns, exact: true }), rows = table.getByRole('row');
  // Its heading, twelve months and the total, each whole and none behind another.
  await expect(rows).toHaveCount(14);
  const at = async (i: number) => { const box = await rows.nth(i).boundingBox(); if (!box) throw new Error(`row ${String(i)} is not there`); return box; };
  const last = await at(12), total = await at(13);
  await expect(rows.nth(13)).toContainText('Total');
  expect(last.y + last.height).toBeLessThanOrEqual(total.y + 1);
  await choose(page, 'Statement', reportsUi.pages.lines);
  const lines = page.getByRole('grid', { name: reportsUi.pages.lines, exact: true }), hint = page.getByText(/^More columns across\./);
  await expect(lines).toBeVisible();
  await expect.poll(async () => (await hint.count()) > 0).toBe(await lines.evaluate((grid) => grid.scrollWidth > grid.clientWidth + 1));
  await expect(hint).toHaveCount(1);
  await choose(page, 'Reporting scope', reportsUi.scopes.parent);
  await choose(page, 'Statement', reportsUi.pages.forms);
  const record = page.getByRole('region', { name: reportsUi.supervision.title, exact: true });
  await expect(record).toContainText(reportsUi.supervision.capacity);
  await expect(record).toContainText(reportsUi.supervision.free);
  await plain(page);
});
