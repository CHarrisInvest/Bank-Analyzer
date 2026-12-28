import { expect, test, type Page } from '@playwright/test';
import { clientsUi, partnershipsUi, wealthUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The trust department and the investment program, by the screens alone (Stage 35, E7), on invented counties that have clients for them: a launch with services, each order and why it is refused, its withdrawal, the change list, the closing and the handing on of clients. */
const words = wealthUi, handing = clientsUi.handing;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for its clients' });
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await button(page, 'Continue').click();
  await expect(month).not.toHaveText(was);
}
async function changed(page: Page, text: string | RegExp) {
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText(text);
  await page.keyboard.press('Escape');
}

test('closes the trust department and hands its clients to a successor, by the keyboard', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'fiduciary');
  await goToBusiness(page, game, 'trust');
  await expect(page.getByRole('region', { name: 'Whose assets it looks after' }).first()).toContainText('Personal trusts');
  await expect(page.getByRole('region', { name: 'What moved clients’ assets' }).first()).toContainText('Assets at the end');
  await expect(orders(page)).toContainText('Close it first.');
  await walkPage(page, 'Trust department', true);
  await plain(page);
  // A service has its own clients, and leads back to the department.
  await page.getByRole('link', { name: 'Estate settlement', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Whose assets it looks after' }).first()).toContainText('Being settled');
  await expect(orders(page)).toHaveCount(0);
  await plain(page);
  await page.getByRole('link', { name: 'Go to Trust department' }).click();
  await button(page, 'Close it').press('Enter');
  await expect(page.getByText('Clients’ assets stay in its care until each client has moved to another trustee.')).toBeVisible();
  await button(page, /^Order the closing in /).press('Enter');
  await expect(orders(page)).toContainText('It is to be closed, handed over or started again this month');
  await play(page);
  await orders(page).getByRole('button', { name: handing.name }).press('Enter');
  await expect(orders(page)).toContainText(/The successor is paid \$[\d,]+: \$300 for each of \d+ clients/);
  await expect(orders(page)).toContainText(/As things stand they would go in /);
  await expect(orders(page).getByRole('region', { name: 'What it would do' })).toContainText('net income changes by');
  // Nothing is left to set once it closes: the form explains itself, and the page has no guidance panel.
  await walkPage(page, 'Handing on', false);
  const sign = orders(page).getByRole('button', { name: new RegExp(`^${handing.sign} in `) });
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for .+: Hand its clients to a successor\./);
  await expect(signed(page)).toContainText('Hand its customers to Trust company 1.');
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await orders(page).getByRole('button', { name: handing.name }).press('Enter');
  await orders(page).getByRole('combobox', { name: handing.successor }).press('Enter');
  await page.getByRole('option', { name: 'Trust company 3' }).press('Enter');
  // The list takes the keys until it has closed, and hands the focus back to its control a moment later.
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(orders(page).getByRole('combobox', { name: handing.successor })).toBeFocused();
  await sign.press('Enter');
  await expect(signed(page)).toContainText('Hand its customers to Trust company 3.');
  await play(page);
  await changed(page, 'Trust company 3');
  await expect(page.getByText(/No client has come yet\.|wound down|winding down/i).first()).toBeVisible();
  await plain(page);
});

test('renews the trust department’s own agreement on its page, and leads from the program’s to Partnerships', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'fiduciary');
  await goToBusiness(page, game, 'trust');
  const own = page.getByRole('region', { name: partnershipsUi.own.title }), until = page.getByRole('region', { name: 'Its officer, reviews and agreement' }), link = until.getByRole('link', { name: partnershipsUi.own.link });
  await expect(own).toContainText(/Its agreement runs until [A-Z][a-z]+ 20\d\d\. The business then takes nothing new/);
  await link.press('Enter');
  await expect(page.getByRole('group', { name: partnershipsUi.own.title })).toBeFocused();
  await walkPage(page, 'Trust department', true);
  await own.getByRole('textbox', { name: 'How long it runs from now' }).fill('500');
  await expect(own.getByRole('alert')).toHaveText(/^Enter a whole number of months from \d+ to 120\.$/);
  await own.getByRole('textbox', { name: 'How long it runs from now' }).fill('110');
  const runs = /It would run until ([A-Z][a-z]+ 20\d\d)/.exec(await own.innerText())?.[1] ?? 'never';
  await own.getByRole('button', { name: /^Renew the agreement in / }).press('Enter');
  await expect(own.getByText(/^Signed for .*: its renewal\./)).toBeFocused();
  await expect(signed(page)).toContainText('Renew its agreement.');
  await expect(until).toContainText(runs);
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await expect(until).not.toContainText(runs);
  await own.getByRole('textbox', { name: 'How long it runs from now' }).fill('110');
  await own.getByRole('button', { name: /^Renew the agreement in / }).press('Enter');
  await expect(until).toContainText(runs);
  await plain(page);
  await play(page);
  await changed(page, `Its agreement is renewed, and runs until ${runs}.`);
  await expect(own).toContainText(`Its agreement runs until ${runs}.`);
  await goToBusiness(page, game, 'networking');
  await expect(own).toHaveCount(0);
  await page.getByRole('link', { name: 'Renew it under Partnerships' }).press('Enter');
  await expect(page).toHaveTitle(/^Partnerships, Businesses/);
  await expect(page.getByRole('region', { name: 'Renew it' })).toBeVisible();
  await plain(page);
});

test('sets the terms of a program’s services and records what linked clients hold, with a figure under the usual refused', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'fiduciary');
  await goToBusiness(page, game, 'networking');
  const services = page.getByRole('region', { name: words.services.title }).first();
  await expect(services.getByRole('row', { name: /^Cash sweep into deposits/ })).toContainText('is insured');
  await expect(services.getByRole('row', { name: /^Credit lines against securities/ })).toContainText('is lent by the bank');
  await orders(page).getByRole('button', { name: words.orders.policy.name }).press('Enter');
  await walkPage(page, 'Investment program', true);
  const cash = orders(page).getByRole('textbox', { name: 'Paid on clients’ idle cash' }), sign = orders(page).getByRole('button', { name: new RegExp(`^${words.orders.policy.sign} in `) });
  await expect(sign).toBeDisabled();
  await cash.fill('1');
  await expect(orders(page).getByRole('alert')).toHaveText('Enter a figure from 2%, what clients usually get, to 100%.');
  await expect(sign).toBeDisabled();
  await cash.fill('4');
  // Its head keeps the rate under what the money market suggests, and says so before anything is signed.
  await expect(orders(page)).toContainText(/The coming month would run on others, since a rule or a department head decides: \d\.\d\d% on clients’ cash/);
  await sign.press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set the terms of its services\./);
  await expect(signed(page)).toContainText('Set its terms');
  await plain(page);
  await orders(page).getByRole('button', { name: words.orders.linked.name }).press('Enter');
  await expect(orders(page)).toContainText(/By the bank’s own books such a household has \$[\d,]+ in deposits here\./);
  await expect(orders(page)).toContainText(/Recorded, \$.+ would be insured in /);
  await orders(page).getByRole('button', { name: new RegExp(`^${words.orders.linked.sign} in `) }).press('Enter');
  await expect(orders(page)).toContainText(/It is recorded for .+ already, at \$/);
  await play(page);
  await changed(page, /linked clients|Clients of the program|hold/i);
  await expect(orders(page).getByRole('button', { name: words.orders.linked.name })).toBeVisible();
  await plain(page);
});

test('draws up an agreement with services by their ticks, margin with the options it needs, and tells what the people cost', async ({ page }) => {
  await openBusinesses(page, 'referring');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/networking?way=partner'; });
  await button(page, 'Next: terms').click();
  const takes = page.getByRole('region', { name: 'What the business takes on' }), services = page.getByRole('region', { name: 'Services beside plain trading' }), tick = (name: string) => services.getByRole('checkbox', { name, exact: true });
  await expect(takes).toContainText(words.launch.outside);
  await expect(page.getByText(/an order can make the agreement longer in any month/).first()).toBeVisible();
  await walkPage(page, 'Terms', true);
  await tick('Margin lending').press('Space');
  await expect(tick('Options trading')).toBeChecked();
  await expect(tick('Options trading')).toBeDisabled();
  await tick('Cash sweep into deposits').press('Space');
  await expect(services.getByRole('textbox', { name: 'Paid on clients’ idle cash' })).toHaveValue('2');
  await expect(takes).toContainText('With services of its own the bank keeps 2 advisers');
  await expect(takes).toContainText('margin lending 6');
  await expect(page.getByText('25% of clients are expected to take up each service that is offered.')).toBeVisible();
  await services.getByRole('textbox', { name: 'Paid on clients’ idle cash' }).fill('1');
  await expect(page.getByRole('alert').first()).toHaveText('Enter a figure from 2%, what clients usually get, to 100%.');
  await services.getByRole('textbox', { name: 'Paid on clients’ idle cash' }).fill('2.5');
  await plain(page);
  await button(page, 'Next: approvals and dates').click();
  await button(page, 'Next: projection').click();
  await button(page, 'Next: review and sign').click();
  await expect(page.getByRole('region', { name: 'What you sign' }).getByRole('row', { name: /^Margin lending Yes/ })).toBeVisible();
  await button(page, 'Sign the proposal').press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
});

test('leads from a service in the trees of add-ons into the launch it is part of', async ({ page }) => {
  await openBusinesses(page, 'referring');
  await page.evaluate(() => { location.hash = '#/play/businesses/add-ons?step=brokerCredit'; });
  await page.getByRole('link', { name: /^Start Investment program with an outside broker/ }).click();
  await button(page, 'Next: terms').click();
  await expect(page.getByRole('checkbox', { name: 'Credit lines against securities', exact: true })).toBeVisible();
});

test('opens the pages of an adviser of the holding company, and a trust launch told with its officer', async ({ page }) => {
  const game = await openBusinesses(page, 'desks');
  await goToBusiness(page, game, 'ria');
  await expect(page.getByText('Its agreement has no funds or models of its own.')).toBeVisible();
  await walkPage(page, 'Registered adviser', true);
  await plain(page);
  await page.evaluate(() => { location.hash = '#/play/businesses/start/trust?way=build'; });
  await button(page, 'Next: terms').click();
  await expect(page.getByRole('region', { name: 'What the business takes on' })).toContainText('It opens with 1 trust officer');
  await plain(page);
});
