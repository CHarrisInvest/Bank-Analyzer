import { expect, test, type Page } from '@playwright/test';
import { businessesUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { rail } from './support';

/** The bank's own businesses run by the screens alone: their terms together and one by one, and each order of a business where it is open (Stage 35, B3). */
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const guide = (page: Page) => page.getByRole('complementary', { name: 'Guidance' });
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for this business' });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function play(page: Page, times: number) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
  for (let i = 0; i < times; i++) {
    const was = (await month.textContent()) ?? '';
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(month).not.toHaveText(was);
  }
}
async function toList(page: Page) {
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Active businesses' }).click();
}
/** Chooses from a list by the keyboard. */
async function pick(page: Page, list: string, option: string) {
  await page.getByRole('combobox', { name: list, exact: true }).press('Enter');
  await page.getByRole('option', { name: option, exact: true }).press('Enter');
}

/** Applies a page's draft by the keyboard, once the page has it. */
async function apply(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true });
  await expect(button).toBeEnabled();
  await button.press('Enter');
}

test('changes the terms of several businesses at once, with those that cannot take it named before it is applied', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'desks');
  await toList(page);
  const list = page.getByRole('grid', { name: 'The bank’s businesses' });
  await expect(list.getByRole('row')).toHaveCount(6);
  const row = (line: string) => list.getByRole('row').filter({ has: page.getByRole('link', { name: nameOf(line), exact: true }) });
  await expect(row('treasury').getByRole('gridcell').first()).toHaveText('Open');
  // Every name and heading is whole, in every density, and it is told that more stands to the right.
  for (const density of ['compact', 'comfortable', 'touch']) {
    await page.evaluate((to) => { document.documentElement.dataset.density = to; }, density);
    for (const link of [...(await list.getByRole('link').all()), ...(await list.getByRole('columnheader').all())]) expect(await link.evaluate((el) => [el, ...el.querySelectorAll('*')].every((one) => getComputedStyle(one).overflowX === 'visible' || one.scrollWidth <= one.clientWidth + 1)), density).toBe(true);
  }
  await page.evaluate(() => { document.documentElement.dataset.density = 'comfortable'; });
  await expect(page.getByText(/^More columns stand to the right: /)).toBeVisible();
  // Two are chosen by the keyboard: one that takes a price and a posture, and one not set up yet.
  await row('treasury').getByRole('gridcell').first().click();
  await expect(row('treasury')).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(row('abl')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('2 businesses are chosen. What is left as it is stays as each has it.')).toBeVisible();

  const controls = page.getByRole('region', { name: 'Change those chosen' });
  for (const [label, topic] of [['Who decides', 'Who decides'], ['Price', 'Price'], ['Most new customers a month', 'Most new customers a month'], ['People kept', 'People kept']] as const) {
    await controls.getByRole('combobox', { name: label, exact: true }).focus();
    await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText(topic);
    await expect(guide(page).getByRole('heading', { name: 'What it affects' })).toBeVisible();
  }
  await pick(page, 'Price', 'Discount');
  await pick(page, 'People kept', 'Lean');
  await pick(page, 'Most new customers a month', 'Set to a number');
  await expect(page.getByRole('button', { name: 'Change their terms' })).toBeDisabled();
  await controls.getByRole('textbox', { name: 'New customers a month' }).fill('12');
  const plan = page.getByRole('region', { name: 'What would change' });
  await expect(plan.getByRole('row', { name: new RegExp(`^${nameOf('treasury')}`) })).toContainText('Price: Discount, in place of Usual price');
  await expect(plan.getByRole('row', { name: new RegExp(`^${nameOf('treasury')}`) })).toContainText('Most new customers a month: 12, in place of 25');
  await expect(plan.getByRole('row', { name: new RegExp(`^${nameOf('abl')}`) })).toContainText('Price, most new customers a month, people kept: it is not set up yet. Its terms can be changed once it is.');
  await expect(guide(page).getByText(/^Change in book net income/)).toBeVisible();
  await plain(page);
  // Nothing is in force until it is applied, and then all of it is.
  await expect(row('treasury')).toContainText('Usual price');
  await apply(page, 'Change their terms');
  await expect(row('treasury')).toContainText('Discount');
  await expect(row('treasury')).toContainText('Lean');
  await expect(controls.getByRole('combobox', { name: 'Price', exact: true })).toHaveText('Leave as it is');
  await expect(page.getByRole('button', { name: 'Discard changes' })).toBeDisabled();
  // The one that cannot take it, by itself, leaves nothing to apply.
  await row('treasury').getByRole('gridcell').first().click();
  await pick(page, 'Price', 'Premium');
  await expect(page.getByText('Nothing would change: see why beside each business.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Change their terms' })).toBeDisabled();
  await page.getByRole('button', { name: 'Discard changes' }).press('Enter');
  // Enter on a row opens its page.
  await row('treasury').getByRole('gridcell').first().focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveTitle(new RegExp(`^${nameOf('treasury')}, Businesses`));
});

test('changes who decides on one business alone, from its own terms, beside what is in force', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'treasury');
  const terms = page.getByRole('region', { name: 'Terms it works on' }).first();
  const mode = (name: string) => terms.getByRole('radio', { name, exact: true });
  await expect(mode('Delegated')).toBeChecked();
  await expect(terms.getByRole('combobox', { name: 'People who bring in customers' })).toHaveCount(0);
  await mode('Manual').click();
  await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText('Who decides');
  await expect(terms).toContainText('Delegated remains in force.');
  await pick(page, 'People who bring in customers', 'An exact number');
  const exact = terms.getByRole('textbox', { name: 'Exact number' });
  await exact.fill('40');
  await expect(terms.getByRole('alert')).toHaveText('Enter no more than the most allowed, 20.');
  await expect(page.getByRole('button', { name: 'Set its terms', exact: true })).toBeDisabled();
  await exact.fill('2');
  await terms.getByRole('textbox', { name: 'Time customers may fill' }).fill('75');
  await expect(guide(page).getByText(/^Change in book net income/)).toBeVisible();
  await guide(page).getByRole('radio', { name: '5 years' }).click();
  await expect(guide(page).getByText(/^Change in book net income/)).toBeVisible();
  await plain(page);
  await apply(page, 'Set its terms');
  await expect(page.getByRole('button', { name: 'Set its terms', exact: true })).toBeDisabled();
  await expect(mode('Manual')).toBeChecked();
  await expect(terms.getByRole('row', { name: /^Time customers may fill/ }).getByRole('cell').last()).toHaveText('75%');
  // That one alone: the others keep the mode of staffing.
  await toList(page);
  const list = page.getByRole('grid', { name: 'The bank’s businesses' });
  await expect(list.getByRole('row', { name: new RegExp(nameOf('treasury')) })).toContainText('Manual');
  await expect(list.getByRole('row', { name: new RegExp(nameOf('ria')) })).toContainText('Delegated');
});

test('starts a stopped business again once what stopped it is mended, and says why it cannot be until then', async ({ page }) => {
  const game = await openBusinesses(page, 'suspended');
  await goToBusiness(page, game, 'settlement');
  await expect(orders(page).getByRole('button', { name: 'Start it again' })).toHaveCount(0);
  await expect(orders(page).getByRole('row', { name: /^Start it again/ })).toContainText('Its work goes without the review it must have.');
  await expect(page.getByRole('region', { name: 'Can it do business' })).not.toContainText('What stopped it is cleared.');
  // What stopped it was a mode that goes without a review: a department head has one made.
  // Its own order of the month says who decides (E11): that stands in place of the plain words, and the list is one link away.
  await expect(page.getByRole('region', { name: /^Its order for / }).first().getByRole('radio', { name: 'Manual' })).toBeChecked();
  await page.getByRole('link', { name: 'All of the bank’s businesses' }).press('Enter');
  const list = page.getByRole('grid', { name: 'The bank’s businesses' });
  await list.getByRole('row', { name: new RegExp(nameOf('settlement')) }).getByRole('gridcell').first().click();
  await pick(page, 'Who decides', 'Delegated');
  await apply(page, 'Change their terms');
  await expect(list.getByRole('row', { name: new RegExp(nameOf('settlement')) })).toContainText('Delegated');
  await goToBusiness(page, game, 'settlement');
  const restart = orders(page).getByRole('button', { name: 'Start it again' });
  await restart.press('Enter');
  await expect(restart).toHaveAttribute('aria-expanded', 'true');
  await expect(orders(page)).toContainText('What it affects: new customers, the work of its people.');
  await expect(orders(page).getByText(/the bank’s net income changes by/)).toBeVisible();
  await plain(page);
  await orders(page).getByRole('button', { name: /^Order the restart in / }).press('Enter');
  await expect(orders(page).getByRole('status').first()).toBeFocused();
  await expect(orders(page).getByRole('status').first()).toContainText('Start it again. It stands in the list of orders signed until the month is played.');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Start it again.');
  await expect(orders(page)).toContainText('Another order for it is signed this month.');
  await play(page, 1);
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Open');
});

test('starts a line again that its agreement stopped, by the way its own page gives', async ({ page }) => {
  test.setTimeout(90_000);
  const game = await openBusinesses(page, 'ended');
  await goToBusiness(page, game, 'syndications');
  await expect(page.getByRole('heading', { level: 2, name: nameOf('syndications'), exact: true })).toBeFocused();
  const answers = page.getByRole('region', { name: 'Can it do business' });
  await expect(answers).toContainText('Its agreement has run out.');
  await expect(answers).not.toContainText('What stopped it is cleared.');
  await expect(orders(page).getByRole('button', { name: 'Start it again' })).toHaveCount(0);
  await plain(page);
  // To the agreement itself, and its renewal, by the keyboard.
  await answers.getByRole('link', { name: /^Go to/ }).first().press('Enter');
  const renew = page.getByRole('button', { name: /^Renew the agreement in / });
  await renew.press('Enter');
  await expect(page.getByText(/^Signed for .*: its renewal\./)).toBeFocused();
  // Signed, it is waited for, and the page says so.
  await goToBusiness(page, game, 'syndications');
  await expect(answers).toContainText('Its agreement has run out, and its renewal is signed. Start the business again once the month is played.');
  await expect(orders(page).getByRole('button', { name: 'Start it again' })).toHaveCount(0);
  await play(page, 1);
  await goToBusiness(page, game, 'syndications');
  await expect(answers).toContainText('What stopped it is cleared. It waits to be restarted.');
  await orders(page).getByRole('button', { name: 'Start it again' }).press('Enter');
  await orders(page).getByRole('button', { name: /^Order the restart in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Start it again.');
  await play(page, 1);
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Open');
});

test('starts a company again that could not pay its bills, with one payment of the sum its page asks', async ({ page }) => {
  test.setTimeout(120_000);
  // The settlement company of this group had $16,580 unpaid in June 2032.
  const game = await openBusinesses(page, 'behind');
  await goToBusiness(page, game, 'settlement');
  const answers = page.getByRole('region', { name: 'Can it do business' }), pay = orders(page).getByRole('button', { name: 'Pay in what it lacks' });
  await expect(answers).toContainText('It owes $16,580 past its date, and holds $0 of its own. The least that does it is $45,220, paid in now. It may then be started again in August 2032.');
  await pay.press('Enter');
  await expect(orders(page)).toContainText('Money paid in now pays its bills in July 2032, not before.');
  await expect(orders(page)).toContainText('A month costs it about $14,');
  await expect(orders(page).getByRole('textbox', { name: 'Capital paid in' })).toHaveValue('46,000');
  await plain(page);
  await orders(page).getByRole('button', { name: 'Sign the payment in June 2032' }).press('Enter');
  await expect(orders(page).getByRole('status').first()).toBeFocused();
  for (const text of ['$46,000 is signed for it this month, and is counted here.', 'It may then be started again in August 2032.']) await expect(orders(page)).toContainText(text);
  // Every order the payment shuts says so, and not what stands against the restart.
  await expect(orders(page).getByRole('row', { name: /Close it/ })).not.toContainText('It owes');
  await play(page, 1);
  // Its bills wait a month, and it is asked for no more.
  await expect(answers).toContainText('and holds $46,000 of its own. What it holds will do: nothing more needs to be paid in. It may then be started again in August 2032.');
  await expect(pay).toHaveCount(0);
  await play(page, 1);
  await expect(answers).toContainText('What stopped it is cleared. It waits to be restarted.');
  await orders(page).getByRole('button', { name: 'Start it again' }).press('Enter');
  await orders(page).getByRole('button', { name: 'Order the restart in August 2032' }).press('Enter');
  await expect(answers).toContainText('A restart is ordered');
  await expect(answers).not.toContainText('Another order for it is signed this month.');
  await play(page, 1);
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Open');
});

for (const line of ['muniDealerCompany', 'processing'])
  test(`pays what a company owes that winds down, and sees it finish: ${nameOf(line)}`, async ({ page }) => {
    test.setTimeout(120_000);
    const game = await openBusinesses(page, 'owing');
    await goToBusiness(page, game, line);
    const answers = page.getByRole('region', { name: 'Can it do business' }), stands = page.getByRole('region', { name: 'Where it stands' });
    await expect(stands).toContainText('Winding down');
    await expect(answers.getByRole('row', { name: /^Funded/ })).toContainText(/It has not paid \$[\d,]+ that is past its date\./);
    await expect(answers.getByRole('row', { name: /^Working/ })).toContainText('It is winding down.');
    await expect(page.getByRole('region', { name: 'What waits' })).toContainText(/Its owner is to pay in the \$[\d,]+ it owes: it cannot finish winding down before/);
    await orders(page).getByRole('button', { name: 'Pay in what it lacks' }).press('Enter');
    await expect(orders(page)).toContainText('It cannot finish winding down until that is paid.');
    const ends = /It has then wound down in ([A-Z][a-z]+ 20\d\d)/.exec(await orders(page).innerText())?.[1] ?? '';
    const sum = orders(page).getByRole('textbox', { name: 'Capital paid in' }), owed = await sum.inputValue();
    // Not a dollar over what it owes is taken.
    await sum.fill(String(Number(owed.replace(/,/g, '')) + 1));
    await expect(orders(page).getByRole('alert')).toContainText('Enter no more than');
    await expect(orders(page).getByRole('button', { name: /^Sign the payment in / })).toBeDisabled();
    await sum.fill(owed);
    await plain(page);
    await orders(page).getByRole('button', { name: /^Sign the payment in / }).press('Enter');
    await expect(orders(page).getByRole('status').first()).toBeFocused();
    const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
    while ((await month.textContent()) !== ends) {
      await expect(stands).toContainText('Winding down');
      await play(page, 1);
    }
    await expect(stands).toContainText('Closed');
    await expect(page.getByRole('region', { name: 'What became of it' })).toContainText('nothing is left of it');
    await expect(page.getByRole('region', { name: 'The money left in it' })).toHaveCount(0);
  });

test('ends a dealer that closed in debt with clients still served, by what its page says and nothing else', async ({ page }) => {
  test.setTimeout(180_000);
  const game = await openBusinesses(page, 'owingClients');
  await goToBusiness(page, game, 'brokerDealer');
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), stands = page.getByRole('region', { name: 'Where it stands' });
  const waits = page.getByRole('region', { name: 'What waits' }), pay = orders(page).getByRole('button', { name: 'Pay in what it lacks' });
  await expect(page.getByRole('region', { name: 'Can it do business' }).getByRole('row', { name: /^Staffed/ })).toContainText('for what is left to serve');
  // What it owes now is too little to carry it through the handing on: it is told to wait, and no payment is asked for.
  await expect(orders(page)).toContainText('Pay in nothing this month.');
  await expect(pay).toHaveCount(0);
  await expect(waits).toContainText('Its owner is to pay in about $');
  const told = await orders(page).innerText(), hands = /In ([A-Z][a-z]+ 20\d\d) its bills are paid and those it serves can be handed to a successor/.exec(told)?.[1] ?? '', ends = /It has then wound down in ([A-Z][a-z]+ 20\d\d)/.exec(told)?.[1] ?? '';
  expect([hands, ends].every(Boolean), told).toBe(true);
  expect(told).toContain('It will need more: about $');
  await plain(page);
  // The months a payment was last told for: what a month asks is what the month before said it would.
  const monthsOf = (text: string) => [...text.matchAll(/about \$[\d,]+ in ([A-Z][a-z]+ 20\d\d)/g)].map((found) => found[1] ?? '');
  let payments = 0, due = monthsOf(told);
  for (let k = 0; (await month.textContent()) !== ends; k++) {
    expect(k).toBeLessThan(12);
    await expect(stands).toContainText('Winding down');
    const now = (await month.textContent()) ?? '';
    if (now === hands) {
      await expect(orders(page)).toContainText('Hand those it serves to a successor this month');
      await page.getByRole('button', { name: 'Hand its clients to a successor' }).press('Enter');
      await page.getByRole('button', { name: /^Order the handover/ }).press('Enter');
    }
    // The page asks for a payment in its form and under What waits, or in neither.
    const asks = due.includes(now) ? 1 : 0;
    await expect(pay).toHaveCount(asks);
    await expect(waits.getByText(/Its owner is to pay in .* it cannot finish winding down before/)).toHaveCount(asks);
    if (asks > 0) {
      await pay.press('Enter');
      await expect(orders(page)).toContainText(/Pay in \$|pays it: no more/);
      due = monthsOf(await orders(page).innerText());
      await orders(page).getByRole('button', { name: /^Sign the payment in / }).press('Enter');
      await expect(orders(page)).toContainText('is signed for it this month');
      await expect(waits.getByText(/it cannot finish winding down before/)).toHaveCount(0);
      payments++;
    }
    await play(page, 1);
  }
  expect(payments).toBeGreaterThan(1);
  await expect(stands).toContainText('Closed');
});

test('brings home the money of a company that is over', async ({ page }) => {
  const game = await openBusinesses(page, 'processing');
  await goToBusiness(page, game, 'settlement');
  const left = page.getByRole('region', { name: 'The money left in it' }), became = page.getByRole('region', { name: 'What became of it' });
  await expect(became).toContainText(/It still holds \$[\d,.]+\./);
  await expect(left).toContainText('is still in the company. The holding company owns it');
  await plain(page);
  await left.getByRole('button', { name: / in [A-Z][a-z]+ 20\d\d$/ }).press('Enter');
  await expect(left.getByRole('status').first()).toBeFocused();
  await play(page, 1);
  await expect(left).toHaveCount(0);
  await expect(became).toContainText('nothing is left of it');
});

test('says of a line refused who refused it and when it may be asked again, and of one closed for good that it is', async ({ page }) => {
  const game = await openBusinesses(page, 'refused');
  await goToBusiness(page, game, 'trust');
  const became = page.getByRole('region', { name: 'What became of it' });
  await expect(became).toContainText(/turned it down in [A-Z][a-z]+ 20\d\d\. Filing it cost \$[\d,]+, which does not come back\. It may be proposed again from [A-Z][a-z]+ 20\d\d, as a new proposal\./);
  await plain(page);
  const again = /from ([A-Z][a-z]+ 20\d\d)/.exec(await became.innerText())?.[1] ?? '';
  await page.getByRole('link', { name: 'Its line in the catalog' }).press('Enter');
  const detail = page.getByRole('region', { name: nameOf('trust'), exact: true });
  await expect(detail).toContainText(`Closed to the bank until ${again}.`);
  await expect(detail).not.toContainText('This must be mended first.');
  await goToBusiness(page, game, 'treasury');
  await expect(became).toContainText('The line is closed to the bank for good: it cannot be started again.');
  await page.getByRole('link', { name: 'Its line in the catalog' }).press('Enter');
  await expect(page.getByRole('region', { name: nameOf('treasury'), exact: true })).toContainText('Closed to the bank for good.');
  // What works through it can never be there either, and nothing says to start it first.
  await page.evaluate(() => { location.hash = '#/play/businesses/catalog?line=lockbox'; });
  const service = page.getByRole('region', { name: nameOf('lockbox'), exact: true });
  await expect(service).toContainText('which the bank has closed for good. It can never be started again.');
  await expect(service).not.toContainText('Start that line first');
  await plain(page);
});

test('tells that a line ends for good before its closing is signed, and what the month runs on beside what is set', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'treasury');
  await orders(page).getByRole('button', { name: 'Close it' }).press('Enter');
  await expect(orders(page)).toContainText('The line is then closed to the bank for good, and every service that works through it with it: none of them can ever be started again.');
  // Approved and never set up, this one would start again had it been at work: closed now, it is gone.
  await goToBusiness(page, game, 'abl');
  await orders(page).getByRole('button', { name: 'Close it' }).press('Enter');
  await expect(orders(page)).toContainText('The line is then closed to the bank for good: it can never be started again.');
  await plain(page);
});

test('withdraws a proposal before it opens, and closes a business with its words first', async ({ page }) => {
  const game = await openBusinesses(page, 'atWork');
  // One that is being set up may be withdrawn and not closed.
  await goToBusiness(page, game, 'communityDesk');
  await expect(orders(page).getByRole('row', { name: /^Close it/ })).toContainText('Only a business that is at work or stopped can be closed.');
  await orders(page).getByRole('button', { name: 'Withdraw the proposal' }).press('Enter');
  await expect(orders(page)).toContainText('What was already spent on filing is not given back.');
  await orders(page).getByRole('button', { name: /^Withdraw the proposal in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Withdraw the proposal.');
  // One at work may be closed: what follows is told before it is signed.
  await goToBusiness(page, game, 'muniDealer');
  await expect(orders(page).getByRole('row', { name: /^Withdraw the proposal/ })).toContainText('A business that has been approved is closed instead, whether or not it is set up.');
  await orders(page).getByRole('button', { name: 'Close it' }).press('Enter');
  for (const text of ['It takes nobody new from the month it closes.', 'The bonds it still holds are sold off.', 'Its people stay while there is work left, and are paid for three months after.', 'Nothing is received for it.']) await expect(orders(page)).toContainText(text);
  await expect(orders(page).getByText(/the bank’s net income changes by/)).toBeVisible();
  await plain(page);
  await orders(page).getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Close it.');
  await play(page, 1);
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Winding down');
  // Withdrawn and wound down are told apart from those at work.
  await toList(page);
  await expect(page.getByRole('region', { name: 'Closed, refused and withdrawn' }).getByRole('row', { name: new RegExp(`^${nameOf('communityDesk')}`) })).toContainText('Withdrawn');
});

test('hands a business to an outside company, on terms the player may change', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'treasury');
  await orders(page).getByRole('button', { name: 'Hand it to an outside company' }).press('Enter');
  const share = orders(page).getByLabel('Share of the income the bank keeps');
  await share.fill('0');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter a figure from 1% to 70%, the usual share.');
  await expect(orders(page).getByRole('button', { name: /^Order the handover in / })).toBeDisabled();
  await share.fill('65');
  await expect(orders(page)).toContainText('Share of the income the bank keeps.');
  await expect(orders(page)).toContainText('New customers stop at once, whether or not the filing is approved');
  await expect(orders(page).getByText(/the bank’s net income changes by/)).toBeVisible();
  await plain(page);
  await orders(page).getByRole('button', { name: /^Order the handover in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Hand it to Payments provider 1, which runs it from then on.');
});

test('takes no handover for less than is usual, nor for more of the income, and says why at the field', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'treasury');
  await orders(page).getByRole('button', { name: 'Hand it to an outside company' }).press('Enter');
  const setup = orders(page).getByLabel('Paid to start with the outside company'), sign = orders(page).getByRole('button', { name: /^Order the handover in / });
  await expect(setup).toHaveValue('10,000');
  await expect(sign).toBeEnabled();
  await setup.fill('0');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter an amount from $10,000, what such a company usually asks, to $100M.');
  await expect(sign).toBeDisabled();
  await setup.fill('12,000');
  await expect(orders(page).getByRole('alert')).toHaveCount(0);
  await expect(sign).toBeEnabled();
  // More of the income than such a company leaves is no offer either.
  const share = orders(page).getByLabel('Share of the income the bank keeps');
  await share.fill('80');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter a figure from 1% to 70%, the usual share.');
  await expect(sign).toBeDisabled();
  await plain(page);
});

test('asks a price for a business with customers, and says that there may be no buyer and no money', async ({ page }) => {
  const game = await openBusinesses(page, 'group');
  await goToBusiness(page, game, 'settlement');
  const ask = orders(page).getByRole('button', { name: 'Ask a price for it' });
  await ask.press('Enter');
  await expect(orders(page)).toContainText('There may be no buyer: asking a price brings nobody by itself. No money comes and no customer leaves before a sale is completed');
  await expect(orders(page)).toContainText(/What it might fetch is|No indication of its worth can be given/);
  const price = orders(page).getByLabel('Price asked');
  await price.fill('nothing');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter an amount of $1 or more.');
  await price.fill('750,000');
  await orders(page).getByLabel('Part of its customers offered').fill('50');
  await plain(page);
  await orders(page).getByRole('button', { name: /^Ask this price in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Ask $750,000 for 50% of its customers.');
  await expect(orders(page).getByRole('row', { name: /^Ask a price for it/ })).toContainText('A price has been asked for it this month already.');
});

test('forms a company on the capital its owner pays in, and sets it up with the payment after', async ({ page }) => {
  test.setTimeout(60_000);
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'swapOffice');
  const opens = page.getByRole('region', { name: 'What opens it' });
  await expect(opens).toContainText('Two payments open it, each an order of a month of its own');
  const capital = opens.getByRole('textbox', { name: 'First capital' }), form = opens.getByRole('button', { name: /^Pay in the first capital in / });
  await capital.fill('10');
  await expect(opens.getByRole('alert')).toHaveText(/^Enter \$[\d,]+ or more\.$/);
  await expect(form).toBeDisabled();
  await capital.fill('1,200,000');
  await expect(opens.getByText(/the bank’s net income changes by/)).toBeVisible();
  await plain(page);
  await form.press('Enter');
  await expect(opens.getByRole('status').first()).toBeFocused();
  await expect(opens.getByRole('status').first()).toContainText('It is paid as the month is played.');
  await expect(form).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Pay $1,200,000 of capital into its company.');
  await play(page, 1);
  // Its capital is in: one payment is left, exactly as it was signed.
  await expect(opens).toContainText('Its company has its capital. One more payment opens it.');
  await expect(opens).toContainText('It is paid once and does not come back.');
  await opens.getByRole('button', { name: /^Pay \$[\d,]+ to set it up in / }).press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText(/Pay \$[\d,]+ to set it up\./);
  await play(page, 1);
  await expect(opens).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Can it do business' }).getByRole('row', { name: /^Funded Yes/ })).toBeVisible();
});

test('takes a line from its launch to its opening by the screens alone', async ({ page }) => {
  test.setTimeout(150_000);
  await openBusinesses(page, 'group');
  // By an outside company, which is the soonest.
  const name = nameOf('abl');
  await rail(page, 'Businesses').click();
  await page.getByRole('region', { name: 'Lines of business' }).getByRole('button', { name, exact: true }).press('Enter');
  await page.getByRole('link', { name: new RegExp(`^Start this business: ${name}, with an outside company$`) }).press('Enter');
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}`, exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
  await page.getByRole('link', { name: `Go to the page of ${name}` }).press('Enter');
  const stands = page.getByRole('region', { name: 'Where it stands' }), opens = page.getByRole('region', { name: 'What opens it' });
  await expect(stands).toContainText('To be filed');
  // Played to its approval, and through a renewal where the approval runs out on the way.
  for (let month = 0; (await opens.count()) === 0; month++) {
    expect(month).toBeLessThan(14);
    await play(page, 1);
    await expect(stands).not.toContainText('Refused');
  }
  // Approved this month, it is paid for from the next.
  const pay = opens.getByRole('button', { name: /^Pay \$[\d,]+ to set it up in / });
  if ((await pay.count()) === 0) await play(page, 1);
  await pay.press('Enter');
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText(/Pay \$[\d,]+ to set it up\./);
  await play(page, 1);
  await expect(opens).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Can it do business' }).getByRole('row', { name: /^Funded Yes/ })).toBeVisible();
  // It has terms of its own from that day.
  await expect(page.getByRole('region', { name: 'Terms it works on' }).first()).toContainText('Most new customers a month');
});
