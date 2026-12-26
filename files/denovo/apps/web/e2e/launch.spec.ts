import { expect, test, type Page } from '@playwright/test';
import { businessesUi, launchForm } from '@denovo/config';
import { APPLICATION_LABELS } from '../src/regulation';
import { goToBusiness, openBusinesses } from './business-saves';
import { rail } from './support';

const nameOf = (line: string) => businessesUi.lines[line]?.name ?? '';
const guide = (page: Page) => page.getByRole('complementary', { name: 'Guidance' });
const next = (page: Page, step: string) => page.getByRole('button', { name: `Next: ${step}`, exact: true });
const go = (page: Page, hash: string) => page.evaluate((to) => { location.hash = to; }, hash);
/** Nothing on the page is a key of the engine, a joined phrase, an arrow or a figure of nothing. */
const plain = async (page: Page) => expect(await page.getByRole('main').innerText()).not.toMatch(/[·→_{}]|undefined|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/);
async function play(page: Page, times: number) {
  const month = page.getByRole('banner').getByText(/^[A-Z][a-z]+ 20\d\d$/).first();
  for (let i = 0; i < times; i++) {
    const was = (await month.textContent()) ?? '';
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(month).not.toHaveText(was);
  }
}

test('starts a business by its steps, takes the order back, signs it again and plays on to its approval', async ({ page }) => {
  test.setTimeout(120_000);
  await openBusinesses(page, 'atWork');
  const line = 'syndications', name = nameOf(line);
  await rail(page, 'Businesses').click();
  await page.getByRole('region', { name: 'Lines of business' }).getByRole('button', { name, exact: true }).press('Enter');
  await page.getByRole('link', { name: `Start this business: ${name}, build it` }).press('Enter');
  await expect(page).toHaveTitle(new RegExp(`^Start ${name}, Businesses`));
  // A link leads to the heading, and the next key goes on from there.
  await expect(page.getByRole('heading', { level: 2, name: `Start a business: ${name}` })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: `Go back to ${name} in the catalog` })).toBeFocused();
  await expect(page.getByRole('navigation', { name: 'Businesses pages' }).getByRole('link', { name: 'Catalog' })).toHaveAttribute('aria-current', 'true');

  // The way: the one the link named, and another by the arrow keys.
  const ways = page.getByRole('group', { name: 'Way to start' });
  await expect(ways.getByRole('radio', { name: 'Build it' })).toBeChecked();
  await ways.getByRole('radio', { name: 'Build it' }).press('ArrowUp');
  await expect(ways.getByRole('radio', { name: 'With an outside company' })).toBeChecked();
  await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText('Way to start');
  await expect(ways.getByRole('radio', { name: 'Buy a company (closed now)' })).toBeDisabled();
  await plain(page);

  // The terms: each has its words beside its bounds, and one outside them stops the next step.
  await next(page, 'terms').press('Enter');
  await expect(page.getByRole('heading', { level: 3, name: 'Terms', exact: true })).toBeFocused();
  const terms = page.getByRole('region', { name: 'Terms', exact: true });
  for (const label of ['Outside company', 'Share of the income the bank keeps', 'Paid to start with the outside company', 'How long the agreement runs', 'Banks that take part']) {
    await terms.getByLabel(label, { exact: true }).focus();
    await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText(label);
    await expect(guide(page).getByRole('heading', { name: 'What it affects' })).toBeVisible();
  }
  const share = terms.getByLabel('Share of the income the bank keeps');
  await share.fill('120');
  await expect(terms.getByRole('alert')).toHaveText('Enter a figure from 1% to 60%, the usual share.');
  await expect(next(page, 'approvals and dates')).toBeDisabled();
  await share.fill('30');
  await expect(terms.getByRole('alert')).toHaveCount(0);
  // The study follows the share, and says so of one person’s work.
  const reach = guide(page).getByRole('region', { name: 'What it must reach' });
  await expect(reach).toContainText('Reckoned by the line’s own study on your terms');
  const at30 = await reach.innerText();
  await share.fill('60');
  await expect.poll(() => reach.innerText()).not.toBe(at30);
  await terms.getByRole('button', { name: 'Go back to the terms proposed' }).press('Enter');
  await expect(share).toHaveValue('60');
  await share.fill('55');
  await plain(page);

  // Who must agree, by when and for what.
  await next(page, 'approvals and dates').press('Enter');
  await expect(page.getByRole('region', { name: 'The board' })).toContainText('The board would approve it. Setting it up costs $10,000.');
  await expect(page.getByRole('region', { name: 'Regulators and others' }).getByRole('row', { name: /^The regulator’s review of the change to the business plan July 2028 \d+% \$25,000$/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dates and cost' })).toContainText('October 2028');
  await plain(page);

  // What it would come to: the line’s own result, with what is taken for granted beside it, a year ahead and five.
  await next(page, 'projection').press('Enter');
  const earns = page.getByRole('region', { name: 'What it would earn' }), granted = page.getByRole('region', { name: 'What this takes for granted' });
  await expect(earns).toContainText('It is set up in November 2028 and works from the month after.');
  await expect(earns.getByRole('row')).toHaveCount(2);
  await expect(granted.getByRole('row', { name: /^The bank pays \$10,000 to set it up November 2028 Yours to sign, then$/ })).toBeVisible();
  await expect(granted.getByRole('row', { name: /is granted July 2028 An answer from outside$/ })).toBeVisible();
  await expect(guide(page)).toContainText('It counts what you have yet to sign: in November 2028 the bank pays $10,000 to set it up.');
  await guide(page).getByRole('radio', { name: '5 years' }).click();
  await expect(earns.getByRole('row')).toHaveCount(6);
  await plain(page);

  // Signing it, and nothing before.
  await next(page, 'review and sign').press('Enter');
  const signs = page.getByRole('region', { name: 'What you sign' });
  await expect(signs.getByRole('row', { name: /^Share of the income the bank keeps 55% ?Yours, in place of 60%$/ })).toBeVisible();
  await plain(page);
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
  const signed = page.getByRole('region', { name: 'Signed for May 2028' });
  await signed.getByRole('button', { name: `Withdraw the order for ${name}: Start it.` }).press('Enter');
  await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  await expect(signed.getByRole('status')).toHaveText(`Withdrawn. ${name}: Start it.`);
  await expect(signed.getByRole('status')).toBeFocused();
  // What was drawn up is there still, to be signed again.
  await expect(signs.getByRole('row', { name: /^Share of the income the bank keeps 55%/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sign the proposal' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();

  // Played to its approval, its page says what money opens it.
  await play(page, 6);
  await page.getByRole('link', { name: `Go to the page of ${name}` }).press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Approved, not set up');
  const opens = page.getByRole('region', { name: 'What opens it' });
  await expect(opens).toContainText('It is approved. One payment opens it.');
  await expect(opens.getByRole('row', { name: /^The bank pays to set it up \$10,000, exactly as signed From November 2028$/ })).toBeVisible();
  await expect(opens).not.toContainText('would be refused');
  await plain(page);
});

test('says why a launch would be refused at its approvals, beside its projection and when it is signed', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await go(page, '#/play/businesses/start/treasury?way=build');
  await next(page, 'terms').click();
  await page.getByLabel('Systems to start').fill('5,000,000');
  await next(page, 'approvals and dates').click();
  const why = 'The board says it is too large for the bank';
  const board = page.getByRole('region', { name: 'The board' });
  await expect(board).toContainText('The board would not approve it. Setting it up costs $5,000,000.');
  await expect(board).toContainText('It would be refused as it stands.');
  await expect(board.getByRole('listitem')).toContainText(why);
  await expect(guide(page).getByText(/^This would be refused/)).toContainText(why);
  await next(page, 'projection').click();
  await expect(page.getByText(/^It would be refused as it stands, so there is nothing to project/)).toBeVisible();
  await next(page, 'review and sign').click();
  await page.getByRole('button', { name: 'Sign the proposal' }).click();
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toContainText(`The change was not accepted. ${why}`);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Signed for / })).toHaveCount(0);
});

test('projects a company of the group with the capital its owner is to give it, and changes that alone', async ({ page }) => {
  test.setTimeout(90_000);
  await openBusinesses(page, 'group');
  await go(page, '#/play/businesses/start/ria?way=build');
  for (const step of ['terms', 'approvals and dates', 'projection']) await next(page, step).click();
  const capital = page.getByLabel('First capital');
  await expect(capital).toHaveValue('2,000,000');
  const granted = page.getByRole('region', { name: 'What this takes for granted' });
  // Its approvals and its own opening take more than a year here: five are asked for.
  await guide(page).getByRole('radio', { name: '5 years' }).click();
  await expect(granted.getByRole('row', { name: /^The holding company pays \$2,000,000 of capital into its company/ })).toBeVisible();
  await expect(granted.getByRole('row', { name: /^The company pays \$100,000 to set it up/ })).toBeVisible();
  await capital.fill('10');
  await expect(page.getByRole('alert')).toHaveText('Enter $100,000 or more.');
  await expect(next(page, 'review and sign')).toBeDisabled();
  await capital.fill('1,500,000');
  await expect(guide(page).getByRole('heading', { level: 2 })).toHaveText('First capital');
  await expect(granted.getByRole('row', { name: /^The holding company pays \$1,500,000 of capital/ })).toBeVisible();
  await plain(page);
  // Nothing of it is signed with the proposal.
  await next(page, 'review and sign').click();
  await expect(page.getByRole('region', { name: 'What signing does' })).toContainText('No money is signed for here.');
  await expect(page.getByRole('region', { name: 'What you sign' })).not.toContainText('1,500,000');
});

test('renews an approval that ran out on the way, and opens the business to its owner’s money', async ({ page }) => {
  const game = await openBusinesses(page, 'expired');
  await goToBusiness(page, game, 'syndications');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toContainText('Approval ran out');
  await expect(page.getByRole('region', { name: 'What opens it' })).toHaveCount(0);
  const renewal = page.getByRole('region', { name: 'Renew its approval' });
  await expect(renewal).toContainText('What it affects: the board’s confidence, when it may open.');
  await renewal.getByRole('button', { name: /^Renew the approval in / }).press('Enter');
  // What was signed is said where it was signed, and it cannot be signed twice.
  await expect(renewal).toContainText(/Signed for May 2027: The board decides on it as the month is played\./);
  await expect(renewal.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('region', { name: /^Signed for / })).toContainText('Renew its approval.');
  await play(page, 1);
  await expect(page.getByRole('region', { name: 'What opens it' })).toContainText('One payment opens it.');
  await plain(page);
});

test('says at a line’s own address why it is closed, that the bank has it, or that there is none', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await go(page, '#/play/businesses/start/lockbox');
  const closed = page.getByRole('region', { name: 'Not open to the bank' });
  await expect(closed).toContainText('It needs Treasury management at work first.');
  await expect(closed.getByRole('link', { name: 'Go to Treasury management' })).toBeVisible();
  await go(page, '#/play/businesses/start/muniDealer');
  await expect(page.getByRole('heading', { name: 'The bank has this business' })).toBeVisible();
  await page.getByRole('link', { name: `Go to the page of ${nameOf('muniDealer')}` }).press('Enter');
  await expect(page.getByRole('region', { name: 'Where it stands' })).toBeVisible();
  await go(page, '#/play/businesses/start/nothing');
  await expect(page.getByRole('heading', { name: 'No such line of business' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to the catalog' }).press('Enter');
  await expect(page).toHaveTitle(/^Catalog, Businesses/);
});

test('says at a line’s own address that it is closed for good, or until when it was refused, with nothing to mend, and is arrived at by its heading', async ({ page }) => {
  await openBusinesses(page, 'refused');
  const closed = page.getByRole('region', { name: 'Not open to the bank' });
  for (const [line, says] of [['treasury', 'Closed to the bank for good.'], ['trust', /Closed to the bank until [A-Z][a-z]+ 20\d\d\./], ['lockbox', 'Closed to the bank for good.']] as const) {
    await go(page, `#/play/businesses/start/${line}`);
    await expect(page.getByRole('heading', { level: 2, name: `Start a business: ${nameOf(line)}` })).toBeFocused();
    await expect(closed).toContainText(says);
    await expect(closed).not.toContainText('mended first');
    await expect(closed).not.toContainText('Start that line first');
    await plain(page);
  }
});

test('keeps the word of a withdrawal on the launch screen when the proposal was signed before it was opened', async ({ page }) => {
  await openBusinesses(page, 'proposing');
  const name = nameOf('muniDealer');
  await go(page, '#/play/businesses/start/muniDealer');
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeVisible();
  await page.getByRole('button', { name: `Withdraw the order for ${name}: Start it.` }).press('Enter');
  await page.getByRole('dialog', { name: 'Withdraw this order?' }).getByRole('button', { name: 'Withdraw the order' }).press('Enter');
  const said = page.getByRole('region', { name: /^Signed for / }).getByRole('status');
  await expect(said).toHaveText(`Withdrawn. ${name}: Start it.`);
  await expect(said).toBeFocused();
  // The steps are there again, from the first.
  await expect(page.getByRole('group', { name: 'Way to start' })).toBeVisible();
});

test('signs for no less than is usual, says why at the field, and tells what nobody can choose', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await go(page, '#/play/businesses/start/treasury?way=liftout');
  await next(page, 'terms').click();
  const terms = page.getByRole('region', { name: 'Terms', exact: true }), signing = terms.getByLabel('Signing payments');
  const given = terms.getByRole('region', { name: 'What comes with these terms' });
  await expect(given).toContainText('Customers expected to follow the team: 20.');
  await expect(terms.getByLabel(/^Customers/)).toHaveCount(0);
  await expect(signing).toHaveValue('50,000');
  await expect(signing).toHaveAccessibleDescription('From $50,000, what is usual for a team of 1, to $100M');
  // Too little, and why.
  await signing.fill('0');
  await expect(terms.getByRole('alert')).toHaveText('Enter an amount from $50,000, what is usual for a team of 1, to $100M.');
  await expect(next(page, 'approvals and dates')).toBeDisabled();
  await signing.fill('60,000');
  await expect(terms.getByRole('alert')).toHaveCount(0);
  await expect(next(page, 'approvals and dates')).toBeEnabled();
  // A larger team costs more and brings more: what was enough for one is not for two.
  await terms.getByLabel('People who bring in the business').fill('2');
  await expect(terms.getByRole('alert')).toHaveText('Enter an amount from $100,000, what is usual for a team of 2, to $100M.');
  await expect(terms.getByLabel('Pay promised to the team')).toHaveValue('200,000');
  await expect(given).toContainText('Customers expected to follow the team: 40.');
  await signing.fill('100,000');
  for (const step of ['approvals and dates', 'projection', 'review and sign']) await next(page, step).click();
  await expect(page.getByRole('region', { name: 'What you sign' }).getByRole('row', { name: /^People who bring in the business 2 ?Yours, in place of 1$/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'What you sign' }).getByRole('row', { name: 'Signing payments $100,000', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'What comes with these terms' })).toContainText('20% of those who would follow are expected to stay where they are.');
  await plain(page);
});

test('says before signing that a line may be had only once, and proposes the longest agreement for it', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await page.evaluate(() => {
    location.hash = '#/play/businesses/start/agentCards?way=partner';
  });
  const once = launchForm.endings.once;
  await next(page, 'terms').press('Enter');
  const terms = page.getByRole('region', { name: 'Terms', exact: true }), field = terms.getByLabel('How long the agreement runs', { exact: true });
  await expect(field).toHaveValue('120');
  await expect(terms.getByText(once)).toBeVisible();
  await field.focus();
  await expect(guide(page)).toContainText(once);
  for (const step of ['approvals and dates', 'projection', 'review and sign']) await next(page, step).press('Enter');
  await expect(page.getByRole('region', { name: 'What signing does' })).toContainText(`${once}`);
  await expect(page.getByRole('region', { name: 'What signing does' })).toContainText(/The agreement runs until [A-Z][a-z]+ 20\d\d\./);
  await plain(page);
});

test('tells at the approvals the odds that Risk, Applications has for the same reviews', async ({ page }) => {
  await openBusinesses(page, 'group');
  await go(page, '#/play/risk/applications');
  const filed = page.getByRole('region', { name: 'What each would take, filed today' });
  const odds = async (kind: string) => (await filed.getByRole('row', { name: new RegExp(`^${kind}`) }).getByRole('cell').nth(2).innerText()).trim();
  const plan = await odds(APPLICATION_LABELS.planAmendment), other = await odds(APPLICATION_LABELS.guaranteedLending);
  expect([plan, other].every((text) => /^\d+%$/.test(text))).toBe(true);
  await go(page, '#/play/businesses/start/ria?way=build');
  for (const step of ['terms', 'approvals and dates']) await next(page, step).click();
  const reviews = page.getByRole('region', { name: 'Regulators and others' }), rows = reviews.getByRole('table').getByRole('row');
  await expect(rows.first()).toContainText('Odds');
  for (const text of (await rows.allInnerTexts()).slice(1)) expect(text).toContain(text.includes('business plan') ? plan : other);
  await expect(reviews).toContainText('These are the odds as the bank stands today.');
  await expect(reviews).toContainText('The board has no odds: it answers as you sign.');
  await plain(page);
});

test('says at the projection and before signing that a purchase is never completed, and what its filing costs', async ({ page }) => {
  await openBusinesses(page, 'group');
  await go(page, '#/play/businesses/start/agency?way=buy');
  const never = 'No purchase is completed in this game';
  await expect(page.getByRole('radio', { name: 'Buy a company' })).toBeChecked();
  for (const step of ['terms', 'approvals and dates']) await next(page, step).click();
  await expect(page.getByRole('region', { name: 'Regulators and others' })).toContainText('Nor has completing the purchase: no purchase is completed in this game.');
  await next(page, 'projection').click();
  const earns = page.getByRole('region', { name: 'What it would earn' });
  await expect(earns).toContainText(never);
  await expect(earns).not.toContainText('would be refused');
  // Nothing is said of how a business is run that will never open.
  await expect(earns).not.toContainText('usual pace');
  await expect(page.getByRole('region', { name: 'What this takes for granted' })).toContainText('no purchase is completed at the end of it');
  await plain(page);
  await next(page, 'review and sign').click();
  const does = page.getByRole('region', { name: 'What signing does' });
  await expect(does).toContainText(`${never}. Signing this proposes one: nothing is bought, and nothing is ever earned from it.`);
  await expect(does).toContainText(/Filing it costs \$[\d,]+, paid as [A-Z][a-z]+ 20\d\d is played, and that does not come back\./);
  await plain(page);
});

test('asks before a launch is left by the browser’s Back, a link or a key, and leaves where that would have gone', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await rail(page, 'Economy').click();
  await rail(page, 'Businesses').click();
  await expect(page).toHaveTitle(/Businesses/);
  await go(page, '#/play/businesses/start/treasury?way=liftout');
  const before = '#/play/businesses', here = '#/play/businesses/start/treasury';
  const ask = page.getByRole('dialog', { name: 'Leave without signing?' });
  const at = (hash: string) => expect.poll(() => page.evaluate(() => location.hash)).toContain(hash);
  // Nothing is drawn up yet: Back goes back.
  await expect(next(page, 'terms')).toBeEnabled();
  await page.goBack();
  await expect(page.getByRole('region', { name: 'Lines of business' })).toBeVisible();
  await expect(ask).toHaveCount(0);
  await page.goForward();
  await next(page, 'terms').click();
  const terms = page.getByRole('region', { name: 'Terms', exact: true }), signing = terms.getByLabel('Signing payments');
  await signing.fill('60,000');
  for (const leave of [() => page.goBack(), () => page.goBack(), () => rail(page, 'Economy').click(), () => page.getByRole('link', { name: /in the catalog$/ }).press('Enter'), () => page.keyboard.press('Alt+Digit1')]) {
    await leave();
    await expect(ask).toContainText('Leaving drops it, and nothing of it has been signed.');
    await expect(ask).toBeVisible();
    await at(here);
    await ask.getByRole('button', { name: 'Stay on this screen' }).press('Enter');
    await expect(ask).toHaveCount(0);
    await expect(signing).toHaveValue('60,000');
    await at(here);
  }
  // Escape stays too. Leaving goes where Back was going, and Back from there goes on as ever.
  await page.goBack();
  await page.keyboard.press('Escape');
  await expect(ask).toHaveCount(0);
  await expect(signing).toHaveValue('60,000');
  await page.goBack();
  await ask.getByRole('button', { name: 'Leave and drop it' }).press('Enter');
  await expect(page.getByRole('region', { name: 'Lines of business' })).toBeVisible();
  await at(before);
  await expect(ask).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveTitle(/Economy/);
  // A link is followed once the player says so.
  await go(page, '#/play/businesses/start/treasury?way=liftout');
  await next(page, 'terms').click();
  await expect(signing).toHaveValue('50,000');
  await page.getByRole('link', { name: /in the catalog$/ }).press('Enter');
  await ask.getByRole('button', { name: 'Leave and drop it' }).press('Enter');
  await expect(page).toHaveTitle(/^Catalog, Businesses/);
});

test('asks nothing on leaving a launch that is signed', async ({ page }) => {
  await openBusinesses(page, 'atWork');
  await rail(page, 'Businesses').click();
  await go(page, '#/play/businesses/start/syndications?way=build');
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await next(page, step).click();
  await page.getByRole('button', { name: 'Sign the proposal' }).click();
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
  await page.goBack();
  await expect(page.getByRole('region', { name: 'Lines of business' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('goes on to the terms while a slow engine still draws up those of a way just chosen', async ({ page }) => {
  // Each asking for a proposal is held back until the test lets it through.
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage as (this: Worker, ...args: unknown[]) => void, held: (() => void)[] = [];
    const slow = { on: false, asked: () => held.length, answer: () => held.splice(0).forEach((send) => send()) };
    Object.assign(window, { slow });
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      const { path } = (args[0] ?? {}) as { path?: string[] };
      if (slow.on && path?.at(-1) === 'launchProposal') held.push(() => post.apply(this, args));
      else post.apply(this, args);
    };
  });
  await openBusinesses(page, 'atWork');
  await go(page, '#/play/businesses/start/treasury?way=build');
  await expect(next(page, 'terms')).toBeEnabled();
  const slow = <T,>(act: (it: { on: boolean; asked: () => number; answer: () => void }) => T) => page.evaluate(`(${act.toString()})(window.slow)`) as Promise<T>;
  await slow((it) => (it.on = true));
  await page.getByRole('radio', { name: 'Hire away a team' }).click();
  await expect.poll(() => slow((it) => it.asked())).toBe(1);
  // The way is chosen and its terms are not there: the press is taken, and the next step says what it waits for.
  await expect(next(page, 'terms')).toBeEnabled();
  await next(page, 'terms').press('Enter');
  await expect(page.getByRole('heading', { level: 3, name: 'Terms', exact: true })).toBeFocused();
  const terms = page.getByRole('region', { name: 'Terms', exact: true });
  await expect(terms.getByRole('status')).toHaveText('Drawing up the terms.');
  await expect(next(page, 'approvals and dates')).toBeDisabled();
  await slow((it) => it.answer());
  await expect(terms.getByLabel('Signing payments')).toHaveValue('50,000');
  await expect(next(page, 'approvals and dates')).toBeEnabled();
});

test('proposes as many people for a treasury service as the desk needs, says so at the field, and what a service lacks to work', async ({ page }) => {
  await openBusinesses(page, 'desks');
  await go(page, '#/play/businesses/start/lockbox?way=build');
  const people = page.getByRole('region', { name: 'Terms', exact: true }).getByLabel('People who handle it');
  const proposed = async () => {
    await next(page, 'terms').click();
    await expect(people).toHaveAccessibleDescription(/The desk has [\d,]+ customers today/);
    return Number(await people.inputValue());
  };
  const team = await proposed();
  expect(team).toBeGreaterThan(1);
  await expect(people).not.toHaveAccessibleDescription(/too few/);
  // Fewer is the player's to choose, and what it comes to is said beside it.
  await people.fill('1');
  await expect(people).toHaveAccessibleDescription(/One person would serve \d+ customers in the first month and \d+ at full pace\. In the first month that is too few/);
  await expect(page.getByLabel('Systems to start')).toHaveValue('5,000');
  await expect(next(page, 'approvals and dates')).toBeEnabled();
  await plain(page);
  await page.evaluate(() => { location.hash = '#/play/businesses/start/internationalWire?way=build'; });
  await page.getByRole('dialog', { name: 'Leave without signing?' }).getByRole('button', { name: 'Leave and drop it' }).click();
  expect(await proposed()).toBe(team);
  await expect(page.getByRole('main').getByText(launchForm.lane.waits.domesticWire)).toBeVisible();
  for (const step of ['approvals and dates', 'projection', 'review and sign']) await next(page, step).click();
  await expect(page.getByRole('region', { name: 'What signing does' })).toContainText(launchForm.lane.waits.domesticWire);
});

test('takes a purchase from its launch to its approval, says that nothing is bought, and opens the line again once it is withdrawn', async ({ page }) => {
  test.setTimeout(120_000);
  const game = await openBusinesses(page, 'desks'), line = 'processing', name = nameOf(line);
  await go(page, `#/play/businesses/start/${line}?way=buy`);
  for (const step of ['terms', 'approvals and dates', 'projection', 'review and sign']) await next(page, step).click();
  await page.getByRole('button', { name: 'Sign the proposal' }).click();
  await expect(page.getByRole('heading', { name: 'The proposal is signed' })).toBeFocused();
  await page.evaluate((to) => { location.hash = to; }, `#/play/businesses/line/${game.businesses.next}`);
  const stands = page.getByRole('region', { name: 'Where it stands' }), renewal = page.getByRole('region', { name: 'Renew its approval' });
  for (let month = 0; !(await stands.innerText()).includes('Approved, not completed'); month++) {
    if (month > 14) throw new Error('it was never approved');
    if (await renewal.getByRole('button').count()) {
      await renewal.getByRole('button').first().click();
      await expect(renewal.getByRole('button')).toHaveCount(0);
    }
    await play(page, 1);
    await expect(stands).toBeVisible();
  }
  await expect(stands).toContainText('the bank owns nothing of it, and has paid nothing but its filing. Until the proposal is withdrawn, the line is closed to the bank in every other way.');
  const able = page.getByRole('region', { name: 'Can it do business' });
  await expect(able).toContainText('Nothing is bought, and nothing but its filing is paid.');
  for (const text of ['For sale', 'which has not been paid', 'It hires once']) await expect(page.getByRole('main')).not.toContainText(text);
  await plain(page);
  // The catalog and the launch say the same, and lead to where it is withdrawn.
  await go(page, `#/play/businesses/catalog?line=${line}`);
  await expect(page.getByRole('region', { name, exact: true })).toContainText('The bank has proposed to buy this business.');
  await go(page, `#/play/businesses/start/${line}`);
  await expect(page.getByRole('heading', { name: 'The bank has proposed to buy this business' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to its page to withdraw it' }).press('Enter');
  const orders = page.getByRole('region', { name: 'Orders for this business' });
  await orders.getByRole('button', { name: 'Withdraw the proposal' }).press('Enter');
  await orders.getByRole('button', { name: /^Withdraw the proposal in / }).press('Enter');
  await play(page, 1);
  await go(page, `#/play/businesses/start/${line}?way=build`);
  await expect(page.getByRole('radio', { name: 'Build it' })).toBeChecked();
});
