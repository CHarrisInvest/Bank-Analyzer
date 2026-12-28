import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { chartFaults, cutHeadings, goTo, PAGES, settled, skipped, tablesOf, textAt, tooWide } from './every-screen';
import { openOn } from './loan-saves';
import { fixtureAssets, next, prepare } from './support';
import { buildMarketFixtureData } from '../test/fixture-data';
import { listed, rareTables, recordTables } from '../test/listed-game';
import { columnWidth } from '../src/screens/corporate/report-words';

/**
 * Every screen, as a reader who needs larger text and one who moves by headings have it (19 §8): no level of heading is skipped; with the
 * text doubled while the page is open a table shows as many rows before it scrolls as it did, nothing runs over the window, and the names under
 * a chart are read whole.
 */
async function check(page: Page, path: string): Promise<void> {
  const before = await tablesOf(page);
  expect.soft(await skipped(page), path).toEqual([]);
  expect.soft(await tooWide(page), path).toBe(0);
  await textAt(page, '200%');
  // The tables and charts are measured again a moment after the text has grown.
  await expect.soft(async () => {
    const after = await tablesOf(page);
    expect(after.map((one) => one.label)).toEqual(before.map((one) => one.label));
    for (const [i, one] of after.entries()) {
      expect(one.seen, `rows seen of ${one.label}`).toBeGreaterThanOrEqual(before[i]?.seen ?? 0);
      expect(one.wrong, one.label).toEqual([]);
    }
    expect(await chartFaults(page)).toEqual([]);
    expect(await tooWide(page)).toBe(0);
  }, path).toPass({ timeout: 3000, intervals: [50, 100, 250] });
  await textAt(page, '100%');
}

const PARTS = 4, BUSINESS_PAGES = ['line/2', 'line/3', 'line/4', 'line/5', 'line/6', 'catalog?line=trust', 'start/treasury'].map((path) => `businesses/${path}`);
for (let part = 0; part < PARTS; part++)
  test(`headings, tables and charts of every screen, part ${String(part + 1)} of ${String(PARTS)}`, async ({ page }) => {
    test.setTimeout(150_000);
    await openBusinesses(page, 'partnered');
    // One in four, so that the heavy pages of a section are shared out.
    for (const path of [...PAGES, ...BUSINESS_PAGES].filter((_, i) => i % PARTS === part)) {
      await goTo(page, path);
      await check(page, path);
    }
  });

test('headings where a window, a step or a stopped business brings its own', async ({ page }) => {
  test.setTimeout(90_000);
  const none = async (where: string) => { expect.soft(await skipped(page), where).toEqual([]); };
  await openBusinesses(page, 'restarting');
  for (const path of ['home', 'businesses/line/1', 'businesses/health', 'businesses/partnerships']) { await goTo(page, path); await none(path); }
  await page.getByRole('button', { name: /^Changes/ }).press('Enter');
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toHaveCount(1);
  await none('changes');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'More ways to continue' }).press('Enter');
  await page.getByRole('menuitem', { name: 'Play to the quarter end' }).press('Enter');
  const recap = page.getByRole('dialog', { name: /played$/ });
  await expect(recap.or(page.getByRole('status').filter({ hasText: / closed/ })).first()).toBeVisible({ timeout: 30_000 });
  await none('after a run');
  if (await recap.count()) await page.keyboard.press('Escape');
  // Each step of a launch, and of founding a bank.
  await goTo(page, 'businesses/start/ria');
  for (let step = 1; ; step++) {
    await none(`launch, step ${String(step)}`);
    const on = page.getByRole('button', { name: /^Next: / });
    if ((await on.count()) === 0 || (await on.isDisabled())) break;
    await on.press('Enter');
  }
});

/** The list of counties shows as many rows with the text doubled as it did, and more than `more`, in low windows and tall ones. */
async function countiesHeld(page: Page, more: number): Promise<void> {
  for (const [width, height] of [[1280, 600], [1280, 680], [1280, 800], [1440, 900]] as const) {
    await page.setViewportSize({ width, height });
    const { clientHeight, header, row } = await page.getByRole('grid', { name: 'Counties' }).evaluate((grid) => { const [head, first] = [...grid.querySelectorAll<HTMLElement>('[role="row"]')]; return { clientHeight: grid.clientHeight, header: head?.offsetHeight ?? 0, row: first?.offsetHeight ?? 1 }; });
    const seen = Math.floor((clientHeight - header) / row);
    expect(seen).toBeGreaterThan(more);
    await textAt(page, '200%');
    // The three counties of these data leave room under them: it is the room that is held.
    await expect.poll(() => page.getByRole('grid', { name: 'Counties' }).evaluate((grid) => { const [head, first] = [...grid.querySelectorAll<HTMLElement>('[role="row"]')]; return Math.floor((grid.clientHeight - (head?.offsetHeight ?? 0)) / (first?.offsetHeight ?? 1)); })).toBeGreaterThanOrEqual(seen);
    expect(await tooWide(page)).toBe(0);
    await textAt(page, '100%');
  }
}
test('the counties of a new bank, and the headings of its steps', async ({ page }) => {
  test.setTimeout(90_000);
  await prepare(page, { markets: true });
  await page.goto('');
  expect.soft(await skipped(page), 'title').toEqual([]);
  await page.goto('#/new');
  await page.getByLabel('Seed').fill('E2E-1');
  await next(page);
  await expect(page.getByRole('grid', { name: 'Counties' })).toBeVisible();
  await countiesHeld(page, 10);
  await next(page);
  await page.getByLabel('Bank name').fill('Quarry Lane Bank');
  for (const wait of ['Name and charter', 'What kind of bank it is', 'How it opens', 'Capital raised from investors', 'The business plan', 'Charter']) {
    await expect(page.getByRole('heading', { level: 2, name: wait, exact: true })).toBeAttached();
    if (wait === 'The business plan') await expect(page.getByRole('columnheader', { name: /Year 3/ })).toBeVisible();
    if (wait === 'Capital raised from investors') await expect(page.getByText(/required of a new bank/)).toBeVisible();
    expect.soft(await skipped(page), wait).toEqual([]);
    if (wait !== 'Charter') await next(page);
  }
});

test('the counties of a new bank, their rows spaced for touch', async ({ page }) => {
  await prepare(page, { markets: true, theme: 'vault', density: 'touch' });
  await page.goto('#/new');
  await page.getByLabel('Seed').fill('E2E-1');
  await next(page);
  await expect(page.getByRole('grid', { name: 'Counties' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-density', 'touch');
  await countiesHeld(page, 9);
});

test('the headings of the banks a bank is compared with are read whole', async ({ page }) => {
  await openBusinesses(page, 'partnered');
  await goTo(page, 'corporate/stock');
  await page.getByText('Banks it is compared with', { exact: true }).press('Enter');
  const grid = page.getByRole('grid', { name: 'Banks it is compared with' });
  for (const size of ['100%', '200%'] as const)
    for (const width of [1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await textAt(page, size);
      // Whole with the arrow of a sort beside each too.
      await expect.poll(() => grid.getByRole('columnheader').evaluateAll((all) => all.flatMap((one) => { const text = one.firstElementChild as HTMLElement; return text.scrollWidth > text.clientWidth ? [one.textContent] : []; })), { message: `${size}, ${String(width)}` }).toEqual([]);
    }
  await textAt(page, '100%');
  for (const name of ['With usable figures', 'Return on tangible equity', 'Without the fees of the five with most', 'Median return on assets', 'Return on all their assets without those fees', 'Of them, from the five with most']) {
    const heading = grid.getByRole('columnheader', { name });
    await heading.press('Enter');
    await expect(heading).toHaveAttribute('aria-sort', /ending$/);
    expect(await heading.evaluate((one) => { const text = one.firstElementChild as HTMLElement; return text.scrollWidth - text.clientWidth; }), name).toBeLessThanOrEqual(0);
  }
});

test('a long list keeps its rows, and the row in use stays in the window, as the text grows and the arrows move on', async ({ page }) => {
  await openBusinesses(page, 'partnered');
  await goTo(page, 'corporate/stock');
  const grid = page.getByRole('grid', { name: 'Voting interests' }), at = (row: number) => grid.locator(`[data-row="${String(row)}"][data-column="0"]`);
  await at(0).focus();
  for (let k = 0; k < 4; k++) await page.keyboard.press('PageDown');
  const row = Number(await page.evaluate(() => (document.activeElement as HTMLElement).dataset['row']));
  expect(row).toBeGreaterThan(20);
  await textAt(page, '200%');
  await expect(at(row)).toBeFocused();
  await expect(at(row)).toBeInViewport({ ratio: 0.9 });
  for (const key of ['ArrowDown', 'ArrowUp']) for (let k = 1; k <= 14; k++) {
    await page.keyboard.press(key);
    const now = at(key === 'ArrowDown' ? row + k : row + 14 - k);
    await expect(now).toBeFocused();
    await expect(now).toBeInViewport({ ratio: 0.9 });
  }
  expect((await tablesOf(page)).flatMap((one) => one.wrong)).toEqual([]);
});

/** Opens every record of a page, and tells the headings of its tables that are cut. */
async function cutOn(page: Page, path: string): Promise<{ readonly tables: number; readonly cut: string[] }> {
  await goTo(page, path);
  await page.locator('main details').evaluateAll((all) => { for (const one of all) (one as HTMLDetailsElement).open = true; });
  await settled(page);
  return { tables: await page.getByRole('grid').count(), cut: await cutHeadings(page) };
}
const RECORDS = [...PAGES.filter((path) => path.startsWith('corporate/')), 'plan/capital', 'reports/statements', 'network/planner'];
test('no heading of a table of Corporate, its records opened, is cut', async ({ page }) => {
  test.setTimeout(150_000);
  let tables = 0;
  const see = async (game: string) => {
    for (const path of RECORDS) {
      const found = await cutOn(page, path);
      tables += found.tables;
      expect.soft(found.cut, `${game}, ${path}`).toEqual([]);
    }
  };
  await openBusinesses(page, 'ownerOwes');
  await see('ownerOwes');
  // A bank listed on an exchange, which gives guidance, pays, borrows and is rated, has the most records.
  const { engine, game } = listed(await fixtureAssets(true));
  await openOn(page, buildMarketFixtureData(), engine, game);
  await see('listed');
  await textAt(page, '200%');
  expect.soft((await cutOn(page, 'corporate/stock')).cut, 'text at 200%').toEqual([]);
  expect(tables).toBeGreaterThan(60);
  // Every record there is, with those no page of these games has: its headings are written on the page and measured beside the width the column is given.
  const every = [...recordTables(engine, game), ...rareTables()].flatMap(({ title, rows, units, wide }) => Object.entries(rows[0] ?? {}).map(([name, value]) => {
    const kind = units[name] ?? (typeof value === 'number' ? 'number' : 'text');
    return { at: `${title}: ${name}`, name, unit: { money: ' $', percent: ' %' }[kind as string] ?? '', has: columnWidth(name, kind, wide) };
  }));
  await textAt(page, '100%');
  const cut = await page.evaluate((all) => all.flatMap(({ at, name, unit, has }) => {
    const box = document.createElement('span'), beside = document.createElement('span');
    box.style.cssText = 'position: absolute; white-space: nowrap; font-weight: 500';
    beside.style.fontWeight = '400';
    beside.textContent = unit;
    box.append(name, beside);
    document.body.append(box);
    const needs = box.getBoundingClientRect().width + 20;
    box.remove();
    return needs > has ? [`${at} needs ${String(Math.ceil(needs))} and has ${String(has)}`] : [];
  }), every);
  expect(cut).toEqual([]);
});
