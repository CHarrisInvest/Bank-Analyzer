import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { bankConfig, businessesUi, groupMoneyUi, homeUi, insurerUi, linesBeyondUi, reportsUi, treasuryUi } from '@denovo/config';
import { createEngine, readSaveHeader } from '@denovo/sim';
import { marketAssets } from '../test/business-games';
import { goToBusiness, openBusinesses } from './business-saves';
import { stormAssets, stormFiles, takenOver } from '../test/storm-games';
import { openOn } from './loan-saves';
import { rail } from './support';

/** A business from the catalog to its end, across the sections (Stage 35, H1): what each screen says of it at each stage, and its result the same wherever it stands. The other tests of the lines stay on one screen each. */
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const go = (page: Page, place: string) => page.evaluate((to) => { location.hash = to; }, `#/play/${place}`);
const region = (page: Page, name: string | RegExp) => page.getByRole('region', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const orders = (page: Page) => region(page, 'Orders for this business');
const signed = (page: Page) => region(page, /^Signed for / );
const stands = (page: Page) => region(page, 'Where it stands');
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b/);
const monthOf = (page: Page) => page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
async function play(page: Page, times = 1) {
  for (let i = 0; i < times; i++) {
    const was = (await monthOf(page).textContent()) ?? '';
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(monthOf(page)).not.toHaveText(was);
  }
}
/** Leaves the page of a business and comes back: a screen keeps what it said until the engine has answered for the new month, so what is read right after a month may be the month before's. */
async function drawnAnew(page: Page) {
  const at = await page.evaluate(() => location.hash);
  // The page stands whole as the month left it, before it is left.
  await expect(stands(page)).toBeVisible();
  await go(page, 'settings');
  await expect(stands(page)).toHaveCount(0);
  await page.evaluate((to) => { location.hash = to; }, at);
  await expect(stands(page)).toBeVisible();
}
/** Plays until the page of a business says that its approval is in hand, renewing one that runs out on the way. */
async function toApproval(page: Page) {
  const opens = region(page, 'What opens it'), renew = region(page, 'Renew its approval').getByRole('button');
  for (let month = 0; (await opens.count()) === 0; month++) {
    expect(month).toBeLessThan(18);
    if ((await renew.count()) > 0) {
      await renew.first().press('Enter');
      await expect(renew).toHaveCount(0);
    }
    await play(page);
    await drawnAnew(page);
    await expect(stands(page)).not.toContainText('Refused');
  }
}
/** Signs the payment that sets a business up, and plays the month it is paid in. */
async function pay(page: Page) {
  const button = region(page, 'What opens it').getByRole('button', { name: /^Pay \$[\d,]+ to set it up in / });
  if ((await button.count()) === 0) await play(page);
  await button.press('Enter');
  await expect(signed(page)).toContainText(/Pay \$[\d,]+ to set it up\./);
  await play(page);
  await expect(region(page, 'What opens it')).toHaveCount(0);
}
/** A launch drawn up as it is proposed, signed, and its page opened. */
async function launch(page: Page, line: string, way: string) {
  await go(page, `businesses/start/${line}?way=${way}`);
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
  await page.getByRole('link', { name: `Go to the page of ${nameOf(line)}` }).press('Enter');
  await expect(stands(page)).toBeVisible();
}
/** Orders the closing of the business whose page is open, and plays its month. */
async function close(page: Page) {
  await orders(page).getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await orders(page).getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(signed(page)).toContainText('Close it.');
  await play(page);
  await expect(stands(page)).toContainText('Winding down');
}
/** The rows of a table's file, by the first of its columns. */
async function file(page: Page, button: ReturnType<Page['getByRole']>): Promise<Map<string, Record<string, string>>> {
  const download = page.waitForEvent('download');
  await button.press('Enter');
  const [head = [], ...rows] = (await readFile(await (await download).path(), 'utf8')).replace(/^\uFEFF/, '').trim().split('\r\n').map((row) => [...`${row},`.matchAll(/("(?:[^"]|"")*"|[^,]*),/g)].map((cell) => (cell[1] ?? '').replace(/^"|"$/g, '')));
  return new Map(rows.map((row) => [row[0] ?? '', Object.fromEntries(head.map((name, i) => [name, row[i] ?? '']))]));
}
/** One engine for the games with clients and one for the others: a save opens on the data it was made with. */
const engines = [false, true].map((clients) => marketAssets(clients).then((assets) => createEngine(bankConfig, { checkInvariants: false, assets })));

/** The game as it stands, as its own file. */
async function saveFile(page: Page): Promise<Uint8Array> {
  await go(page, 'settings/saves');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a save file' }).click();
  return new Uint8Array(await readFile(await (await download).path()));
}
/** What the line earned in the month last closed and over the last year, in cents, by the game itself. */
async function earned(page: Page, line: string, clients: boolean): Promise<{ readonly month: number; readonly year: number }> {
  const run = await engines[clients ? 1 : 0];
  if (!run) throw new Error('no engine');
  const game = run.load(await saveFile(page));
  const own = run.lineResults(game).find((one) => one.line === line), last = own?.months.at(-1);
  if (!own || last?.month !== game.meta.monthIndex - 1) throw new Error(`${line} has no result of the last month`);
  return { month: last.net, year: own.net };
}
const whole = (cents: number) => `${cents < 0 ? '−' : ''}$${Math.round(Math.abs(cents) / 100).toLocaleString('en-US')}`;
/** As a list writes it: to three figures. */
const short = (cents: number) => new RegExp(`${cents < 0 ? '−' : ''}\\$${String(Math.floor(Math.abs(cents) / 100_000))}\\.\\d+K|${whole(cents).replace('$', '\\$')}`);

/** The result of a line on every screen that tells it: one figure. `closed`: whether a month of it at work has closed, before which its own page has none. `agreement`: it runs under one with an outside company. */
async function sameEverywhere(page: Page, id: number, line: string, { closed = true, agreement = false, clients = false } = {}) {
  const { month, year } = await earned(page, line, clients), name = nameOf(line);
  expect(month).not.toBe(0);
  // In full where a page has it in full: the list of businesses and the page of the business, and the files of Performance and of Reports.
  await go(page, 'businesses/active');
  const row = page.getByRole('grid', { name: 'The bank’s businesses' }).getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) });
  await expect(row.getByTitle(whole(month), { exact: true }).first()).toBeVisible();
  await expect(row.getByTitle(whole(year), { exact: true }).first()).toBeVisible();
  if (closed) {
    await go(page, `businesses/line/${String(id)}`);
    await expect(region(page, /^Its last month closed: /).locator('dt').filter({ hasText: /^After tax$/ }).locator('xpath=following-sibling::dd[1]')).toHaveText(whole(month));
  }
  await go(page, 'businesses/performance');
  const parts = region(page, 'What each part earned');
  await expect(parts.getByRole('row', { name: new RegExp(`^${name}`) })).toBeVisible();
  const cents = (text = '') => Math.round(Number(text) * 100);
  expect(cents((await file(page, parts.getByRole('button', { name: 'Export CSV' }))).get(name)?.['Net income'])).toBe(month);
  await go(page, 'reports/statements');
  await page.getByLabel('Statement', { exact: true }).selectOption({ label: reportsUi.pages.lines });
  await page.getByLabel('Period', { exact: true }).selectOption({ label: reportsUi.spans.month });
  const lines = await file(page, region(page, reportsUi.pages.lines).getByRole('button', { name: 'Export CSV' }));
  expect(cents(Object.entries(lines.get(name) ?? {}).find(([head]) => head.startsWith('Net income'))?.[1])).toBe(month);
  // To three figures elsewhere: Home, Business health, and the agreement under Partnerships.
  await go(page, 'home');
  await expect(region(page, homeUi.businesses.title).getByRole('row', { name: new RegExp(`^${name}`) })).toContainText(short(month));
  await go(page, 'businesses/health');
  await expect(page.getByRole('table', { name: 'The lines and their results' }).getByRole('row', { name: new RegExp(`^${name}`) }).getByRole('cell').first()).toHaveText(short(month));
  if (agreement) {
    await go(page, 'businesses/partnerships');
    await expect(region(page, 'Agreements').getByRole('row').filter({ hasText: name })).toContainText(short(month));
  }
}

test('a business from the catalog to its first month, to work, to its end: every screen says where it stands, and its result is one figure', async ({ page }) => {
  test.setTimeout(240_000);
  const line = 'treasury', name = nameOf(line), row = new RegExp(`^${name}`);
  const game = await openBusinesses(page, 'lenders'), own = `businesses/line/${String(game.businesses.next)}`;
  const home = region(page, homeUi.businesses.title).getByRole('row', { name: row }), waits = region(page, homeUi.waits.title);
  const modes = page.getByRole('radiogroup', { name: `Who decides on ${name}` }), how = { agreement: true, clients: true };
  await rail(page, 'Businesses').press('Enter');
  await region(page, 'Lines of business').getByRole('button', { name, exact: true }).press('Enter');
  await page.getByRole('link', { name: `Start this business: ${name}, with an outside company` }).press('Enter');
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();

  // Signed: there, and nothing of it at work or earned.
  await go(page, 'home');
  await expect(home).toContainText('To be filed');
  await expect(home).toContainText('None yet');
  await go(page, 'risk/applications');
  await expect(page.getByRole('table', { name: 'Reviews of the businesses' }).getByRole('row', { name: row })).toBeVisible();
  await go(page, 'businesses/partnerships');
  const agreement = region(page, 'Agreements').getByRole('row').filter({ hasText: name });
  await expect(agreement).toContainText('Signed, not at work yet');
  await play(page);

  // On its way: Plan counts nothing of it, and says what must still go well.
  await go(page, 'plan/forecast');
  await expect(page.getByText(`${name} is not open yet.`, { exact: false })).toBeVisible();
  await expect(page.getByRole('table', { name: linesBeyondUi.forecast.title }).getByRole('row', { name: row })).toHaveCount(0);
  await go(page, 'delegation');
  await expect(region(page, homeUi.delegation.title).getByRole('row', { name: row })).toContainText('It is not set up yet.');
  await go(page, own);
  await expect(stands(page)).toContainText('Being set up');
  await toApproval(page);

  // Approved: Home asks for the payment and leads to where it is signed, and asks no more once it is.
  await rail(page, 'Home').press('Enter');
  await expect(home).toContainText('Approved, not set up');
  await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: name }).first()).toContainText(homeUi.alerts.answer);
  await waits.getByRole('listitem').filter({ hasText: 'to set it up' }).getByRole('link', { name: `Go to ${name}` }).press('Enter');
  await pay(page);
  await expect(stands(page)).toContainText('Open');

  // Paid for and not a month at work: what setting it up cost is the first of its results, everywhere alike.
  await sameEverywhere(page, game.businesses.next, line, { ...how, closed: false });
  await go(page, 'home');
  await expect(waits).not.toContainText('to set it up');
  await play(page, 2);

  // At work: one figure, a place of its own in the forecast, and terms of its own under Delegation.
  await sameEverywhere(page, game.businesses.next, line, how);
  await expect(agreement).toContainText('In force');
  await go(page, 'plan/forecast');
  await expect(page.getByRole('table', { name: linesBeyondUi.forecast.title }).getByRole('row', { name: row })).toBeVisible();
  await expect(page.getByText(`${name} is not open yet.`, { exact: false })).toHaveCount(0);
  await go(page, 'delegation');
  await expect(modes.getByRole('radio', { name: 'Delegated' })).toBeChecked();
  await plain(page);

  // Told to close: it serves those it has, and says so on every one of them.
  await go(page, own);
  await close(page);
  await go(page, 'home');
  await expect(home).toContainText('Winding down');
  await go(page, 'businesses/partnerships');
  await expect(agreement).toContainText('Ending');
  await go(page, 'plan/forecast');
  await expect(region(page, linesBeyondUi.forecast.turns)).toContainText(`${name}: ${linesBeyondUi.forecast.closing.replace(/^./, (one) => one.toLowerCase())}`);
  await go(page, 'delegation');
  await expect(region(page, homeUi.delegation.title).getByRole('row', { name: row })).toBeVisible();
  await expect(modes).toHaveCount(0);
  await sameEverywhere(page, game.businesses.next, line, how);

  // Its customers handed over, it is over: gone from the lists of what is at work, and kept among those that ended, in the accounts of its months.
  await go(page, own);
  const clients = region(page, 'Orders for its clients'), { handover } = treasuryUi.orders;
  await clients.getByRole('button', { name: handover.name }).press('Enter');
  await clients.getByRole('button', { name: new RegExp(`^${handover.sign} in `) }).press('Enter');
  await expect(signed(page)).toBeVisible();
  for (let month = 0; !(await stands(page).innerText()).includes('Closed'); month++) {
    expect(month).toBeLessThan(6);
    await play(page);
    await expect(stands(page)).toBeVisible();
  }
  await expect(region(page, 'What became of it')).toBeVisible();
  await expect(region(page, /^Its last month closed: /)).toHaveCount(0);
  await plain(page);
  await go(page, 'businesses/active');
  await expect(region(page, 'Closed, refused and withdrawn').getByRole('row', { name: row })).toContainText('Closed');
  await go(page, 'home');
  await expect(region(page, homeUi.businesses.title)).toBeVisible();
  await expect(home).toHaveCount(0);
  await go(page, 'businesses/partnerships');
  await expect(region(page, 'Agreements')).toBeVisible();
  await expect(agreement).toHaveCount(0);
  await go(page, 'delegation');
  await expect(region(page, homeUi.delegation.title)).toBeVisible();
  await expect(region(page, homeUi.delegation.title).getByRole('row', { name: row })).toHaveCount(0);
  await go(page, 'reports/statements');
  await page.getByLabel('Statement', { exact: true }).selectOption({ label: reportsUi.pages.lines });
  await page.getByLabel('Period', { exact: true }).selectOption({ label: reportsUi.spans.trailing });
  await expect(region(page, reportsUi.pages.lines).getByRole('row', { name: row })).toBeVisible();
  // Nor does a forecast tell anything of it any more, while it goes on telling of the others.
  await go(page, 'plan/forecast');
  await expect(page.getByRole('table', { name: linesBeyondUi.forecast.title }).getByRole('row', { name: new RegExp(`^${nameOf('servicing')}`) })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(name);
  await go(page, 'businesses/catalog?line=treasury');
  await expect(page.getByRole('region', { name, exact: true })).not.toContainText('Closed to the bank');

  // Nothing is left of it, so the line may be had again: a business of its own number, application and results, beside the record of the first.
  const second = game.businesses.next + 1;
  await launch(page, line, 'partner');
  await toApproval(page);
  await pay(page);
  await play(page, 2);
  await expect(region(page, 'Can it do business').getByRole('row', { name: /^Working / })).toBeVisible();
  await sameEverywhere(page, second, line, how);
  await go(page, 'businesses/active');
  const list = page.getByRole('grid', { name: 'The bank’s businesses' });
  await expect(list.getByRole('link', { name, exact: true })).toHaveAttribute('href', `#/play/businesses/line/${String(second)}`);
  await expect(region(page, 'Closed, refused and withdrawn').getByRole('row', { name: row })).toHaveCount(1);
  await go(page, 'home');
  await expect(home).toHaveCount(1);
  await go(page, own);
  await expect(region(page, 'What became of it')).toContainText('It has been proposed again since.');
  await plain(page);
});

for (const [way, says] of [['liftout', 'hires a team away for a business'], ['build', 'builds a business itself']] as const)
  test(`${says}, from its launch to its first people at work`, async ({ page }) => {
    test.setTimeout(150_000);
    await openBusinesses(page, 'atWork');
    await launch(page, 'treasury', way);
    await expect(stands(page)).toContainText(businessesUi.routes[way]);
    await toApproval(page);
    await pay(page);
    // Its people come as the months are played: at once a team that knew it was coming, later those looked for.
    const staffed = region(page, 'Can it do business').getByRole('row', { name: /^Staffed / }), there = /^Staffed\s+Yes/;
    await expect(staffed).toHaveText(/Not yet/);
    // The first to come may be fewer than its work asks for: it is played until they are enough, each month read as it was drawn.
    for (let month = 0; !there.test(await staffed.innerText()); month++) {
      expect(month).toBeLessThan(8);
      await play(page);
      await drawnAnew(page);
      await expect(staffed).toBeVisible();
    }
    await expect(staffed).toContainText('Yes');
    await expect(region(page, /^Its last month closed: /).getByText(/^[1-9][\d.]* (person|people)$/)).toBeVisible();
    await plain(page);
  });

test('hands a business to an outside company and plays it: one closes, the other opens in its place', async ({ page }) => {
  test.setTimeout(150_000);
  const line = 'treasury', game = await openBusinesses(page, 'desks'), next = String(game.businesses.next), was = await goToBusiness(page, game, line);
  await orders(page).getByRole('button', { name: 'Hand it to an outside company' }).press('Enter');
  await orders(page).getByRole('button', { name: /^Order the handover in / }).press('Enter');
  await expect(signed(page)).toContainText('which runs it from then on.');
  await play(page);
  await go(page, `businesses/line/${next}`);
  await expect(stands(page)).toContainText('With an outside company');
  await toApproval(page);
  await pay(page);
  await play(page);
  await expect(region(page, 'Can it do business').getByRole('row', { name: /^Staffed Yes/ })).toContainText('The outside company brings the people.');
  await go(page, `businesses/line/${String(was)}`);
  await expect(stands(page)).toContainText(/Winding down|Closed/);
  await plain(page);
});

test('asks a price and plays the month: the business goes on under its owner, and a price may be asked again', async ({ page }) => {
  const game = await openBusinesses(page, 'group');
  await goToBusiness(page, game, 'settlement');
  const ask = orders(page).getByRole('button', { name: 'Ask a price for it' });
  await ask.press('Enter');
  await orders(page).getByLabel('Price asked').fill('750,000');
  await orders(page).getByRole('button', { name: /^Ask this price in / }).press('Enter');
  await expect(signed(page)).toContainText('Ask $750,000');
  await expect(ask).toHaveCount(0);
  await play(page);
  await expect(stands(page)).toContainText('Open');
  await expect(signed(page)).toHaveCount(0);
  await ask.press('Enter');
  await expect(orders(page).getByLabel('Price asked')).toBeVisible();
  await plain(page);
});

test('takes back a change made to several businesses at once: each has the terms it had', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await go(page, 'businesses/active');
  const list = page.getByRole('grid', { name: 'The bank’s businesses' });
  const row = (line: string) => list.getByRole('row').filter({ has: page.getByRole('link', { name: nameOf(line), exact: true }) });
  const both = ['treasury', 'ria'];
  await expect(list).toBeVisible();
  for (const line of both) await expect(row(line)).toContainText('$');
  const before = await Promise.all(both.map((line) => row(line).innerText()));
  await row('treasury').getByRole('gridcell').first().click();
  await row('ria').getByRole('gridcell').first().click({ modifiers: ['Control'] });
  await expect(page.getByText(/^2 businesses are chosen\./)).toBeVisible();
  await page.getByRole('combobox', { name: 'People kept', exact: true }).press('Enter');
  await page.getByRole('option', { name: 'Lean', exact: true }).press('Enter');
  const change = page.getByRole('button', { name: 'Change their terms' });
  await expect(change).toBeEnabled();
  await change.press('Enter');
  for (const line of both) await expect(row(line)).toContainText('Lean');
  // Each is an order of its own in the month's changes, and goes back alone.
  await page.getByRole('button', { name: /^Changes/ }).click();
  const changes = page.getByRole('dialog', { name: /^Changes/ }), asks = page.getByRole('dialog', { name: 'Withdraw this order?' });
  await expect(changes.getByRole('button', { name: /^Withdraw the order for / })).toHaveCount(both.length);
  for (const line of both) {
    await changes.getByRole('button', { name: new RegExp(`^Withdraw the order for ${nameOf(line)}`) }).press('Enter');
    await asks.getByRole('button', { name: 'Withdraw the order' }).press('Enter');
    await expect(changes.getByRole('status').filter({ hasText: `Withdrawn. ${nameOf(line)}` })).toBeVisible();
  }
  // For a few milliseconds after the inner window has gone the outer one does not hear Escape yet, and a second press closes it. It
  // is pressed only while the window is there, and one that no press closes fails here.
  await expect(async () => {
    if ((await changes.count()) > 0) await page.keyboard.press('Escape');
    await expect(changes).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 5_000 });
  // The list is drawn anew a moment after the last order has gone.
  await expect.poll(() => Promise.all(both.map((line) => row(line).innerText()))).toEqual(before);
});

test('a company its state takes over: every screen says so, it asks for nothing more, and nothing comes home from it', async ({ page }) => {
  test.setTimeout(120_000);
  const { engine: run, game, id } = takenOver(await stormAssets()), name = nameOf('insurer'), row = new RegExp(`^${name}`), { seized } = businessesUi;
  await openOn(page, stormFiles(), run, game);
  await go(page, `businesses/line/${String(id)}`);
  await expect(stands(page)).toBeVisible();
  await expect(stands(page)).not.toContainText(seized.name);
  await play(page);
  // In the month it is taken over: said where it stands, with nothing to order, no date and no money asked for.
  await expect(stands(page)).toContainText(seized.name);
  await expect(stands(page)).toContainText(seized.says);
  await expect(orders(page).getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Its license runs out');
  await expect(page.getByRole('main')).not.toContainText('Why it took no new business');
  await plain(page);
  await go(page, 'home');
  await expect(region(page, homeUi.businesses.title).getByRole('row', { name: row })).toContainText(seized.name);
  await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: name }).first()).toContainText(homeUi.alerts.serious);
  await expect(region(page, homeUi.waits.title)).not.toContainText(name);
  await go(page, 'delegation');
  const mode = region(page, homeUi.delegation.title).getByRole('row', { name: row });
  await expect(mode).toContainText(homeUi.delegation.seized);
  await expect(mode.getByRole('radio')).toHaveCount(0);
  await go(page, 'risk/applications');
  await expect(page.getByRole('table', { name: 'Licenses of the businesses' }).getByRole('row', { name: row })).toContainText('the business is closing');
  // Its agreement ends with it, and nothing of it is to be started again.
  await go(page, 'businesses/partnerships');
  await expect(region(page, 'Agreements').getByRole('row').filter({ hasText: name })).toContainText('Ending');
  await expect(region(page, 'Companies the bank relies on').getByRole('row').filter({ hasText: name }).first()).toContainText('None');
  // Played until it is wound up: it stands among those that ended, and holds nothing for its owner.
  await go(page, `businesses/line/${String(id)}`);
  const became = region(page, 'What became of it');
  for (let month = 0; (await became.count()) === 0; month++) {
    expect(month).toBeLessThan(24);
    await play(page);
    await expect(stands(page)).toBeVisible();
  }
  await expect(became).toContainText('Its state took it over and has wound it up. Nothing came home from it.');
  await expect(region(page, 'The money left in it')).toHaveCount(0);
  await go(page, 'businesses/active');
  const over = region(page, 'Closed, refused and withdrawn').getByRole('row', { name: row });
  await expect(over).toBeVisible();
  await expect(over).not.toContainText('It still holds');
  await go(page, 'home');
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await expect(region(page, homeUi.businesses.title)).toHaveCount(0);
});

test('a review refused in the month its answer falls due: every screen that told of the proposal says so, and nothing goes on waiting for it', async ({ page }) => {
  test.setTimeout(120_000);
  // Five lines were proposed at once. Which of them is turned down is the engine's own draw.
  const line = 'agentCards', name = nameOf(line), row = new RegExp(`^${name}`);
  const game = await openBusinesses(page, 'answering'), id = await goToBusiness(page, game, line);
  const reviews = page.getByRole('table', { name: 'Reviews of the businesses' }).getByRole('row', { name: row }), home = region(page, homeUi.businesses.title), dates = region(page, homeUi.waits.title);
  const agreement = region(page, 'Agreements').getByRole('row').filter({ hasText: name });
  await expect(stands(page)).toContainText('Under review');
  const due = ((await monthOf(page).textContent()) ?? '').trim();
  await go(page, 'risk/applications');
  await expect(reviews).toContainText(`Pending: due ${due}`);
  const cost = (await reviews.getByRole('cell').last().innerText()).trim();
  await go(page, 'businesses/partnerships');
  await expect(agreement).toContainText('Signed, not at work yet');
  await go(page, 'home');
  await expect(home.getByRole('row', { name: row })).toContainText('Under review');
  await play(page);
  await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: name })).toContainText(/Serious.*refused\./s);
  await expect(home.getByRole('row', { name: new RegExp(`^${nameOf('equipment')}`) })).toBeVisible();
  await expect(home.getByRole('row', { name: row })).toHaveCount(0);
  await expect(dates).not.toContainText(name);
  await go(page, `businesses/line/${String(id)}`);
  await expect(stands(page)).toContainText('Refused');
  const became = region(page, 'What became of it');
  await expect(became).toContainText(`turned it down in ${due}.`);
  const paid = /Filing it cost (\$[\d,]+)/.exec(await became.innerText())?.[1] ?? '', again = /before ([A-Z][a-z]+ 20\d\d)/.exec(await became.innerText())?.[1] ?? '';
  await expect(orders(page)).toHaveCount(0);
  await plain(page);
  await go(page, 'risk/applications');
  await expect(reviews).toContainText(`Refused, ${due}`);
  // What the filing cost is one sum, short here and whole on its page.
  expect(cost).toBe(`$${(Number(paid.replace(/[$,]/g, '')) / 1000).toFixed(1)}K`);
  await expect(reviews.getByRole('cell').last()).toHaveText(cost);
  await go(page, 'businesses/active');
  await expect(region(page, 'Closed, refused and withdrawn').getByRole('row', { name: row })).toContainText('Refused');
  await go(page, 'businesses/partnerships');
  await expect(region(page, 'Agreements')).toBeVisible();
  await expect(agreement).toHaveCount(0);
  await go(page, 'delegation');
  await expect(region(page, homeUi.delegation.title).getByRole('row', { name: new RegExp(`^${nameOf('equipment')}`) })).toBeVisible();
  await expect(region(page, homeUi.delegation.title).getByRole('row', { name: row })).toHaveCount(0);
  await go(page, 'plan/forecast');
  await expect(page.getByText(`${nameOf('trust')} is not open yet.`, { exact: false })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText(name);
  for (const place of [`businesses/catalog?line=${line}`, `businesses/start/${line}`]) {
    await go(page, place);
    await expect(page.getByRole('main')).toContainText(`Closed to the bank until ${again}.`);
  }
});

const { money, group } = groupMoneyUi;
/** Chooses an order for a business in the form of Corporate, Structure, by the keyboard. */
async function draftMoney(page: Page, line: string, act: keyof typeof money.acts, sum: string) {
  const form = page.getByRole('table', { name: money.title });
  await form.getByRole('combobox', { name: `${nameOf(line)}: order` }).press('Enter');
  await page.getByRole('option', { name: money.acts[act], exact: true }).press('Enter');
  await form.getByRole('textbox', { name: `${nameOf(line)}: amount` }).fill(sum);
}
async function signMoney(page: Page) {
  await page.getByRole('button', { name: new RegExp(`^${money.sign}`) }).press('Enter');
  await expect(page.getByText(money.signed)).toBeVisible();
}
const dollarsOf = (text: string) => Number(text.replace('−', '-').replace(/[$,]/g, ''));
/** A company of the group as Structure has it, in whole dollars; the holding company where no line is named. */
async function companyRow(page: Page, line: string | null) {
  // Opened anew: a page that stays open shows the month before until it has read the next.
  await go(page, 'home');
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await go(page, 'corporate/structure');
  const row = page.getByRole('table', { name: group.title }).getByRole('row', { name: new RegExp(`^${line === null ? group.parent : nameOf(line)}`) });
  await expect(row).toBeVisible();
  const [, stage = '', cash = '', capital = '', owes = '', last = ''] = await row.getByRole('cell').allInnerTexts();
  return { stage, owes, cash: dollarsOf(cash), capital: dollarsOf(capital), last: dollarsOf(last) };
}
/** One set of books as Reports has it, in whole dollars. */
async function books(page: Page, scope: string) {
  await go(page, 'reports/statements');
  await page.getByLabel('Reporting scope', { exact: true }).selectOption({ label: scope });
  await page.getByLabel('Period', { exact: true }).selectOption({ label: reportsUi.spans.month });
  const figure = async (name: string) => Math.round(dollarsOf(await page.getByRole('main').locator('dt').filter({ hasText: new RegExp(`^${name}$`) }).locator('xpath=following-sibling::dd[1]').innerText()));
  return { assets: await figure('Assets'), liabilities: await figure('Liabilities'), equity: await figure('Equity'), net: await figure('Net income') };
}

test('the group’s money: capital for two businesses in one signing, a loan of the bank’s and its return, and money home, each sum one figure on every screen', async ({ page }) => {
  test.setTimeout(240_000);
  const game = await openBusinesses(page, 'group'), closings = nameOf('settlement'), swaps = nameOf('swapOffice'), over = nameOf('cdcCompany');
  const opened = readSaveHeader(await saveFile(page)).stateHash;
  const before = { closings: await companyRow(page, 'settlement'), swaps: await companyRow(page, 'swapOffice') };

  // Signed together, and said on each business's own page. Terms that would undo one of them are refused, with that one by name.
  await draftMoney(page, 'settlement', 'capitalize', '50,000');
  await draftMoney(page, 'swapOffice', 'capitalize', '40,000');
  await signMoney(page);
  // It is said where it was signed, and the focus is there.
  await expect(page.locator(':focus')).toHaveText(/^Signed for .*: The orders for the group’s money\./);
  await expect(signed(page).getByRole('button', { name: /^Withdraw the order/ })).toHaveCount(2);
  for (const [line, sum] of [['swapOffice', '$40,000'], ['settlement', '$50,000']] as const) {
    await goToBusiness(page, game, line);
    await expect(signed(page)).toContainText(`Pay ${sum} of capital into its company.`);
  }
  const terms = region(page, /^Its order for /).first();
  await terms.getByRole('radio', { name: 'Manual' }).click();
  await terms.getByRole('checkbox', { name: insurerUi.title.topics.review.label }).click();
  await expect(terms).toContainText('This would be refused. An order signed for the company this month stands in the way: the capital to be paid into it.');
  await page.getByRole('button', { name: 'Discard changes' }).click();

  // Taken back one after the other, the game is the one that never signed them.
  await go(page, 'corporate/structure');
  for (const name of [closings, swaps]) {
    await signed(page).getByRole('button', { name: new RegExp(`^Withdraw the order for ${name}`) }).press('Enter');
    await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order' }).press('Enter');
    await expect(signed(page).getByRole('status')).toContainText(`Withdrawn. ${name}`);
    await expect(signed(page).getByRole('status')).toBeFocused();
  }
  expect(readSaveHeader(await saveFile(page)).stateHash).toBe(opened);
  await go(page, 'corporate/structure');
  await draftMoney(page, 'settlement', 'capitalize', '50,000');
  await draftMoney(page, 'swapOffice', 'capitalize', '40,000');
  await signMoney(page);
  await play(page);

  // Paid: each has its capital less what its month came to, on Structure as by its own books, and Home says what was paid.
  for (const [line, name, sum, was] of [['settlement', closings, 50_000, before.closings], ['swapOffice', swaps, 40_000, before.swaps]] as const) {
    const now = await companyRow(page, line);
    expect(now.capital).toBe(was.capital + sum + now.last);
    expect(now.cash).toBe(was.cash + sum + now.last);
    expect(await books(page, name)).toEqual({ assets: now.cash, liabilities: 0, equity: now.capital, net: now.last });
  }
  await go(page, 'home');
  for (const [name, sum] of [[closings, '$50.0K'], [swaps, '$40.0K']] as const) await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: name })).toContainText(`${sum} of capital from its owner: paid.`);
  await sameEverywhere(page, await goToBusiness(page, game, 'settlement'), 'settlement');

  // The bank lends to its company for a month, and another that was never set up is told to close.
  await goToBusiness(page, game, 'cdcCompany');
  await orders(page).getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await orders(page).getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(signed(page)).toContainText('Close it.');
  const lent = await companyRow(page, 'swapOffice');
  await draftMoney(page, 'swapOffice', 'advance', '100,000');
  await signMoney(page);
  await play(page);
  const owing = await companyRow(page, 'swapOffice');
  expect(owing.owes).toBe('$100,000 to the bank, lent for a month');
  expect(owing.capital).toBe(lent.capital + owing.last);
  expect(owing.cash).toBe(owing.capital + 100_000);
  expect(await books(page, swaps)).toEqual({ assets: owing.cash, liabilities: 100_000, equity: owing.capital, net: owing.last });

  // It is over and holds what it was formed on: one sum on its page and here, sent home by one order while the loan pays itself back.
  const left = await companyRow(page, 'cdcCompany'), parent = await companyRow(page, null), sum = left.cash.toLocaleString('en-US');
  expect(left).toMatchObject({ stage: 'Closed', capital: left.cash, owes: group.owes.nothing });
  await goToBusiness(page, game, 'cdcCompany');
  await expect(region(page, 'What became of it')).toContainText(`It still holds $${sum}.`);
  await expect(region(page, 'The money left in it')).toContainText(`$${sum} is still in the company.`);
  await go(page, 'corporate/structure');
  await expect(page.getByRole('table', { name: money.title }).getByRole('row', { name: new RegExp(`^${over}`) })).toContainText(`Up to $${sum} may go home.`);
  await draftMoney(page, 'cdcCompany', 'distribute', sum);
  await signMoney(page);
  await play(page);
  const paidBack = await companyRow(page, 'swapOffice');
  expect(paidBack).toMatchObject({ owes: group.owes.nothing, cash: paidBack.capital });
  expect(paidBack.cash).toBe(owing.cash - 100_000 + paidBack.last);
  expect(await books(page, swaps)).toMatchObject({ assets: paidBack.cash, liabilities: 0, equity: paidBack.capital, net: paidBack.last });
  // What came home is the holding company's cash, less the bills of its month, and no income of it.
  const after = await companyRow(page, null), bills = parent.cash + left.cash - after.cash;
  expect(bills).toBeGreaterThan(0);
  expect(bills).toBeLessThan(10_000);
  expect(await books(page, reportsUi.scopes.parent)).toMatchObject({ equity: after.capital, net: after.last });
  expect(Math.abs(after.last)).toBeLessThan(left.cash / 10);
  await go(page, 'home');
  await expect(region(page, /^Alerts in /).getByRole('listitem').filter({ hasText: over })).toContainText('paid');
  await goToBusiness(page, game, 'cdcCompany');
  await expect(region(page, 'What became of it')).toContainText('nothing is left of it');
  await expect(region(page, 'The money left in it')).toHaveCount(0);
  await go(page, 'corporate/structure');
  await expect(page.getByRole('table', { name: money.title }).getByRole('row', { name: new RegExp(`^${over}`) })).toHaveCount(0);
  await plain(page);
});
