import { expect, test, type Page } from '@playwright/test';
import { addOnsUi, businessesUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { rail } from './support';

/** The trees of add-ons: what each step stands on, what stops it, and where it is taken up (Stage 35, C1). */
const nameOf = (step: string) => addOnsUi.steps[step]?.name ?? businessesUi.lines[step]?.name ?? '';
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const trees = (page: Page) => page.getByRole('region', { name: 'Trees of add-ons' });
const detail = (page: Page, step: string) => page.getByRole('region', { name: nameOf(step), exact: true });
async function toAddOns(page: Page) {
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Add-ons', exact: true }).press('Enter');
  await expect(page).toHaveTitle(/^Add-ons, Businesses/);
}
const choose = (page: Page, step: string) => trees(page).getByRole('button', { name: nameOf(step), exact: true }).press('Enter');

test('tells an add-on stopped by the business it stands on, and leads to that one', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await toAddOns(page);
  const list = trees(page), steps = Object.keys(addOnsUi.steps);
  await expect(list.getByRole('status')).toHaveText(`${steps.length} of ${steps.length} steps`);
  await expect(list.getByRole('row')).toHaveCount(1 + addOnsUi.trees.length + steps.length);
  await plain(page);

  await choose(page, 'lockbox');
  const lockbox = detail(page, 'lockbox');
  await expect(lockbox).toContainText('The bank cannot take it up now. This must be mended first.');
  await expect(lockbox.getByRole('listitem').filter({ hasText: 'It needs treasury management at work first.' })).toBeVisible();
  await expect(lockbox).toContainText('Each month, beside its people');
  await expect(lockbox.getByRole('row', { name: /^Treasury management Not there yet, and must be at work first$/ })).toBeVisible();
  // From the list to the detail and back, by the keyboard; then to the step it stands on, which is open.
  await lockbox.getByRole('button', { name: 'Back to the list' }).press('Enter');
  await expect(list.getByRole('button', { name: 'Lockbox', exact: true })).toBeFocused();
  await lockbox.getByRole('table').getByRole('link', { name: 'Treasury management' }).press('Enter');
  await expect(list.getByRole('rowheader', { name: 'Treasury management', exact: true })).toBeFocused();
  await expect(list.getByRole('rowheader', { name: 'Treasury management', exact: true })).toBeInViewport();
  await expect(detail(page, 'treasury')).toContainText('Open now. Nothing stands in the way of proposing it this month.');
  await expect(detail(page, 'treasury').getByRole('link', { name: 'Start Treasury management: build it' })).toHaveAttribute('href', '#/play/businesses/start/treasury?way=build');

  // By tree, and what is open alone.
  await list.getByRole('combobox', { name: 'Tree' }).press('Enter');
  await page.getByRole('option', { name: 'Trust', exact: true }).press('Enter');
  await expect(list.getByRole('status')).toHaveText(`6 of ${steps.length} steps`);
  await list.getByRole('checkbox', { name: 'Only what the bank could take up now' }).press('Space');
  await expect(list.getByRole('status')).toHaveText(`1 of ${steps.length} steps`);
  await expect(list.getByRole('button', { name: 'Trust department', exact: true })).toBeVisible();
});

test('starts an add-on from its tree, on the business that is at work', async ({ page }) => {
  test.setTimeout(90_000);
  const game = await openBusinesses(page, 'desks');
  await toAddOns(page);
  // One that may be started, and does nothing without another, says so in its row and in full.
  await choose(page, 'internationalWire');
  await expect(trees(page).getByRole('row', { name: /^International wires / })).toContainText('Domestic wires (idle until it is there)');
  await expect(detail(page, 'internationalWire')).toContainText('It would do nothing until this is there too: Domestic wires.');
  await choose(page, 'lockbox');
  await expect(detail(page, 'lockbox')).toContainText('Open now.');
  await expect(detail(page, 'lockbox').getByRole('row', { name: /^Treasury management In place$/ })).toBeVisible();
  await detail(page, 'lockbox').getByRole('link', { name: 'Start Lockbox: with an outside company' }).press('Enter');
  await expect(page).toHaveTitle(/^Start Lockbox, Businesses/);
  for (const step of ['terms', 'approvals and dates', 'projection', 'review']) await page.getByRole('button', { name: new RegExp(`^Next: ${step}`) }).press('Enter');
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for/ })).toBeVisible();
  await toAddOns(page);
  await choose(page, 'lockbox');
  await expect(detail(page, 'lockbox')).toContainText('On its way.');
  await expect(detail(page, 'lockbox').getByRole('link', { name: 'Go to Lockbox' })).toHaveAttribute('href', `#/play/businesses/line/${game.businesses.next}`);
  await detail(page, 'lockbox').getByRole('link', { name: 'Go to Lockbox' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toBeVisible();
});

test('tells a step that is a change of terms from a business of its own, and leads to where those terms are', async ({ page }) => {
  await openBusinesses(page, 'referring');
  await toAddOns(page);
  // The next step of a business at work is a new agreement for it: its page is where that is.
  await choose(page, 'merchantIso');
  const agent = detail(page, 'merchantIso');
  await expect(agent).toContainText('Open now.');
  await expect(agent).toContainText('It is a new agreement with the card processor.');
  await expect(agent.getByRole('row', { name: /^Referrals to a processor In place$/ })).toBeVisible();
  await expect(detail(page, 'merchantIso').getByRole('link', { name: 'Go to Merchant services in the bank' })).toBeVisible();
  // The step after that waits for it.
  await choose(page, 'merchantOwn');
  await expect(detail(page, 'merchantOwn').getByRole('listitem').filter({ hasText: 'It stands on another step: Sales agent of a processor.' }).getByRole('link', { name: 'Go to Sales agent of a processor' })).toBeVisible();
  // A part of an agreement not signed yet says whose it is, and that it cannot be added later.
  await choose(page, 'brokerSweep');
  await expect(detail(page, 'brokerSweep')).toContainText('It is settled as that is signed, and cannot be added to an agreement already signed.');
  await choose(page, 'mortgageAgencies');
  await detail(page, 'mortgageAgencies').getByRole('link', { name: 'Start Mortgage banking: build it' }).press('Enter');
  await expect(page).toHaveTitle(/^Start Mortgage banking, Businesses/);
  // An approval is asked for on its own page.
  await toAddOns(page);
  await choose(page, 'sbaLender');
  await detail(page, 'sbaLender').getByRole('link', { name: 'Go to Programs under Lending' }).press('Enter');
  await expect(page).toHaveTitle(/^Programs, Lending/);
});

test('leads a bank with no merchant business to the referral its later steps begin with', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await toAddOns(page);
  await expect(trees(page).getByRole('row', { name: /^Sales agent of a processor / })).toContainText('After the step before it');
  await choose(page, 'merchantIso');
  await detail(page, 'merchantIso').getByRole('link', { name: 'Start with Referrals to a processor' }).press('Enter');
  await expect(trees(page).getByRole('rowheader', { name: 'Referrals to a processor', exact: true })).toBeFocused();
  await detail(page, 'merchantReferral').getByRole('link', { name: 'Start Merchant services in the bank: with an outside company' }).press('Enter');
  await expect(page).toHaveTitle(/^Start Merchant services in the bank, Businesses/);
});

test('leads from the business of a tree to its page, and from the catalog to the tree', async ({ page }) => {
  const game = await openBusinesses(page, 'referring');
  await toAddOns(page);
  await choose(page, 'merchantReferral');
  await expect(detail(page, 'merchantReferral')).toContainText('At work.');
  await detail(page, 'merchantReferral').getByRole('link', { name: 'Go to Merchant services in the bank' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toBeVisible();
  await goToBusiness(page, game, 'merchant');
  await rail(page, 'Businesses').click();
  await page.getByRole('region', { name: 'Lines of business' }).getByRole('button', { name: 'Custody', exact: true }).press('Enter');
  await page.getByRole('link', { name: 'See its place among the add-ons' }).press('Enter');
  await expect(trees(page).getByRole('rowheader', { name: 'Custody', exact: true })).toBeFocused();
  await expect(detail(page, 'custody')).toContainText('It needs the trust department at work first.');
});
