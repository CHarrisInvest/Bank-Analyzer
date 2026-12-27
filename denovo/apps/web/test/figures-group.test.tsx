import { bankConfig, groupConfig, groupMoneyUi } from '@denovo/config';
import type { Engine, GameState } from '@denovo/sim';
import { formatMoneyFull } from '@denovo/ui';
import { beforeAll, describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../../../packages/sim/bin/company-lines';
import { owedTexts, spareTexts, waitTexts } from '../src/group-words';
import { Companies } from '../src/screens/corporate/Group';
import { marketAssets, type BusinessGame } from './business-games';
import { booked, copyOf, gamesOf, go, monthText, nowOf, rowsOf } from './figure-table';

/**
 * Corporate > Structure: what each company of the group has, owes and earned, and what the holding company owes past its date, each
 * beside the company's own ledger read account by account (Stage 35, F1b; the full review's finding on figures no test held). The
 * words are tested where they are written: here the figures alone.
 */
let play: Awaited<ReturnType<typeof gamesOf>>;
beforeAll(async () => { play = await gamesOf(); });
const { roles } = bankConfig.coa, OWED = roles.accruedExpenses, TAX = '2330', INTEREST = roles.accruedInterestPayable, INCOME = ['4', '5', '6', '7', '8', '90'];
const dollars = (cents: number) => formatMoneyFull(cents / 100, { cents: false });

/** The table of companies row by row: what the ledgers have. `lent` is what the bank lent each for the month, `held` what it holds of others' and owes nobody past a date. */
function shows(engine: Engine, s: GameState, lent: Readonly<Record<number, number>> = {}) {
  const view = engine.groupMoney(s), org = engine.organization(s), all = rowsOf(<Companies org={org} view={view} cases={engine.businesses(s).cases} />, 'The companies of the group'), rows = all.map((row) => row.slice(3)), children = s.entityBooks?.children ?? [];
  const parent = s.organization.parent?.ledger, own = view.companies.filter((one) => !one.desk);
  // What the holding company is worth is what it has itself and its bank's equity, which its own books carry elsewhere.
  const bank = booked(engine, s.bank.ledger.balances, '1', '2');
  const table = [...(parent ? [[parent, bank] as const] : []), [s.bank.ledger, 0] as const].map(([ledger, more]) => [dollars(booked(engine, ledger.balances, ...CASH)), dollars(booked(engine, ledger.balances, '1', '2') + more), dollars(Number(ledger.periods.at(-1)?.netIncome ?? 0))]);
  table.forEach(([cash, equity, last], k) => { const [a, b, , c] = need(rows[k]); expect([a, b, c]).toEqual([cash, equity, last]); });
  own.forEach((one, k) => {
    const cells = need(rows[table.length + k]), x = children.find((child) => child.scope === one.id);
    // Whose it is: by the books of the group where it has any, and by what the line is where it is still to be formed.
    const { bank: theirs, parent: holds } = groupMoneyUi.group, owned = x ? x.owner === 2 : ['bhc_sub', 'fhc_sub'].includes(bankConfig.authority.profiles.find((row) => row.id === one.line)?.entity ?? '');
    expect([one.line, all[table.length + k]?.[1]]).toEqual([one.line, owned ? holds : theirs]);
    if (!x) { expect([one.formed, ...cells]).toEqual([false, '', '', '', '', '']); return; }
    const { balances, periods } = x.ledger, cash = booked(engine, balances, ...CASH), year = periods.slice(-12);
    /** Income is a credit, so what is earned stands below zero in the books. */
    const earned = (activity: ArrayLike<number>) => 0 - booked(engine, activity, ...INCOME);
    expect(one).toMatchObject({ formed: true, cash, equity: booked(engine, balances, '1', '2'), tax: 0 - booked(engine, balances, TAX), lent: lent[one.id] ?? 0 });
    // With no cash left, all it has accrued is past its date; with some, only what the bank lent it is owed.
    if (cash === 0) expect(one.bills).toBe(0 - booked(engine, balances, OWED));
    else expect(one.bills).toBe(0);
    expect(one.last).toBe(earned(need(periods.at(-1)).activity));
    expect(one.year).toBe(year.reduce((sum, period) => sum + earned(period.activity), 0));
    expect([cells[0], cells[1], cells[3], cells[4]]).toEqual([dollars(cash), dollars(one.equity), dollars(Number(one.last)), dollars(Number(one.year))]);
    // Each debt by its own name: bills, tax, and what the bank lent it.
    const { owes } = groupMoneyUi.group;
    for (const key of ['bills', 'tax', 'lent'] as const) { if (one[key] > 0) expect(cells[2]).toContain(owes[key].replace('{amount}', dollars(one[key]))); else expect(cells[2]).not.toContain(owes[key].replace('{amount}', '')); }
    expect(/\$/.test(cells[2] ?? '')).toBe(one.bills + one.tax + one.lent > 0);
  });
  return own;
}
const CASH = ['11'];

describe('the companies of the group', () => {
  it.each<BusinessGame>(['group', 'desks', 'behind', 'owing', 'owingClients', 'windingDown', 'insured', 'ownerOwes', 'smallDealer'])('have in the table what their books have, at work, forming, stopped, closing and out of cash: %s', (name) => {
    const { engine, game: s } = play(name), seen = shows(engine, s);
    expect(seen.length).toBeGreaterThan(0);
    // One that has run dry is in debt; one with more than a year behind it is told its last twelve months, and not all of them.
    if (name === 'owing') expect(seen.every((one) => one.bills > 0)).toBe(true);
    if (name === 'behind' || name === 'ownerOwes') expect(need(s.entityBooks?.children[0]).ledger.periods.length).toBeGreaterThan(12);
    go(engine, s);
    shows(engine, s);
  }, 30_000);
  it('owe the tax of a month they earned in, until it is paid', () => {
    const { engine, game: s } = play('bankers');
    let owed = 0;
    for (let k = 0; k < 9; k++) { go(engine, s); owed = Math.max(owed, ...shows(engine, s).map((one) => one.tax)); }
    expect(owed).toBeGreaterThan(0);
  }, 30_000);
  it('owe what the bank lent them for a month, and no longer', () => {
    const { engine, game: s } = play('group');
    expect(engine.submitDecisions(s, { entityOrders: [{ id: 2, month: s.meta.monthIndex, action: 'advance', amount: 1_000_000 }] })).toMatchObject({ ok: true });
    go(engine, s);
    expect(0 - booked(engine, need(s.entityBooks?.children.find((one) => one.scope === 2)).ledger.balances, OWED)).toBe(1_000_000);
    shows(engine, s, { 2: 1_000_000 });
    go(engine, s);
    shows(engine, s);
  }, 30_000);
});

describe('what a company may be paid', () => {
  /** An order for one company, tried on a copy. */
  const takes = (engine: Engine, s: GameState, id: number, amount: number) => engine.submitDecisions(copyOf(engine, s), { entityOrders: [{ id, month: s.meta.monthIndex, action: 'capitalize', amount }] }).ok;
  it('to be formed is what it costs to set up and what its supervisor asks of it at the least: the game takes that, and nothing under it', async () => {
    const b = companyBench(bankConfig, true, await marketAssets()), s = b.opening(), lines = ['brokerDealer', 'investmentBank', 'insurer', 'settlement', 'muniDealerCompany'] as const;
    const least: Readonly<Record<string, number>> = { brokerDealer: bankConfig.dealer.minimum, investmentBank: bankConfig.dealer.minimum, insurer: bankConfig.insurer.license.surplus };
    const ids = b.authorize(s, ...lines.map((id) => lineOf(id))), { companies } = b.engine.groupMoney(s);
    expect(companies.map((one) => one.line)).toEqual(lines);
    for (const id of ids) {
      const one = need(companies.find((x) => x.id === id)), room = need(one.orders.capitalize), { route } = b.caseOf(s, id).terms, cost = 'platformCents' in route ? route.platformCents : 0;
      expect(room.least).toBe(cost + (least[one.line] ?? 0));
      expect([takes(b.engine, s, id, room.least), takes(b.engine, s, id, room.least - 100)]).toEqual([true, false]);
      expect(Number(room.proposed)).toBeGreaterThanOrEqual(room.least);
    }
  }, 30_000);
  it.each<BusinessGame>(['owing', 'owingClients'])('as it closes is what it lacks, to the cent: %s', (name) => {
    const { engine, game: s } = play(name);
    for (const { id, orders } of engine.groupMoney(s).companies) {
      const { most } = need(orders.capitalize), lacks = 0 - booked(engine, need(s.entityBooks?.children.find((one) => one.scope === id)).ledger.balances, '11', OWED);
      expect(most).toBeGreaterThanOrEqual(lacks);
      expect([takes(engine, s, id, most), takes(engine, s, id, most + 1)]).toEqual([true, false]);
    }
  }, 30_000);
});

describe('what the holding company owes past its date', () => {
  const ownerOf = (engine: Engine, s: GameState) => ({ owner: need(engine.groupMoney(s).owner), balances: need(s.organization.parent).ledger.balances });
  /** A year of its bills at the least: what its own books were charged for them in the last month, twelve times. */
  const bills = (engine: Engine, s: GameState) => booked(engine, need(need(s.organization.parent).ledger.periods.at(-1)).activity, '8');
  it('is every bill its books have as unpaid, since the month they first were', () => {
    const { engine, game: s } = play('ownerOwes');
    for (let k = 0; k < 3; k++) {
      const { owner, balances } = ownerOf(engine, s);
      expect(owner).toMatchObject({ cash: booked(engine, balances, ...CASH), unpaid: 0 - booked(engine, balances, OWED), missed: [], overdue: true, restricted: true });
      expect(owner.unpaid).toBeGreaterThan(0);
      expect(owner.needs).toBeGreaterThanOrEqual(owner.unpaid + 11 * bills(engine, s));
      go(engine, s);
    }
  }, 30_000);
  it('is a payment on its own loan too, which its needs and what would bring it in cover', async () => {
    const b = companyBench(bankConfig, true, await marketAssets()), { engine } = b, s = b.opening();
    b.sign(s, { instrument: { action: 'issue', entity: 2, authorized: true, kind: 'term', rate: 'floating', months: 60, amount: 200_000_000, callable: false, minimum: 100 } } as never);
    const id = need(b.authorize(s, lineOf('settlement'))[0]);
    b.form(s, id);
    b.open(s, id);
    while (ownerOf(engine, s).owner.missed.length === 0) {
      if (s.meta.monthIndex > 60) throw new Error('it never missed a payment');
      const most = engine.groupMoney(s).companies.find((one) => one.id === id)?.orders.capitalize?.most ?? 0;
      if (most > 0) b.sign(s, b.batch(s, [id, 'capitalize', most]));
      b.play(s);
    }
    // Missed in the month last played, and told as of that month for as long as it is owed.
    const first = s.meta.monthIndex - 1;
    for (let k = 0; k < 2; k++) {
      const { owner, balances } = ownerOf(engine, s), interest = 0 - booked(engine, balances, INTEREST), unpaid = 0 - booked(engine, balances, OWED);
      expect(interest).toBeGreaterThan(0);
      expect(owner).toMatchObject({ unpaid, overdue: true });
      expect(owner.missed.map((one) => [one.owed, one.since])).toEqual([[interest, first]]);
      expect(owedTexts(owner, nowOf(s)).join(' ')).toContain(monthText(first));
      expect(owner.needs).toBeGreaterThanOrEqual(unpaid + interest + 11 * bills(engine, s));
      expect(owner.ways.length).toBeGreaterThan(0);
      for (const way of owner.ways) if (way.patch !== null) expect(way.amount).toBeGreaterThanOrEqual(unpaid + interest);
      go(engine, s);
    }
  }, 30_000);
});

it.each<BusinessGame>(['group', 'desks', 'insured', 'lenders', 'development'])('what the bank has to spare is its cash over what it owes and its liquid assets over the floor its board keeps, the lesser of the two: %s', (name) => {
  const { engine, game: s } = play(name), owner = () => need(s.organization.parent).ledger.balances;
  for (let k = 0; k < 4; k++) {
    const { balances } = s.bank.ledger, { spare } = engine.groupMoney(s), at = (...codes: readonly string[]) => booked(engine, balances, ...codes), tax = s.meta.monthIndex % 3 === 0 ? s.bank.tax.payable : 0;
    // Cash at the bank and the Federal Reserve, less the dividends, interest and bills it owes, what it holds for merchants, and the tax of a month in which that is paid.
    const cash = at(roles.cash) + at(groupConfig.dividendPayable, INTEREST, OWED) + (s.bank.merchantPayable ?? 0) - tax, { measures } = engine.funding(s), floor = s.settings.liquidityLimits.liquidity;
    // The board's limits hold once deposits carry more of the bank than its capital does.
    const deposits = Array.from(s.bank.deposits.balance).reduce((sum, one) => sum + one, 0), judged = deposits > at('1', '2');
    const liquid = judged ? measures.liquidAssets * 100 - tax - (measures.totalAssets * 100 - tax) * floor : Infinity;
    expect([name, s.meta.monthIndex, spare.bank]).toEqual([name, s.meta.monthIndex, expect.closeTo(Math.floor(Math.max(0, Math.min(cash, liquid)) / 100) * 100, -3)]);
    expect(spareTexts({ spare })[0]).toContain(dollars(spare.bank));
    go(engine, s);
    // The holding company's is what the month's own bills leave it: with nothing signed, the cash it has a month on.
    if (spare.parent !== null) { expect(spare.parent).toBe(booked(engine, owner(), ...CASH)); expect(spareTexts({ spare })[1]).toContain(dollars(spare.parent)); }
  }
}, 30_000);

it('what waits in a company until it may go home is told as that sum, and not as all it holds', () => {
  const { engine, game: s } = play('group'), [one] = engine.groupMoney(s).companies.filter((x) => x.formed), says = waitTexts({ companies: [{ ...need(one), cash: 90_000_000, waiting: 12_345_678, waits: null }] });
  expect(says).toHaveLength(1);
  expect(says[0]).toContain('$123,456.78');
  expect(waitTexts({ companies: [{ ...need(one), waiting: 0 }] })).toEqual([]);
});
