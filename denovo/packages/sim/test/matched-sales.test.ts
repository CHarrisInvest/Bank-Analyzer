import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { ticket } from '../bin/securitization';
import { setup } from '../bin/servicing';
import {
  accrueIncomeTax, accrueLoanInterest, beginLoanMonth, buildIndustryModel, capitalize, cashBalance, checkBank,
  closePeriod, createIndustryMonth, createIndustryState, createPlayerBank, industryCreditParts, ledgerBalance,
  LATE, LATE_SLOTS, loanParams, measureCapital, NO_CYCLE, originateLoans, provideForLoans, type PlayerBank,
} from '../src/index';
import { payPartnerFees } from '../src/bank/loan-book';
import { settlePlayerPurchases } from '../src/bank/matched-book';
import { settlePlayerSales } from '../src/bank/matched-sales';
import { saleMarket } from '../src/bank/sales';
import { assemble } from '../src/businesses/trust-inventory';
import { instId } from '../src/core/ids';
import { cents } from '../src/core/money';
import { cashMovements } from '../src/corporate/history';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { loanClearing, lockLoanOrders } from '../src/game/loan-orders';
import type { LoanListing } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { createIndustryRuns } from '../src/industry/runs';
import { industryFailures } from '../src/industry/state';
import { industryFixture } from './industry-fixture';
import { engine, need, play, sign } from './syndication-fixture';

const c = engine.catalog, face = 10_000_000;
const ci = c.loans.findIndex(p => p.id === 'ci_term'), auto = c.loans.findIndex(p => p.id === 'auto_indirect');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture(), industryCreditParts(q), true);
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const balance = (bank: PlayerBank, code: string) => ledgerBalance(c, bank.ledger, code);
const start = engine.newGame(setup);
play(start, 2);

function close(bank: PlayerBank, month: number) {
  accrueIncomeTax(c, bank, month, { quarterEnd: month % 3 === 2, yearEnd: false });
  closePeriod(c.chart, bank.ledger);
  const capital = measureCapital(c, bank, month, { monthsIntoQuarter: month % 3 + 1, monthsOpen: month + 1 });
  expect(checkBank(c, bank)).toEqual([]);
  return capital.items;
}

function ready(bank: PlayerBank, month: number, p: number, coupon: number) {
  const { loans, ledger } = bank;
  beginLoanMonth(c, loans, ledger, month, month % 3 === 0, loanParams(c, rates));
  if (!month) {
    const volume = new Float64Array(c.loans.length * c.tiers);
    volume[p * c.tiers + 1] = face;
    originateLoans(c, loans, ledger, month, volume, new Float64Array(volume.length).fill(coupon), new Float64Array(volume.length));
    const fees = new Float64Array(c.loans.length);
    fees[p] = 30_000;
    payPartnerFees(c, loans, ledger, month, fees);
  }
  provideForLoans(c, loans, ledger, month);
  accrueLoanInterest(c, loans, ledger, month);
}

type Delivery = IndustrySettlement['deliveries'][number];
interface Case {
  cap: number; outside: boolean; material?: number; reserved?: number; coupon?: number; purchase?: boolean;
}

// No player runoff or grade change between lock and delivery in this
// fixture. Both banks accrue and provision before exchanging ownership.
function batch({ cap, outside, material = 0, reserved = 0, coupon = 0.2, purchase = false }: Case) {
  const s = structuredClone(start);
  if (purchase) play(s, 5);
  const month = s.meta.monthIndex, p = purchase ? auto : ci;
  const bank = createPlayerBank(c, 'Seller'), { loans } = bank;
  s.bank = bank;
  capitalize(c, bank, { commonStock: cents(100_000_000), surplus: cents(0), preOpeningCosts: cents(0) });
  const state = createIndustryState(model, rates), runner = createIndustryMonth(model);
  const env = { rates, daysInMonth: 30, cycle: NO_CYCLE, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * model.books.length) };
  const mandate = need(quarterlyLoanMarket(c, model, state, runs, 0, 'game', 1).find(x => x.bank === 0));
  for (let i = 0; i < month; i++) {
    ready(bank, i, p, coupon);
    close(bank, i);
    runner.resolve(state, env);
  }
  const m = loans.material;
  if (material) m.loans.push({ id: m.nextId++, borrower: 'Willow', industry: 0, county: 0, product: p, tier: 1,
    made: 0, cohort: m.quarter, lent: material, participated: 0, balance: material, stage: -1, health: 0, cover: 1,
    rating: 1, reviewed: 0, watch: false, secured: false, modified: false, exit: false,
    loanToValue: 0, debtService: 0, share: 1, lead: '' });
  const cell = loans.grid.balance.findIndex(n => n > 0), claims = new Map<number, number>([[cell, reserved]]);
  sign(s, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
    loanActions: material ? [{ loan: 1, action: 'sell' }] : [],
    poolSales: [{ product: need(c.loans[p]).id, kind: 'paying', share: 1 }] });
  const d = assembleDecisions(c, s.settings, s.rates, month, null, s.automation);
  s.decisions = d;
  const lock = need(lockLoanOrders(c, s, [], claims));
  settleSettings(s.settings, d);
  const listings = lock.lots.map((lot): LoanListing => ({ month, lot, right: 'whole',
    borrower: lot.material ? 'Willow' : 'Pool', grade: 1, outside, monthlyLoss: 0 }));
  const plans = cap ? [{ ...mandate, principal: cap }] : [];
  const market = { month, rates, market: saleMarket(c, 0, 0), claims: new Map(), room: { plans }, listings };
  const { matches } = loanClearing(c, model, state, runs, market, lock, null)();
  const deliveries: Delivery[] = matches.filter(m => m.fills.length).map(match =>
    ({ match, stock: match.listing.lot.principal, remaining: match.listing.lot.remaining }));
  ready(bank, month, p, coupon);
  runner.runOff(state, env);
  const tick = runner.open(state, env);
  tick.accrue(state);
  if (purchase) {
    // Also bring in another auto right from the real AI book at a premium.
    // These are already funded C3 terms, separate from the player's sale.
    const book = model.books.findIndex(x => x.id === 'auto');
    const from = month - month % 3;
    const plan = { ...mandate, bank: instId(0), from, expires: from + 3, saleRoom: face,
      orders: [{ product: p, book, buy: 0, sell: face, cre: false }] };
    const lot = need(industryLots(c, model, state, plan, book, month, new Map()).find(x => x.principal >= 100_000));
    deliveries.push({ stock: 100_000, remaining: lot.remaining, match: { unfilled: 0,
      listing: { month, lot: { ...lot, principal: 100_000, partial: 0 }, right: 'whole',
        borrower: 'A different pool', monthlyLoss: 0, outside: false },
      fills: [{ buyer: 'player', principal: 100_000, consideration: 105_000, price: 1.05 }] } });
  }
  const opening = tick.balances(0);
  const result = tick.settle(state, { month, catalog: c, deliveries, claims: new Map(), receipts: [] });
  const after = tick.balances(0);
  if (purchase) {
    const id = need(result.issued.find(x => x.loans[0]?.shares[0]?.owner === 'player')?.loans[0]).id;
    settlePlayerPurchases(c, bank, [], result, [{ id, acl: 3141, pastDue: false }]);
  }
  const post = () => settlePlayerSales(c, s, lock, claims, deliveries, result);
  const finish = () => {
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
    return close(bank, month);
  };
  return { bank, loans, month, s, lock, cell, claims, deliveries, matches, result, post, finish, opening, after };
}

describe('11a player delivery of whole paying loans', () => {
  it.each([
    { cap: 4_000_000, outside: false, sold: 4_000_000 },
    { cap: 4_000_000, outside: true, sold: face },
    { cap: face, outside: false, sold: face },
  ])('clears the issued cents at the 105% ceiling, cap $cap, outside $outside', test => {
    const { cap, sold } = test;
    const { bank, loans, matches, result, post, finish, opening, after, cell, month } = batch(test);
    const original = structuredClone(bank);
    const proceeds = sold * 1.05;
    expect(matches[0]?.fills.map(x => x.principal)).toEqual(sold > cap ? [cap, sold - cap] : [sold]);
    expect(result.journal).toMatchObject([{ bank: 0, cash: -cap * 1.05, spent: cap * 1.05, fees: 0 }]);
    expect(result.issued[0]?.loans).toMatchObject([{ balance: cap, shares: [{ owner: 0, basis: cap / 20 }] }]);
    expect(after.cash - opening.cash).toBeCloseTo(-cap * 1.05 / 100, 5);
    post();
    const part = (x: number) => Math.floor((x * sold + face / 2) / face);
    const fees = Number(original.loans.deferredFees[ci]), costs = Number(original.loans.sales.deferredCosts[ci]);
    const acl = Number(original.loans.allowance[ci]);
    expect(Math.min(fees, costs, acl)).toBeGreaterThan(0);
    expect(cashBalance(c, bank) - cashBalance(c, original)).toBe(proceeds);
    expect(balance(bank, '1420')).toBe(face - sold);
    expect(loans.grid.balance[cell]).toBe(face - sold);
    expect(loans.sales.month.poolSold[ci]).toBe(sold);
    expect(loans.sales.month.poolProceeds[ci]).toBe(proceeds);
    expect(balance(bank, c.roles.loanSaleGains)).toBe(-(proceeds - sold + part(fees) - part(costs)));
    expect(balance(bank, c.roles.deferredLoanFees)).toBe(part(fees) - fees);
    expect(balance(bank, c.roles.deferredLoanCosts)).toBe(costs - part(costs));
    expect(loans.allowance[ci]).toBe(acl - part(acl));
    expect(loans.provision[ci]).toBe(Number(original.loans.provision[ci]) - part(acl));
    expect(balance(bank, '4120')).toBe(balance(original, '4120'));
    expect(loans.accrued).toEqual(original.loans.accrued);
    const items = finish();
    expect(cashMovements(c, bank.ledger, month).investing.loans).toBe(proceeds);
    if (sold < face) expect(items).toContainEqual({ id: 'loan:ci_term', weight: 1,
      exposure: face - sold - fees + part(fees) + costs - part(costs) });
    else expect(items.some(x => x.id === 'loan:ci_term' && x.exposure > 0)).toBe(false);
  });

  it('fully releases the outside-only sale at a loss with no surviving AI position', () => {
    const { bank, loans, result, post, finish } = batch({ cap: 0, outside: true, coupon: 0.01 });
    const fees = Number(loans.deferredFees[ci]), costs = Number(loans.sales.deferredCosts[ci]);
    expect(result.journal).toEqual([]);
    expect(result.issued).toMatchObject([{ sold: face, loans: [] }]);
    post();
    const loss = face - Number(loans.sales.month.poolProceeds[ci]) - fees + costs;
    expect(loss).toBeGreaterThan(0);
    expect(balance(bank, c.roles.loanSaleGains)).toBe(loss);
    expect([loans.deferredFees[ci], loans.sales.deferredCosts[ci], loans.allowance[ci], balance(bank, '1420')]).toEqual([0, 0, 0, 0]);
    finish();
  });

  it('leaves the declined pool unchanged and will not split a whole borrower', () => {
    const { bank, matches, post, finish } = batch({ cap: face - 1, outside: false, material: face });
    const before = structuredClone(bank);
    expect(matches).toMatchObject([{ unfilled: face, fills: [] }]);
    post();
    expect(bank).toStrictEqual(before);
    finish();
  });

  it('delivers the whole file and only the unreserved pool from the same cell', () => {
    const { bank, loans, result, post, finish, cell } = batch({ cap: face, outside: false, material: 4_000_000, reserved: 111 });
    expect(result.issued.map(x => x.sold).sort()).toEqual([4_000_000, 5_999_889]);
    post();
    expect(loans.material.loans).toEqual([]);
    expect(loans.grid.balance[cell]).toBe(111);
    expect(balance(bank, '1420')).toBe(111);
    expect(loans.sales.month.poolSold[ci]).toBe(face - 111);
    finish();
  });

  it('keeps an acquired auto right and its reserve out of a trust assignment and a full ordinary sale', () => {
    const { bank, loans, post, finish, s } = batch({ cap: 0, outside: true, purchase: true });
    const assigned = need(assemble(c, s, { product: 'auto_indirect', picks: [{ tier: 1, vintage: 0, amount: face }] }));
    expect(assigned.stock).toBe(face);
    expect(assigned.t.acl).toBe(Number(loans.allowance[auto]) - 3141);
    const prior = structuredClone(loans.matched);
    const before = structuredClone(bank);
    s.entityBooks = { pending: [], children: [], trusts: [{ id: 1, seats: 1, paid: 0, expires: 180,
      deals: [], history: [], policy: { mode: 'manual', review: true, override: false, utilization: 1 },
      pending: { id: 1, month: s.meta.monthIndex, issue: ticket(s, 'auto_indirect') } }] };
    expect(post).toThrow();
    expect(bank).toStrictEqual(before);
    s.entityBooks.trusts = [];
    post();
    expect(loans.matched).toEqual(prior);
    expect(loans.allowance[auto]).toBe(3141);
    expect(balance(bank, '1431')).toBe(100_000);
    expect(balance(bank, c.roles.deferredLoanCosts)).toBe(5000);
    expect(finish()).toContainEqual({ id: 'loan:auto_indirect', exposure: 105_000, weight: 1 });
  });

  it('rejects a missing or duplicate ticket, a corrupt last receipt and a fresh material title before posting', () => {
    const { s, lock, claims, deliveries, result, bank, post, finish } = batch({ cap: face, outside: false, material: 4_000_000 });
    const last = need(result.issued[1]), before = structuredClone(bank);
    expect(() => settlePlayerSales(c, s, lock, claims, deliveries.slice(0, 1), result)).toThrow();
    expect(() => settlePlayerSales(c, s, lock, claims, [...deliveries, need(deliveries[0])], result)).toThrow();
    expect(() => settlePlayerSales(c, s, null, claims, deliveries, result)).toThrow();
    const cut = { ...lock, lots: lock.lots.map(l => ({ ...l, principal: l.principal - 1 })) };
    expect(() => settlePlayerSales(c, s, cut, claims, deliveries, result)).toThrow();
    last.cash++;
    expect(post).toThrow();
    expect(bank).toStrictEqual(before);
    last.cash--;
    const file = need(bank.loans.material.loans[0]);
    bank.loans.material.loans[0] = { ...file, made: s.meta.monthIndex };
    const fresh = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(fresh);
    bank.loans.material.loans[0] = { ...file, lead: 'Another bank' };
    expect(post).toThrow();
    bank.loans.material.loans[0] = file;
    post();
    finish();
  });

  it('rechecks every remaining cent for fresh, modified, late and pledged stock', () => {
    const { bank, cell, loans, post, finish } = batch({ cap: face, outside: false });
    const { grid } = loans;
    for (const [values, index] of [
      [grid.fresh, Math.floor(cell / grid.buckets)],
      [need(grid.modified), cell],
      [need(grid.late), cell * LATE_SLOTS + LATE.missed],
    ] as const) {
      values[index] = 1;
      const snapshot = structuredClone(bank);
      expect(post).toThrow();
      expect(bank).toStrictEqual(snapshot);
      values[index] = 0;
    }
    bank.borrowings.discountWindow = 1;
    const snapshot = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(snapshot);
    bank.borrowings.discountWindow = 0;
    post();
    finish();
  });

  it('rejects even one cent of new reservation, altered terms and replay with ample surviving stock', () => {
    const { bank, cell, loans, claims, post, finish, matches } = batch({ cap: 100_000, outside: false });
    const old = Number(loans.grid.coupon[cell]);
    const match = need(matches[0]), bid = need(match.fills[0]);
    match.fills[0] = { ...bid, consideration: bid.consideration + 1 };
    const initial = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(initial);
    match.fills[0] = bid;
    claims.set(cell, 1);
    const original = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(original);
    claims.clear();
    loans.grid.coupon[cell] = 0.05;
    const changed = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(changed);
    loans.grid.coupon[cell] = old;
    post();
    const once = structuredClone(bank);
    expect(post).toThrow();
    expect(bank).toStrictEqual(once);
    finish();
  });
});
