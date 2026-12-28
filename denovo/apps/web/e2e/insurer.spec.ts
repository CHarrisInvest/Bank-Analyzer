import { expect, test, type Page } from '@playwright/test';
import { insurerUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The group's insurer and its title agency, by the screens alone (Stage 35, E11): the order each takes a month, why another is not open, the order in the way of new terms by name, capital paid in, the withdrawal, the change list and the closing. */
const { insurer, title, company } = insurerUi;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
const field = (page: Page, name: string) => order(page).getByRole('textbox', { name, exact: true });
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true }).first();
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
async function withdraw(page: Page) {
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
}

test('sets what the insurer may write, takes it back, buys cover, appoints the group’s agency and closes the company', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openBusinesses(page, 'insured');
  await goToBusiness(page, game, 'insurer');
  await expect(panel(page, 'The capital its state asks for')).toContainText('The larger of the least surplus its license asks for, $5 million');
  await expect(panel(page, insurer.cover.title)).toContainText(insurer.cover.none);
  await expect(panel(page, insurer.claims.title)).toContainText('Together');
  await walkPage(page, 'Property and casualty insurer', true);
  await plain(page);
  await field(page, insurer.topics.margin.label).fill('11');
  await expect(order(page).getByRole('alert')).toHaveText('Enter a figure from 1 to 10.');
  await expect(button(page, insurer.orders.terms.sign)).toBeDisabled();
  await field(page, insurer.topics.margin.label).fill('3');
  await field(page, insurer.topics.premium.label).fill('9000000');
  await expect(order(page)).toContainText(/In .+ it would have room for \$.+ of new premium, held by /);
  await button(page, insurer.orders.terms.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`^Signed for .+: ${insurer.orders.terms.name}\\.`));
  await withdraw(page);
  await order(page).getByRole('radio', { name: insurer.orders.cover.name }).click();
  await field(page, 'Borne over that, up to').fill('0');
  await expect(order(page).getByRole('alert')).toHaveText('Enter whole dollars, $1 or more.');
  await field(page, 'Kept of each storm').fill('500000');
  await field(page, 'Borne over that, up to').fill('2000000');
  await order(page).getByRole('button', { name: 'Reinsurer 2' }).press('Enter');
  await expect(order(page)).toContainText(/In .+ Reinsurer 2 would bear what each storm costs over \$500K, up to \$2\.00M more\. The company pays \$10,000 for the first quarter\./);
  await walkPage(page, 'Cover against storms', true);
  await button(page, insurer.orders.cover.sign).press('Enter');
  await expect(signed(page)).toContainText('Buy cover against storms.');
  await play(page);
  await expect(panel(page, insurer.cover.title)).toContainText(/Reinsurer 2 bears what each storm costs over \$500K, up to \$2\.00M more, for \$40,000 a year/);
  await expect(order(page)).toContainText('Not open now: buy cover against storms. Cover against storms is in force.');
  await order(page).getByRole('radio', { name: insurer.orders.appointment.name }).click();
  await field(page, insurer.topics.appointment.label).fill('33.35');
  await expect(order(page)).toContainText(/the agency would place 33\.35% of its new home, car and business policies here/);
  await button(page, insurer.orders.appointment.sign).press('Enter');
  await expect(signed(page)).toContainText('Set an agency’s appointment.');
  await play(page);
  await changed(page, /agency places 33\.35% of its new policies here/);
  await expect(order(page).getByRole('radio', { name: insurer.orders.appointment.name })).toBeVisible();
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(order(page)).toContainText('Its closing is signed for this month');
  await play(page);
  await expect(panel(page, 'What it does')).toContainText(insurer.stages.closing);
  await expect(panel(page, 'What it does')).not.toContainText('had room for');
  await expect(panel(page, 'How it works')).toContainText('It covers nobody new and renews nothing.');
  await plain(page);
});

test('pays capital into the title agency, is told that order by name where new terms would undo it, and changes its fee', async ({ page }) => {
  test.setTimeout(150_000);
  const game = await openBusinesses(page, 'insured');
  await goToBusiness(page, game, 'title');
  await expect(panel(page, title.insurerMoney.title)).toContainText('Title insurer 1 insures the titles.');
  await expect(order(page)).toContainText(title.noState);
  await walkPage(page, 'Title agency', true);
  await plain(page);
  const money = panel(page, company.ordersTitle);
  await button(page, company.orders.capital.name).press('Enter');
  await money.getByRole('textbox', { name: company.money.amount }).fill('99000000000');
  await expect(money.getByRole('alert')).toContainText('Enter an amount over $0 and up to ');
  await money.getByRole('textbox', { name: company.money.amount }).fill('50000');
  await button(page, new RegExp(`^${company.orders.capital.sign} in `)).press('Enter');
  await expect(signed(page)).toContainText('Pay $50,000 of capital into its company.');
  await expect(order(page)).toContainText('Capital to be paid into it is signed for it this month.');
  await order(page).getByRole('checkbox', { name: title.topics.review.label }).click();
  await expect(page.getByRole('main')).toContainText('An order signed for the company this month stands in the way: the capital to be paid into it.');
  // Beside the control too, and not only in the guidance (R3-20).
  await expect(order(page)).toContainText('This would be refused. An order signed for the company this month stands in the way: the capital to be paid into it.');
  await expect(order(page)).not.toContainText('Being worked out');
  await button(page, 'Discard changes').click();
  await order(page).getByRole('combobox', { name: title.topics.price.label }).press('Enter');
  await page.getByRole('option', { name: title.prices.premium }).press('Enter');
  await expect(order(page)).toContainText(/In .+ it would have room for 25 files at a fee of \$1,100\./);
  await button(page, title.orders.terms.sign).press('Enter');
  await expect(signed(page)).toContainText('Set its terms.');
  await play(page);
  await changed(page, /at the premium fee|at the .+ fee/);
  await expect(panel(page, 'What it does')).toContainText('$1,100');
  await plain(page);
});

for (const [line, text] of [['insurer', 'The holding company forms it in one payment of at least'], ['title', 'A file costs $200 for its search as it opens']] as const)
  test(`tells at the launch what it costs and can do: ${line}`, async ({ page }) => {
    // A group that has a settlement company may not start a title agency beside it.
    await openBusinesses(page, line === 'title' ? 'licensed' : 'desks');
    await page.evaluate((to) => { location.hash = `#/play/businesses/start/${to}?way=build`; }, line);
    await button(page, 'Next: terms').click();
    await expect(page.getByRole('region', { name: 'What the business takes on' })).toContainText(text);
    await plain(page);
  });
