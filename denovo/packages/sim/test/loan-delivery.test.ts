import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { NO_CYCLE } from '../src/bank/cycle';
import { saleMarket } from '../src/bank/sales';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createBookConditions } from '../src/credit/conditions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lockLoanMandates } from '../src/game/loan-mandates';
import type { GameState } from '../src/game/state';
import { clearLoanBids, type LoanListing } from '../src/industry/loan-bids';
import { deliverableLots, industryLots, type Claims } from '../src/industry/loan-market';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const catalog = engine.catalog, month = 0;
const calendar = createCalendar('2026-07-01');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const market = saleMarket(catalog, 0, 0);
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };
const noClaims: Claims = new Map();

// Shift mortgages into C&I. Isolate one tier so the dollar movements
// can also be read independently on a pooled grid.
function fixture(pooled: boolean, shift = 20e6, young = 30e6) {
  const banks = ['Maple', 'Ash'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks }), industryCreditParts(q), pooled);
  const opening = createIndustryState(model, rates);
  const panel = createIndustryMonth(model, parts), runs = need(panel.runs);
  const book = model.books.findIndex(b => b.id === 'ci');
  const mortgage = model.books.findIndex(b => b.id === 'mortgage');
  const width = model.buckets * model.cohortTiers, cell = width * book;
  const { balance } = opening.loans;
  opening.sheet[need(model.books[book]).line] = 200e6 + shift;
  opening.sheet[need(model.books[mortgage]).line] = 300e6 - shift;
  for (let i = mortgage * width; i < (mortgage + 1) * width; i++)
    balance[i] = Number(balance[i]) * ((300e6 - shift) / 300e6);
  balance.fill(0, cell, cell + width);
  balance[cell] = young;
  balance[cell + 1] = 200e6 + shift - young;
  opening.tierMix.fill(0, book * model.tiers, (book + 1) * model.tiers);
  opening.tierMix[book * model.tiers] = 1;
  expect(industryFailures(model, opening)).toEqual([]);
  const mandates = need(lockLoanMandates(catalog, model, opening, runs, { mode: 'game', rates, market, month,
    conditions: createBookConditions(catalog.credit), material: { loans: [] },
    player: { cash: 0, principal: 0, perBorrower: 0 } }));
  const { room } = mandates.attempt();
  const seller = need(room.plans.find(x => x.bank === 0));
  const lots = () => industryLots(catalog, model, opening, seller, book, month, noClaims);
  const listing = (i: number, right: LoanListing['right']): LoanListing =>
    ({ month, lot: need(lots()[i]), borrower: 'Mill ' + i, right, monthlyLoss: 0, outside: false });
  const env = { rates: { ...rates, prime: 0.08 }, cycle: NO_CYCLE, quarterEnd: false, daysInMonth: 31,
    loanOriginations: new Float64Array(model.count * model.books.length) };

  function open(right: LoanListing['right'], siblings = false) {
    const listings = [listing(0, right)];
    if (siblings) listings.push(listing(1, right));
    const plans = room.plans.map(p => siblings ? { ...p, perBorrower: 1000 } : p);
    const bids = clearLoanBids(catalog, model, opening, runs, { rates, market, month, claims: noClaims,
      room: { ...room, plans }, listings });
    const { matches } = bids;
    expect(matches.map(m => m.fills.length)).toEqual(listings.map(() => 1));
    const state = structuredClone(opening);
    panel.decide(state, rates);
    const runoff = panel.runOff(state, env);
    const old = Number(state.loans.balance[cell]);
    const tick = panel.open(state, env, { catalog, opening, month, matches, claims: noClaims });
    tick.accrue(state);
    return { tick, state, old, runoff, bids, first: need(matches[0]) };
  }
  return { catalog, model, opening, panel, runs, cell, book, listing, mandates, seller, env, open };
}

describe('title from clearing through runoff and seasoning', () => {
  it.each([true, false])('delivers both descendants, retaining actual stock behind a fully sold cap, pooled=%s', pooled => {
    const { open, model, cell, book, mandates, seller, env } = fixture(pooled);
    env.loanOriginations[book] = 1e6;
    const { tick, state, old, runoff, bids, first } = open('part');
    const fill = need(first.fills[0]), lot = first.listing.lot;
    expect(Number(runoff.repaid[book])).toBeGreaterThan(0);
    expect(Number(runoff.chargedOff[book])).toBeGreaterThan(0);
    expect(old).toBeLessThan(30e6);
    expect(first.unfilled).toBe(0);
    // ($220M - 105% of $200M) / 4. The buyer has the same $2.5M cap.
    expect(fill.principal).toBe(250e6);
    const plans = mandates.close(bids.remaining, bids);
    expect(plans.plans.find(p => p.bank === 0)?.saleRoom).toBe(seller.saleRoom - 250e6);
    const before = state.loans.balance.slice();
    const result = tick.deliver(state, noClaims);
    const deliveries = need(result.deliveries), delivery = need(deliveries[0]);
    expect(delivery.match).toBe(first);
    expect(delivery.remaining).toBe(lot.remaining - 1);
    expect(delivery.remaining).not.toBe(state.loans.remTerm[cell]);
    expect(delivery.stock).toBeLessThanOrEqual(Math.floor(old * 100));
    expect(delivery.stock).toBeGreaterThan(fill.principal);
    const batch = tick.settle(state, { catalog, month, deliveries, receipts: [], claims: noClaims });
    const moved = Math.round((Number(before[cell + 1]) - Number(state.loans.balance[cell + 1])) * 100);
    const stayed = Math.round((Number(before[cell]) - Number(state.loans.balance[cell])) * 100);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(Math.floor(old / 6 * 100));
    expect(stayed).toBeLessThanOrEqual(Math.floor(old * 5 / 6 * 100));
    expect(moved + stayed).toBe(delivery.stock);
    const retained = delivery.stock - 250e6;
    expect(batch.issued[0]).toMatchObject({ ticket: '0:lot:0:' + cell + ':0', sold: 250e6, retained });
    const cost = Math.round(fill.price * 250e6);
    expect(batch.journal).toMatchObject([{ bank: 0, removed: delivery.stock, cash: cost, fees: cost - 250e6 },
      { bank: 1, spent: cost, cash: -cost }]);
    expect(state.matched?.rights).toMatchObject([{ book, loan: { listing: first.listing, balance: delivery.stock,
      remaining: lot.remaining - 1, shares: [{ owner: 0, face: retained, basis: 0 },
        { owner: 1, face: 250e6, cost, price: fill.price, basis: cost - 250e6 }] } }]);
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it.each([true, false])('removes only the filled whole face and rejects stale or forged evidence, pooled=%s', pooled => {
    const { open, model, cell } = fixture(pooled, 30e6);
    const { tick, state, first } = open('whole');
    expect(first.unfilled).toBe(250e6);
    const before = state.loans.balance.slice();
    const deliveries = need(tick.deliver(state, noClaims).deliveries);
    const order = { catalog, month, deliveries, receipts: [], claims: noClaims };
    const d = need(deliveries[0]);
    for (const bad of [[], [d, d], [{ ...d, stock: d.stock + 1 }], [structuredClone(d)]])
      expect(() => tick.settle(state, { ...order, deliveries: bad })).toThrow(/evidence/);
    expect(() => tick.settle(state, { ...order, claims: new Map([[cell, new Map([[0, 1e12]])]]) })).toThrow(/evidence/);
    expect(state.loans.balance).toEqual(before);
    const batch = tick.settle(state, order);
    expect(batch.issued[0]?.retained).toBe(d.stock - 250e6);
    expect(batch.issued[0]?.loans[0]?.shares).toMatchObject([{ owner: 1, face: 250e6 }]);
    expect(state.loans.balance[cell]).toBe(Number(before[cell]) - 2.5e6);
    expect(state.loans.balance[cell + 1]).toBe(before[cell + 1]);
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it('keeps the player’s signed price and the original ticket despite a reset and a blend', () => {
    const { opening, panel, runs, model, cell, listing, seller, env, book } = fixture(true);
    const x = listing(0, 'part');
    const room = { plans: [seller], player: { cash: 601050, principal: 5000, perBorrower: 5000 } };
    const signed = { month, purchases: [{ offer: 1, amount: 5000, diligence: 1 }], review: () => 'accept' as const,
      offers: [{ id: 1, listing: x, amount: 5000, price: 1.05, expires: month }] };
    const { matches } = clearLoanBids(catalog, model, opening, runs, { rates, market, month, claims: noClaims,
      room, signed, listings: [x] });
    const before = structuredClone(matches);
    env.loanOriginations[book] = 1e6;
    const state = structuredClone(opening);
    panel.decide(state, rates);
    const tick = panel.open(state, env, { catalog, opening, month, matches, claims: noClaims });
    tick.accrue(state);
    expect(state.loans.coupon[cell]).not.toBe(x.lot.coupon);
    const deliveries = need(tick.deliver(state, noClaims).deliveries);
    const batch = tick.settle(state, { catalog, month, deliveries, claims: noClaims, receipts: [] });
    expect(matches).toStrictEqual(before);
    expect(batch.journal).toMatchObject([{ bank: 0, cash: 1050, fees: 50 }]);
    expect(batch.issued[0]?.loans[0]).toMatchObject({ id: '0:lot:0:' + cell + ':0:part', listing: x,
      shares: [{ owner: 0 }, { owner: 'player', face: 1000, cost: 1050, price: 1.05, basis: 50 }] });
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it.each([0, 1])('requires at least one actual retained cent after claims, left=%i', left => {
    const { open, model, cell, book, seller, env } = fixture(true);
    const { tick, state, first } = open('part');
    const order = need(seller.orders.find(o => o.book === book));
    const free = deliverableLots(catalog, model, state, seller.bank, { ...order, sell: Number.MAX_SAFE_INTEGER },
      Number.MAX_SAFE_INTEGER, month, noClaims, env.loanOriginations);
    const available = need(free.find(x => x.cell === cell && !x.tier)).principal;
    const claims = new Map([[cell, new Map([[0, available - 250e6 - left]])], [cell + 1, new Map([[0, 1e12]])]]);
    const result = tick.deliver(state, claims);
    if (!left) {
      expect(result.refused).toBe(first);
      expect(result.reason).toBe('stock');
      tick.discard();
      return;
    }
    const deliveries = need(result.deliveries);
    expect(deliveries[0]?.stock).toBe(250e6 + 1);
    const batch = tick.settle(state, { catalog, month, deliveries, claims, receipts: [] });
    expect(batch.issued[0]?.retained).toBe(1);
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it('refuses a new pledge conflict on the seller after lock', () => {
    const { open, model } = fixture(true);
    const { state, tick, first } = open('whole');
    const owed = need(model.sheet.borrowings.find(x => x !== model.sheet.plugBorrowing));
    state.sheet[owed] = Number(state.sheet[owed]) + 1e9;
    // Tie up the proceeds in an ineligible asset. Surplus cash would buy pledgeable securities at close.
    const other = model.sheet.columns.indexOf('otherAssets');
    state.sheet[other] = need(state.sheet[other]) + 1e9;
    const view = tick.funding(state, 0);
    expect(view.owed).toBeGreaterThan(view.capacity);
    const result = tick.deliver(state, noClaims);
    expect(result.refused).toBe(first);
    expect(result.reason).toBe('pledge');
    tick.discard();
  });

  it('cannot substitute incoming stock when the original cell pays off', () => {
    const { open, cell, opening } = fixture(true, 20e6, 1e6);
    opening.loans.remTerm[cell + 1] = 1;
    const { state, tick, bids } = open('part', true);
    expect(Number(state.loans.balance[cell + 1])).toBeGreaterThan(10);
    const result = tick.deliver(state, noClaims);
    expect(result.refused).toBe(bids.matches[1]);
    expect(result.reason).toBe('stock');
    tick.discard();
  });

  it('keeps two sources distinct when both contribute to the same destination', () => {
    const { open, cell, model } = fixture(true, 20e6, 1e6);
    const { tick, state } = open('part', true);
    const before = state.loans.balance.slice();
    const deliveries = need(tick.deliver(state, noClaims).deliveries);
    expect(deliveries).toHaveLength(2);
    expect(need(deliveries[0]).stock).toBeLessThan(100e6);
    const batch = tick.settle(state, { catalog, month, deliveries, claims: noClaims, receipts: [] });
    const removed = [0, 1, 2].reduce((n, i) => n + Math.round((Number(before[cell + i]) -
      Number(state.loans.balance[cell + i])) * 100), 0);
    expect(removed).toBe(deliveries.reduce((n, d) => n + d.stock, 0));
    expect(batch.issued.map(x => x.sold)).toEqual([1000, 1000]);
    expect(batch.issued.map(x => x.loans[0]?.shares.map(y => y.owner))).toEqual([[0, 1], [0, 1]]);
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });
});

// A paid-off first listing cannot use fresh production. The sibling
// survives the retry, preserving its identity even with a changed fill.
function advance(scenario: 'paid' | 'fund' | 'forged' | 'corrupt' | 'idle', skipFirst = false) {
  const paid = scenario === 'paid';
  const { model, opening, panel, runs, cell, book, listing, mandates, env } = fixture(true, 20e6, paid ? 1e6 : 30e6);
  if (paid) opening.loans.remTerm[cell] = 1;
  env.loanOriginations[book] = 2e6;
  const state = engine.newGame({ ...setup, rates });
  state.industry = opening;
  const prior = structuredClone(opening);
  const runner = createTickRunner<GameState, typeof q>({ config: q, calendar, steps: {}, checkInvariants: true });
  const attempts: LoanAttempt[] = [], seen: string[][] = [];
  const listings = scenario === 'idle' ? [] : paid
    ? [listing(0, 'whole'), listing(1, 'part')].slice(Number(skipFirst))
    : [listing(0, 'part')];
  const run = () => advanceLoanMonth(state, runner, { catalog, model, runs, build(attempt) {
    attempts.push(attempt);
    let bids: ReturnType<LoanAttempt['clear']>;
    return { config: q, calendar, checkInvariants: true,
      invariants: [{ id: 'inventory', check: s => industryFailures(model, need(s.industry)) }],
      steps: {
        lockDecisions: [(s, ctx) => {
          attempt.lock(ctx, () => ({ mandates, listings, signed: null, claims: noClaims }));
          panel.decide(need(s.industry), rates);
        }],
        clearing: [(_s, ctx) => {
          bids = attempt.clear(ctx);
          seen.push(bids.matches.filter(m => m.fills.length).map(m => m.listing.borrower));
          bids.mandates.close(bids.remaining, bids);
        }],
        originations: [(_s, ctx) => attempt.open(ctx, panel, env)],
        opex: [(s, ctx) => {
          const tick = attempt.accrue(ctx);
          if (scenario === 'fund') {
            const bank = need(s.industry), at = model.sheet.count;
            const other = at + model.sheet.columns.indexOf('otherAssets');
            const shift = tick.balances(1).cash - 1;
            bank.sheet[at + model.sheet.cash] = Number(bank.sheet[at + model.sheet.cash]) - shift;
            bank.sheet[other] = Number(bank.sheet[other]) + shift;
          }
        }],
        corporate: [(_s, ctx) => {
          const claims = scenario === 'corrupt' ? new Map([[cell, new Map([[0, 0.5]])]]) : noClaims;
          const rows = attempt.deliver(ctx, claims);
          const deliveries = scenario === 'forged' ? structuredClone(rows) : rows;
          attempt.fund(ctx, { catalog, month, deliveries, claims, receipts: [] });
          attempt.close(ctx);
        }],
      } };
  } });
  return { run, state, attempts, seen, opening, prior, model, panel, env, cell };
}

describe('cleared AI sales at 11a', () => {
  it('withdraws only the paid-off listing and reproduces the surviving auction', () => {
    const a = advance('paid'), b = advance('paid', true);
    a.run();
    b.run();
    expect(a.seen).toEqual([['Mill 0', 'Mill 1'], ['Mill 1']]);
    expect(a.opening).toStrictEqual(a.prior);
    expect(a.state.industry).toStrictEqual(b.state.industry);
    expect(a.state.industry?.loans.balance[a.cell]).toBe(2e6);
    expect(a.state.industry?.matched?.rights).toMatchObject([{ loan: {
      listing: { borrower: 'Mill 1', lot: { cell: a.cell + 1 } }, shares: [{ owner: 0 }, { owner: 1, face: 150e6 }],
    } }]);
  });

  it('retains the C14 cash check before moving principal', () => {
    const a = advance('fund');
    a.run();
    expect(a.seen).toEqual([['Mill 0'], []]);
    expect(a.attempts[1]?.refusals).toEqual([{ bank: 1, side: 'buy', reason: 'cash', stage: 'before' }]);
    expect(a.state.industry?.matched).toBeUndefined();
  });

  it.each(['forged', 'corrupt'] as const)('propagates %s evidence without retry or publication', scenario => {
    const a = advance(scenario);
    expect(a.run).toThrow(scenario === 'forged' ? /continuation/ : /claim/);
    expect(a.attempts).toHaveLength(1);
    expect(a.state.industry).toStrictEqual(a.prior);
  });

  it('preserves every ordinary balance on an idle auction', () => {
    const a = advance('idle');
    a.run();
    const replay = createIndustryMonth(a.model, parts);
    replay.decide(a.prior, rates);
    replay.resolve(a.prior, a.env);
    expect(a.state.industry).toStrictEqual(a.prior);
  });
});
