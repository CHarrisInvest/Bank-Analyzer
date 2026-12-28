import { expect, test, type Page } from '@playwright/test';
import { insurerUi, poolsUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { holdBack, letThrough, waiting, wired } from './wire';

/** What a form says of itself once its order has been signed and something is changed after it: what stands in it and is not signed is said to be, and Continue asks. */
const form = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first(), signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
const field = (page: Page, name: string) => form(page).getByRole('textbox', { name }), month = (page: Page) => page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
const forward = (page: Page) => page.getByRole('button', { name: 'Continue', exact: true }), asks = (page: Page) => page.getByRole('dialog', { name: 'Changes on this screen are not in force' });

test.setTimeout(120_000);

test('cover against storms signed and withdrawn stands in its form as not in force, Continue asks, and the month played without it buys none', async ({ page }) => {
  const game = await openBusinesses(page, 'insured');
  await goToBusiness(page, game, 'insurer');
  const cover = insurerUi.insurer.orders.cover, buys = form(page).getByRole('button', { name: cover.sign });
  await form(page).getByRole('radio', { name: cover.name }).click();
  await field(page, 'Kept of each storm').fill('500000');
  await field(page, 'Borne over that, up to').fill('2000000');
  await form(page).getByRole('button', { name: 'Reinsurer 2' }).press('Enter');
  // What it would do is worked out first, and only then can it be signed.
  await expect(form(page)).toContainText('Reinsurer 2 would bear what each storm costs over $500K');
  await buys.press('Enter');
  await expect(signed(page)).toContainText('Buy cover against storms.');
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(signed(page).getByRole('button', { name: /^Withdraw/ })).toHaveCount(0);
  await expect(field(page, 'Kept of each storm')).toHaveValue('500000');
  await expect(form(page)).toContainText('Not yet in force.');
  await expect(buys).toBeEnabled();
  const was = (await month(page).textContent()) ?? '';
  await forward(page).click();
  await expect(asks(page)).toContainText(`Continuing now plays ${was}, with only what you have applied.`);
  await asks(page).getByRole('button', { name: 'Continue anyway' }).click();
  await expect(month(page)).not.toHaveText(was);
  await expect(page.getByRole('region', { name: insurerUi.insurer.cover.title })).not.toContainText('bears what each storm costs over');
});

test('a figure out of bounds typed once an order is signed is a change, cannot be signed, and is asked about', async ({ page }) => {
  await wired(page);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'equipment');
  const pace = field(page, poolsUi.topics.leasePace.label), sign = form(page).getByRole('button', { name: poolsUi.orders.leaseTerms.apply });
  await pace.fill('50');
  await holdBack(page, 'familyView');
  await sign.press('Enter');
  await expect(form(page).getByRole('status').filter({ hasText: /^Signed for / })).toBeVisible();
  await expect.poll(() => waiting(page, 'familyView')).toBeGreaterThan(0);
  // Typed after the order is taken, on a page still drawn from the answer before.
  await pace.fill('120');
  await expect(form(page).getByRole('alert').first()).toBeVisible();
  await expect(sign).toBeDisabled();
  const was = (await month(page).textContent()) ?? '';
  await forward(page).click();
  await expect(asks(page)).toBeVisible();
  await asks(page).getByRole('button', { name: 'Go back to the changes' }).click();
  await expect(month(page)).toHaveText(was);
  await expect(pace).toHaveValue('120');
  await form(page).getByRole('button', { name: 'Discard changes' }).press('Enter');
  await expect(form(page)).toContainText('No changes to apply.');
});

test('a launch the engine refuses keeps what was drawn up: it is said, Continue asks, and the one signed before it stands alone', async ({ page }) => {
  await wired(page);
  await openBusinesses(page, 'lenders');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/treasury?way=partner'; });
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  const sign = page.getByRole('button', { name: 'Sign the proposal' }), steps = page.getByRole('list', { name: 'Steps' }), told = page.getByRole('dialog');
  // The first is taken, and the page has not heard of it: a second for the same line is refused.
  await holdBack(page, 'businesses', 'businessCatalog');
  await sign.press('Enter');
  await expect.poll(() => waiting(page, 'businesses')).toBeGreaterThan(0);
  await steps.getByRole('button', { name: /Terms$/ }).press('Enter');
  const field = page.getByRole('main').getByRole('textbox').first(), typed = String(Number((await field.inputValue()).replaceAll(',', '')) - 1);
  await field.fill(typed);
  for (const step of ['approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  await sign.press('Enter');
  await expect(told).toContainText('The change was not accepted.');
  await page.keyboard.press('Escape');
  await expect(told).toHaveCount(0);
  await steps.getByRole('button', { name: /Terms$/ }).press('Enter');
  await expect.poll(async () => (await field.inputValue()).replaceAll(',', '')).toBe(typed);
  const was = (await month(page).textContent()) ?? '';
  await forward(page).click();
  await expect(asks(page)).toBeVisible();
  await asks(page).getByRole('button', { name: 'Go back to the changes' }).click();
  await expect(month(page)).toHaveText(was);
  await holdBack(page);
  for (let left = 1; left > 0; left = await page.evaluate(() => window.wire.held.length)) await letThrough(page, 'first');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeVisible();
  await page.evaluate(() => { location.hash = '#/play/home'; });
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(told.getByRole('button', { name: /^Withdraw the order/ })).toHaveCount(1);
});
