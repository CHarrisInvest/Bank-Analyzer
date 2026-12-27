import { expect, test, type Page } from '@playwright/test';
import { openBusinesses } from './business-saves';
import { corporateSave } from './corporate-fixture';
import { looksRight, still } from './looks';
import { openOn } from './loan-saves';
import { openSave, prepare } from './support';
import { marketAssets, type BusinessGame } from '../test/business-games';
import { closingGame } from '../test/closing-game';
import { buildMarketFixtureData } from '../test/fixture-data';
import { stormAssets, stormFiles, takenOver } from '../test/storm-games';

/** Every screen that Stage 35 added or changed outside Businesses, each in the game that shows most of it: nothing cut, faint, parted or out of reach, in both themes and with text at double size (19 §§8, 10, 11). */
const SCREENS: readonly (readonly [BusinessGame, readonly string[]])[] = [
  ['suspended', ['home', 'delegation', 'plan/forecast']],
  ['ownerOwes', ['home', 'corporate/structure']],
  ['group', ['corporate/structure', 'bank/capital', 'risk/limits']],
  ['answering', ['home', 'risk/applications']],
  ['development', ['risk/cra', 'risk/concentrations']],
  ['lenders', ['lending/products', 'lending/participations', 'lending/sales', 'lending/credit-quality', 'delegation']],
  ['served', ['industry/businesses', 'deposits/rates', 'network/boxes', 'network/facilities', 'customers/segments', 'customers/cross-sell']],
];
/** The tabs of Businesses, and a page of every family of businesses in one state or another: the businesses of a game by their numbers. */
const TABS = ['catalog', 'catalog?line=trust', 'active', 'add-ons', 'partnerships', 'performance', 'health'].map((tab) => `businesses/${tab}`);
const PAGES: readonly (readonly [BusinessGame, readonly number[], readonly string[]])[] = [
  ['partnered', [2, 3, 4, 5, 6], TABS],
  ['behind', [1, 2, 3, 5], ['businesses/health', 'businesses/active']],
  ['suspended', [2, 3], []],
  ['refused', [1, 2], ['businesses/active', 'businesses/catalog?line=trust']],
  ['owing', [1, 2], ['home']],
  ['owingClients', [1], []],
  ['windingDown', [2], []],
  ['expired', [1], []],
  ['issuing', [2], []],
  ['fiduciary', [1, 2], []],
  ['lenders', [1, 2, 3], []],
  ['collateral', [1, 2, 3], []],
  ['development', [1], []],
  ['lessor', [1, 2], []],
  ['swapping', [1], []],
  ['clientBanks', [1], []],
  ['bankers', [1], []],
  ['processing', [1], []],
  ['insured', [1, 2, 3], []],
];
/** Goes to a screen and waits until it has all it asks the engine for. */
async function show(page: Page, path: string): Promise<void> {
  await page.evaluate((to) => { location.hash = to; }, `#/play/${path}`);
  await expect(page.getByRole('main').getByRole('heading', { level: 3 }).first()).toBeVisible();
  await still(page);
}

test.use({ contextOptions: { reducedMotion: 'reduce' } });
for (const [game, paths] of SCREENS)
  test(`looks right with businesses at work: ${game}`, async ({ page }) => {
    test.setTimeout(120_000);
    await openBusinesses(page, game);
    for (const path of paths) {
      await show(page, path);
      await looksRight(page, path);
    }
  });

for (const [game, numbers, paths] of PAGES)
  test(`looks right in Businesses: ${game}`, async ({ page }) => {
    test.setTimeout(150_000);
    await openBusinesses(page, game);
    for (const path of [...numbers.map((id) => `businesses/line/${String(id)}`), ...paths]) {
      await show(page, path);
      await looksRight(page, path);
    }
  });

for (const density of ['compact', 'touch'] as const)
  test(`the dense screens look right in the ${density} size`, async ({ page }) => {
    test.setTimeout(150_000);
    for (const [game, paths] of [['partnered', ['businesses/performance', 'businesses/active', 'businesses/catalog', 'businesses/health', 'businesses/line/6']], ['group', ['home', 'corporate/structure', 'risk/limits', 'delegation']], ['served', ['industry/businesses', 'reports/statements']]] as const) {
      await openBusinesses(page, game, { theme: 'vault', density });
      for (const path of paths) {
        await show(page, path);
        await looksRight(page, `${path}, ${density}`);
      }
    }
  });

for (const what of ['queued', 'short', 'later'] as const)
  test(`looks right where a company closes in debt with clients to serve: ${what}`, async ({ page }) => {
    test.setTimeout(120_000);
    const { engine, game, id } = closingGame(await marketAssets(true), what);
    await openOn(page, buildMarketFixtureData(true), engine, game);
    await show(page, `businesses/line/${String(id)}`);
    const main = page.getByRole('main');
    await expect(main).toContainText({ queued: 'Customers still wait to be served, and they come first', short: 'No end can be told yet: as things stand its owner will not have the money', later: 'Pay in nothing this month.' }[what]);
    await looksRight(page, what);
    await show(page, 'home');
    await expect(main).toContainText(/It is winding down and owes \$[\d,]+\. Its page says what to do this month\./);
    await looksRight(page, `home, ${what}`);
  });

test('looks right where a company’s state has taken it over', async ({ page }) => {
  test.setTimeout(120_000);
  const { engine, game, id } = takenOver(await stormAssets());
  engine.advanceMonth(game);
  await openOn(page, stormFiles(), engine, game);
  for (const path of [`businesses/line/${String(id)}`, 'businesses/active', 'businesses/partnerships', 'businesses/health']) {
    await show(page, path);
    await looksRight(page, path);
  }
});

test('the forms of a business look right open, and so does the question before a draft is left', async ({ page }) => {
  test.setTimeout(150_000);
  const main = page.getByRole('main');
  for (const [game, id, names] of [['behind', 2, ['Pay in what it lacks', 'Close it']], ['partnered', 6, ['Hand it to an outside company', 'Ask a price for it', 'Bid for the program that asks']]] as const) {
    await openBusinesses(page, game);
    for (const name of names) {
      await show(page, `businesses/line/${String(id)}`);
      const act = main.getByRole('button', { name, exact: true });
      await act.press('Enter');
      await expect(act).toHaveAttribute('aria-expanded', 'true');
      await still(page);
      await looksRight(page, name);
      await act.press('Enter');
    }
  }
  await show(page, 'businesses/active');
  await main.getByRole('button', { name: 'Choose all shown' }).press('Enter');
  await main.getByRole('combobox', { name: 'Price' }).click();
  await page.getByRole('option').last().click();
  await still(page);
  await looksRight(page, 'one change for all');
  await page.getByRole('button', { name: 'Discard changes' }).press('Enter');
  // A launch, step by step to its signing; then the question, and the way back to where the player was.
  await show(page, 'businesses/start/treasury');
  for (let step = 1; ; step++) {
    await still(page);
    await looksRight(page, `launch, step ${String(step)}`);
    const next = page.getByRole('button', { name: /^Next: / });
    if ((await next.count()) === 0) break;
    await next.press('Enter');
  }
  const back = page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Economy' });
  await back.press('Enter');
  const ask = page.getByRole('dialog', { name: 'Leave without signing?' });
  await expect(ask).toBeVisible();
  await looksRight(page, 'leaving a launch');
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(back).toBeFocused();
});

test('looks right in Corporate, the capital plan and every page of Reports', async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page);
  await openSave(page, (await corporateSave('group')).bytes);
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  for (const tab of ['structure', 'capital', 'stock', 'dividends', 'debt', 'ratings', 'board', 'guidance']) {
    await show(page, `corporate/${tab}`);
    await looksRight(page, tab);
  }
  await show(page, 'plan/capital');
  await expect(page.getByText('Baseline peak gap')).toBeVisible();
  await looksRight(page, 'capital plan');
  await show(page, 'reports/statements');
  const pick = page.getByLabel('Statement', { exact: true });
  for (const id of await pick.locator('option').evaluateAll((all) => all.map((one) => (one as HTMLOptionElement).value))) {
    await pick.selectOption(id);
    await expect(page.getByText('Closing cash', { exact: true })).toBeVisible();
    await looksRight(page, `reports ${id}`);
  }
});

test('the dialogs and the menu of the bar look right, and give the focus back', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'restarting');
  const changes = page.getByRole('button', { name: /^Changes/ }), more = page.getByRole('button', { name: 'More ways to continue' });
  await changes.press('Enter');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Withdraw the order/ })).toBeVisible();
  await looksRight(page, 'changes');
  await page.keyboard.press('Escape');
  await expect(changes).toBeFocused();
  // What is chosen and what is not both show a box.
  await more.press('Enter');
  const box = page.getByRole('menuitemcheckbox').locator('span').first();
  await expect(box).toHaveCSS('border-top-width', '1px');
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  // Playing a month disables the button for as long as it runs: it has the focus again after it.
  const play = page.getByRole('button', { name: 'Continue', exact: true });
  await play.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: / closed/ })).toBeVisible();
  await expect(play).toBeFocused();
  await more.press('Enter');
  await page.getByRole('menuitem', { name: 'Play 12 months' }).press('Enter');
  const recap = page.getByRole('dialog', { name: /months played$/ });
  await expect(recap).toBeVisible({ timeout: 60_000 });
  await looksRight(page, 'summary of a run');
  // Its last line can be read, by the keyboard alone, in the smaller window.
  await page.setViewportSize({ width: 1280, height: 800 });
  const last = recap.getByRole('listitem').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
});

test('what is chosen is told apart where the reader’s own colors stand', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openBusinesses(page, 'group');
  const ground = (el: Element) => getComputedStyle(el).backgroundColor, line = (el: Element) => getComputedStyle(el).outlineStyle;
  await show(page, 'delegation');
  const mode = (name: string) => page.getByRole('radiogroup', { name: 'Who decides staffing' }).getByRole('radio', { name }).locator('xpath=following-sibling::*[1]');
  const [chosen, other] = [await mode('Delegated').evaluate(ground), await mode('Manual').evaluate(ground)];
  expect(chosen).not.toBe(other);
  await show(page, 'businesses/catalog?line=trust');
  expect(await page.getByRole('button', { name: 'Trust department', exact: true }).locator('xpath=ancestor::tr[1]').evaluate(line)).toBe('solid');
  await page.getByRole('button', { name: 'More ways to continue' }).press('Enter');
  await page.keyboard.press('End');
  await expect(page.getByRole('menuitemcheckbox')).toBeFocused();
  expect(await page.getByRole('menuitemcheckbox').evaluate(line)).toBe('solid');
});
