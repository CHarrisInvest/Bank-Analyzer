import { expect, test, type Page } from '@playwright/test';
import { businessesUi, cardsUi } from '@denovo/config';
import { goToBusiness, openBusinesses } from './business-saves';
import { walkPage } from './support';

/** The card programs and merchant services by the screens alone (Stage 35, E2). The invented data of these tests has cardholders and no merchants: what merchants bring is held by the unit tests. */
const words = cardsUi;
const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
const orders = (page: Page) => page.getByRole('region', { name: 'Orders for its cards' });
const signed = (page: Page) => page.getByRole('region', { name: /^Signed for / });
async function play(page: Page) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first(), was = (await month.textContent()) ?? '';
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(month).not.toHaveText(was);
}
async function pick(page: Page, list: string, option: string) {
  await page.getByRole('combobox', { name: list, exact: true }).press('Enter');
  await page.getByRole('option', { name: option, exact: true }).press('Enter');
}

test('launches own cards in a partner’s name that take over the agent program, up to the review of what is signed', async ({ page }) => {
  await openBusinesses(page, 'partnered');
  await page.evaluate(() => { location.hash = '#/play/businesses/start/ownCards?way=partner'; });
  await page.getByRole('button', { name: 'Next: terms' }).click();
  const brand = page.getByRole('checkbox', { name: words.launch.brand }), takeover = page.getByRole('checkbox', { name: words.launch.takeover });
  await brand.press('Space');
  await expect(page.getByRole('combobox', { name: 'Partner whose name the card carries' })).toHaveText('Card partner 1');
  await takeover.press('Space');
  await expect(takeover).toBeChecked();
  await expect(page.getByRole('complementary', { name: 'Guidance' }).getByRole('heading', { level: 2 })).toHaveText('Take over the cards of the agent program');
  await plain(page);
  for (const step of ['approvals and dates', 'projection', 'review and sign']) await page.getByRole('button', { name: `Next: ${step}` }).click();
  const signs = page.getByRole('region', { name: 'What you sign' });
  await expect(signs).toContainText('Card partner 1');
  await expect(signs.getByRole('row', { name: /^Take over the cards of the agent program/ })).toContainText('Yes');
  await page.getByRole('button', { name: 'Sign the proposal' }).click();
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeVisible();
});

test('sets the credit terms of cards at work within what is usual, sees them withdrawn and in force, and closes the program', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'issuing');
  await goToBusiness(page, game, 'ownCards');
  await expect(page.getByRole('region', { name: 'Its credit terms' })).toContainText('Near-prime');
  await plain(page);
  await walkPage(page, 'Own cards', false);
  await expect(orders(page)).toContainText('Cardholders still owe the bank. The cards are handed over once nothing is owed.');
  await orders(page).getByRole('button', { name: words.orders.policy.name }).press('Enter');
  const interest = orders(page).getByRole('textbox', { name: 'Interest above the prime rate' });
  await interest.fill('20');
  await expect(orders(page).getByRole('alert')).toContainText('what cardholders usually pay');
  await expect(orders(page).getByRole('button', { name: /^Set these terms in / })).toBeDisabled();
  await expect(orders(page).getByText('yearly fee')).toHaveCount(0);
  await interest.fill('12');
  await orders(page).getByRole('textbox', { name: 'Weakest credit tier accepted' }).fill('3');
  await expect(orders(page).getByRole('region', { name: 'What it does' })).toContainText('The last of the five credit tiers');
  await pick(page, 'Rewards', 'Travel and premium rewards');
  await expect(orders(page).getByText(/^Over the next 12 months/)).toBeVisible();
  await orders(page).getByRole('button', { name: /^Set these terms in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its credit terms\./);
  await expect(page.getByRole('region', { name: 'Its credit terms' })).toContainText('Travel and premium rewards');
  await signed(page).getByRole('button', { name: /^Withdraw/ }).press('Enter');
  await page.getByRole('button', { name: 'Withdraw the order', exact: true }).press('Enter');
  await expect(page.getByRole('region', { name: 'Its credit terms' })).toContainText('Cash back');
  await orders(page).getByRole('button', { name: words.orders.policy.name }).press('Enter');
  await pick(page, 'Rewards', 'None');
  await orders(page).getByRole('button', { name: /^Set these terms in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Set its credit terms\./);
  await play(page);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('No rewards.');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await expect(orders(page)).toContainText('It is winding down: its terms stay as they are until the last cardholder has gone.');
  await expect(orders(page)).toContainText('Cardholders still owe the bank.');
  await plain(page);
});

test('hands the cards of a closing agent program to their issuer, for no less than it usually costs', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'issuing');
  await goToBusiness(page, game, 'agentCards');
  await plain(page);
  await page.getByRole('button', { name: 'Close it', exact: true }).press('Enter');
  await page.getByRole('button', { name: /^Order the closing in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/^Signed for /);
  await play(page);
  await orders(page).getByRole('button', { name: words.orders.handoverCards.name }).press('Enter');
  const paid = orders(page).getByRole('textbox', { name: 'Paid for the move' });
  await paid.fill('5');
  await expect(orders(page).getByRole('alert')).toContainText('or more, what it usually costs.');
  await paid.fill('50,000');
  await orders(page).getByRole('button', { name: /^Hand them over in / }).press('Enter');
  await expect(signed(page)).toContainText('Hand its customers to Card issuer 1.');
  await play(page);
  await expect(orders(page)).toContainText('It has no customers left to hand over.');
  // The issuer pays the last month's income, and the program is over.
  await play(page);
  await expect(page.getByText(/wound down/i).first()).toBeVisible();
});

test('raises a referral of merchants to a sales agent’s agreement, with who has to agree and by when', async ({ page }) => {
  const game = await openBusinesses(page, 'referring');
  await goToBusiness(page, game, 'merchant');
  const mine = page.getByRole('region', { name: 'Orders for its merchants' });
  await expect(mine).toContainText('The processor’s last statement is settled: there is nothing to put right.');
  await walkPage(page, 'Merchant services', false);
  await mine.getByRole('button', { name: words.orders.raise.name }).press('Enter');
  await expect(mine).toContainText('Sales agent.');
  await expect(mine).toContainText('The bank keeps 45% of what is left of the charges.');
  await expect(mine.getByRole('region', { name: 'Who has to agree' })).toContainText('at the soonest');
  await mine.getByRole('textbox', { name: 'Paid to start' }).fill('1');
  await expect(mine.getByRole('alert')).toBeVisible();
  await mine.getByRole('textbox', { name: 'Paid to start' }).fill('50,000');
  await plain(page);
  await mine.getByRole('button', { name: /^Sign the next step in / }).press('Enter');
  await expect(page.locator(':focus')).toHaveText(/: Raise its agreement to the next step\./);
  await page.getByRole('banner').getByRole('button', { name: /^Changes/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Raise its agreement with the card processor to the next step.');
  expect(nameOf('merchant')).not.toBe('');
});
