import { expect, test, type Page } from '@playwright/test';
import { bankConfig } from '@denovo/config';
import { createEngine } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { businessGame, openBusinesses } from './business-saves';
import { goTo, PAGES, settled } from './every-screen';
import { openSave, prepare } from './support';

/**
 * A percent typed with two decimals is in force as it was typed: on every screen that decides, in the player's own hands and under a policy, nothing is
 * left to apply afterwards, and the field drawn anew from the engine's answer holds the same text. A percent of one decimal is written as it always was.
 */
const main = (page: Page) => page.getByRole('main'), discard = (page: Page) => main(page).getByRole('button', { name: 'Discard changes' }).first();
const apply = (page: Page) => discard(page).locator('xpath=following-sibling::button[1]'), left = (page: Page) => discard(page).locator('xpath=preceding-sibling::p[1]');
/** Every field of a percent, or of points of assets, that stands for a setting: not the row that fills a column of the table, nor a ticket's. */
const PERCENTS = 'xpath=.//input[(following-sibling::span[starts-with(normalize-space(.), "%") or normalize-space(.)="pts"] or contains(@aria-label, "percent")) and not(contains(@aria-label, "for every loan type"))]';
/** The figure of each field under its name. Whether "9.4" is written "9.4" or "9.40" is the field's own, as before: `asPercent` has its own tests. */
const figures = (page: Page) => main(page).locator(PERCENTS).evaluateAll((all) => Object.fromEntries((all as HTMLInputElement[]).map((one) => [one.getAttribute('aria-label') ?? one.labels?.[0]?.textContent ?? '', Number(one.value)])));
type Typed = Readonly<Record<string, number>>;

/** What to type instead of a figure: near it, and inside bounds that begin or end at it. */
const near = (text: string, by: readonly [number, number], places: number): string[] => [Number(text) - by[0], Number(text) + by[1]].filter((n) => n >= 0).map((n) => n.toFixed(places));
/** Types a figure into every field of the page and puts them in force. Gives the figures as typed. */
async function fill(page: Page, name: string, by: readonly [number, number], places: number): Promise<Typed> {
  let shares = 0;
  for (const field of await main(page).locator(PERCENTS).all()) {
    const was = await field.inputValue();
    // Shares of one whole are typed as a pair.
    const pair = /share of what the rule invests/.test((await field.getAttribute('aria-label')) ?? '');
    for (const text of pair ? [shares++ === 0 ? (55 + by[1]).toFixed(places) : (45 - by[1]).toFixed(places)] : near(was, by, places)) {
      await field.fill(text);
      if ((await field.getAttribute('aria-invalid')) !== 'true') break;
    }
  }
  const typed = await figures(page);
  await expect(left(page), name).toContainText('Not yet in force');
  // What was typed is kept by the engine, and the page has nothing more to apply.
  await apply(page).press('Enter');
  await expect(left(page), `${name}, applied`).toHaveText('No changes to apply.');
  await expect.poll(() => figures(page), `${name}, applied`).toEqual(typed);
  return typed;
}

async function put(page: Page, name: 'Policy' | 'Manual'): Promise<boolean> {
  const radio = main(page).getByRole('radio', { name, exact: true }).first();
  if ((await radio.count()) === 0 || (await discard(page).count()) === 0) return false;
  if (await radio.isChecked()) return true;
  await radio.press('Space');
  await apply(page).press('Enter');
  await expect(left(page)).toHaveText('No changes to apply.');
  await settled(page);
  return true;
}
/** What must be opened before a page shows its fields. */
async function open(page: Page, path: string): Promise<void> {
  if (path === 'treasury/securities' && (await main(page).getByRole('combobox', { name: 'Add a security to what the rule buys' }).count()) > 0 && (await main(page).getByLabel(/share of what the rule invests/).count()) === 1) {
    await main(page).getByRole('combobox', { name: 'Add a security to what the rule buys' }).press('Enter');
    await expect(page.locator('[role="option"]:focus')).toHaveCount(1);
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option').nth(1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(main(page).getByLabel(/share of what the rule invests/)).toHaveCount(2);
  }
  const amend = main(page).getByRole('checkbox', { name: /amended business plan/ });
  if (path === 'risk/applications' && (await amend.count()) > 0 && !(await amend.isChecked())) await amend.press('Space');
  if (path === 'customers/fees' && (await main(page).locator(PERCENTS).count()) === 0) {
    const kind = main(page).getByRole('combobox', { name: 'The kind of account whose schedule is shown' });
    if ((await kind.count()) === 0) return;
    await kind.press('Enter');
    await expect(page.locator('[role="option"]:focus')).toHaveCount(1);
    await page.keyboard.press('End');
    await expect(page.getByRole('option').last()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option')).toHaveCount(0);
  }
}

const PARTS = 2;
/** The fields each part finds, by page and by who decides. */
const FOUND: readonly Readonly<Record<string, number>>[] = [
  {
    'bank/liquidity': 5, 'lending/tiers': 115, 'lending/material-loans, Policy': 1, 'lending/material-loans, Manual': 1, 'lending/sales, Policy': 1, 'treasury/funding, Policy': 1, 'treasury/funding, Manual': 1,
    'marketing/overview, Policy': 1, 'marketing/overview, Manual': 1, 'customers/fees, Policy': 1, 'customers/fees, Manual': 1, 'risk/cra': 2, 'risk/applications': 2,
  },
  {
    'bank/capital': 3, 'lending/pricing, Policy': 4, 'lending/credit-quality, Manual': 3, 'deposits/rates, Policy': 12, 'deposits/rates, Manual': 10, 'treasury/securities, Policy': 11, 'treasury/securities, Manual': 6,
    'treasury/rate-risk, Policy': 8, 'treasury/rate-risk, Manual': 6, 'network/offices, Policy': 1, 'risk/compliance, Policy': 6, 'risk/compliance, Manual': 5,
  },
];
for (let part = 0; part < PARTS; part++)
  test(`a percent of two decimals is kept and shown as typed, part ${String(part + 1)} of ${String(PARTS)}`, async ({ page }) => {
    test.setTimeout(170_000);
    const seen: Record<string, number> = {};
    await openBusinesses(page, 'partnered');
    // The rating on community reinvestment is decided with the compliance programs.
    if (part === 0) { await goTo(page, 'risk/compliance'); await put(page, 'Manual'); }
    // A ticket for a hedge is no setting: it is added to the month's orders and not applied.
    for (const path of PAGES.filter((one) => one !== 'treasury/hedges').filter((_, i) => i % PARTS === part)) {
      await goTo(page, path);
      for (const mode of ['Policy', 'Manual', null] as const) {
        if (mode === null ? (await main(page).getByRole('radio', { name: 'Manual', exact: true }).count()) > 0 : !(await put(page, mode))) continue;
        if ((await discard(page).count()) === 0) continue;
        await open(page, path);
        const name = `${path}${mode ? `, ${mode}` : ''}`, found = await main(page).locator(PERCENTS).count();
        if (found === 0) continue;
        // Drawn from the engine's answer again, once the page has been left.
        const again = async (typed: Typed) => {
          await goTo(page, path === 'plan/report' ? 'bank/capital' : 'plan/report');
          await goTo(page, path);
          await open(page, path);
          await expect.poll(() => figures(page), `${name}, drawn anew`).toEqual(typed);
        };
        await again(await fill(page, name, [0.55, 0.45], 2));
        if (path !== 'marketing/overview') await again((await fill(page, name, [0.25, 0.05], 1)));
        seen[name] = found;
      }
    }
    // Each page with such a field was tried, so one that no longer shows them is noticed.
    expect(seen).toEqual(FOUND[part]);
  });

test('a figure a rule reckoned stands in its field as a person would write it, and is changed by what is typed alone', async ({ page }) => {
  test.setTimeout(120_000);
  // What lending through partners called for in play (review of piece 3 B): the rule ran third-party risk at it.
  const engine = createEngine(bankConfig, { checkInvariants: false, assets: await marketAssets(false) }), game = engine.load(Buffer.from((await businessGame('partnered')).bytes, 'base64'));
  const ruled = 1.366330350785;
  expect(engine.submitDecisions(game, { modes: { compliance: 'policy' }, compliancePrograms: { thirdParty: ruled } }).ok).toBe(true);
  await prepare(page, { markets: true });
  await openSave(page, Buffer.from(engine.save(game, '2026-12-28T00:00:00.000Z')));
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  const box = (name: RegExp) => main(page).getByRole('textbox', { name }).first(), none = () => expect(left(page)).toHaveText('No changes to apply.'), changed = () => expect(left(page)).toContainText('Not yet in force');
  const anew = async (path: string) => { await goTo(page, 'plan/report'); await goTo(page, path); };
  await goTo(page, 'risk/compliance');
  const level = box(/^Third-party risk: level/);
  await expect(level).toHaveValue('136.63');
  await none();
  expect(await put(page, 'Manual')).toBe(true);
  await anew('risk/compliance');
  await expect(level).toHaveValue('136.63');
  await none();
  // To type what stands there changes nothing; another figure does.
  await level.fill('136.630');
  await none();
  await level.fill('136.6');
  await changed();
  await apply(page).press('Enter');
  await none();
  await expect(level).toHaveValue('136.6');
  // A beta and a life have as many decimals as they were typed with.
  await goTo(page, 'treasury/rate-risk');
  const [life, rising] = [box(/years deposits without a term are taken to stay$/), box(/share of a rise in the policy rate/)], typed = [String(Number((Number(await life.inputValue()) + 0.004).toFixed(3))), String(Number((Number(await rising.inputValue()) + 0.004).toFixed(3)))] as const;
  await life.fill(typed[0]);
  await changed();
  await rising.fill(typed[1]);
  await apply(page).press('Enter');
  await none();
  await anew('treasury/rate-risk');
  await expect(life).toHaveValue(typed[0]);
  await expect(rising).toHaveValue(typed[1]);
  // A budget set under a policy is the one marketing is taken back by hand with, in the same month too.
  await goTo(page, 'marketing/overview');
  expect(await put(page, 'Policy')).toBe(true);
  const budget = box(/^A year’s budget/);
  await budget.fill('0.145');
  await apply(page).press('Enter');
  await none();
  await main(page).getByRole('radio', { name: 'Manual', exact: true }).first().press('Space');
  const shown = await budget.inputValue();
  await apply(page).press('Enter');
  await none();
  await expect(budget).toHaveValue(shown);
  await anew('marketing/overview');
  await expect(budget).toHaveValue(shown);
});
