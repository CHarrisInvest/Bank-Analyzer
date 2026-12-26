import { expect, test } from '@playwright/test';
import { bankConfig, businessesUi } from '@denovo/config';
import { bench } from '../../../packages/sim/bin/capital-markets';
import { goToBusiness, openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { fixtureAssets, openSave, prepare, rail, walkSection } from './support';

const { lines } = businessesUi;

test('walks the section by keyboard, and lists every line of business with what the bank has of it', async ({ page }) => {
  await existingBank(page);
  await walkSection(page, 'Businesses', ['Catalog', 'Add-ons', 'Partnerships', 'Performance', 'Business health', 'Active businesses'], ['Catalog', 'Add-ons', 'Partnerships', 'Performance', 'Business health', 'Active businesses']);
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
  // The ways into a line are told beside the list, for the line chosen (B1).
  await catalog.getByRole('button', { name: lines['brokerDealer']?.name ?? '', exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: lines['brokerDealer']?.name ?? '', exact: true }).getByRole('columnheader')).toContainText(['Build it', 'Hire away a team', 'Buy a company']);
  await expect(catalog.getByRole('cell', { name: 'None', exact: true })).toHaveCount(Object.keys(lines).length);
  // Nothing on the page is a key of the engine, a joined phrase or an arrow.
  expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_]|undefined|\b[a-z]+[A-Z]\w*/);
});

test('leads from a product that opens with a business to its line in the catalog', async ({ page }) => {
  await existingBank(page);
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Mortgage warehouse', exact: true }).press('Enter');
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

test('finds a line by family, owner and what is open, and tells one closed why and how to mend it', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await rail(page, 'Businesses').click();
  const catalog = page.getByRole('region', { name: 'Lines of business' });
  const count = catalog.getByRole('status');
  await expect(count).toHaveText('60 of 60 lines');
  // By keyboard alone: the family, then the owner.
  await catalog.getByRole('combobox', { name: 'Family' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Every family', exact: true })).toBeFocused();
  await page.keyboard.type('Wealth');
  await expect(page.getByRole('option', { name: 'Wealth management', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('4 of 60 lines');
  await catalog.getByRole('combobox', { name: 'Who may own it' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Any owner', exact: true })).toBeFocused();
  for (const owner of ['The bank', 'A company of the bank', 'A financial subsidiary of the bank', 'The holding company']) {
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: owner, exact: true })).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(count).toHaveText('1 of 60 lines');
  // The one line left is told beside the list: closed, with each reason, and the way to mend it.
  const name = lines['ria']?.name ?? '';
  const detail = page.getByRole('region', { name, exact: true });
  await expect(detail).toContainText('Closed to the bank now.');
  await expect(detail.getByRole('listitem').filter({ hasText: 'It needs a holding company that its supervisor has reviewed.' })).toContainText('Form a holding company');
  await expect(detail.getByRole('row', { name: /^Registration as an investment adviser 3 months/ })).toBeVisible();
  await catalog.getByRole('checkbox', { name: 'Only those open to the bank now' }).press('Space');
  await expect(count).toHaveText('0 of 60 lines');
  await expect(detail).toHaveCount(0);
  await catalog.getByRole('button', { name: 'Show every line' }).press('Enter');
  await expect(count).toHaveText('60 of 60 lines');
  // Only what the bank could sign for: no line of a holding company's, and none it has.
  await catalog.getByRole('checkbox', { name: 'Only those open to the bank now' }).press('Space');
  await expect(catalog.getByRole('row', { name: /^Treasury management Runs/ })).toBeVisible();
  await expect(catalog.getByRole('row', { name: /^Registered adviser/ })).toHaveCount(0);
  await expect(catalog.getByRole('row', { name: /^Municipal dealer in the bank/ })).toHaveCount(0);
  await catalog.getByRole('checkbox', { name: 'Only those open to the bank now' }).press('Space');
  // A reason leads where it is mended, and a service to the line it waits for.
  await catalog.getByRole('button', { name: 'Lockbox', exact: true }).press('Enter');
  await page.getByRole('region', { name: 'Lockbox', exact: true }).getByRole('link', { name: 'Go to Treasury management' }).press('Enter');
  await expect(page.getByRole('rowheader', { name: /^Treasury management Runs/ })).toBeFocused();
  await expect(page.getByRole('region', { name: 'Treasury management', exact: true })).toContainText('Open to the bank now.');
  // What the bank does already has screens of its own.
  await page.getByRole('region', { name: 'What the bank does from its first day' }).getByRole('link', { name: 'Go to it: Commercial lending' }).press('Enter');
  await expect(page).toHaveTitle(/^Products, Lending/);
});

test('tells what an open line must reach to cover its costs, below the size it is advised for too', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await rail(page, 'Businesses').click();
  const catalog = page.getByRole('region', { name: 'Lines of business' });
  const abl = catalog.getByRole('button', { name: 'Asset-based lending', exact: true });
  await abl.press('Enter');
  const detail = page.getByRole('region', { name: 'Asset-based lending', exact: true });
  await expect(detail).toContainText('Open to the bank now.');
  // Far under the size advised, which locks nothing.
  await expect(detail).toContainText('Advised size: $2 billion of assets.');
  await expect(detail).toContainText('which is less. It may still go ahead: the advice locks nothing.');
  // Four ways, a cost for each, and what each must reach: some lines of credit with a partner and as a desk of its own, and nothing told of a purchase.
  await expect(detail.getByRole('row', { name: /^To set it up \$25,000 \$50,000 \$150,000 \$3,200,000$/ })).toBeVisible();
  await expect(detail.getByRole('row', { name: /^Approved in (\d+ months [A-Z][a-z]+ 20\d\d ?){4}$/ })).toBeVisible();
  await expect(detail.getByRole('row', { name: /^At work from (\d+ months [A-Z][a-z]+ 20\d\d ){3}It does not close$/ })).toBeVisible();
  await expect(detail.getByRole('row', { name: 'Its size, in businesses with a line of credit, and dollars of lines' })).toBeVisible();
  await expect(detail.getByRole('row', { name: /^Covers its costs at (\d+ \$[\d.]+M ){3}No seller yet$/ })).toBeVisible();
  // A line that cannot pay with the team proposed says so.
  await catalog.getByRole('button', { name: 'Equipment leasing in the bank', exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: 'Equipment leasing in the bank', exact: true }).getByRole('row', { name: /^Covers its costs at At no size it can reach/ })).toBeVisible();
  // Each way that is open can be started, one that is closed cannot, and the way back is the row.
  const leasing = page.getByRole('region', { name: 'Equipment leasing in the bank', exact: true });
  await expect(leasing.getByRole('link', { name: 'Start this business: Equipment leasing in the bank, build it' })).toHaveAttribute('href', '#/play/businesses/start/equipment?way=build');
  await expect(leasing.getByRole('row', { name: /^Now / }).getByRole('cell', { name: 'Closed', exact: true })).toHaveCount(1);
  await expect(leasing).toContainText('this team cannot serve enough customers to pay for itself: a larger one may');
  await page.getByRole('button', { name: 'Back to the list' }).press('Enter');
  await expect(catalog.getByRole('button', { name: 'Equipment leasing in the bank', exact: true })).toBeFocused();
  expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_]|undefined|\b[a-z]+[A-Z]\w*/);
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

test('takes back an order signed for the month to come, by keyboard, with what goes with it told first', async ({ page }) => {
  // Its restart is signed, and the game was saved and opened again since.
  const game = await openBusinesses(page, 'restarting');
  const name = lines['settlement']?.name ?? '';
  await goToBusiness(page, game, 'settlement');
  const signed = page.getByRole('region', { name: /^Signed for / });
  await expect(signed.getByRole('row')).toHaveCount(2);
  await expect(signed.getByRole('row').last()).toContainText('Start it again.');
  const withdraw = signed.getByRole('button', { name: `Withdraw the order for ${name}: Start it again.` });
  await withdraw.press('Enter');
  const asks = page.getByRole('dialog', { name: 'Withdraw this order?' });
  await expect(asks).toContainText('The business stays stopped. It is as if the order had never been signed. Everything else signed this month stands.');
  // Kept: nothing has changed, and the focus is back on the button.
  await asks.getByRole('button', { name: 'Keep the order' }).press('Enter');
  await expect(asks).toHaveCount(0);
  await expect(withdraw).toBeFocused();
  await withdraw.press('Enter');
  await asks.getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  const said = signed.getByRole('status');
  await expect(said).toHaveText(`Withdrawn. ${name}: Start it again.`);
  await expect(said).toBeFocused();
  await expect(signed.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'What waits' })).toContainText('It is to be restarted, or wound down');
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
  // What the order stood in the way of is open again: staffing may be taken back by hand.
  await rail(page, 'Operations').click();
  await page.getByRole('navigation', { name: 'Operations pages' }).getByRole('link', { name: 'Staffing', exact: true }).click();
  await page.getByRole('radio', { name: 'Manual', exact: true }).check();
  await page.getByRole('button', { name: 'Set staffing', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Set staffing', exact: true })).toBeDisabled();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('names the order to withdraw first where one stands on another, and takes both back from the month’s changes', async ({ page }) => {
  const game = await openBusinesses(page, 'proposing');
  const first = lines['communityDesk']?.name ?? '', second = lines['muniDealer']?.name ?? '';
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: /^Changes/ });
  const signed = changes.getByRole('region', { name: /^Signed for / });
  await expect(signed.getByRole('row')).toHaveCount(3);
  await signed.getByRole('button', { name: `Withdraw the order for ${first}: Start it.` }).press('Enter');
  const asks = page.getByRole('dialog', { name: 'Withdraw this order?' });
  await asks.getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  await expect(asks.getByRole('alert')).toHaveText(`Another order signed this month stands on it. Withdraw this one first: ${second}. Start it.`);
  await expect(asks.getByRole('button', { name: 'Close' }).last()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(signed.getByRole('row')).toHaveCount(3);
  for (const name of [second, first]) {
    await signed.getByRole('button', { name: `Withdraw the order for ${name}: Start it.` }).press('Enter');
    await asks.getByRole('button', { name: 'Withdraw the order' }).press('Enter');
    await expect(signed.getByRole('status')).toHaveText(`Withdrawn. ${name}: Start it.`);
    // The window that asked is gone, and the message has the focus: a key now is for the change list.
    await expect(signed.getByRole('status')).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(changes).toHaveCount(0);
  // Gone after a reload, and the month is played without them.
  await expect(page.getByRole('banner').getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: new RegExp(`^Continue ${game.setup.bankName}`) }).click();
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Active businesses' }).click();
  await expect(page.getByText('The bank lends and takes deposits, and has no other business yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByText('The bank lends and takes deposits, and has no other business yet.')).toBeVisible();
});

test('says so on the page of a proposal withdrawn there, keeps the focus and leads on', async ({ page }) => {
  const game = await openBusinesses(page, 'proposing');
  const name = lines['muniDealer']?.name ?? '';
  await goToBusiness(page, game, 'muniDealer');
  await page.getByRole('button', { name: `Withdraw the order for ${name}: Start it.` }).press('Enter');
  await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  const said = page.getByRole('region', { name: 'The order is withdrawn' }).getByRole('status');
  await expect(said).toHaveText(`Withdrawn. ${name}: Start it.`);
  await expect(said).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveTitle(/^Active businesses, Businesses/);
  // On by keyboard, from where the focus is, to what the bank still has.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Go to the bank’s businesses' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('row', { name: new RegExp(`^${lines['communityDesk']?.name}`) })).toBeVisible();
  await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
});

test('leads from a handover withdrawn on its new page to the desk that goes on', async ({ page }) => {
  await openBusinesses(page, 'handingOver');
  const name = lines['muniDealer']?.name ?? '';
  const says = `Withdraw the order for ${name}: Hand it to Outside dealer 1, which runs it from then on.`;
  await page.evaluate(() => {
    location.hash = '#/play/businesses/line/2';
  });
  await page.getByRole('button', { name: says }).press('Enter');
  await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  await expect(page.getByRole('region', { name: 'The order is withdrawn' }).getByRole('status')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Go to the desk that goes on' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Open');
  await expect(page.getByRole('region', { name: /^Signed for / })).toHaveCount(0);
});
