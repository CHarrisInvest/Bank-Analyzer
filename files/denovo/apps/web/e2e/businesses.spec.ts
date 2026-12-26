import { expect, test } from '@playwright/test';
import { businessesUi } from '@denovo/config';
import { existingBank } from './opening';
import { rail, walkSection } from './support';

const { lines } = businessesUi;

test('walks the section by keyboard, and lists every line of business with what the bank has of it', async ({ page }) => {
  await existingBank(page);
  await walkSection(page, 'Businesses', ['Catalog', 'Active businesses'], ['Catalog', 'Active businesses']);
  // After Treasury in the rail, with who decides on staff beside it.
  const sections = await page.getByRole('navigation', { name: 'Sections' }).getByRole('link').allTextContents();
  const at = sections.findIndex((name) => name.startsWith('Businesses'));
  expect(sections[at - 1]).toMatch(/^Treasury/);

  // A new bank has none, and is shown what it could enter.
  await expect(page.getByText('The bank lends and takes deposits, and has no other business yet.')).toBeVisible();
  await page.getByRole('link', { name: 'See the lines of business it could enter' }).press('Enter');
  const catalog = page.getByRole('region', { name: 'Lines of business' });
  for (const line of Object.values(lines)) await expect(catalog.getByRole('rowheader', { name: `${line.name} ${line.what}`, exact: true })).toBeVisible();
  await expect(catalog.getByRole('row')).toHaveCount(1 + businessesUi.families.length + Object.keys(lines).length);
  await expect(catalog.getByRole('row', { name: /^Sweeps/ })).toContainText('Part of Treasury management');
  await expect(catalog.getByRole('row', { name: /^Broker-dealer/ }).last()).toContainText('Hire a team from a competitor');
  await expect(catalog.getByRole('cell', { name: 'None', exact: true })).toHaveCount(Object.keys(lines).length);
  // Nothing on the page is a key of the engine, a joined phrase or an arrow.
  expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_]|undefined|\b[a-z]+[A-Z]\w*/);
});

test('leads from a product that opens with a business to its line in the catalog', async ({ page }) => {
  await existingBank(page);
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Opens with the Mortgage warehouse lending business' }).press('Enter');
  await expect(page).toHaveTitle(/^Catalog, Businesses/);
  const asked = page.getByRole('rowheader', { name: new RegExp(`^${lines['warehouse_lending']?.name}`) });
  await expect(asked).toBeFocused();
  await expect(asked).toBeInViewport();
  await expect(asked).toHaveAttribute('aria-current', 'true');
  await page.goBack();
  await expect(page).toHaveTitle(/^Products, Lending/);

  await rail(page, 'Deposits').click();
  await page.getByRole('link', { name: 'Opens with Health savings custody' }).click();
  await expect(page.getByRole('rowheader', { name: /^Health savings custody/ })).toBeFocused();
});

test('says so where there is no such business, and leads back', async ({ page }) => {
  await existingBank(page);
  await page.evaluate(() => {
    location.hash = '#/play/businesses/line/7';
  });
  await expect(page.getByRole('heading', { name: 'No such business' })).toBeVisible();
  // The page keeps its section and its tab marked.
  await expect(page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Active businesses' })).toHaveAttribute('aria-current', 'true');
  await page.getByRole('link', { name: 'Go to the bank’s businesses' }).press('Enter');
  await expect(page).toHaveTitle(/^Active businesses, Businesses/);
});
