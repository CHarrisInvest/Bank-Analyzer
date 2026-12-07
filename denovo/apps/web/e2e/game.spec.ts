import { expect, test } from '@playwright/test';
import { fixtureBankName } from '../test/fixture-data';
import { foundBank, next, playMonth, prepare, rail } from './support';

test('founds a bank, plays it, and finds the game again after a reload', async ({ page }) => {
  await prepare(page);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'De Novo' })).toBeVisible();
  await page.getByRole('button', { name: 'Found a new bank' }).click();

  // Start
  await page.getByLabel('Seed').fill('');
  await expect(page.getByText('Enter a seed, or draw a new one.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Next:/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Draw a new seed' }).click();
  await expect(page.getByLabel('Seed')).not.toHaveValue('');
  await page.getByRole('radio', { name: /Hands-on/ }).check();
  await next(page);

  // County
  await page.getByPlaceholder('Filter counties').fill('Cedar');
  await page.getByText('Cedar County', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cedar County, AR' })).toBeVisible();
  await next(page);

  // Name and charter
  await page.getByLabel('Bank name').fill(fixtureBankName());
  await expect(page.getByText(/already uses this name/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Next:/ })).toBeDisabled();
  await page.getByLabel('Bank name').fill('Quarry Lane Bank');
  await page.getByRole('radio', { name: /National bank/ }).check();
  await next(page);

  // Business model
  await page.getByRole('radio', { name: /Commercial bank/ }).check();
  await next(page);

  // Capital and plan
  // A fast-growing commercial bank in a large market outruns $30M of capital: the plan says so.
  await expect(page.getByRole('status')).toContainText('The plan takes the leverage ratio below the 8% required of a new bank.');
  const capital = page.getByRole('slider', { name: 'Capital raised' });
  await capital.focus();
  await page.keyboard.press('End');
  await expect(page.getByText('Capital raised: $60M')).toBeVisible();
  await expect(page.getByRole('term').filter({ hasText: 'Equity on opening day' }).locator('+ dd')).toHaveText('$58.5M');
  await next(page);
  await expect(page.getByRole('row', { name: /Tier 1 leverage ratio/ })).toBeVisible();
  await next(page);

  // Charter
  const charter = page.getByRole('article', { name: 'Charter of Quarry Lane Bank' });
  await expect(charter).toContainText('Office of the Comptroller of the Currency');
  await expect(charter).toContainText('Cedar County, Arkansas');
  await page.getByRole('button', { name: 'Open the bank' }).click();

  // Founding message, once
  const founding = page.getByRole('dialog', { name: 'Quarry Lane Bank is open' });
  await expect(founding).toContainText('Congratulations to Quarry Lane Bank on completing its capital raise and initial customer gathering following the receipt of all necessary approvals. The doors have opened, and now the journey truly begins.');
  await page.getByRole('button', { name: 'Begin July 2026' }).click();
  await expect(founding).toBeHidden();

  const header = page.getByRole('banner');
  await expect(header).toContainText('Quarry Lane Bank');
  await expect(header).toContainText('July 2026');
  await expect(page.getByRole('heading', { name: 'Opening position' })).toBeVisible();

  // A commercial bank lends to businesses only: its products are offered, and a consumer loan is one it could add.
  await rail(page, 'Lending').click();
  const offered = page.getByRole('region', { name: 'Business loans: offered' });
  await expect(offered.getByRole('rowheader', { name: /Commercial term loans/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Consumer loans: available to add' }).getByRole('rowheader', { name: /Auto loans/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Not open to the bank yet' }).getByRole('row', { name: /Consumer credit cards/ })).toContainText('Opens with the Credit cards business');
  await page.getByRole('link', { name: 'Pricing and standards' }).click();
  await expect(page.getByRole('rowheader', { name: 'Commercial term loans' })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: /Auto/ })).toHaveCount(0);

  // Continue from the keyboard.
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('status').filter({ hasText: 'July 2026 closed' })).toBeVisible();
  await expect(header).toContainText('August 2026');

  // Set a deposit rate by hand, with its projected effect shown first.
  await rail(page, 'Deposits').click();
  const rate = page.getByLabel('Money market accounts rate, percent');
  await rate.fill('9.99');
  await expect(page.getByText(/Not yet in force/)).toBeVisible();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await rate.fill('abc');
  await expect(page.getByRole('button', { name: 'Set deposit rates' })).toBeDisabled();
  await rate.fill('4.50');
  await page.getByRole('button', { name: 'Set deposit rates' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(rate).toHaveValue('4.50');
  await playMonth(page);

  // The change list says who changed what.
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  await expect(changes.getByRole('row', { name: /Money market accounts rate/ })).toContainText('4.50%');
  await page.keyboard.press('Escape');

  // The balance sheet balances, and an amount opens its entries.
  // Alt+3 is the Bank section, the third in the rail.
  await page.keyboard.press('Alt+3');
  await expect(page.getByRole('heading', { name: 'Bank', exact: true })).toBeVisible();
  const lastCell = (name: string) => page.getByRole('row', { name: new RegExp(`^${name} `) }).getByRole('cell').last();
  const assets = await lastCell('Total assets').textContent();
  expect(assets).toMatch(/^\d{2},\d{3},\d{3}$/);
  await expect(lastCell('Total liabilities and equity')).toHaveText(assets ?? '');
  await page.getByRole('button', { name: /^Common stock, Aug 2026.*Show entries/ }).click();
  await expect(page.getByRole('dialog', { name: /Common stock, account 3110/ })).toContainText('No entries were posted');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Income statement' }).click();
  await expect(page.getByRole('row', { name: /^Net income / })).toBeVisible();

  // A reload returns to the title screen, where the autosave is waiting.
  await expect(header.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Continue Quarry Lane Bank, September 2026' }).click();
  await expect(header).toContainText('September 2026');
  await rail(page, 'Deposits').click();
  await expect(page.getByLabel('Money market accounts rate, percent')).toHaveValue('4.50');
});

test('says which data file is missing', async ({ page }) => {
  await prepare(page, { noData: true });
  await page.goto('#/new');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText("The game's data could not be read");
  await expect(alert).toContainText('data/current.json');
  await page.getByRole('button', { name: 'Return to the title screen' }).click();
  await expect(page.getByRole('button', { name: 'Found a new bank' })).toBeVisible();
});

test('a link into the game without a game open goes to the title screen', async ({ page }) => {
  await prepare(page);
  await page.goto('#/play/bank/balance-sheet');
  await expect(page.getByRole('button', { name: 'Found a new bank' })).toBeVisible();
});

test('keeps named saves and save files, and deletes saves', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await playMonth(page);
  await rail(page, 'Settings').click();
  await page.getByLabel('Name for the save').fill('Before the rate change');
  await page.getByRole('button', { name: 'Save game' }).click();
  await expect(page.getByText('Saved as "Before the rate change".')).toBeVisible();
  await expect(page.getByRole('row', { name: /Before the rate change/ })).toBeVisible();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Quarry-Lane-Bank-2026-08.denovo');
  const path = await file.path();

  // Play on, then go back to the named save.
  await playMonth(page);
  await playMonth(page);
  await expect(page.getByRole('banner')).toContainText('October 2026');
  await page.getByRole('button', { name: /^Load Quarry Lane Bank, August 2026, Before the rate change/ }).click();
  await expect(page.getByRole('banner')).toContainText('August 2026');

  // Leave, delete every save, and open the file.
  await rail(page, 'Settings').click();
  await page.getByRole('button', { name: 'Return to the title screen' }).click();
  await page.getByRole('button', { name: 'Save and leave' }).click();
  await expect(page.getByRole('heading', { name: 'De Novo' })).toBeVisible();
  const removes = page.getByRole('button', { name: /^Delete the save/ });
  await expect(removes).not.toHaveCount(0);
  for (let left = await removes.count(); left > 0; left--) {
    await removes.first().click();
    await page.getByRole('button', { name: 'Delete save' }).click();
    await expect(removes).toHaveCount(left - 1);
  }
  await expect(page.getByRole('button', { name: /^Continue Quarry/ })).toHaveCount(0);
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('banner')).toContainText('Quarry Lane Bank');
  await expect(page.getByRole('banner')).toContainText('August 2026');

  // A file that is not a save is refused in words.
  await rail(page, 'Settings').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.denovo', mimeType: 'application/octet-stream', buffer: Buffer.from('not a save at all') });
  await expect(page.getByText('This file is not a De Novo save.')).toBeVisible();
});

test('remembers the display settings', async ({ page }) => {
  await prepare(page);
  await page.goto('');
  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radio', { name: 'Ledger (light)' }).check();
  await page.getByRole('radio', { name: 'Compact' }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ledger');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'ledger');
  await expect(page.locator('html')).toHaveAttribute('data-density', 'compact');
});

test('asks before playing over changes not applied, and recaps a run of several months', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await rail(page, 'Deposits').click();
  await expect(page).toHaveTitle('Deposits – Quarry Lane Bank – De Novo');

  // A draft that has not been applied holds Continue back.
  await page.getByLabel('Offset to the market').fill('25');
  // The band is set wide, so that the bank's funding adds nothing of its own to the rates.
  await page.getByLabel('Lend at least').fill('0');
  await page.getByLabel('Lend at most').fill('200');
  await expect(page.getByText('Not yet in force. Select Set deposit rates to apply these changes to July 2026.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const ask = page.getByRole('dialog', { name: 'Changes on this screen are not in force' });
  await expect(ask).toContainText('Select Set deposit rates to put them in force.');
  // The keyboard shortcut does nothing behind a dialog.
  await page.keyboard.press('Control+Enter');
  await ask.getByRole('button', { name: 'Go back to the changes' }).click();
  await expect(page.getByRole('banner')).toContainText('July 2026');
  await page.getByRole('button', { name: 'Set deposit rates' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // Several months at once end in a recap of the whole run.
  await page.getByRole('button', { name: 'More ways to continue' }).click();
  await page.getByRole('menuitem', { name: 'Play to the quarter end' }).click();
  const recap = page.getByRole('dialog', { name: '3 months played' });
  await expect(recap).toContainText('July 2026 to September 2026.');
  await expect(recap.getByRole('row', { name: /^Total assets/ })).toContainText('$');
  await expect(recap).toContainText('Your policies and department heads made');
  await page.keyboard.press('Escape');
  await expect(recap).toBeHidden();
  await expect(page.getByRole('banner')).toContainText('October 2026');

  // The applied offset was used: every priced account pays 25 bps over the market.
  await expect(page.getByRole('row', { name: /^Savings/ })).toContainText('+25 bps');
});

test('shows the economy as published, with what is driving it, by keyboard as well as pointer', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  for (let i = 0; i < 4; i++) await playMonth(page);

  // Alt+8 is the Economy section, the eighth in the rail.
  await page.keyboard.press('Alt+8');
  await expect(page.getByRole('heading', { name: 'Economy', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The economy as of October 2026' })).toBeVisible();
  // Unemployment is published a month late.
  const unemployment = page.getByRole('row', { name: /^Unemployment rate/ });
  await expect(unemployment).toContainText('Sep 2026');
  await expect(page.getByRole('heading', { name: 'What is driving this' })).toBeVisible();
  await expect(page.getByText(/The unemployment rate (rose|fell|did not move)/)).toBeVisible();
  // Another indicator is chosen from the table with the keyboard.
  await unemployment.click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Real GDP', exact: true })).toBeVisible();
  // Every chart has its figures as a table.
  await page.getByRole('button', { name: 'Show data table' }).click();
  await expect(page.getByRole('table', { name: 'Real GDP, as published' })).toBeVisible();

  await page.getByRole('link', { name: 'Rates and curve', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Treasury yield curve, October 2026' })).toBeVisible();
  const curve = page.getByRole('img', { name: /Treasury yields by maturity/ });
  await curve.focus();
  await page.keyboard.press('End');
  await expect(curve.locator('[role="presentation"]')).toContainText('30 yr');
  await expect(page.getByText(/The 30-year mortgage rate (rose|fell|did not move)/)).toBeVisible();

  await page.getByRole('link', { name: 'Consensus outlook', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Lodestar Consensus Economic Survey, taken after October 2026/ })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Q4 2026' })).toBeVisible();
  await page.getByRole('row', { name: /^House prices/ }).click();
  await expect(page.getByRole('heading', { name: 'House prices: the range of forecasters' })).toBeVisible();

  await page.getByRole('link', { name: 'Fed', exact: true }).click();
  await expect(page.getByRole('img', { name: /The Federal Reserve's lean: / })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Longer run/ })).toBeVisible();

  await page.getByRole('link', { name: 'Regional', exact: true }).click();
  // The bank's own county is the one first shown.
  await expect(page.getByRole('heading', { name: 'Alder County, AR' })).toBeVisible();
  await expect(page.getByText(/Unemployment is \d/)).toBeVisible();
  await page.getByPlaceholder('Filter by county or state').fill('Ivy');
  await page.getByRole('row', { name: /^Ivy County/ }).click();
  await expect(page.getByRole('heading', { name: 'Ivy County, TX' })).toBeVisible();

  await page.getByRole('link', { name: 'Disasters', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Across the country in November' })).toBeVisible();
  await expect(page.getByText('These are odds only.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Month' }).click();
  await page.getByRole('option', { name: 'September' }).click();
  await expect(page.getByRole('heading', { name: 'Across the country in September' })).toBeVisible();
});

test('forecasts the bank on a chosen scenario and horizon, with the range of outcomes on request', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  for (let i = 0; i < 3; i++) await playMonth(page);
  await rail(page, 'Plan').click();
  await expect(page.getByRole('heading', { name: 'Net income a month, consensus scenario' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Net income a month: the last 3 months and the forecast/ })).toBeVisible();

  // The statement view, by quarter for two years and by year for five.
  await page.getByRole('radio', { name: 'Statement' }).check();
  await expect(page.getByRole('columnheader', { name: 'Q4 2026' })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Net interest income/ })).toContainText('$');
  await page.getByRole('radio', { name: '60 months' }).check();
  await expect(page.getByRole('columnheader', { name: '2031, 9 mo' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: '2027', exact: true })).toBeVisible();

  // A severe recession raises the unemployment rate the forecast runs on.
  const unemployment = page.getByRole('row', { name: /^Unemployment rate/ });
  const before = await unemployment.textContent();
  await page.getByRole('combobox', { name: 'Scenario' }).click();
  await page.getByRole('option', { name: 'Severely adverse' }).click();
  await expect(page.getByRole('heading', { name: 'Forecast statement, severely adverse scenario' })).toBeVisible();
  await expect(unemployment).not.toHaveText(before ?? '');

  // The range of outcomes is worked out only when asked for.
  await page.getByRole('radio', { name: 'One figure' }).check();
  await page.getByRole('radio', { name: '12 months' }).check();
  await page.getByRole('button', { name: 'Show the range of outcomes' }).click();
  await expect(page.getByText(/random economies\. The wash covers/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('list', { name: 'Series' })).toContainText('Middle 80% of the random economies');

  // A decision's projected effect now comes from the same worker.
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Pricing and standards' }).click();
  await page.getByRole('combobox', { name: 'Auto loans (direct) pricing' }).click();
  await page.getByRole('option', { name: 'Aggressive' }).click();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
});

test('sets a modification program and how property taken is sold, and lists both in the month’s changes', async ({ page }) => {
  await prepare(page);
  await foundBank(page);
  await playMonth(page);
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Workouts and OREO', exact: true }).click();
  await expect(page).toHaveTitle('Workouts and OREO, Lending – Quarry Lane Bank – De Novo');
  await expect(page.getByRole('heading', { name: 'Loans in trouble and property held' })).toBeVisible();
  // A new bank has no loan in trouble and holds no property; a home loan ends in a foreclosure, an auto loan does not.
  await expect(page.getByText('The bank holds no property taken on a loan kept one by one.', { exact: false })).toBeVisible();
  const property = page.getByRole('region', { name: 'Foreclosure and property held, by loan type' });
  await expect(property.getByRole('rowheader', { name: /30-year fixed/ })).toBeVisible();
  await expect(property.getByRole('rowheader', { name: /Auto/ })).toHaveCount(0);

  // The bank opens with its chief credit officer running workouts: each loan type shows the program in force, with nothing to set.
  const who = page.getByRole('radiogroup', { name: 'Who decides credit administration' });
  await expect(who.getByRole('radio', { name: 'Delegated' })).toBeChecked();
  await expect(page.getByText(/The chief credit officer takes a balanced stance/)).toBeVisible();
  await expect(page.getByRole('combobox', { name: /30-year fixed.*: modification program/ })).toHaveCount(0);
  // Taken into the player's own hands, by keyboard: the programs in force are where they start from.
  await who.getByRole('radio', { name: 'Delegated' }).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(who.getByRole('radio', { name: 'Manual' })).toBeChecked();
  await expect(page.getByRole('complementary', { name: 'Guidance' }).getByRole('heading', { name: 'Who runs credit administration' })).toBeVisible();

  // A program for home loans, by keyboard; then one for every loan type at once.
  const program = page.getByRole('combobox', { name: /30-year fixed.*: modification program/ });
  await expect(program).toContainText('Term extension');
  await program.focus();
  await expect(page.getByRole('complementary', { name: 'Guidance' }).getByRole('heading', { name: 'Modification program' })).toBeVisible();
  await program.press('Enter');
  await page.getByRole('option', { name: 'Rate reduction' }).click();
  await expect(page.getByText(/Not yet in force/)).toBeVisible();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Set the modification program for every loan type' }).click();
  await page.getByRole('option', { name: 'Payment deferral' }).click();
  await expect(program).toContainText('Payment deferral');
  await program.click();
  await page.getByRole('option', { name: 'Rate reduction' }).click();
  // An A/B note is for commercial property: a home loan is not offered it.
  await program.click();
  await expect(page.getByRole('option', { name: 'A/B note' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // How the houses it takes are sold. A house cannot be let.
  const way = page.getByRole('combobox', { name: /30-year fixed.*: how property taken is sold/ });
  await way.click();
  await expect(page.getByRole('option', { name: 'Lease out' })).toHaveCount(0);
  await page.getByRole('option', { name: 'Price to sell' }).click();
  await expect(property.getByText(/About 4 months to sell, at 10% under the market/)).toBeVisible();
  await page.getByRole('button', { name: 'Set workouts' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(program).toContainText('Rate reduction');
  await expect(way).toContainText('Price to sell');

  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in August 2026' });
  await expect(changes.getByRole('row', { name: /30-year fixed.*: modification program/ })).toContainText('Rate reduction');
  await expect(changes.getByRole('row', { name: /Auto loans \(direct\): modification program/ })).toContainText('Payment deferral');
  await expect(changes.getByRole('row', { name: /Credit administration mode/ })).toContainText('Manual');
  await expect(changes.getByRole('row', { name: /30-year fixed.*: property taken is/ })).toContainText('Price to sell');
});

test('opens a loan production office in another county from the Network screen', async ({ page }) => {
  // The data set with the other banks and the county markets in it: three counties.
  await prepare(page, { markets: true });
  await foundBank(page);
  await rail(page, 'Network').click();
  await expect(page).toHaveTitle('Network – Quarry Lane Bank – De Novo');
  const yours = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Your offices', exact: true }) });
  await expect(yours.getByRole('row')).toHaveCount(2);
  await expect(yours).toContainText('1 branch');

  // A county the bank is not in: whichever of the two is not its home.
  const home = (await yours.getByRole('rowheader').first().textContent()) ?? '';
  const target = home.startsWith('Maple') ? 'Fir' : 'Maple';
  const counties = page.getByRole('grid', { name: 'Counties' });
  await counties.getByRole('row', { name: new RegExp(`^${target}`) }).click();
  await page.getByRole('radio', { name: 'Loan production office' }).check();
  await expect(page.getByText('Fit-out and opening, spent at once')).toBeVisible();
  await page.getByRole('button', { name: 'Add to this month’s list' }).click();
  const list = page.locator('section').filter({ has: page.getByRole('heading', { name: 'To be started this month', exact: true }) });
  await expect(list.getByRole('row', { name: new RegExp(`Loan production office ${target}`) })).toBeVisible();
  // The office's cost shows at once in the projected effect, and five years with and without it below.
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'The bank with these offices, and without' })).toBeVisible();
  await page.getByRole('button', { name: 'Queue these offices' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // Started with the month, it opens two months on.
  await playMonth(page);
  const opening = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Being opened', exact: true }) });
  await expect(opening.getByRole('row', { name: new RegExp(`Loan production office ${target}.*July 2026 September 2026`) })).toBeVisible();
  await expect(list).toContainText('No office is on the list.');
  await playMonth(page);
  await playMonth(page);
  await expect(opening).toHaveCount(0);
  await expect(yours.getByRole('row', { name: new RegExp(`^${target}.*1 loan office`) })).toBeVisible();
  await page.getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog').getByRole('row', { name: new RegExp(`Loan production office opened.*${target}`) })).toBeVisible();
});

test('shows the county markets and the other banks', async ({ page }) => {
  await prepare(page, { markets: true });
  await foundBank(page);
  await playMonth(page);

  // Markets opens on the map: every county shaded by its deposits, with what each shade stands for.
  await rail(page, 'Markets').click();
  await expect(page).toHaveTitle('Map, Markets – Quarry Lane Bank – De Novo');
  const map = page.getByRole('img', { name: /^Map of counties shaded by deposits/ });
  await expect(map.locator('canvas')).toBeVisible();
  const legend = page.getByRole('list', { name: 'Deposits, by shade' });
  await expect(legend.getByRole('listitem')).toHaveCount(5);
  await expect(legend).toContainText('Your offices');
  // The invented counties are three upright strips. The left one is Fir: selecting it on the map shows it below.
  const box = await map.boundingBox();
  if (!box) throw new Error('the map has no box');
  const scale = Math.min((box.width - 24) / 100, (box.height - 24) / 100);
  await page.mouse.click(box.x + box.width / 2 - 27 * scale, box.y + box.height / 2);
  await expect(page.getByRole('heading', { name: 'Fir, CA' })).toBeVisible();
  // The pointer over a county names it with its figure.
  await page.mouse.move(box.x + box.width / 2 + 27 * scale, box.y + box.height / 2);
  await expect(page.getByRole('status').filter({ hasText: 'Maple, NV' })).toContainText('Deposits: $');
  // Another figure shades the map again, and the legend follows.
  await page.getByRole('combobox', { name: 'Shade counties by' }).click();
  await page.getByRole('option', { name: 'Banks with an office' }).click();
  await expect(page.getByRole('img', { name: /^Map of counties shaded by banks with an office/ })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Banks with an office, by shade' })).toContainText('Selected');

  // The list: every county, the bank's own selected, and who holds its deposits.
  await page.getByRole('link', { name: 'List', exact: true }).click();
  const counties = page.getByRole('grid', { name: 'County markets' });
  await expect(counties.getByRole('row')).toHaveCount(4);
  await expect(counties.getByRole('row', { selected: true })).toContainText('1 branch');
  const holders = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Who holds the deposits', exact: true }) });
  await expect(holders.getByRole('row', { name: /^Quarry Lane Bank Your bank/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Who lends here' })).toBeVisible();
  // Another county: no office of the bank's there.
  const other = counties.getByRole('row', { selected: false }).nth(1);
  const name = ((await other.getByRole('rowheader').first().textContent()) ?? '').trim();
  await other.click();
  await expect(page.getByRole('heading', { name: new RegExp(`^${name}, `) })).toBeVisible();
  await expect(page.getByText('No office here').first()).toBeVisible();

  // Industry: the other banks, and the bank beside those of its size.
  await rail(page, 'Industry').click();
  await expect(page.getByRole('grid', { name: 'Banks' }).getByRole('row')).toHaveCount(5);
  await expect(page.getByRole('grid', { name: 'Banks' })).toContainText('Birch National Bank');
  await page.getByRole('link', { name: 'Peer group', exact: true }).click();
  await expect(page.getByRole('row', { name: /^Net interest margin/ })).toBeVisible();
  await expect(page.getByText('Banks in it today')).toBeVisible();
});

test('makes mortgages to be sold, applies for an approval, takes on a partner and buys part of a loan', async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page);
  await foundBank(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  await rail(page, 'Lending').click();

  // Loan sales: every 30-year mortgage made to be sold, chosen by keyboard, with its projected effect.
  await page.getByRole('link', { name: 'Loan sales', exact: true }).click();
  await expect(page).toHaveTitle('Loan sales, Lending – Quarry Lane Bank – De Novo');
  await expect(page.getByRole('heading', { name: 'Loans sold and held for sale' })).toBeVisible();
  const made = page.getByRole('combobox', { name: /30-year fixed.*: share made to be sold/ });
  await made.focus();
  await expect(guidance.getByRole('heading', { name: 'Mortgages made to be sold' })).toBeVisible();
  await made.press('Enter');
  await page.getByRole('option', { name: 'Make them all to be sold' }).click();
  await expect(page.getByText(/Not yet in force/)).toBeVisible();
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('button', { name: 'Set loan sales' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(made).toContainText('Make them all to be sold');
  // A new bank has nothing to sell from its portfolio, and nothing in default.
  await expect(page.getByText('The bank has no paying loans to sell yet.')).toBeVisible();
  await expect(page.getByText(/The bank has no loans 90 days late or written down/)).toBeVisible();

  // Programs: an approval applied for, and partners looked for.
  await page.getByRole('link', { name: 'Programs', exact: true }).click();
  await expect(page).toHaveTitle('Programs, Lending – Quarry Lane Bank – De Novo');
  await expect(page.getByRole('heading', { name: 'Lending under a government guarantee' })).toBeVisible();
  await expect(page.getByText(/No partner has made an offer/)).toBeVisible();
  const apply = page.getByRole('checkbox', { name: 'Apply to be SBA 7(a) lender' });
  await apply.focus();
  await expect(guidance.getByRole('heading', { name: 'Approvals to lend under a guarantee' })).toBeVisible();
  await apply.press('Space');
  await expect(page.getByRole('row', { name: /^SBA 7\(a\) lender/ })).toContainText('Decided 6 months after you apply');
  await page.getByRole('combobox', { name: 'Finding partners' }).click();
  await page.getByRole('option', { name: 'Active' }).click();
  await expect(page.getByText(/a quarter, for about 2 offers a quarter/)).toBeVisible();
  await page.getByRole('button', { name: 'Set programs' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // The application is in the month's changes. The quarter's end brings offers; a month's end, parts of loans.
  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog', { name: 'Changes in July 2026' }).getByRole('row', { name: /Applied to be SBA 7\(a\) lender/ })).toContainText('Decided in 6 months');
  await page.keyboard.press('Escape');
  await playMonth(page);
  await playMonth(page);
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Programs', exact: true }).click();
  await expect(page.getByRole('row', { name: /^SBA 7\(a\) lender/ })).toContainText('Applied for: decided in 3 months');
  const offers = page.getByRole('region', { name: 'Offers' });
  await expect(offers.getByRole('row')).toHaveCount(3);
  await offers.getByRole('checkbox', { name: /^Take on / }).first().check();
  await expect(offers.getByText(/of its borrowers.* Loans begin 3 months after it is taken on\./)).toBeVisible();
  await page.getByRole('button', { name: 'Set programs' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // The mortgages made in September are held for sale.
  await page.getByRole('link', { name: 'Loan sales', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Mortgages made to be sold' }).getByRole('row', { name: /^30-year fixed/ })).toContainText('Make them all to be sold');
  await expect(page.locator('dt', { hasText: /^Loans held for sale$/ }).locator('xpath=following-sibling::dd[1]')).not.toHaveText('$0');
  await expect(page.getByRole('region', { name: 'Sell loans from the portfolio' }).getByRole('rowheader', { name: /Auto loans/ })).toBeVisible();

  // Participations: the first part of a loan on offer, all the bank may buy of it, after a thorough look.
  await page.getByRole('link', { name: 'Participations', exact: true }).click();
  await expect(page).toHaveTitle('Participations, Lending – Quarry Lane Bank – De Novo');
  await expect(page.getByRole('heading', { name: 'Parts of other banks’ loans on offer' })).toBeVisible();
  const buy = page.getByRole('combobox', { name: /: how much to buy$/ }).first();
  await buy.focus();
  await expect(guidance.getByRole('heading', { name: 'Buying part of another bank’s loan' })).toBeVisible();
  await buy.press('Enter');
  await page.getByRole('option', { name: /^Buy \$/ }).last().click();
  await page.getByRole('combobox', { name: /: how hard to look first$/ }).first().click();
  await page.getByRole('option', { name: 'Look first: thorough' }).click();
  await expect(page.getByText(/To buy when the month is played: .* after \$18\.0K spent looking into the loans/)).toBeVisible();
  await page.getByRole('button', { name: 'Set participations' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in October 2026' });
  await expect(changes.getByRole('row', { name: /Took on the partner/ })).toBeVisible();
  await expect(changes.getByRole('row', { name: /(Bought part of|Looked into and walked away from) the loan to/ })).toBeVisible();
});

test('sets policies for lending and credit, hands the rest to department heads, and reads what they did', async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page);
  await foundBank(page);
  await playMonth(page);
  const guidance = page.getByRole('complementary', { name: 'Guidance' });
  await rail(page, 'Lending').click();

  // Pricing and standards run by policy from the start: a risk appetite and a floor on return, each with its guidance and a preview.
  await page.getByRole('link', { name: 'Pricing and standards', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'Who decides loan pricing' }).getByRole('radio', { name: 'Policy' })).toBeChecked();
  const appetite = page.getByRole('combobox', { name: 'Risk appetite' });
  await expect(appetite).toContainText('Moderate');
  await appetite.focus();
  await expect(guidance.getByRole('heading', { name: 'Risk appetite' })).toBeVisible();
  await appetite.press('Enter');
  await page.getByRole('option', { name: 'Conservative' }).click();
  const floor = page.getByRole('textbox', { name: 'Floor on return' });
  await floor.focus();
  await expect(guidance.getByRole('heading', { name: 'Floor on a new loan’s return' })).toBeVisible();
  await floor.fill('80');
  await expect(page.getByText(/Enter a return from 0% to 50%/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Set pricing and standards' })).toBeDisabled();
  await floor.fill('40');
  await expect(page.getByText('Over the next 12 months, against leaving things as they are.')).toBeVisible();
  await page.getByRole('button', { name: 'Set pricing and standards' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(appetite).toContainText('Conservative');

  // Tier allocation: a conservative bank takes less of the weaker tiers than the limits set here, and says so.
  await page.getByRole('link', { name: 'Tier allocation', exact: true }).click();
  await expect(page.getByText(/no more than a conservative risk appetite takes/)).toBeVisible();
  await expect(page.getByText('In force: 0%').first()).toBeVisible();

  // Mortgage sales by a rule: hold none, so every new mortgage is made to be sold.
  await page.getByRole('link', { name: 'Loan sales', exact: true }).click();
  await expect(page.getByRole('radiogroup', { name: 'Who decides mortgage sales' }).getByRole('radio', { name: 'Policy' })).toBeChecked();
  const cap = page.getByRole('textbox', { name: 'Hold no more than' });
  await cap.focus();
  await expect(guidance.getByRole('heading', { name: 'Rule for selling mortgages' })).toBeVisible();
  await cap.fill('0');
  await page.getByRole('button', { name: 'Set loan sales' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // Credit administration from the department head to a policy of the player's own.
  await page.getByRole('link', { name: 'Workouts and OREO', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Who decides credit administration' }).getByRole('radio', { name: 'Policy' }).click();
  const stance = page.getByRole('combobox', { name: 'Workout stance' });
  await stance.focus();
  await expect(guidance.getByRole('heading', { name: 'Workout stance' })).toBeVisible();
  await stance.press('Enter');
  await page.getByRole('option', { name: 'Aggressive' }).click();
  const mods = page.getByRole('region', { name: 'Modifications, by loan type' });
  await expect(mods.getByRole('row', { name: /30-year fixed/ })).toContainText('No program');
  await page.getByRole('button', { name: 'Set workouts' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();

  // The loans kept one by one by a rule, and the allowance by the cautious rule.
  await page.getByRole('link', { name: 'Material loans', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Who decides the loans kept one by one' }).getByRole('radio', { name: 'Policy' }).click();
  const secure = page.getByRole('combobox', { name: 'Ask for more collateral from' });
  await secure.focus();
  await expect(guidance.getByRole('heading', { name: 'What is done about a loan by its grade' })).toBeVisible();
  await secure.press('Enter');
  await page.getByRole('option', { name: 'Never' }).click();
  await page.getByRole('button', { name: 'Set loan actions' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await page.getByRole('link', { name: 'Credit quality', exact: true }).click();
  await page.getByRole('radiogroup', { name: 'Who decides the allowance' }).getByRole('radio', { name: 'Policy' }).click();
  await page.getByRole('combobox', { name: 'Rule' }).click();
  await page.getByRole('option', { name: 'Cautious' }).click();
  await page.getByRole('button', { name: 'Set the allowance' }).click();
  await expect(page.getByText('No changes to apply.')).toBeVisible();
  await expect(page.getByText('Weight of the adverse scenario').first()).toBeVisible();

  // A quarter on, the change list says what the policies did and why: pricing is reviewed against the floor in October.
  await playMonth(page);
  await playMonth(page);
  await playMonth(page);
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: 'Changes in October 2026' });
  await expect(changes.getByText(/under the floor of 40%/).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await rail(page, 'Delegation').click();
  const areas = page.getByRole('region', { name: 'Who decides each area' });
  for (const area of ['Credit administration', 'Material loans', 'Mortgage sales', 'Allowance for credit losses']) await expect(areas.getByRole('row', { name: new RegExp(`^${area}`) }).getByRole('radio', { name: 'Policy' })).toBeChecked();
  await rail(page, 'Lending').click();
  await page.getByRole('link', { name: 'Loan sales', exact: true }).click();
  await expect(page.getByText(/That is over what the rule holds: every new one is being made to be sold/)).toBeVisible();
  await expect(page.getByText('The rule is selling them all')).toBeVisible();
});

test('works every Lending tab by keyboard: each control can be reached, has a name, and is explained', async ({ page }) => {
  test.setTimeout(180_000);
  await prepare(page);
  await foundBank(page);
  for (let i = 0; i < 3; i++) await playMonth(page);
  // The section from the rail, then each of its tabs, by keyboard alone.
  await rail(page, 'Lending').focus();
  await page.keyboard.press('Enter');
  // The screens that only show the bank (its pipeline, its portfolio) have nothing to apply; every other decides something, and has its guidance beside it.
  const shows = ['Pipeline', 'Portfolio and vintages'];
  const tabs = ['Products', 'Pricing and standards', 'Tier allocation', 'Pipeline', 'Portfolio and vintages', 'Credit quality', 'Material loans', 'Workouts and OREO', 'Loan sales', 'Programs', 'Participations'];
  const guide = page.getByRole('complementary', { name: 'Guidance' });
  for (const tab of tabs) {
    await page.getByRole('navigation', { name: 'Lending pages' }).getByRole('link', { name: tab, exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveTitle(`${tab}, Lending – Quarry Lane Bank – De Novo`);
    const decides = !shows.includes(tab);
    if (decides) {
      await expect(guide).toBeVisible();
    } else {
      await expect(page.getByRole('main').locator('input, [role="combobox"]').first()).toBeVisible();
      await expect(guide).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('button', { name: 'Discard changes' })).toHaveCount(0);
    }
    // Everything on the screen that can be worked: it has a name, and the keyboard can get to it (by Tab, or by the arrow keys within its group).
    const controls = await page.getByRole('main').evaluate((main) => {
      const found = [...main.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="combobox"], [role="checkbox"], [role="switch"], [role="slider"], [role="spinbutton"], [role="tab"]')];
      return found
        .filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true' && el.getAttribute('aria-hidden') !== 'true' && (el as HTMLInputElement).type !== 'hidden';
        })
        .map((el, at) => {
          el.setAttribute('data-walk', String(at));
          const labelled = (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
          const name = (el.getAttribute('aria-label') ?? '') || labelled || ((el as HTMLInputElement).labels?.[0]?.textContent ?? '') || (el.textContent ?? '') || el.title;
          const group = el.closest('[role="radiogroup"], [role="tablist"], [role="toolbar"]');
          // A table's filter shows and hides rows: it sets nothing of the bank's.
          const setting = el.matches('input:not([type="search"]), select, textarea, [role="radio"], [role="combobox"], [role="checkbox"], [role="switch"], [role="slider"], [role="spinbutton"]');
          return { at, tag: `${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[${el.getAttribute('role') ?? ''}]` : ''}`, name: name.trim().slice(0, 80), reachable: el.tabIndex >= 0 || Boolean(group?.querySelector('[tabindex="0"]')), setting };
        });
    });
    expect(controls.filter((control) => control.name === '').map((control) => `${tab}: ${control.tag} has no name`)).toEqual([]);
    expect(controls.filter((control) => !control.reachable).map((control) => `${tab}: ${control.name} cannot be reached by keyboard`)).toEqual([]);
    // On a screen that decides, every setting says what it is and what it affects once it has the focus (19 §6).
    const unexplained: string[] = [];
    for (const control of decides ? controls.filter((entry) => entry.setting) : []) {
      await page.locator(`[data-walk="${control.at}"]`).focus();
      const explained = (await guide.getByRole('heading', { level: 2 }).count()) === 1 && (await guide.locator('p').first().textContent())?.trim() !== '' && (await guide.getByRole('heading', { name: 'What it affects' }).count()) === 1;
      if (!explained) unexplained.push(`${tab}: ${control.name}`);
    }
    expect(unexplained).toEqual([]);
  }
});
