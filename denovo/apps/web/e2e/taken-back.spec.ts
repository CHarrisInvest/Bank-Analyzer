import { expect, test, type Page } from '@playwright/test';
import { bankConfig } from '@denovo/config';
import { createEngine, type DecisionPatch } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { businessGame } from './business-saves';
import { goTo } from './every-screen';
import { openSave, prepare } from './support';

/** Marketing taken back into the player's own hands: the page shows what was in force, and to set it puts in force what the page shows (26 §1; piece 3, review of round 1). */
const main = (page: Page) => page.getByRole('main'), discard = (page: Page) => main(page).getByRole('button', { name: 'Discard changes' }).first();
const apply = (page: Page) => discard(page).locator('xpath=following-sibling::button[1]'), none = (page: Page) => expect(discard(page).locator('xpath=preceding-sibling::p[1]')).toHaveText('No changes to apply.');
const radio = (page: Page, name: string) => main(page).getByRole('radio', { name, exact: true }).first();
const set = async (page: Page) => { await apply(page).press('Enter'); await none(page); };
const anew = async (page: Page, path: string) => { await goTo(page, 'plan/report'); await goTo(page, path); };

/** The partnered bank after a month of each of the decisions named, opened in the browser. */
async function open(page: Page, ...months: ((own: readonly number[]) => DecisionPatch)[]): Promise<void> {
  const engine = createEngine(bankConfig, { checkInvariants: false, assets: await marketAssets(false) }), game = engine.load(Buffer.from((await businessGame('partnered')).bytes, 'base64'));
  for (const patch of months) {
    expect(engine.submitDecisions(game, patch(engine.network(game)?.counties.map(({ county }) => county) ?? [])).ok).toBe(true);
    engine.advanceMonth(game);
  }
  await prepare(page, { markets: true });
  await openSave(page, Buffer.from(engine.save(game, '2026-12-28T00:00:00.000Z')));
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
}
/** The first county of the market data the bank has no office in. */
const beside = (own: readonly number[]): number => [0, 1, 2].find((county) => !own.includes(county)) ?? -1;

test('from a department head: no county beside the bank’s own, until one is named again', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, (own) => ({ modes: { marketing: 'manual' }, marketing: { focus: [beside(own)] } }), () => ({ modes: { marketing: 'delegated' } }));
  await goTo(page, 'marketing/overview');
  const named = main(page).getByRole('region', { name: 'Where it reaches' }).getByRole('row');
  // A department head reaches the bank's own counties and no other; a policy would reach the one the player named.
  await expect(named).toHaveCount(0);
  await radio(page, 'Policy').press('Space');
  await expect(named).toHaveCount(1);
  await radio(page, 'Manual').press('Space');
  await expect(named).toHaveCount(0);
  await set(page);
  await expect(named).toHaveCount(0);
  await anew(page, 'marketing/overview');
  await expect(named).toHaveCount(0);
  // Named again before it is set, it stays.
  await radio(page, 'Delegated').press('Space');
  await set(page);
  await radio(page, 'Manual').press('Space');
  await main(page).getByRole('combobox', { name: 'A county to reach beside the bank’s own' }).press('Enter');
  await expect(page.locator('[role="option"]:focus')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option').nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await main(page).getByRole('button', { name: 'Reach this county too' }).press('Enter');
  await expect(named).toHaveCount(1);
  await set(page);
  await anew(page, 'marketing/overview');
  await expect(named).toHaveCount(1);
});

for (const from of ['policy', 'delegated'] as const)
  test(`from the simple settings of ${from === 'policy' ? 'a policy' : 'a department head'}: the lines are kept, and spent where Advanced is chosen`, async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, () => ({ modes: { marketing: 'manual' }, marketing: { mode: 'advanced', lines: [{ channel: 'search', target: 'checking', monthly: 5000 }] } }), () => ({ modes: { marketing: from } }));
    const dollars = main(page).getByRole('textbox', { name: 'Line 1: dollars a month' }), back = async (path: string) => { await anew(page, path); await radio(page, from === 'policy' ? 'Policy' : 'Delegated').press('Space'); await set(page); await radio(page, 'Manual').press('Space'); };
    // What was in force is the simple settings, and so they are shown and set.
    await goTo(page, 'marketing/overview');
    await radio(page, 'Manual').press('Space');
    await expect(radio(page, 'Simple')).toBeChecked();
    const budget = main(page).getByRole('textbox', { name: /^A year’s budget/ }), shown = await budget.inputValue();
    await set(page);
    await anew(page, 'marketing/overview');
    await expect(radio(page, 'Simple')).toBeChecked();
    await expect(budget).toHaveValue(shown);
    // Advanced, chosen before it is set, is what is set, and the line is there.
    await back('marketing/overview');
    await radio(page, 'Advanced').press('Space');
    await set(page);
    await anew(page, 'marketing/planner');
    await expect(radio(page, 'Advanced')).toBeChecked();
    await expect(dollars).toHaveValue('5000');
    // The planner starts from the same, and keeps a line changed in the month too.
    await dollars.fill('6000');
    await set(page);
    await back('marketing/planner');
    await expect(radio(page, 'Simple')).toBeChecked();
    await expect(dollars).toHaveValue('6000');
    await set(page);
    await anew(page, 'marketing/planner');
    await expect(radio(page, 'Simple')).toBeChecked();
    await expect(dollars).toHaveValue('6000');
    await back('marketing/planner');
    await radio(page, 'Advanced').press('Space');
    await set(page);
    await anew(page, 'marketing/planner');
    await expect(radio(page, 'Advanced')).toBeChecked();
    await expect(dollars).toHaveValue('6000');
  });

test('a life of deposits the house reckoned is told in the change list as its field says it', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await goTo(page, 'treasury/rate-risk');
  if (!(await radio(page, 'Manual').isChecked())) await radio(page, 'Manual').press('Space');
  const life = main(page).getByRole('textbox', { name: /^Household savings.*years deposits without a term are taken to stay$/ });
  await expect(life).toHaveValue('6.67');
  await life.fill('5');
  await set(page);
  await page.getByRole('button', { name: 'Continue', exact: true }).first().press('Enter');
  await expect(page.getByRole('button', { name: /^Changes/ }).first()).toBeEnabled();
  await page.getByRole('button', { name: /^Changes/ }).first().press('Enter');
  const row = page.getByRole('dialog').getByRole('row', { name: /taken to stay/ });
  await expect(row).toHaveCount(1);
  expect(await row.getByRole('cell').allInnerTexts()).toEqual(expect.arrayContaining(['6.67 years', '5 years']));
});
