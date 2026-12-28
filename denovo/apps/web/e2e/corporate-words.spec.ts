import { corporateRecordsUi, homeUi } from '@denovo/config';
import { expect, test, type Page } from '@playwright/test';
import { listed } from '../test/listed-game';
import { corporateSave } from './corporate-fixture';
import { goTo, PAGES, settled } from './every-screen';
import { fixtureAssets, openSave, prepare } from './support';

const main = (page: Page) => page.getByRole('main');
/** Opens a save, and waits until the game stands on its first screen. */
async function openGame(page: Page, bytes: Buffer): Promise<void> {
  await openSave(page, bytes);
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
}
/** What the engine writes that has words of the player's: those of more than one word, which no name or heading of a page is by chance. */
const RAW = [...corporateRecordsUi.reasons, ...homeUi.board.reasons].map(({ code }) => code).filter((code) => code.includes(' '));

for (const kind of ['a listed bank', 'a holding company'] as const)
  test(`no page of Corporate shows a sentence as the engine wrote it: ${kind}`, async ({ page }) => {
    test.setTimeout(120_000);
    if (process.env.LOOK) await page.setViewportSize({ width: 1280, height: 3600 });
    await prepare(page, { markets: kind === 'a listed bank' });
    if (kind === 'a listed bank') {
      const { engine, game } = listed(await fixtureAssets(true));
      await openGame(page, Buffer.from(engine.save(game, '2026-12-16T00:00:00.000Z')));
    } else await openGame(page, (await corporateSave('group')).bytes);
    for (const path of PAGES.filter((one) => one.startsWith('corporate/')).concat('home')) {
      await goTo(page, path);
      // Every record is opened, one within another too: each one opened leaves the list of those that are closed.
      const closed = main(page).locator('details:not([open]) > summary').filter({ visible: true });
      for (let left = await closed.count(); left > 0; left = await closed.count()) { await closed.first().press('Enter'); await expect(closed).not.toHaveCount(left); }
      await settled(page);
      // A cell that is cut has the whole of it on hover, which is in the page.
      await expect(page.getByRole('navigation', { name: 'Corporate pages' })).toHaveCount(path === 'home' ? 0 : 1);
      const text = (await main(page).innerText()).replace(/\s+/g, ' ');
      if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/${kind.slice(-4)}-${path.replace('/', '-')}.png`, fullPage: true });
      expect.soft(RAW.filter((code) => text.includes(code)), path).toEqual([]);
      expect.soft(text, path).not.toMatch(/ • |#\d/);
    }
  });

test('the ticket of a decision on capital has every month of its path, before it is signed too', async ({ page }) => {
  await prepare(page);
  await openGame(page, (await corporateSave()).bytes);
  await goTo(page, 'corporate/capital');
  await page.getByLabel('Capital instruction').selectOption('placement');
  const guide = page.getByRole('complementary', { name: 'Guidance' }), chart = guide.getByRole('figure', { name: 'The bank’s common equity tier 1 capital, month by month' });
  await expect(chart).toBeVisible({ timeout: 15_000 });
  await chart.getByRole('button', { name: 'Show data table' }).press('Enter');
  const months = chart.getByRole('region', { name: /, data table$/ }).getByRole('rowheader');
  // Six months are played: January 2027 is the first to come.
  await expect(months).toHaveCount(12);
  await expect(months.first()).toHaveText('January 2027');
  await expect(chart.getByRole('columnheader', { name: 'Common equity tier 1, with this decision' })).toBeVisible();
  const read = () => chart.getByRole('row').allInnerTexts(), told = await read();
  // The capital of the last month differs by what the sale brings: a sum beside another, both in whole dollars.
  const [, applied = '', proposed = ''] = (told.at(-1) ?? '').split('\t');
  expect([applied, proposed].every((sum) => /^\$[\d,]+$/.test(sum)) && applied !== proposed).toBe(true);
  if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/ticket.png` });
  // The window that asks for the signature has the same.
  await page.getByRole('button', { name: 'Review terms' }).press('Enter');
  const last = page.getByRole('dialog').getByRole('figure', { name: 'The bank’s common equity tier 1 capital, month by month' });
  await last.getByRole('button', { name: 'Show data table' }).press('Enter');
  expect(await last.getByRole('row').allInnerTexts()).toEqual(told);
  if (process.env.LOOK) await page.screenshot({ path: `${process.env.LOOK}/ticket-window.png` });
});
