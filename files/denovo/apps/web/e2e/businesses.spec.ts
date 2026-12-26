import { expect, test } from '@playwright/test';
import { bankConfig, businessesUi } from '@denovo/config';
import { bench } from '../../../packages/sim/bin/capital-markets';
import { goToBusiness, openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { fixtureAssets, openSave, prepare, rail, walkSection } from './support';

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
  await expect(catalog.getByRole('row', { name: /^Broker-dealer/ }).last()).toContainText('Hire away a team');
  await expect(catalog.getByRole('cell', { name: 'None', exact: true })).toHaveCount(Object.keys(lines).length);
  // Nothing on the page is a key of the engine, a joined phrase or an arrow.
  expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_]|undefined|\b[a-z]+[A-Z]\w*/);
});

test('leads from a product that opens with a business to its line in the catalog', async ({ page }) => {
  await existingBank(page);
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Mortgage warehouse lending', exact: true }).press('Enter');
  await expect(page).toHaveTitle(/^Catalog, Businesses/);
  const asked = page.getByRole('rowheader', { name: new RegExp(`^${lines['warehouse_lending']?.name}`) });
  await expect(asked).toBeFocused();
  await expect(asked).toBeInViewport();
  await expect(asked).toHaveAttribute('aria-current', 'true');
  // Only the list has moved: the bar over it stays whole.
  await expect(page.getByRole('banner')).toBeInViewport({ ratio: 1 });
  await page.goBack();
  await expect(page).toHaveTitle(/^Products, Lending/);

  await rail(page, 'Deposits').click();
  await page.getByRole('link', { name: 'Health savings custody', exact: true }).click();
  await expect(page.getByRole('rowheader', { name: /^Health savings custody/ })).toBeFocused();
});

test('gives a business at work its own page, from the list and from the catalog', async ({ page }) => {
  test.setTimeout(60_000);
  const b = bench(bankConfig, true, await fixtureAssets());
  const game = b.working();
  const id = game.businesses.cases[0]?.id ?? 0;
  const name = lines['muniDealer']?.name ?? '';
  await prepare(page);
  await openSave(page, Buffer.from(b.engine.save(game, '2026-12-16T00:00:00.000Z')));
  await rail(page, 'Businesses').click();
  await page.getByRole('row', { name: new RegExp(`^${name}`) }).getByRole('link', { name: new RegExp(`^Open.*${name}$`) }).press('Enter');
  await expect(page).toHaveTitle(`${name}, Businesses – ${game.setup.bankName} – De Novo`);
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  const answers = page.getByRole('region', { name: 'Can it do business' });
  for (const asks of ['Allowed', 'Funded', 'Staffed', 'Working', 'Room for more']) await expect(answers.getByRole('row', { name: new RegExp(`^${asks} Yes `) })).toBeVisible();
  // The month's result is the engine's own, in dollars.
  const row = b.engine.profitability(game, { dimension: 'line', span: 'month' }).health.find((entry) => entry.name === 'muniDealer');
  const pretax = Math.abs(Math.round((row?.pretax ?? NaN) / 100)).toLocaleString('en-US');
  await expect(page.getByRole('region', { name: /^Its last month closed: / }).getByRole('definition').filter({ hasText: `$${pretax}` }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'What waits' })).toContainText('Its agreement runs out');
  await page.getByRole('link', { name: 'All of the bank’s businesses' }).press('Enter');
  await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', `#/play/businesses/line/${id}`);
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

test('tells the news of a business stopped in words, on its page, in the alerts and in the month’s changes', async ({ page }) => {
  const game = await openBusinesses(page, 'suspended');
  const name = lines['settlement']?.name ?? '';
  // Home: the alert the engine wrote as "settlement #2 New files stopped ...".
  const alerts = page.getByRole('region', { name: /^Alerts in / });
  await expect(alerts.getByText(`${name}: It is stopped and takes no new files.`)).toBeVisible();
  expect(await page.getByRole('main').innerText()).not.toMatch(/#\d|\bcents\b|explicit|[·→]/);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog');
  await expect(changes.getByRole('row', { name: new RegExp(`${name} ?It is stopped and takes no new files`) })).toBeVisible();
  expect(await changes.innerText()).not.toMatch(/#\d|\bcents\b|business\.|[·→]/);
  // Every sentence is read whole: the list is no wider than its window.
  expect(await changes.getByRole('table').evaluate((table) => table.scrollWidth - (table.parentElement?.clientWidth ?? 0))).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await rail(page, 'Reports').click();
  await goToBusiness(page, game, 'settlement');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Stopped');
  await expect(page.getByRole('region', { name: 'Can it do business' }).getByRole('row', { name: /^Allowed No / })).toBeVisible();
  await expect(page.getByRole('region', { name: 'What waits' })).toContainText('It is to be restarted, or wound down');
});

test('says why a draft would be refused beside its projection, and again when it is signed', async ({ page }) => {
  // The settlement company is ordered to restart, which a department head's review of its files allows.
  await openBusinesses(page, 'restarting');
  await rail(page, 'Operations').click();
  await page.getByRole('navigation', { name: 'Operations pages' }).getByRole('link', { name: 'Staffing', exact: true }).click();
  const guide = page.getByRole('complementary', { name: 'Guidance' });
  const why = 'It would stop a business that is ordered to restart or to take something on this month.';
  await page.getByRole('radio', { name: 'Manual', exact: true }).check();
  await expect(guide.getByRole('status')).toHaveText(`This would be refused. ${why}`);
  await page.getByRole('button', { name: 'Set staffing', exact: true }).click();
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toContainText(`The change was not accepted. ${why}`);
  await page.keyboard.press('Escape');
  // A draft the game would take is projected, with what it does to each line of business.
  await page.getByRole('radio', { name: 'Policy', exact: true }).check();
  await expect(guide.getByText(/^This would be refused/)).toBeVisible();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(guide.getByText('Change a setting to see what it would do over the next 12 months.')).toBeVisible();
});
