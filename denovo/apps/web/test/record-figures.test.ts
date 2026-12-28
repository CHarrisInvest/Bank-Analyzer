import { bankConfig, corporateRecordsUi, groupConfig, instruments, reportsUi, type BankConfig } from '@denovo/config';
import { createEngine, credit, debit, money, post, type DecisionPatch, type GameState } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { setup } from '../../../packages/sim/bin/servicing';
import * as tables from '../src/screens/corporate/record-tables';
import { formTables, type ReportTable } from '../src/screens/corporate/report-words';
import { booked, go } from './figure-table';

/**
 * The tables of Corporate > Dividends and Corporate > Debt and preferred, every figure beside a sum written here from the ledger, the
 * orders signed, the contracts or the config, in games where the figures of a table are not zero and differ from each other (Stage 35, the
 * recheck of round 2: nothing held them). `record-figures-market.test.ts` has the tables of the other pages.
 */
type Row = ReportTable['rows'][number];
const D = money.fromDollars, sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
const rowsOf = (all: readonly ReportTable[], title: string) => need(all.find((one) => one.title === title)).rows;
const line = (rows: readonly Row[], name: string) => need(rows.find((one) => one.Line === name));
/** A test of a table is worth something only where its columns differ. */
const differ = (row: Row, ...names: string[]) => expect(new Set(names.map((name) => row[name])).size, JSON.stringify(row)).toBe(names.length);
const yearOf = (month: number) => 2026 + Math.floor((month + 6) / 12), januaryOf = (month: number) => month - ((month + 6) % 12);

function game(config: BankConfig = bankConfig, more: Partial<typeof setup> = {}) {
  const engine = createEngine(config, { checkInvariants: true }), s = engine.newGame({ ...setup, ...more }), { chart, roles } = engine.catalog;
  const sign = (patch: DecisionPatch) => expect(engine.submitDecisions(s, patch).issues, `${JSON.stringify(patch)} in month ${String(s.meta.monthIndex)}`).toEqual([]);
  /** Fees out of nowhere, as the engine's own tests of dividends have them. */
  const earn = (amount: number) => post(chart, s.bank.ledger, { period: s.meta.monthIndex, phase: 'accrual', source: 'fixture.revenue', lines: [debit(roles.cash, D(amount)), credit(roles.serviceCharges, D(amount))] });
  sign({ modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 });
  return { engine, s, sign, earn };
}
type Played = ReturnType<typeof game>;
const special = (s: GameState, entity: 1 | 2, amount: number, lag = 0): DecisionPatch => ({ dividend: { action: 'special', entity, authorized: true, amount, declare: s.meta.monthIndex, lag, seekExcess: true } });

/** A buffer the bank has whole for its first three years and is short of after them, when it has lent what it had. */
const BUFFER = 1.8, SHARE = 0.6, { buffer } = bankConfig.capital, needing = (conservation: number): BankConfig['capital'] => ({ ...bankConfig.capital, buffer: { ...buffer, conservation, payout: buffer.payout.map((one) => ({ ...one, above: (one.above * conservation) / buffer.conservation })) } });
const SHORT: BankConfig = { ...bankConfig, capital: needing(BUFFER) };
/** A holding company held to a buffer of its own, as one over the size of a small one is, and short of it. */
const HELD: BankConfig = { ...bankConfig, capital: needing(12), thresholds: { ...bankConfig.thresholds, thresholds: bankConfig.thresholds.thresholds.map((one) => (one.id === 'midsize' ? { ...one, assets: 10e6 } : one)) } };
const kept = new Map<string, Uint8Array>();
let bank: Played, group: Played, held: Played;
const at = (of: 'bank' | 'group' | 'held', month: number) => { const { engine } = { bank, group, held }[of]; return { engine, s: engine.load(need(kept.get(`${of} ${String(month)}`))) }; };
beforeAll(() => {
  bank = game(SHORT);
  for (let m = 0; m < 41; m++) {
    const { s, engine } = bank;
    bank.earn(m === 0 ? 10e6 : 500_000);
    if (m === 5) bank.sign({ rating: { action: 'request', entity: 1, authorized: true } });
    if (m === 29) bank.sign(special(s, 1, D(900_000) + 29));
    if (m === 38) bank.sign(special(s, 1, D(300_000) + 38));
    if (m === 39) bank.sign(special(s, 1, D(700_000) + 39, 3));
    go(engine, s);
    kept.set(`bank ${String(m + 1)}`, engine.save(s));
  }
  group = game();
  held = game(HELD);
  const orders: Readonly<Record<number, readonly (readonly [1 | 2, number, number])[]>> = { 4: [[1, 3e6, 0]], 6: [[2, 300_000, 0]], 10: [[2, 400_000, 0], [1, 200_000, 2]], 11: [[2, 250_000, 3]] };
  for (const [of, one] of [['group', group], ['held', held]] as const) {
    one.sign({ filings: { bhc: true } });
    one.earn(10e6);
    for (let m = 0; m < (of === 'group' ? 16 : 11); m++) {
      if (of === 'group' || m < 10) for (const [entity, amount, lag] of orders[m] ?? []) one.sign(special(one.s, entity, D(amount), lag));
      if (m === 6) one.sign({ rating: { action: 'request', entity: 2, authorized: true } });
      go(one.engine, one.s);
      kept.set(`${of} ${String(m + 1)}`, one.engine.save(one.s));
    }
  }
}, 100_000);

/** "What limits it" reckoned here: for the bank from its ledger, for the holding company from its own and its months' share of the group. */
function limitsByHand({ engine, s }: Pick<Played, 'engine' | 's'>, entity: 1 | 2) {
  const now = s.meta.monthIndex, quarter = now - (now % 3), { parent, issuer } = s.organization, ledger = entity === 1 ? s.bank.ledger : need(parent).ledger, since = entity === 1 ? 0 : need(s.organization.entities[1]).since;
  const months = (from: number, to: number) => sum([...(entity === 2 ? s.bank.ledger.periods.filter((one) => one.period < since) : []), ...ledger.periods.filter((one) => one.period >= since || (entity === 1 && one.period < 0))].filter((one) => one.period >= from && one.period < to).map((one) => one.netIncome));
  // What the bank pays its holding company leaves the bank and not the group.
  const paid = (from: number, to: number) => sum(s.distributions.orders.filter((one) => one.declared !== null && one.declared >= from && one.declared < to && one.entity === entity && (entity === 1 || !one.internal)).map((one) => one.amount));
  const code = (...codes: string[]) => booked(engine, ledger.balances, ...codes), cash = code('1120'), rating = entity === 1 ? s.ratings.bank : s.ratings.parent;
  const fee = rating.since !== null && (now - rating.since) % 12 === 0 && rating.events.at(-1)?.month !== now ? engine.ratings(s).annualFee : 0;
  const yearly = groupConfig.operations, bills = entity === 1 ? 0 : sum([yearly.professional, yearly.administration, yearly.compliance, yearly.support].map((one) => D((one * (1 + engine.catalog.config.opex.annualGrowth) ** (now / 12)) / 12))) - code('2320');
  // The months before it opened are no quarter's, and count for the law's limit alone.
  const earned = months(Math.max(0, quarter - 12), quarter), before = paid(quarter - 12, quarter), lately = paid(quarter, now), left = Math.max(0, earned - before, earned / 4), waiting = sum(s.distributions.orders.filter((one) => one.entity === entity && one.declared !== null && one.paid === null).map((one) => one.amount));
  expect(issuer).toBe(parent ? 2 : 1);
  // Once it owes more in deposits than it has in equity, the bank keeps that share of its assets too: it has no securities, so its cash is all of them.
  const room = entity === 1 && 0 - code('21') > 0 - code('3') ? Math.floor(cash - booked(engine, ledger.balances, '1') * s.settings.liquidityLimits.liquidity) : Infinity, short = entity === 1 && need(need(s.bank.capital).buffer) < BUFFER && engine.catalog.config === SHORT;
  return {
    'Earned in the last four quarters': earned, 'Paid out in them': before, 'Left of them, a quarter at the least': left, 'Paid out this quarter': lately,
    'By law': entity === 1 ? Math.max(0, months(Math.max(-1, januaryOf(now) - 24), now) - paid(Math.max(-1, januaryOf(now) - 24), now)) : null,
    'Earnings kept': 0 - code('3210'), Cash: cash, 'Bills due': bills + fee, 'Declared and not paid yet': waiting,
    'By its capital buffer': short ? Math.floor(left * SHARE) - lately : null,
    'By the board': Math.floor((0 - code('3')) * engine.catalog.config.governance.costLimit),
    'Cash it could pay with': Math.max(0, Math.min(cash - bills - fee, room) - waiting),
  };
}
const WHAT = 'What limits it';
describe('what limits a dividend', () => {
  it.each([['bank', 1, 8, 41], ['group', 1, 5, 16], ['group', 2, 5, 16]] as const)('is told row by row as its own books have it: %s, issuer %i', (of, entity, from, to) => {
    const seen = new Map<string, Set<number>>();
    for (let month = from; month <= to; month++) {
      const one = at(of, month), rows = rowsOf(tables.limitTables(one.engine.distributions(one.s).limits), WHAT), column = entity === 1 ? 'Bank' : 'Holding company', hand = limitsByHand(one, entity);
      expect(rows.map((row) => row.Line)).toEqual(Object.keys(hand));
      for (const [name, value] of Object.entries(hand)) {
        expect(line(rows, name)[column], `${name} in month ${String(month)}`).toBe(value);
        if (value) seen.set(name, (seen.get(name) ?? new Set()).add(value));
      }
    }
    // Every row of the bank's, and every one of the holding company's but the two it has no use for, had something in it.
    if (of === 'bank') expect([...seen.keys()].toSorted()).toEqual(Object.keys(limitsByHand(at('bank', 41), 1)).toSorted());
    if (entity === 2) expect([...seen.keys()]).toHaveLength(10);
  });
  it('has twelve rows that all differ in one month of the bank’s', () => {
    const month = at('bank', 41), values = rowsOf(tables.limitTables(month.engine.distributions(month.s).limits), WHAT).map((row) => row.Bank);
    expect(new Set(values).size).toBe(12);
    expect(values).not.toContain(null);
    expect(values).not.toContain(0);
  });
  it('and the ratios once it is paid are those of the books with the amount taken out, for each payer its own', () => {
    const { engine, s } = at('group', 11), amount = D(1e6), rows = rowsOf(tables.limitTables(engine.distributions(s, amount).limits), 'Capital once it is paid'), own = need(s.bank.capital), of = need(s.organization.parent?.review).capital;
    const ratios = [['Common equity ratio', 'cet1Ratio'], ['Tier 1 ratio', 'tier1Ratio'], ['Total capital ratio', 'totalRatio']] as const;
    for (const [name] of ratios) differ(line(rows, name), 'Bank', 'Holding company');
    for (const [name, key] of ratios) {
      // A million less of capital over what the assets weigh; the cash it is paid from weighs nothing.
      expect(Number(line(rows, name).Bank), name).toBeCloseTo(need(own[key]) - amount / own.riskWeightedAssets, 2);
      expect(Number(line(rows, name)['Holding company']), name).toBeCloseTo(need(of[key]) - amount / of.riskWeightedAssets, 2);
    }
    expect(new Set(rows.map((row) => row.Bank)).size).toBe(4);
    const minimum = need(engine.catalog.config.capital.pca.find((one) => one.category === 'adequatelyCapitalized')), least = (who: string) => Math.min(...ratios.map(([name], k) => Number(line(rows, name)[who]) - need([minimum.cet1, minimum.tier1, minimum.total][k])));
    expect([line(rows, 'Buffer over the minimums').Bank, line(rows, 'Buffer over the minimums')['Holding company']]).toEqual([expect.closeTo(least('Bank'), 10), expect.closeTo(least('Holding company'), 10)]);
    expect(Number(line(rows, 'Leverage ratio').Bank)).toBeCloseTo((own.tier1 - amount) / own.leverageAssets, 1);
    expect(rowsOf(tables.limitTables(engine.distributions(s).limits), 'Capital once it is paid')).toEqual([]);
  });
});

describe('the sentence over those rows', () => {
  const says = corporateRecordsUi.notes.limits, BOUNDS = ['Earnings kept', 'Cash it could pay with', 'By the board'] as const;
  /** Signs a dividend and plays until it is declared and paid, or never: the rows it was signed by, and what became of it. */
  function asked({ engine, s }: Pick<Played, 'engine' | 's'>, entity: 1 | 2, amount: number) {
    const rows = rowsOf(tables.limitTables(engine.distributions(s).limits), WHAT), row = (name: string) => { const value = line(rows, name)[entity === 1 ? 'Bank' : 'Holding company']; return value === null ? null : Number(value); };
    const orders = s.distributions.orders.length, { ok } = engine.submitDecisions(s, special(s, entity, amount));
    if (ok) go(engine, s, 5);
    const order = s.distributions.orders.slice(orders).at(0), paid = !!order && order.declared !== null && order.paid !== null && order.amount === amount;
    expect(order?.declared ?? null).toBe(paid ? need(order).paid : null);
    // The first sentence, of every order tried here: over one of the three it names, none is declared.
    if (BOUNDS.some((name) => amount > need(row(name)))) expect(paid).toBe(false);
    return { row, paid, reason: order?.reason };
  }
  it('says what the engine does and no more', () => {
    expect(says).toContain('No dividend is declared that is over the earnings kept, over the cash it could pay with or over the board’s limit, as each stands in the month it would be declared. One within every figure here may still be refused.');
    expect(says).not.toMatch(/least|most it may/);
  });
  it('the bank, its buffer whole: a dividend over what is left of four quarters, over what it paid this quarter and over its bills is declared and paid', () => {
    const { row, paid } = asked(at('bank', 25), 1, D(3.5e6));
    expect(paid).toBe(true);
    expect(row('By its capital buffer')).toBeNull();
    for (const name of ['Left of them, a quarter at the least', 'Paid out this quarter', 'Bills due', 'Declared and not paid yet']) expect(row(name), name).toBeLessThan(D(3.5e6));
  });
  it('the bank: over the board’s limit, none is declared', () => {
    const { row, paid } = asked(at('bank', 25), 1, D(4.4e6));
    expect([paid, need(row('By the board')) < D(4.4e6), need(row('Earnings kept')) > D(4.4e6), need(row('Cash it could pay with')) > D(4.4e6)]).toEqual([false, true, true, true]);
  });
  it('the bank: over the earnings kept, and the law’s limit with them, none is declared, and just within them one is', () => {
    const over = asked(at('group', 15), 1, D(1.3e6)), within = asked(at('group', 15), 1, D(500_000));
    expect([over.paid, need(over.row('Earnings kept')) < D(1.3e6), need(over.row('By the board')) > D(1.3e6), need(over.row('Cash it could pay with')) > D(1.3e6)]).toEqual([false, true, true, true]);
    expect([within.paid, within.reason]).toEqual([true, 'Settled in cash']);
  });
  it('the holding company: over the cash it could pay with, none is declared; within it one is, over what was left of four quarters', () => {
    const over = asked(at('group', 15), 2, D(2.6e6)), within = asked(at('group', 15), 2, D(1.2e6));
    expect([over.paid, need(over.row('Cash it could pay with')) < D(2.6e6), need(over.row('By the board')) > D(2.6e6), need(over.row('Earnings kept')) > D(2.6e6)]).toEqual([false, true, true, true]);
    expect([within.paid, within.row('Left of them, a quarter at the least'), within.row('By law')]).toEqual([true, 0, null]);
  });
  it('a buffer that is short bars more: over what it leaves none is declared though it is within the three, and within it one is', () => {
    const over = asked(at('bank', 37), 1, D(3.5e6)), within = asked(at('bank', 37), 1, D(1.5e6));
    expect(BOUNDS.every((name) => need(over.row(name)) > D(3.5e6))).toBe(true);
    expect([over.paid, need(over.row('By its capital buffer')) < D(3.5e6), over.reason]).toEqual([false, true, expect.stringContaining('Conservation allowance')]);
    expect([within.paid, need(within.row('By its capital buffer')) > D(1.5e6)]).toEqual([true, true]);
  });
  it('the holding company with a buffer that is short: the same', () => {
    const over = asked(at('held', 11), 2, D(2.4e6)), within = asked(at('held', 11), 2, D(500_000)), left = need(over.row('Left of them, a quarter at the least')), of = need(at('held', 11).s.organization.parent?.review).capital, share = need(of.buffer) / 12;
    expect([share > 0.5, share < 0.75]).toEqual([true, true]);
    expect(over.row('By its capital buffer')).toBe(Math.floor(left * 0.4) - need(over.row('Paid out this quarter')));
    expect(BOUNDS.every((name) => need(over.row(name)) > D(2.4e6))).toBe(true);
    expect([over.paid, need(over.row('By its capital buffer')) < D(2.4e6), within.paid]).toEqual([false, true, true]);
  });
  it('one within every figure may still be refused, by the bank and by its holding company: a dividend declared before is not paid yet', () => {
    for (const [one, entity] of [[at('bank', 41), 1], [at('group', 12), 2]] as const) {
      const { row, paid, reason } = asked(one, entity, D(100_000));
      for (const name of [...BOUNDS, 'By law', 'By its capital buffer', 'Left of them, a quarter at the least']) expect(row(name) ?? Infinity, name).toBeGreaterThan(D(100_000));
      expect([paid, reason]).toEqual([false, expect.stringContaining('Outstanding dividend')]);
    }
  });
});

describe('dividends signed, declared and paid', () => {
  const SPECIALS = { 3: 10_000_123, 7: 5_000_077, 16: 7_000_031 } as const, QUARTERLY = { 4: 2, 9: 5, 14: 4, 17: 1 } as const, LIMIT = D(200_000);
  let paying: Played;
  const v = () => paying.engine.distributions(paying.s), orders = () => paying.s.distributions.orders, declared = () => orders().filter((one) => one.declared !== null), held = 3_000_000, sold = () => need(paying.s.common.orders[0]?.final).filled;
  const ofKind = (action: 'policy' | 'special') => declared().filter((one) => one.mandate.command.action === action);
  /** The shares there were when it was signed: three million at the founding, and those sold in the placement since. */
  const sharesAt = (month: number) => (month > need(paying.s.common.orders[0]).terms.settle ? held + sold() : held);
  beforeAll(() => {
    paying = game();
    const { engine, s, sign, earn } = paying;
    // Its business plan would hold the money of the placement: this is about dividends.
    s.plan = null;
    for (let m = 0; m < 21; m++) {
      earn(m === 0 ? 10e6 : 600_000);
      if (m in SPECIALS) sign(special(s, 1, SPECIALS[m as keyof typeof SPECIALS], m === 3 ? 0 : 1));
      if (m in QUARTERLY) sign({ dividend: { action: 'policy', entity: 1, authorized: true, lag: 1, seekExcess: true, mode: 'policy', policy: { kind: 'fixed', cents: QUARTERLY[m as keyof typeof QUARTERLY], growth: { cents: 3 } }, limit: LIMIT } });
      if (m === 10) sign({ common: { action: 'placement', authorized: true, issuer: 1, shares: 400_000, price: need(engine.common(s).prices.find((one) => one.action === 'placement')?.quote).price, minimum: 1, settle: 12 } });
      go(engine, s);
    }
  }, 60_000);
  it('have what was signed under its own name, and the blocks of shares it is paid on', () => {
    const { mandates } = v(), [money, , blocks] = tables.mandateTables(mandates[0]);
    expect(need(money).rows).toEqual([{ Line: 'The most in a quarter', Amount: LIMIT }, { Line: 'A share, each quarter', Amount: 1 }, { Line: 'Raised each year by, a share', Amount: 3 }]);
    const rows = need(blocks).rows, { positions, shares } = need(paying.s.common.registers.at(-1));
    expect(shares).toBe(held + sold());
    expect(sum(rows.map((row) => Number(row.Shares)))).toBe(shares);
    for (const [name, holder] of [['Organizers', 'organizers'], ['Local investors', 'local'], ['Community investors', 'community'], ['A few large investors', 'accredited']] as const) {
      const own = sum(positions.filter((one) => one.holder === holder).map((one) => one.shares));
      expect(rows.find((row) => row.Owners === name), name).toEqual({ Owners: name, Shares: own, Held: own / shares });
    }
    const other = (policy: object, limit = D(50_000)) => tables.mandateTables({ ...need(mandates[0]), command: { ...need(mandates[0]).command, action: 'policy', policy, limit } } as never)[1];
    expect(need(other({ kind: 'payout', rate: 0.3 })).rows).toEqual([{ Line: 'Of earnings', Share: 0.3 }]);
    expect(need(other({ kind: 'fixed', cents: 4, growth: { rate: 0.05 } })).rows).toEqual([{ Line: 'Raised each year by', Share: 0.05 }]);
    expect(need(tables.mandateTables({ ...need(mandates[0]), command: { action: 'special', entity: 1, amount: 777 } } as never)[0]).rows).toEqual([{ Line: 'Amount', Amount: 777 }]);
  });
  it('are each measured on the quarter before: its amount, what a share of it is, when it was decided and until when that holds', () => {
    const rows = rowsOf(tables.payoutTables(v().orders), 'What each dividend was measured on'), { review, validity } = bankConfig.governance.distributions, income = (month: number) => need(paying.s.bank.ledger.periods.find((one) => one.period === month)).netIncome;
    expect(rows.map((row) => row.Order)).toEqual(orders().map((one) => one.id).toReversed());
    for (const order of declared()) {
      const row = need(rows.find((one) => one.Order === order.id)), { command, since } = order.mandate, asked = need(command.action === 'special' ? Object.entries(SPECIALS).find(([month]) => Number(month) === order.requested) : Object.entries(QUARTERLY).findLast(([month]) => Number(month) <= order.requested));
      const amount = command.action === 'special' ? asked[1] : asked[1] * sharesAt(since), quarter = order.requested - (order.requested % 3), earned = sum([1, 2, 3].map((back) => income(quarter - back)));
      expect(row).toEqual({ Order: order.id, 'Asked for': order.requested, Decided: order.requested + review, 'Good until': order.requested + review + validity, Amount: amount, 'A share': amount / sharesAt(since), Earnings: earned, 'Of earnings': amount / earned, 'Regulator’s consent': 'Needed' });
      differ(row, 'Amount', 'A share', 'Earnings', 'Of earnings', 'Asked for', 'Decided', 'Good until');
    }
    // One past the years its regulator reviews needs no consent; one not decided on yet says nothing of it; one over the law's limit needs it whatever its age.
    const [one] = v().orders, consent = (of: object) => tables.payoutTables([{ ...need(one), ...of }] as never)[0]?.rows[0]?.['Regulator’s consent'];
    expect([consent({ review: null, declared: 9 }), consent({ review: null, declared: null }), consent({ review: { ...need(one?.review), nonObjection: false, excess: true } })]).toEqual(['Not needed', '', 'Needed']);
  });
  it('went to each block of owners by its shares, to the cent', () => {
    const rows = rowsOf(tables.payoutTables(v().orders), 'Who each dividend went to');
    for (const order of orders()) {
      const mine = rows.filter((row) => row.Order === order.id), all = sharesAt(order.mandate.since);
      expect([sum(mine.map((row) => Number(row.Shares))), sum(mine.map((row) => Number(row.Amount)))]).toEqual([all, order.amount]);
      for (const row of mine) expect(Math.abs(Number(row.Amount) - (order.amount * Number(row.Shares)) / all), JSON.stringify(row)).toBeLessThan(1);
      expect(mine[0]).toMatchObject({ Owners: 'Organizers', Shares: 750_000 });
    }
  });
  it('changed from quarter to quarter as the ones paid by policy did', () => {
    const rows = rowsOf(tables.changeTables(v().bank.events), 'Changes of the quarterly dividend').toReversed();
    let before = 0, stopped = false;
    // Quarter by quarter. The policy ends when the owners change, so the quarter after the placement has none.
    expect(rows).toEqual([6, 9, 12, 15, 18].map((quarter) => {
      const mine = ofKind('policy').filter((one) => need(one.declared) >= quarter && need(one.declared) < quarter + 3), dps = sum(mine.map((one) => one.amount / sharesAt(one.mandate.since)));
      const row = { Month: mine.at(-1)?.declared ?? quarter + 2, Change: dps === 0 ? 'Suspended' : stopped ? 'Resumed' : before === 0 ? 'First paid' : dps > before ? 'Raised' : 'Cut', 'A share before': before, 'A share since': dps };
      stopped = dps === 0; before = dps;
      return row;
    }));
    expect(rows.map((row) => row.Change)).toEqual(['First paid', 'Raised', 'Suspended', 'Resumed', 'Cut']);
  });
  it('are told by year: what was earned, ordinary and special apart in all and a share, what was paid in it and what was kept', () => {
    const rows = rowsOf(tables.holderTables(v().company), 'What shareholders were paid by year');
    expect(rows.map((row) => row.Year)).toEqual(['2026 to date', '2027', '2028 to date']);
    const { periods } = paying.s.bank.ledger;
    for (const row of rows) {
      const year = Number(String(row.Year).slice(0, 4)), within = (action: 'policy' | 'special') => ofKind(action).filter((one) => yearOf(need(one.declared)) === year), of = (action: 'policy' | 'special') => sum(within(action).map((one) => one.amount)), each = (action: 'policy' | 'special') => sum(within(action).map((one) => one.amount / sharesAt(one.mandate.since)));
      const earned = sum(periods.filter((one) => one.period >= 0 && yearOf(one.period) === year).map((one) => one.netIncome)), paid = sum(orders().filter((one) => one.paid !== null && yearOf(one.paid) === year).map((one) => one.amount));
      expect(row).toEqual({ Year: row.Year, Earnings: earned, Ordinary: of('policy'), Special: of('special'), Paid: paid, Kept: earned - of('policy') - of('special'), 'Of earnings': (of('policy') + of('special')) / earned, 'Ordinary, a share': expect.closeTo(each('policy'), 9), 'Special, a share': expect.closeTo(each('special'), 9) });
    }
    const whole = need(rows[1]);
    differ(whole, 'Earnings', 'Ordinary', 'Special', 'Kept', 'Ordinary, a share', 'Special, a share', 'Of earnings');
    expect(rows.some((row) => row.Paid !== Number(row.Ordinary) + Number(row.Special))).toBe(true);
    expect(Number(whole['Special, a share'])).toBeGreaterThan(0);
  });
});

describe('what is borrowed and lent under contracts', () => {
  const NOTE = D(10e6), STOCK = D(5e6), TENDERED = D(2e6), BOUGHT = D(200_000), PARENT = D(2e6), five = need(setup.rates).curveYields[4] ?? 0;
  let lent: Played, borrower: Played, paidOn = 0;
  const view = () => lent.engine.instruments(lent.s), contracts = () => rowsOf(tables.issueTables(view().issues), 'What each contract has bought back, owes and missed'), costs = (amount: number) => Math.round(amount * instruments.smallFee) + D(instruments.legal);
  const issue = (entity: 1 | 2, kind: 'sub' | 'preferred', amount: number): DecisionPatch => ({ instrument: { action: 'issue', entity, authorized: true, kind, rate: kind === 'sub' ? 'hybrid' : 'reset', months: kind === 'sub' ? 120 : 0, amount, ...(kind === 'sub' ? { callable: true } : {}) } });
  const order = (instrument: object): DecisionPatch => ({ instrument: { authorized: true, ...instrument } }) as DecisionPatch;
  const PREFERRED = instruments.institutionalFee;
  beforeAll(() => {
    lent = game(bankConfig, { commonStock: D(10e6), surplus: D(90e6) });
    const { engine, s, sign, earn } = lent;
    s.plan = null;
    earn(20e6);
    go(engine, s, 2);
    sign(issue(1, 'sub', NOTE));
    go(engine, s, 2);
    sign(issue(1, 'preferred', STOCK));
    // Settled in month 5: its record dates are each third month after it.
    go(engine, s, 3);
    const stock = need(s.bank.finance.issues[1]);
    paidOn = stock.start + 3;
    sign(order({ action: 'dividend', entity: 1, id: stock.id, amount: Math.round((STOCK * stock.coupon) / 4) }));
    go(engine, s, 2);
    sign(order({ action: 'tender', entity: 1, id: need(s.bank.finance.issues[0]).id, amount: TENDERED }));
    go(engine, s, 2);
    sign(order({ action: 'purchase', entity: 1, id: stock.id, amount: BOUGHT }));
    go(engine, s, 2);
    borrower = game();
    borrower.sign({ filings: { bhc: true } });
    borrower.earn(10e6);
    go(borrower.engine, borrower.s, 4);
    // Its bills are paid from a dividend of the bank's; the note's money goes into the bank, and what is left pays one coupon.
    borrower.sign(special(borrower.s, 1, D(300_000)));
    go(borrower.engine, borrower.s, 2);
    borrower.sign(issue(2, 'sub', PARENT));
    go(borrower.engine, borrower.s, 2);
    borrower.sign(order({ action: 'contribute', entity: 2, amount: D(2.1e6) }));
    go(borrower.engine, borrower.s, 7);
  }, 60_000);
  it('were priced at the Treasury’s yield for five years and a spread, and brought their face less a share of it and the lawyers', () => {
    const rows = rowsOf(tables.issueTables(view().issues), 'How each contract was priced'), orders = rowsOf(tables.decisionTables(lent.s.bank.finance.orders), 'Terms of each financing decision');
    const fees = [costs(NOTE), Math.round(STOCK * PREFERRED) + D(instruments.legal)], start = [3, 5];
    [NOTE, STOCK].forEach((amount, k) => {
      const row = need(rows[k]), coupon = Number(row.Coupon), fee = need(fees[k]);
      expect(row).toMatchObject({ Contract: k + 1, Kind: k ? 'Preferred stock' : 'Subordinated notes', Rate: k ? 'Reset every few years' : 'Fixed, then floating', Months: k ? 0 : 120, Issued: start[k], 'Asked for': amount, Benchmark: five, Raised: amount, Fees: fee, Net: amount - fee, 'May be called': 'Yes' });
      expect(Number(row.Spread)).toBeCloseTo(coupon - five, 12);
      differ(row, 'Benchmark', 'Spread', 'Coupon', 'Raised', 'Fees', 'Net');
      expect(need(orders.find((one) => one.Order === k + 1))).toEqual({ Order: k + 1, Instruction: 'Issue', Kind: row.Kind, Rate: row.Rate, Months: row.Months, 'Asked for in': need(start[k]) - 1, 'Asked for': amount, Rating: row.Rating, Benchmark: five, Spread: row.Spread, Coupon: coupon, Raised: amount, Fees: fee, Net: amount - fee, 'Other bank': '' });
    });
    // The coupon is what the note was charged in its first month.
    const [first] = lent.s.bank.finance.postings.filter((one) => one.source === 'note.interest');
    expect(need(first).amount).toBe(Math.round((NOTE * Number(need(rows[0]).Coupon)) / 12));
    expect(orders.map((row) => [row.Order, row.Instruction, row['Asked for in'], row['Asked for']]).slice(0, 3)).toEqual([[5, 'Buy in the market', 11, BOUGHT], [4, 'Tender offer', 9, TENDERED], [3, 'Preferred dividend', 7, Math.round((STOCK * Number(need(rows[1]).Coupon)) / 4)]]);
  });
  it('have what was bought back of each by either way, the interest owed since it was last paid, and the costs still on the books', () => {
    const [note, stock] = contracts(), { engine, s } = lent, now = s.meta.monthIndex, { balances } = s.bank.ledger, coupon = need(s.bank.finance.issues[0]).coupon;
    // Interest is paid each third month from the third, the last in month 12; one month's is owed since.
    expect(now).toBe(13);
    expect(need(note)).toEqual({ Contract: 1, 'Bought in the market': 0, 'Bought by tender': TENDERED, 'Interest owed': 0, 'Issue costs still to spread': booked(engine, balances, '2246'), 'Payment missed': null, 'Dividend passed over': null, 'Last dividend': null });
    expect(need(stock)).toEqual({ Contract: 2, 'Bought in the market': BOUGHT, 'Bought by tender': 0, 'Interest owed': 0, 'Issue costs still to spread': STOCK - BOUGHT + booked(engine, balances, '3130'), 'Payment missed': null, 'Dividend passed over': paidOn + 3, 'Last dividend': paidOn });
    go(engine, s);
    const [later] = contracts();
    expect(need(later)['Interest owed']).toBe(Math.round(((NOTE - TENDERED) * coupon) / 12));
    // A note of ten years spreads its costs over a hundred and twenty months, and what is bought back takes its part of them.
    expect(Number(need(later)['Issue costs still to spread']) / (costs(NOTE) * 0.8)).toBeCloseTo(1 - 10 / 120, 6);
    differ(need(later), 'Interest owed', 'Issue costs still to spread', 'Bought by tender');
  });
  it('missed: the month its holding company could not pay, and what it has owed since the last payment', () => {
    const { engine, s } = borrower, [note] = rowsOf(tables.issueTables(engine.instruments(s).issues), 'What each contract has bought back, owes and missed'), start = need(s.bank.finance.issues[0]).start, now = s.meta.monthIndex;
    const missed = need(s.bank.finance.events.find((one) => one.service === 'missed')).month, monthly = Math.round((PARENT * need(s.bank.finance.issues[0]).coupon) / 12);
    expect([(missed - start) % 3, need(note)['Payment missed']]).toEqual([0, missed]);
    // Everything since the payment three months before the one it missed.
    expect(need(note)['Interest owed']).toBe(monthly * (now - 1 - (missed - 3)));
    expect(need(note)['Interest owed']).toBe(0 - booked(engine, need(s.organization.parent).ledger.balances, '2310'));
  });
  it('are booked from one account to another by name, and what happened to them is told by month', () => {
    const journal = rowsOf(tables.journalTables(lent.s.bank.finance.postings), 'What each contract booked').toReversed(), happened = rowsOf(tables.serviceTables(lent.s.bank.finance.events), 'What happened to each contract').toReversed(), CASH = 'Interest-bearing balances at the Federal Reserve';
    expect(journal.slice(0, 2)).toEqual([{ Month: 3, Contract: 1, 'Debited to': CASH, 'Credited to': 'Other subordinated principal', Amount: NOTE }, { Month: 3, Contract: 1, 'Debited to': 'Unamortized financing adjustments', 'Credited to': CASH, Amount: costs(NOTE) }]);
    expect(journal).toContainEqual({ Month: 5, Contract: 2, 'Debited to': CASH, 'Credited to': 'Perpetual preferred, net', Amount: STOCK });
    expect(journal.filter((row) => row['Debited to'] === 'Interest and financing expense' && row['Credited to'] === 'Accrued interest payable').map((row) => row.Month).slice(0, 2)).toEqual([4, 5]);
    expect(happened.slice(0, 3)).toEqual([{ Month: 3, Contract: 1, What: 'The order “Issue” was carried out.' }, { Month: 5, Contract: 2, What: 'The order “Issue” was carried out.' }, { Month: 8, Contract: 3, What: 'The order “Preferred dividend” was carried out.' }]);
  });
  it('and stand beside the ratios: each entity’s own capital and buffer, the debt, what it is of the equity, and by when it must be down', () => {
    const { engine, s } = borrower, own = need(s.bank.capital), review = need(s.organization.parent?.review), point = need(need(engine.capitalPlanning(s, 12)).current), books = need(s.organization.parent).ledger.balances;
    const amounts = rowsOf(tables.bridgeTables(point), 'Behind the ratios'), shares = rowsOf(tables.bridgeTables(point), 'Buffers and debt'), equity = 0 - booked(engine, books, '3'), minimum = need(bankConfig.capital.pca.find((one) => one.category === 'adequatelyCapitalized'));
    const over = (of: { readonly cet1Ratio: number | null; readonly tier1Ratio: number | null; readonly totalRatio: number | null }) => Math.min(need(of.cet1Ratio) - need(minimum.cet1), need(of.tier1Ratio) - need(minimum.tier1), need(of.totalRatio) - need(minimum.total));
    const debt = PARENT;
    expect(amounts.map((row) => [row.Line, row.Amount])).toEqual([
      ['Assets', booked(engine, s.bank.ledger.balances, '1')], ['Common equity the ratios count', 0 - booked(engine, s.bank.ledger.balances, '3')], ['Of it, securities marked to market', 0], ['Taken off for the ratios', 0],
      ['The group’s common equity', equity], ['The holding company’s debt', debt], ['Room for more of it', Math.floor(equity * groupConfig.debtToEquity) - debt],
    ]);
    expect(shares.map((row) => [row.Line, row.Share])).toEqual([
      ['The bank’s buffer', expect.closeTo(over(own), 10)], ['Buffer it needs to pay out freely', 0.025], ['The group’s buffer', expect.closeTo(over(review.capital), 10)], ['Buffer the group needs', null], ['Debt to equity', debt / equity],
    ]);
    expect(over(own)).not.toBeCloseTo(over(review.capital), 3);
    // Told only once it is over what the Federal Reserve lets a small one owe, or late in paying it down.
    const start = need(s.bank.finance.issues[0]).start, dates = (more: object) => tables.bridgeTables({ ...point, debt: { ...need(point.debt), ...more } }).at(2)?.rows, { reduceMonths, retireMonths } = groupConfig.supervision, told = { 'Owed since': start, 'Down by': start + reduceMonths, 'Repaid by': start + retireMonths };
    expect([dates({}), dates({ excessive: true }), dates({ late: true })]).toEqual([[], [{ ...told, Late: 'No' }], [{ ...told, Late: 'Yes' }]]);
    // What a group held to a buffer needs stands beside what it has.
    const big = at('held', 11), its = rowsOf(tables.bridgeTables(need(need(big.engine.capitalPlanning(big.s, 12)).current)), 'Buffers and debt');
    expect([line(its, 'Buffer the group needs').Share, line(its, 'Buffer it needs to pay out freely').Share]).toEqual([need(need(big.s.organization.parent?.review).plan.required), 12]);
  });
  it('and what the ratios leave out of the bank’s equity is told apart from what they count of its securities’ marks', () => {
    // A bank of any size with tax losses and marks: its last measure of capital is given these.
    const { engine, s } = at('bank', 25);
    Object.assign(need(s.bank.capital), { accumulatedOciIncluded: -111, deductedLossCarryforwardDta: 222, deductedTimingDta: 333, deductedInvestments: 444 });
    const rows = rowsOf(tables.bridgeTables(need(need(engine.capitalPlanning(s, 12)).current)), 'Behind the ratios');
    expect([line(rows, 'Of it, securities marked to market').Amount, line(rows, 'Taken off for the ratios').Amount]).toEqual([-111, 222 + 333 + 444]);
  });
  it('and orders that wait are told with what they ask, by when and for whom', () => {
    const { engine, s, sign } = game();
    go(engine, s, 3);
    const price = need(engine.common(s).prices.find((one) => one.action === 'placement')?.quote).price;
    sign({ common: { action: 'placement', authorized: true, issuer: 1, shares: 300_000, price, minimum: 77, settle: 6 } });
    sign(issue(1, 'sub', D(1e6)));
    const { options } = need(engine.capitalPlanning(s, 12)), [common, financing] = tables.pendingTables(options);
    expect(need(common).rows).toEqual([{ Action: 'A sale to a few investors', Issuer: 'Bank', Shares: 300_000, Price: price, Least: 77, Settles: 6, Review: '', Reason: 'What investors take is an indication until it settles.' }]);
    expect(need(financing).rows).toEqual([{ Order: 1, Instruction: 'Issue', Issuer: 'Bank', 'Asked for in': 3, Due: 4, Amount: D(1e6), Status: 'Waiting', Reason: 'It waits for the regulator and for its closing.' }]);
    // What stock might fetch: what the shares are worth, less the discount of each way, over how many there are.
    const [table] = tables.indicationTables(options.common), rules = bankConfig.common, { result, claim } = need(s.valuation.history.at(-1)), value = result.value ?? result.residual;
    for (const [action, discount, fee, open] of [['An offer to its shareholders', rules.rightsDiscount, rules.rightsFee, 'Yes'], ['A sale to a few investors', rules.stressDiscount, rules.placementFee, 'Yes'], ['First public offering', bankConfig.access.discount, bankConfig.access.fee, 'No']] as const)
      expect(need(need(table).rows.find((row) => row.Action === action))).toEqual({ Action: action, Open: open, 'Price of a share': Math.round((value * (1 - discount)) / claim.shares), 'Value of all shares': value, Discount: discount, Fees: fee });
  });
});

it('the holding company’s schedule tells its quarter and its year since January apart, each summed from its own books', () => {
  // The first half of 2027, as filed in June: months 6 to 11, of which the quarter has the last three.
  const { engine, s } = at('group', 12), rows = rowsOf(formTables(engine.statements(s, { scope: 'parent', span: 'quarter', to: 11, shareDate: 11 })), 'Schedule of the holding company'), { parentLines: words } = reportsUi, { periods, balances } = need(s.organization.parent).ledger;
  const months = (from: number, f: (one: (typeof periods)[number]) => number) => sum(periods.filter((one) => one.period >= from && one.period <= 11).map(f)), own = (one: (typeof periods)[number]) => 0 - booked(engine, one.activity, '4', '5', '6', '7', '8'), bankOf = (one: (typeof periods)[number]) => need(s.bank.ledger.periods.find((x) => x.period === one.period)).netIncome;
  for (const [key, f] of [['separatePretax', own], ['pickup', bankOf], ['tax', (one: (typeof periods)[number]) => booked(engine, one.activity, '90')], ['netIncome', (one: (typeof periods)[number]) => one.netIncome]] as const) {
    const row = line(rows, words[key]);
    expect([row.Amount, row['Since January']], key).toEqual([months(9, f), months(6, f)]);
    if (key !== 'tax') differ(row, 'Amount', 'Since January');
  }
  // What it has at the end is the same for both.
  expect([line(rows, words.equity).Amount, line(rows, words.equity)['Since January']]).toEqual([0 - booked(engine, balances, '3'), 0 - booked(engine, balances, '3')]);
});
