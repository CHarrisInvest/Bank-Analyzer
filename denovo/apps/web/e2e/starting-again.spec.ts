import { expect, test, type Page } from '@playwright/test';
import { businessesUi, performanceUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';

/** Lines the bank has had before, on every screen that tells of them: a card program after another, and treasury management over with a service of it still open (before Stage 36, item 123). */
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const region = (page: Page, name: string | RegExp, exact = true) => page.getByRole('region', typeof name === 'string' ? { name, exact } : { name });
const orders = (page: Page) => region(page, 'Orders for this business');
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const go = (page: Page, to: string) => page.evaluate((hash) => { location.hash = hash; }, `#/play/${to}`);
async function look(page: Page, name: string) { if (process.env['DENOVO_LOOK']) await page.screenshot({ path: `${process.env['DENOVO_LOOK']}/${name}.png`, fullPage: true }); }

test('a line that is over waits for a service of it, leads to that one, and is open once it is closed too', async ({ page }) => {
  const game = await openBusinesses(page, 'twice'), treasury = nameOf('treasury'), box = game.businesses.cases.find((one) => one.terms.line === 'lockbox')?.id ?? 0;
  await goToBusiness(page, game, 'treasury');
  await expect(region(page, 'What became of it')).toContainText('It has wound down, and nothing is left of it. The line cannot be proposed now. The business the bank had in this line is over, but a service that worked through it is not.');
  await plain(page);
  await look(page, 'treasury-over');
  await go(page, 'businesses/catalog?line=treasury');
  const line = region(page, treasury);
  await expect(line).toContainText('Closed to the bank now. The business the bank had in this line is over, but a service that worked through it is not.');
  await plain(page);
  await look(page, 'catalog-waits');
  await line.getByRole('link', { name: `Go to ${nameOf('lockbox')}` }).press('Enter');
  await expect(page).toHaveURL(new RegExp(`/businesses/line/${String(box)}$`));
  // The service itself never starts again, on whatever desk: it is to be closed.
  await expect(region(page, 'Where it stands')).toContainText(businessesUi.left.says);
  await expect(region(page, 'Can it do business')).not.toContainText(/yet|has too few|customers it has/);
  await expect(region(page, 'What waits')).toContainText('It is to be wound down: nothing starts it again');
  await expect(orders(page).getByRole('row', { name: /^Start it again/ })).toContainText(`It works through ${treasury}, which the bank has closed or handed over. It cannot be started again.`);
  await plain(page);
  await look(page, 'service-left');
  await orders(page).getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await orders(page).getByRole('button', { name: /^Order the closing in / }).press('Enter');
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
  await go(page, 'businesses/catalog?line=treasury');
  await expect(line).not.toContainText('Closed to the bank');
  await expect(line.getByRole('link', { name: new RegExp(`^Start this business: ${treasury}`) }).first()).toBeVisible();
  await plain(page);
});

test('a desk is handed over: the form says what becomes of its services, and each page then names the one thing to do', async ({ page }) => {
  const game = await openBusinesses(page, 'payments'), idOf = (line: string) => game.businesses.cases.find((one) => one.terms.line === line)?.id ?? 0, desk = await goToBusiness(page, game, 'treasury'), box = idOf('achOrigin'), sweep = idOf('sweep');
  expect([desk, box, sweep].every((id) => id > 0)).toBe(true);
  await orders(page).getByRole('button', { name: 'Hand it to an outside company', exact: true }).press('Enter');
  await expect(orders(page)).toContainText('The services set up at this desk stop with it and never start again: each is to be closed. One that is not set up yet may go on with the outside company’s desk, or never open: its page says which once the month is played.');
  await plain(page);
  await look(page, 'handover-form');
  await orders(page).getByRole('button', { name: /^Order the handover in / }).press('Enter');
  await expect(orders(page)).toContainText('Hand it to an outside company.');
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
  // One at work stays with the desk that was handed over: it is closed, and never offered a restart.
  await go(page, `businesses/line/${String(box)}`);
  await expect(region(page, 'Where it stands')).toContainText(businessesUi.left.says);
  await expect(region(page, 'Where it stands').getByRole('link', { name: nameOf('treasury') })).toHaveAttribute('href', `#/play/businesses/line/${String(desk)}`);
  await expect(region(page, 'What waits')).toContainText(businessesUi.left.waits);
  await expect(orders(page).getByRole('button', { name: 'Close it', exact: true })).toBeVisible();
  await expect(orders(page).getByRole('button', { name: 'Start it again', exact: true })).toHaveCount(0);
  await plain(page);
  await look(page, 'service-of-a-desk-handed-over');
  // The one on its way waits for the outside company's desk, and is that one's.
  await go(page, `businesses/line/${String(sweep)}`);
  await expect(region(page, 'What waits')).toContainText(businessesUi.awaits.opening.replace('{line}', nameOf('treasury')));
  await expect(region(page, 'Where it stands').getByRole('link', { name: nameOf('treasury') })).not.toHaveAttribute('href', `#/play/businesses/line/${String(desk)}`);
  await plain(page);
  await look(page, 'service-that-goes-on');
});

test('two card programs, one after the other, are told apart wherever both are listed, and each link leads to its own', async ({ page }) => {
  const game = await openBusinesses(page, 'twice'), name = nameOf('agentCards'), [first = 0, second = 0] = game.businesses.cases.filter((one) => one.terms.line === 'agentCards').map((one) => one.id);
  await go(page, 'businesses/active');
  await expect(page.getByRole('grid', { name: 'The bank’s businesses' }).getByRole('link', { name, exact: true })).toHaveAttribute('href', `#/play/businesses/line/${String(second)}`);
  await expect(region(page, 'Closed, refused and withdrawn').getByRole('row', { name: new RegExp(`^${name}`) }).getByRole('link').first()).toHaveAttribute('href', `#/play/businesses/line/${String(first)}`);
  await look(page, 'active');
  await go(page, 'businesses/partnerships');
  await expect(region(page, 'Agreements').getByRole('row').filter({ hasText: name })).toHaveCount(1);
  await go(page, `businesses/line/${String(first)}`);
  await expect(region(page, 'What became of it')).toContainText('It has been proposed again since.');
  await plain(page);
  await go(page, 'businesses/performance');
  for (const [list, option] of [['Period', performanceUi.spans.trailing], ['Rows', performanceUi.cuts.partner.name]] as const) {
    await page.getByRole('combobox', { name: list, exact: true }).press('Enter');
    await page.getByRole('option', { name: option, exact: true }).press('Enter');
  }
  const parts = region(page, 'What each part earned');
  await expect(parts.getByRole('row').filter({ hasText: /^First: / })).toHaveCount(1);
  await expect(parts.getByRole('row').filter({ hasText: /^Second: / })).toHaveCount(1);
  await look(page, 'performance');
  await plain(page);
});
