import { expect, test, type Page } from '@playwright/test';
import { bankConfig, businessesUi, partnershipsUi } from '@denovo/config';
import { openBusinesses } from './business-saves';
import { existingBank } from './opening';
import { rail } from './support';

/** Agreements with outside companies: how long they run, what they earned, a renewal, an answer to an offer, and a company that is down (Stage 35, C2). */
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const agreements = (page: Page) => page.getByRole('region', { name: 'Agreements', exact: true });
const offers = (page: Page) => page.getByRole('region', { name: 'Offers waiting for an answer' });
const relied = (page: Page) => page.getByRole('region', { name: 'Companies the bank relies on' });
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for/ });
/** The panel that tells one agreement in full. */
const detail = (page: Page, company: string) => page.getByRole('region', { name: new RegExp(`^(Offer of )?${company}(,|$)`) });
async function toPartnerships(page: Page) {
  await rail(page, 'Businesses').click();
  await page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Partnerships', exact: true }).press('Enter');
  await expect(page).toHaveTitle(/^Partnerships, Businesses/);
}
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}

test('tells a new bank whom it relies on, and that it has signed with nobody else yet', async ({ page }) => {
  await existingBank(page);
  await toPartnerships(page);
  await expect(agreements(page)).toContainText('The bank has no agreement of this kind yet.');
  await expect(offers(page)).toHaveCount(0);
  await expect(relied(page).getByRole('row', { name: /^Core provider 1 The bank’s core system, on which every business runs Works No business of the bank None \$/ })).toBeVisible();
  await expect(relied(page).getByRole('row')).toHaveCount(4);
  await plain(page);
  await agreements(page).getByRole('link', { name: 'See the lines of business it could enter' }).press('Enter');
  await expect(page).toHaveTitle(/^Catalog, Businesses/);
});

test('renews a partner’s agreement by the keyboard, takes the renewal back, and signs it again for the month to be played', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'partnered');
  await toPartnerships(page);
  // One row for each agreement, the soonest to end first; the one chosen is told beside the list.
  await expect(agreements(page).getByRole('row')).toHaveCount(7);
  await expect(agreements(page).getByRole('row').nth(1)).toContainText(partnershipsUi.kinds.program.name);
  await plain(page);
  await agreements(page).getByRole('button', { name: 'Merchant processor 1', exact: true }).press('Enter');
  const processor = detail(page, 'Merchant processor 1');
  await expect(processor).toContainText('The bank keeps 15% of what customers pay');
  await expect(processor).toContainText('It ends in September 2032. The business then takes nothing new, and goes on serving the customers it has.');
  await expect(processor).toContainText('If the business has stopped by then, it must also be started again on its page.');
  await plain(page);

  // Too short to be longer than it is: said at the field, and nothing can be signed.
  const field = processor.getByRole('textbox', { name: 'How long it runs from now' });
  await field.fill('12');
  await expect(processor.getByRole('alert')).toHaveText('Enter a whole number of months from 41 to 120.');
  await expect(processor.getByRole('button', { name: /^Renew the agreement/ })).toBeDisabled();
  await field.fill('72');
  await expect(processor).toContainText('It would run until May 2035, 6 years from now.');
  await expect(processor.getByRole('region', { name: 'What it would do' })).toContainText('net income changes by', { timeout: 20_000 });
  await processor.getByRole('button', { name: /^Renew the agreement in / }).press('Enter');
  await expect(processor.getByText(/^Signed for .*: its renewal\./)).toBeFocused();
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('May 2035');
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('Renewal signed');

  await signed(page).getByRole('button', { name: /^Withdraw the order/ }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('September 2032');
  await expect(processor.getByText(/^Signed for/)).toHaveCount(0);
  await processor.getByRole('button', { name: /^Renew the agreement in / }).press('Enter');
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('May 2034');
  await play(page);
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('In force');
  await expect(agreements(page).getByRole('row', { name: /^Merchant processor 1/ })).toContainText('May 2034');
  await expect(processor.getByRole('button', { name: /^Renew the agreement in / })).toBeVisible();

  // The issuer of an agent's cards is renewed in the same way, by an order of the business itself; what follows its end is told beside it.
  await agreements(page).getByRole('button', { name: 'Card issuer 1', exact: true }).press('Enter');
  const issuer = detail(page, 'Card issuer 1');
  await expect(issuer).toContainText('An order in any month makes it longer on the same terms, with the same company.');
  await issuer.getByRole('textbox', { name: 'How long it runs from now' }).fill('100');
  await issuer.getByRole('button', { name: /^Renew the agreement in / }).press('Enter');
  await expect(issuer.getByText(/^Signed for .*: its renewal\./)).toBeFocused();
  await expect(signed(page)).toContainText('Renew its agreement.');
  await expect(agreements(page).getByRole('row', { name: /^Card issuer 1/ })).toContainText('Renewal signed');
  await play(page);
  await expect(agreements(page).getByRole('row', { name: /^Card issuer 1/ })).toContainText('In force');
  await plain(page);
  await detail(page, 'Card issuer 1').getByRole('button', { name: 'Back to the list' }).press('Enter');
  await expect(agreements(page).getByRole('button', { name: 'Card issuer 1', exact: true })).toBeFocused();
});

test('answers the offer of a program: the terms it takes are told, a bid is signed, and the program is there the month after', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'partnered');
  await toPartnerships(page);
  const program = offers(page).getByRole('row', { name: /^Program partner 12 Payroll cards, for Sponsor bank/ });
  await expect(program).toContainText('Waits for your answer');
  await program.getByRole('button').press('Enter');
  const offer = detail(page, 'Program partner 12');
  await expect(offer).toContainText('It pays at most $1.25 for each active account a month, and asks for at least 25% of the fees.');
  await plain(page);
  await offer.getByRole('button', { name: 'Bid for the program', exact: true }).press('Enter');
  const fee = offer.getByRole('textbox', { name: 'Fee for each active account a month' });
  await fee.fill('1.50');
  await expect(offer.getByRole('alert')).toHaveText('Enter an amount from $0.50 to $1.25.');
  await expect(offer.getByRole('button', { name: /^Bid for the program in/ })).toBeDisabled();
  await fee.fill('1.10');
  await offer.getByRole('button', { name: /^Bid for the program in/ }).press('Enter');
  await expect(program).toContainText('Accepted, as the month is played');
  await expect(offer.getByText(/^Signed for .*: your bid\./)).toBeFocused();
  await play(page);
  await expect(agreements(page).getByRole('row', { name: /^Program partner 12/ })).toContainText('Signed, not at work yet');
  await expect(offers(page).getByRole('row', { name: /^Program partner 12/ })).toHaveCount(0);

  // A partner who sends loans is answered where its record is shown.
  await offers(page).getByRole('row', { name: /for lending through partners/ }).first().getByRole('button').press('Enter');
  await page.getByRole('link', { name: 'Answer it on Programs under Lending' }).press('Enter');
  await expect(page).toHaveTitle(/^Programs, Lending/);
});

test('names a company that is down, until when, what stopped for it, and what must be started again once it is back', async ({ page }) => {
  test.setTimeout(90_000);
  const game = await openBusinesses(page, 'providerDown');
  expect(game.shocks?.suppliers?.map((row) => row.name)).toEqual(['Clearing firm 1']);
  await toPartnerships(page);
  const down = relied(page).getByRole('row', { name: /^Clearing firm 1/ }), dealer = nameOf('muniDealer');
  await expect(down).toContainText('Down until ');
  await expect(down).toContainText(`Stopped until it is back and you start it: ${dealer}`);
  // The card program named nobody that failed, and goes on by itself after one that does.
  await expect(relied(page).getByRole('row', { name: /^Card issuer 1/ })).toContainText('None: they go on by themselves');
  await expect(agreements(page).getByRole('row', { name: /^Clearing firm 1/ })).toContainText('Down until ');
  await agreements(page).getByRole('button', { name: 'Clearing firm 1', exact: true }).press('Enter');
  const firm = detail(page, 'Clearing firm 1');
  await expect(firm).toContainText('when another takes over its agreement on the same terms.');
  await expect(firm).toContainText('The business is stopped until you then start it again.');
  await expect(firm).toContainText(partnershipsUi.restarts.asks);
  await expect(firm).toContainText(`About ${bankConfig.shocks.suppliers.annual * 100}% of such companies fail in a year.`);
  await plain(page);

  await play(page);
  await expect(down).toContainText('Works');
  await expect(down).toContainText(`Stopped now: ${dealer}`);
  await down.getByRole('link', { name: dealer }).last().press('Enter');
  await expect(page.getByRole('region', { name: 'Orders for this business' }).getByRole('button', { name: 'Start it again' })).toBeVisible();
});

test('takes back a proposal with its agreement, and says so where it stood', async ({ page }) => {
  await openBusinesses(page, 'proposing');
  await toPartnerships(page);
  const fund = agreements(page).getByRole('row', { name: /^Clearing firm|^Example clearing/ });
  await expect(fund).toContainText('Signed, not at work yet');
  await fund.getByRole('button').press('Enter');
  await signed(page).getByRole('button', { name: /^Withdraw the order/ }).press('Enter');
  await page.getByRole('dialog').getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  const said = page.getByRole('region', { name: 'The order is withdrawn' });
  await expect(said.getByText(/^Withdrawn\. /)).toBeFocused();
  await expect(fund).toHaveCount(0);
  await expect(agreements(page).getByRole('row')).toHaveCount(2);
  await agreements(page).getByRole('row').nth(1).getByRole('button').press('Enter');
  await expect(said).toHaveCount(0);
});
