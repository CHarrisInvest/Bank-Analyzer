import { expect, test, type Page } from '@playwright/test';
import { lendingUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** Mortgage banking, mortgage servicing and guaranteed lending, by the screens alone (Stage 35, E4): the terms each works on, loans bought and serviced for others, why an order is not open, the withdrawal, the change list, the closing and the handing on. */
const { mortgage, servicing, guaranteed } = lendingUi;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' ? { exact: true } : {}) });
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const order = (page: Page) => page.getByRole('region', { name: /^Its order for / }).first();
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
const field = (page: Page, name: string) => order(page).getByRole('textbox', { name, exact: true });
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

test('sets how home loans are sold, then buys loans from other lenders, by the keyboard', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lenders');
  await goToBusiness(page, game, 'mortgage');
  await expect(page.getByRole('region', { name: 'What became of its loans' }).first()).toContainText('Made or bought');
  await expect(order(page)).toContainText('Not open now: buy loans from other lenders.');
  await walkPage(page, 'Mortgage banking', true);
  await plain(page);
  await field(page, mortgage.topics.hedge.label).fill('120');
  await expect(order(page).getByRole('alert')).toHaveText('Enter a share from 0% to 100%.');
  await expect(button(page, mortgage.orders.terms.sign)).toBeDisabled();
  await field(page, mortgage.topics.hedge.label).fill('80');
  await order(page).getByRole('combobox', { name: mortgage.topics.channel.label }).press('Enter');
  await page.getByRole('option', { name: mortgage.channels.correspondent.name }).press('Enter');
  await expect(order(page)).toContainText(/it buys loans, and no purchase is ordered\./);
  await button(page, mortgage.orders.terms.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(new RegExp(`^Signed for .+: ${mortgage.orders.terms.name}\\.`));
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await button(page, 'Withdraw the order').press('Enter');
  await order(page).getByRole('combobox', { name: mortgage.topics.channel.label }).press('Enter');
  await page.getByRole('option', { name: mortgage.channels.correspondent.name }).press('Enter');
  await button(page, mortgage.orders.terms.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await changed(page, /[Oo]ther lenders|Mortgage banking/);
  // The loans promised before are made; now it may buy.
  await order(page).getByRole('radio', { name: mortgage.orders.purchase.name }).click();
  await field(page, mortgage.purchase.amount).fill('9000000');
  await expect(order(page).getByRole('alert')).toContainText('up to the $6.40M it may take on in a month');
  await field(page, mortgage.purchase.amount).fill('400000');
  await expect(order(page)).toContainText(/In .+ it would buy about \$/);
  await walkPage(page, 'A purchase', true);
  await plain(page);
  await button(page, mortgage.orders.purchase.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await expect(page.getByRole('region', { name: 'What became of its loans' }).first().getByRole('row', { name: /^Made or bought/ })).not.toContainText('$0 ');
  await plain(page);
});

test('services loans for another owner, closes, and hands them to a successor', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lenders');
  await goToBusiness(page, game, 'servicing');
  await expect(page.getByRole('region', { name: servicing.rates.title }).first().getByRole('row', { name: /^1 point lower/ })).toContainText('−$');
  await walkPage(page, 'Mortgage servicing', true);
  await plain(page);
  await order(page).getByRole('radio', { name: servicing.orders.contract.name }).click();
  await field(page, servicing.contract.amount).fill('40000000');
  await expect(order(page)).toContainText('About 200 loans, for $36,000 a year in all while they last.');
  await expect(order(page)).toContainText('This order raises it to $40.0M.');
  await expect(order(page)).toContainText(/it would take on \$40\.0M\./);
  await button(page, servicing.orders.contract.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await expect(page.getByRole('region', { name: 'The loans it services' }).first().getByRole('row', { name: /^Loans of other owners/ })).toContainText('$40.0M');
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(page.getByText(/It is to be closed, handed over or started again this month/).first()).toBeVisible();
  await play(page);
  await order(page).getByRole('checkbox', { name: /^Hand all of them over in / }).press('Space');
  await expect(order(page)).toContainText(/of rights are written off\./);
  await expect(order(page)).toContainText(/In .+ loans of \$.+ would go\./);
  await button(page, servicing.orders.transfer.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await expect(page.getByRole('region', { name: 'What moved the loans' }).first()).toContainText('Handed to a successor');
  await plain(page);
});

test('sells less of the guaranteed parts for a higher fee, and says who else may decide', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lenders');
  await goToBusiness(page, game, 'sba');
  await expect(page.getByRole('region', { name: 'Who decides on it' })).toContainText(lendingUi.decides.loanPricing);
  await expect(page.getByRole('region', { name: guaranteed.prices.title }).first()).toContainText('$15,938');
  await expect(page.getByRole('link', { name: 'Go to the bank’s programs' })).toHaveAttribute('href', '#/play/lending/programs');
  await walkPage(page, 'Guaranteed lending desk', true);
  await plain(page);
  await field(page, guaranteed.topics.fee.label).fill('2');
  await expect(order(page).getByRole('alert')).toHaveText('Enter a fee from 1.00% to 1.50% a year.');
  await field(page, guaranteed.topics.fee.label).fill('1.5');
  await field(page, guaranteed.topics.share.label).fill('50');
  await expect(order(page)).toContainText(/In .+ it could make \d+ loans?, and would sell 50% of each guaranteed part\./);
  await button(page, guaranteed.orders.terms.sign).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await changed(page, /Guaranteed lending desk/);
  await expect(field(page, guaranteed.topics.share.label)).toHaveValue('50');
  await plain(page);
});

test('tells what handing guaranteed loans on costs in the place of a projection that cannot', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'lenders');
  await goToBusiness(page, game, 'sba');
  await expect(page.getByRole('region', { name: 'Its figures' }).first().getByRole('row', { name: /^The government’s yearly fee/ })).toContainText('−$');
  await button(page, 'Close it').press('Enter');
  await button(page, /^Order the closing in /).press('Enter');
  await expect(page.getByText(/It is to be closed, handed over or started again this month/).first()).toBeVisible();
  await play(page);
  // A loan behind bars the order: it opens in a month without one.
  const hands = order(page).getByRole('checkbox', { name: /^Hand all of it over in / });
  for (let month = 0; month < 8 && (await hands.count()) === 0; month++) await play(page);
  await hands.press('Space');
  const guide = page.getByRole('complementary', { name: 'Guidance' }).first();
  await expect(guide).toContainText(/takes the handover for refused\. If it goes through, it costs \$500, writes off \$/);
  await expect(guide).not.toContainText(/unchanged|\$0\.00/);
  await plain(page);
});

for (const [line, text] of [['mortgage', 'It opens with 2 processors'], ['servicing', 'It can look after 4,000 loans at full pace'], ['sba', 'No guaranteed part can be sold before the bank has its track record']] as const)
  test(`tells at the launch what the people cost and can do: ${line}`, async ({ page }) => {
    await openBusinesses(page, 'desks');
    await page.evaluate((to) => { location.hash = `#/play/businesses/start/${to}?way=build`; }, line);
    await button(page, 'Next: terms').click();
    await expect(page.getByRole('region', { name: 'What the business takes on' })).toContainText(text);
    await plain(page);
  });
