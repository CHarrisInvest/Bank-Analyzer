import { expect, test } from '@playwright/test';
import { businessesUi, lineProductsUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { rail, walkPage } from './support';

/** The screens outside Businesses that its lines touch, and what the section says of itself the first time (Stage 35, E13). */
const { introduction, states } = lineProductsUi;
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const PLAIN = /[·→_]|undefined|\bNaN\b|\b[a-z]+[A-Z]\w*/;

test('tells what a business is on the first visit alone, over no page, and again when asked by keyboard', async ({ page }) => {
  await existingBank(page);
  const told = page.getByRole('region', { name: introduction.title, exact: true }), ask = page.getByRole('button', { name: `${introduction.ask} ${introduction.about}` });
  await expect(ask).toHaveCount(0);
  await rail(page, 'Businesses').press('Enter');
  await expect(told).toBeVisible();
  for (const { asks, means } of introduction.questions) {
    await expect(told.getByRole('term').filter({ hasText: asks })).toBeVisible();
    await expect(told.getByRole('definition').filter({ hasText: means })).toBeVisible();
  }
  // The page is there under it, and can be used while it stands: nothing is hidden or held back.
  await expect(ask).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('region', { name: 'Lines of business' }).getByRole('button', { name: nameOf('treasury'), exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: nameOf('treasury'), exact: true })).toBeVisible();
  await told.getByRole('button', { name: introduction.close }).press('Enter');
  await expect(told).toHaveCount(0);
  await expect(ask).toBeFocused();
  await expect(ask).toHaveAttribute('aria-expanded', 'false');
  // Neither another page, nor coming back, nor opening the bank again shows it unasked.
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Add-ons', exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: 'Trees of add-ons' })).toBeVisible();
  await expect(told).toHaveCount(0);
  await rail(page, 'Home').press('Enter');
  await rail(page, 'Businesses').press('Enter');
  await expect(page.getByRole('region', { name: 'Lines of business' })).toBeVisible();
  await expect(told).toHaveCount(0);
  await ask.press('Enter');
  await expect(told).toBeInViewport();
  // The next stop of the keyboard is the way to close it.
  await page.keyboard.press('Tab');
  await expect(told.getByRole('button', { name: introduction.close })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(ask).toBeFocused();
});

test('names the line a loan or an account comes with as the catalog does, what it adds and whether the bank has it', async ({ page }) => {
  await openBusinesses(page, 'payments');
  await rail(page, 'Lending').click();
  const loans = page.getByRole('region', { name: 'With a line of business' });
  await expect(loans.getByRole('row')).toHaveCount(9);
  await expect(loans.getByRole('row', { name: /^Fund subscription lines/ })).toContainText(`Comes with ${nameOf('fund_finance')}.`);
  await expect(loans.getByRole('row', { name: /^Fund subscription lines/ })).toContainText(states.none);
  await expect(loans.getByRole('checkbox')).toHaveCount(0);
  await walkPage(page, 'Products', true);
  expect(await page.getByRole('main').innerText()).not.toMatch(PLAIN);
  await rail(page, 'Deposits').click();
  const accounts = page.getByRole('region', { name: 'Accounts the bank offers' }), sweeps = accounts.getByRole('row', { name: /^Commercial sweep accounts/ });
  await expect(sweeps).toContainText(states.proposed);
  await walkPage(page, 'Products and rates', true);
  await sweeps.getByRole('link', { name: nameOf('sweep'), exact: true }).press('Enter');
  await expect(page.getByRole('rowheader', { name: new RegExp(`^${nameOf('sweep')} `) })).toBeFocused();
  await expect(page.getByRole('row', { name: new RegExp(`^${nameOf('sweep')} `) })).toContainText('Proposed');
  await expect(page.getByRole('region', { name: nameOf('sweep'), exact: true })).toContainText('The bank has proposed this business.');
});

test('adds up the credit table with loans to community development funds, and sets their level beside what is on the books', async ({ page }) => {
  await openBusinesses(page, 'lendingToFunds');
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Credit quality', exact: true }).click();
  await expect(page.getByRole('region', { name: 'By loan type' }).getByRole('row', { name: /Community development loans/ })).toContainText('$250K');
  await rail(page, 'Risk').click();
  await page.getByRole('link', { name: 'CRA', exact: true }).click();
  const table = page.getByRole('table', { name: /^Community development: what is set/ });
  await expect(table.getByRole('row', { name: /^The level set, in force 100% / })).toBeVisible();
  await expect(table.getByRole('row', { name: /^On the books: loans, deposits and tax credit funds \d+% \$750K$/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /^What counts for the rating 100% / })).toBeVisible();
  await walkPage(page, 'CRA', true);
  await page.getByRole('link', { name: nameOf('communityDesk'), exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: nameOf('communityDesk'), exact: true })).toContainText('The bank has this business.');
});

test('says whose customers stand in the bank’s own figures', async ({ page }) => {
  await openBusinesses(page, 'issuing');
  await rail(page, 'Customers').click();
  await page.getByRole('link', { name: 'Cross-sell', exact: true }).click();
  const held = page.getByRole('region', { name: 'What each kind holds of what it is offered' });
  await expect(held).toContainText(`Credit cards counts those who hold a card of ${nameOf('agentCards')} and of ${nameOf('ownCards')}.`);
});

test('counts the people of the bank’s own desks at the head office, and leads to their lines', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await rail(page, 'Network').click();
  await page.getByRole('link', { name: 'Facilities and HQ', exact: true }).click();
  await expect(page.getByRole('region', { name: 'The head office', exact: true })).toContainText('The people of the bank’s own lines of business work here too');
  await page.getByRole('region', { name: 'The head office', exact: true }).getByRole('link', { name: nameOf('treasury'), exact: true }).press('Enter');
  await expect(page.getByRole('rowheader', { name: new RegExp(`^${nameOf('treasury')} `) })).toBeFocused();
});
