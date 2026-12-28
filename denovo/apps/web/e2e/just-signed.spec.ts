import { expect, test, type Page } from '@playwright/test';
import { poolsUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { holdBack, letThrough, waiting, wired } from './wire';

/** The moment after an order is signed: the engine has it and the page is still drawn from the answer before. What was signed is no change left unsigned, and Continue plays on; what is changed then is one, and is asked about. The engine's next answer is held back, so that the moment lasts. */
const words = poolsUi, banner = (page: Page) => page.getByRole('banner'), form = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const said = (page: Page) => form(page).getByRole('status').filter({ hasText: /^Signed for / }), held = (page: Page) => page.getByRole('dialog', { name: 'Changes on this screen are not in force' });
const hand = (page: Page) => form(page).getByRole('button', { name: words.orders.poolHandover.apply }), discard = (page: Page) => form(page).getByRole('button', { name: 'Discard changes' });
const forward = (page: Page) => page.getByRole('button', { name: 'Continue', exact: true });
const month = (page: Page) => banner(page).getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
/** Continue plays the month: nothing is asked. */
async function plays(page: Page) {
  const was = (await month(page).textContent()) ?? '';
  await forward(page).click();
  await expect(month(page)).not.toHaveText(was);
  await expect(held(page)).toHaveCount(0);
}
/** Continue asks first, and the month stays. */
async function asks(page: Page, apply: string) {
  const was = (await month(page).textContent()) ?? '';
  await forward(page).click();
  await expect(held(page)).toContainText(`Select ${apply} to put them in force.`);
  await held(page).getByRole('button', { name: 'Go back to the changes' }).click();
  await expect(held(page)).toHaveCount(0);
  await expect(month(page)).toHaveText(was);
}
/** Everything held back comes in, in its order, and whatever comes after it. */
async function release(page: Page) {
  await holdBack(page);
  await page.evaluate(() => { setInterval(() => { while (window.wire.held.length > 0) window.wire.held.shift()?.deliver(); }, 10); });
}
async function company(page: Page, at: number): Promise<string> {
  await form(page).getByRole('combobox', { name: 'Company' }).click();
  const one = page.getByRole('option').nth(at), name = await one.innerText();
  await one.click();
  await expect(page.getByRole('option')).toHaveCount(0);
  return name;
}
/** Loans sold in an issue, by a business that winds down: its form draws up the handing over of its collecting by itself, and nothing else is open. */
async function winding(page: Page) {
  await wired(page);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'securitization');
  await form(page).getByRole('button', { name: 'Choose all that may go in' }).press('Enter');
  await form(page).getByRole('button', { name: words.orders.issue.apply }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await plays(page);
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await plays(page);
  await expect(hand(page)).toBeEnabled();
}
const served = (page: Page) => page.getByRole('region', { name: 'Its agreement and room' });

test.setTimeout(120_000);

test('an order just signed is no change left unsigned: Continue plays on, whatever the form draws up by itself', async ({ page }) => {
  await winding(page);
  const { apply } = words.orders.poolHandover;
  // Unsigned, it is asked about.
  await asks(page, apply);
  await holdBack(page, 'familyView');
  await hand(page).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for .*: Hand over the collecting\./);
  await expect(form(page)).toContainText('No changes to apply.');
  await expect(hand(page)).toBeDisabled();
  await plays(page);
  await release(page);
  await expect(served(page)).toContainText('Loan servicer 1');
  await expect(hand(page)).toHaveCount(0);
  await plays(page);
});

test('what is changed once an order is signed is asked about: discarded, refused, and drawn up again after a withdrawal', async ({ page }) => {
  await winding(page);
  const { apply } = words.orders.poolHandover;
  await holdBack(page, 'familyView');
  await hand(page).press('Enter');
  await expect(said(page)).toBeVisible();
  await company(page, 1);
  await expect(form(page)).toContainText(`Not yet in force. Select ${apply}`);
  await asks(page, apply);
  // The engine has an order for the month and takes no other: what it refused is still a change.
  await hand(page).press('Enter');
  await expect(page.getByRole('dialog')).toContainText('The change was not accepted.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await asks(page, apply);
  // Back to the company that was signed, nothing is left to sign.
  await company(page, 0);
  await expect(form(page)).toContainText('No changes to apply.');
  await release(page);
  await expect(hand(page)).toHaveCount(0);
  // Withdrawn, the form is as unsigned as it was before.
  const signed = page.getByRole('region', { name: /^Signed for / });
  await signed.getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(hand(page)).toBeEnabled();
  await asks(page, apply);
  // Signed again, with the answer not held back, it stands and the month is played.
  await hand(page).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await plays(page);
  await expect(served(page)).toContainText('Loan servicer 1');
});

test('what is changed while the engine answers is kept, and asked about', async ({ page }) => {
  await winding(page);
  const { apply } = words.orders.poolHandover;
  await holdBack(page, 'submitDecisions', 'familyView');
  await hand(page).press('Enter');
  await expect.poll(() => waiting(page, 'submitDecisions')).toBe(1);
  // Not yet taken by the engine, it may still be refused.
  await asks(page, apply);
  const other = await company(page, 1);
  await letThrough(page, 'first');
  await expect(said(page)).toBeVisible();
  await expect(form(page).getByRole('combobox', { name: 'Company' })).toHaveText(other);
  await expect(discard(page)).toBeEnabled();
  await asks(page, apply);
  await release(page);
  await expect(hand(page)).toHaveCount(0);
  await plays(page);
});

test('terms typed as the engine answers stay in their fields, and those of the month after are asked about', async ({ page }) => {
  await wired(page);
  const game = await openBusinesses(page, 'lessor');
  await goToBusiness(page, game, 'equipment');
  const pace = form(page).getByRole('textbox', { name: words.topics.leasePace.label }), { apply } = words.orders.leaseTerms, sign = form(page).getByRole('button', { name: apply });
  await pace.fill('50');
  await holdBack(page, 'submitDecisions', 'familyView');
  await sign.press('Enter');
  await expect.poll(() => waiting(page, 'submitDecisions')).toBe(1);
  // A figure out of bounds is a change too.
  await pace.fill('120');
  await letThrough(page, 'first');
  await expect(said(page)).toBeVisible();
  await expect(pace).toHaveValue('120');
  await asks(page, apply);
  await discard(page).press('Enter');
  await expect(form(page)).toContainText('No changes to apply.');
  await pace.fill('40');
  await asks(page, apply);
  await discard(page).press('Enter');
  await plays(page);
  await release(page);
  await expect(pace).toHaveValue('50');
  await pace.fill('60');
  await asks(page, apply);
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  // Left and come back to, nothing is drafted.
  await page.goBack();
  await plays(page);
});

test('a launch just signed is no draft: Continue plays on and leaving asks nothing, until a term of it is changed', async ({ page }) => {
  await wired(page);
  await openBusinesses(page, 'lenders');
  const next = (step: string) => page.getByRole('button', { name: `Next: ${step}`, exact: true }), sign = page.getByRole('button', { name: 'Sign the proposal' }), leaving = page.getByRole('dialog', { name: 'Leave without signing?' });
  const catalog = page.getByRole('link', { name: /^Go back to .* in the catalog$/ }), signedAt = page.getByRole('heading', { name: 'The proposal is signed' });
  await page.evaluate(() => { location.hash = '#/play/businesses/start/treasury?way=partner'; });
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await next(step).press('Enter');
  await asks(page, 'Sign the proposal');
  await catalog.press('Enter');
  await expect(leaving).toBeVisible();
  await leaving.getByRole('button', { name: 'Stay on this screen' }).click();
  await holdBack(page, 'submitDecisions', 'businesses', 'businessCatalog');
  await sign.press('Enter');
  await expect.poll(() => waiting(page, 'submitDecisions')).toBe(1);
  await asks(page, 'Sign the proposal');
  await letThrough(page, 'first');
  // The page still shows the steps: it has not heard that there is a business.
  await expect.poll(() => waiting(page, 'businesses')).toBeGreaterThan(0);
  await expect(signedAt).toHaveCount(0);
  await page.getByRole('list', { name: 'Steps' }).getByRole('button', { name: /Terms$/ }).press('Enter');
  const field = page.getByRole('main').getByRole('textbox').first();
  await field.fill(String(Number((await field.inputValue()).replaceAll(',', '')) + 1));
  await asks(page, 'Sign the proposal');
  await page.getByRole('button', { name: 'Go back to the terms proposed' }).press('Enter');
  await catalog.press('Enter');
  await expect(leaving).toHaveCount(0);
  await expect(page).toHaveURL(/catalog/);
  await release(page);
  await plays(page);
});

test('a launch just signed is played by Continue at once', async ({ page }) => {
  await wired(page);
  await openBusinesses(page, 'lenders');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/treasury?way=partner'; });
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  await holdBack(page, 'businesses', 'businessCatalog');
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect.poll(() => waiting(page, 'businesses')).toBeGreaterThan(0);
  await plays(page);
  await release(page);
  await expect(page.getByRole('link', { name: /^Go to the page of / })).toBeVisible();
});
