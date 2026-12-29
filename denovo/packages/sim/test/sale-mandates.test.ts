import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import {
  accrueLoanInterest, beginLoanMonth, buildIndustryModel, capitalize, cashBalance, checkBank, closePeriod,
  createIndustryMonth, createIndustryState, createPlayerBank, industryCreditParts, loanParams, NO_CYCLE,
  originateLoans, provideForLoans, runOffLoans, type GameState, type PlayerBank,
} from '../src/index';
import type { WholeSale } from '../src/bank/sale-delivery';
import { saleMarket } from '../src/bank/sales';
import { cents } from '../src/core/money';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createBookConditions } from '../src/credit/conditions';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lockLoanMandates, type LoanMandates } from '../src/game/loan-mandates';
import { lockLoanOrders } from '../src/game/loan-orders';
import { clearLoanBids, type LoanListing, type LoanReservations } from '../src/industry/loan-bids';
import { quarterlyLoanMarket } from '../src/industry/loan-market';
import { industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE, play, sign } from './syndication-fixture';

const c = engine.catalog, face = 10_000_000;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const banks = ['Maple', 'Elm'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const calendar = createCalendar('2026-07-01');
const ordinary = createTickRunner<GameState, typeof q>({ config: q, calendar, steps: {}, checkInvariants: true });
const september = engine.newGame(setup);
play(september, 2);
const october = structuredClone(september);
play(october);
const november = structuredClone(october);
play(november);
const player = { cash: 1000, principal: 1000, perBorrower: 1000 };
type Bids = ReturnType<LoanAttempt['clear']>;
type Fault = 'early' | 'duplicate' | 'missing' | 'reversed' | 'copy' | 'buyer' | 'stale' |
  'exposure' | 'spent' | 'proceeds' | 'ordinary' | 'journal' | 'receipt' | 'matches';
interface Options {
  month?: 2 | 3 | 4;
  product?: string;
  caps?: { name?: number; cash?: number; buy?: number; principal?: number; cre?: number }[];
  outside?: boolean;
  amount?: number;
  second?: number;
  file?: boolean;
  fresh?: boolean;
  claim?: number;
  refuse?: boolean;
  fault?: Fault;
}

function earn(bank: PlayerBank, month: number) {
  provideForLoans(c, bank.loans, bank.ledger, month);
  accrueLoanInterest(c, bank.loans, bank.ledger, month);
}

function fixture({ month = 4, product = 'ci_term', caps = [{}], outside = false,
  amount = face, second = 0, file = false, fresh = false, claim = 0, refuse = false, fault }: Options = {}) {
  const state = structuredClone(month === 2 ? september : month === 3 ? october : november);
  const p = c.loans.findIndex(x => x.id === product), row = p * c.tiers + 1;
  const bank = createPlayerBank(c, 'Seller'), { ledger, loans } = bank;
  state.bank = bank;
  capitalize(c, bank, { commonStock: cents(100_000_000), surplus: cents(0), preOpeningCosts: cents(0) });
  const opening = createIndustryState(model, rates);
  const panel = createIndustryMonth(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const runs = need(panel.runs);
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: month === 2,
    loanOriginations: new Float64Array(model.count * model.books.length) };
  const plans = quarterlyLoanMarket(c, model, opening, runs, 0, 'game', 1);
  // Start with the same valid two-bank plans, limiting unspent amounts
  // for an intervening month. The October case gets a real new decision.
  const from = month === 2 ? 0 : 3;
  const prior = { month: month - 1, plans: caps.map((cap, i) => {
    const plan = need(plans[i]);
    return { ...plan, from, expires: from + 3, cash: cap.cash ?? plan.cash,
      perBorrower: cap.name ?? plan.perBorrower, principal: cap.principal ?? plan.principal,
      creRoom: cap.cre ?? plan.creRoom, orders: plan.orders.map(o => o.product === p ? { ...o, buy: cap.buy ?? o.buy } : o) };
  }) };
  function lend(b: PlayerBank, when: number, amount: number, other = 0) {
    const volume = new Float64Array(c.loans.length * c.tiers);
    volume[row] = amount;
    volume[row + 1] = other;
    originateLoans(c, b.loans, b.ledger, when, volume, new Float64Array(volume.length).fill(0.2),
      new Float64Array(volume.length));
  }
  for (let i = 0; i < month; i++) {
    beginLoanMonth(c, loans, ledger, i, i % 3 === 0, loanParams(c, rates));
    if (!i) lend(bank, i, amount, second);
    earn(bank, i);
    closePeriod(c.chart, ledger);
    panel.resolve(opening, { ...env, quarterEnd: i === 2 });
  }
  const { grid, material } = loans;
  const cell = row * grid.buckets + Number(month === 4);
  if (file) material.loans.push({ id: material.nextId++, borrower: 'Mill', industry: 0, county: 0, product: p,
    tier: 1, made: 0, cohort: material.quarter - Number(month === 4), lent: 4_000_000, participated: 0,
    balance: 4_000_000, stage: -1, health: 0, cover: 1, rating: 1, reviewed: 0, watch: false,
    secured: false, modified: false, exit: false, loanToValue: 0, debtService: 0, share: 1, lead: '' });
  sign(state, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
    loanActions: file ? [{ loan: 1, action: 'sell' }] : [], poolSales: [{ product, kind: 'paying', share: 1 }] });
  state.industry = opening;

  const attempts: Bids[] = [], deliveries: (readonly WholeSale[])[] = [];
  const receipts: ReturnType<LoanAttempt['fund']>[] = [], proceeds: number[] = [];
  const terms = { mode: 'game' as const, rates, market: saleMarket(c, 0, 0), player, conditions: createBookConditions(c.credit) };
  const run = () => advanceLoanMonth(state, ordinary, { catalog: c, model, runs, build(attempt) {
    let bids: Bids;
    return { calendar, config: q, checkInvariants: true,
      invariants: [{ id: 'books', check: s => [...industryFailures(model, need(s.industry)), ...checkBank(c, s.bank)] }],
      steps: {
        lockDecisions: [(s, ctx) => {
          const decisions = assembleDecisions(c, s.settings, s.rates, month, null, s.automation);
          s.decisions = decisions;
          attempt.lock(ctx, () => {
            const signed = need(lockLoanOrders(c, s, [], new Map()));
            const listings = signed.lots.map((lot): LoanListing => ({ month, lot, grade: 1,
              borrower: 'Mill', outside, monthlyLoss: 0, right: 'whole' }));
            const mandates = need(lockLoanMandates(c, model, opening, runs, { ...terms, month, material, prior }));
            return { signed, listings, mandates, claims: new Map() };
          });
          settleSettings(s.settings, decisions);
          panel.decide(need(s.industry), rates);
        }],
        clearing: [(_s, ctx) => {
          bids = attempt.clear(ctx);
          attempts.push(bids);
          if (fault === 'early') bids.mandates.close(bids.remaining, bids);
        }],
        originations: [(s, ctx) => {
          attempt.open(ctx, panel, env);
          beginLoanMonth(c, s.bank.loans, s.bank.ledger, month, month === 3, loanParams(c, rates));
          attempt.rollSales(ctx);
          if (fresh) lend(s.bank, month, 1000);
        }],
        runoff: [(s, ctx) => {
          runOffLoans(c, s.bank.loans, s.bank.ledger, month, loanParams(c, rates), new Float64Array(grid.cells));
          attempt.runoffSales(ctx);
        }],
        credit: [s => { earn(s.bank, month); }],
        opex: [(s, ctx) => {
          attempt.accrue(ctx);
          if (refuse && attempts.length === 1) need(s.industry).enforcement[0] = 1;
        }],
        corporate: [(s, ctx) => {
          const work = attempt.deliverSales(ctx, new Map([[cell, claim]]));
          const rows = work?.deliveries ?? [];
          deliveries.push(rows);
          const batch = fault === 'missing' ? [] : fault === 'copy' ? structuredClone(rows) :
            fault === 'reversed' ? [...rows].reverse() : fault === 'stale' && deliveries.length > 1 ? need(deliveries[0]) : rows;
          if (fault === 'buyer') need(rows[0]).match.fills.push({ buyer: 'outside', price: 1, consideration: 1, principal: 1 });
          const before = cashBalance(c, s.bank);
          const result = attempt.fund(ctx, { month, catalog: c, deliveries: batch, receipts: [], claims: new Map() });
          const cash = cashBalance(c, s.bank) - before;
          proceeds.push(cash);
          receipts.push(result);
          if (fault === 'journal') Object.assign(need(result.journal[0]), { spent: 0 });
          if (fault === 'receipt') Object.assign(need(result.issued[0]), { cash: 0 });
          const { remaining, matches } = bids;
          const approved = { matches: fault === 'matches' ? structuredClone(matches) : matches,
            ...(fresh && { ordinary: [{ principal: 1000 }], funnel: { capacity: 1000, booked: 1000,
              cash: 1000, principal: 1000, required: 0 } }) };
          const room: LoanReservations = { ...remaining,
            ...(fresh && { player: { ...need(remaining.player), cash: 0, principal: 0 } }),
            ...(fault === 'exposure' && { exposure: [] }),
            ...(fault === 'spent' && { batch: { ...need(remaining.batch), spent: [] } }),
            ...(fault === 'proceeds' && { player: { ...need(remaining.player), cash: 1000 + cash } }) };
          const final = bids.mandates.close(room, fault === 'ordinary' ? { matches } : approved);
          if (fault === 'duplicate') bids.mandates.close(room, approved);
          attempt.close(ctx);
          s.loanMandates = final;
          closePeriod(c.chart, s.bank.ledger);
        }],
      } };
  } });
  function next() {
    const s = need(state.industry);
    return need(lockLoanMandates(c, model, s, runs, { ...terms, month: month + 1,
      material: state.bank.loans.material, prior: need(state.loanMandates) })).attempt();
  }
  return { run, attempts, deliveries, receipts, proceeds, state, prior, next, runs, p, cell };
}

const after = 9_904_264; // 10M less 95,736 scheduled at float32 20% over 61 periods.
const plan = (x: Pick<LoanMandates, 'plans'>, bank: number) => need(x.plans.find(p => p.bank === bank));
function checkSpent(t: ReturnType<typeof fixture>, bank: number, bought: number, cash: number) {
  const prior = plan(need(t.attempts.at(-1)).mandates.attempt().room, bank);
  const line = need(prior.orders.find(o => o.product === t.p));
  const expected = { ...prior, cash: prior.cash - cash, principal: prior.principal - bought,
    creRoom: prior.creRoom - (line.cre ? bought : 0),
    orders: prior.orders.map(o => o === line ? { ...o, buy: o.buy - bought } : o) };
  expect(plan(need(t.state.loanMandates), bank)).toEqual(expected);
  const journal = need(t.receipts[0]).journal.filter(r => r.bank === bank);
  if (bought) expect(journal).toMatchObject([{ cash: -cash, spent: cash, book: line.book }]);
  else expect(journal).toEqual([]);
}

describe('quarterly buying room after signed whole sales', () => {
  it('releases only rounded cash and actual face after priority fills, preserving ordinary reservations', () => {
    const t = fixture({ caps: [{ name: 4_000_011 }, { cash: 6_299_988 }], fresh: true });
    t.run();
    const bids = need(t.attempts[0]), d = need(t.deliveries[0]?.[0]);
    expect(d.original).toBe(bids.matches[0]);
    expect(d.original.fills.map(f => [f.buyer, f.principal])).toEqual([[0, 4_000_011], [1, 5_999_989]]);
    expect(d.match.fills.map(f => [f.buyer, f.principal])).toEqual([[0, 4_000_011], [1, 5_904_253]]);
    checkSpent(t, 0, 4_000_011, 4_200_012);
    checkSpent(t, 1, 5_904_253, 6_199_466);
    expect(t.proceeds).toEqual([10_399_478]);
    expect(plan(bids.remaining, 1).cash).toBe(0);
    expect(bids.remaining.player?.cash).toBe(1000);
    expect(plan(t.next().room, 1).cash).toBe(100_522);
    expect(Math.round((face - after) * 1.05)).toBe(100_523);
    expect(t.next().room.exposure).toEqual([{ buyer: 0, borrower: 'Mill', principal: 4_000_011 },
      { buyer: 1, borrower: 'Mill', principal: 5_904_253 }]);
    expect(() => bids.mandates.close(bids.remaining, bids)).toThrow();
  });

  it('holds an exhausted name through a second auction lot, then admits the exact released amount next month', () => {
    const t = fixture({ second: 1_000_000, caps: [{ name: face }] });
    t.run();
    expect(t.attempts[0]?.matches.map(m => m.fills.length)).toEqual([1, 0]);
    checkSpent(t, 0, after, 10_399_477);
    const lock = t.next(), state = t.state;
    expect(lock.room.plans).toEqual(state.loanMandates?.plans);
    sign(state, { poolSales: [{ product: 'ci_term', kind: 'paying', share: 1 }] });
    state.decisions = assembleDecisions(c, state.settings, state.rates, lock.month, null, state.automation);
    const signed = need(lockLoanOrders(c, state, [], new Map()));
    const listings = signed.lots.map((lot): LoanListing => ({ month: lock.month, lot, right: 'whole',
      borrower: 'Mill', monthlyLoss: 0, outside: false }));
    const next = clearLoanBids(c, model, need(state.industry), t.runs, { ...lock, listings, claims: new Map(),
      signed: { ...signed, review: () => 'accept' } });
    expect(next.matches.flatMap(m => m.fills).map(f => f.principal)).toEqual([95_736]);
  });

  // The opening months skip runoff, so the 300-month office loan still
  // has 301 periods. Discount unit payments to find the level payment.
  const monthly = Math.fround(0.2) / 12;
  let annuity = 0;
  for (let i = 0; i < 301; i++) annuity = (1 + annuity) / (1 + monthly);
  const scheduled = Math.round(face / annuity - face * monthly);

  it('drops a displaced buyer completely and debits CRE at the actual held face', () => {
    expect(scheduled).toBe(1_159);
    const t = fixture({ product: OFFICE, caps: [{ cre: 8_000_000 }, { buy: 2_000_000 }], claim: 2_500_000 - scheduled });
    t.run();
    expect(t.state.bank.loans.flows.scheduled[t.p]).toBe(scheduled);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(2_500_000 - scheduled);
    expect(t.proceeds).toEqual([7_875_000]);
    const sale = need(t.deliveries[0]?.[0]);
    expect(sale.original.fills.map(f => f.principal)).toEqual([8_000_000, 2_000_000]);
    expect(sale.match.fills.map(f => f.principal)).toEqual([7_500_000]);
    checkSpent(t, 0, 7_500_000, 7_875_000);
    checkSpent(t, 1, 0, 0);
    expect(plan(t.next().room, 0).creRoom).toBe(500_000);
    expect(t.next().room.exposure).toEqual([{ buyer: 0, borrower: 'Mill', principal: 7_500_000 }]);
  });

  it('reserves the full office claim from principal left after the scheduled payment', () => {
    const t = fixture({ product: OFFICE, caps: [{ cre: 8_000_000 }, { buy: 2_000_000 }], claim: 2_500_000 });
    t.run();
    const sale = need(t.deliveries[0]?.[0]), { flows, grid, sales } = t.state.bank.loans;
    expect(sale.original.listing.lot.remaining).toBe(301);
    expect(flows.scheduled[t.p]).toBe(scheduled);
    expect(flows.prepaid[t.p]).toBe(0);
    expect(sale.original.fills.map(f => [f.buyer, f.principal])).toEqual([[0, 8_000_000], [1, 2_000_000]]);
    expect(sale.match.fills.map(f => [f.buyer, f.principal])).toEqual([[0, 7_498_841]]);
    checkSpent(t, 0, 7_498_841, 7_873_783);
    checkSpent(t, 1, 0, 0);
    expect(plan(t.next().room, 0).creRoom).toBe(501_159);
    expect(t.next().room.exposure).toEqual([{ buyer: 0, borrower: 'Mill', principal: 7_498_841 }]);
    expect(grid.balance[t.cell]).toBe(2_500_000);
    expect(sales.month.poolSold[t.p]).toBe(7_498_841);
    expect(sales.month.poolProceeds[t.p]).toBe(7_873_783);
    expect(t.proceeds).toEqual([7_873_783]);
  });

  it.each([true, false])('retains the unsold balance or sends only the residual outside, outside %s', outside => {
    const t = fixture({ caps: [{ buy: 2_000_000 }], outside });
    t.run();
    checkSpent(t, 0, 2_000_000, 2_100_000);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(outside ? 0 : after - 2_000_000);
    expect(t.proceeds).toEqual([outside ? 10_399_477 : 2_100_000]);
    expect(t.next().room.exposure).toEqual([{ buyer: 0, borrower: 'Mill', principal: 2_000_000 }]);
  });

  it('ties a material and a pooled claim to one holder and refreshes at the quarter boundary', () => {
    const t = fixture({ month: 2, file: true, caps: [{ principal: face }] });
    t.run();
    expect(t.deliveries[0]).toHaveLength(2);
    expect(t.state.bank.loans.material.loans).toEqual([]);
    const sales = need(t.receipts[0]).issued;
    const held = sales.reduce((n, x) => n + x.sold, 0);
    expect(held).toBe(after - 1);
    checkSpent(t, 0, held, sales.reduce((n, x) => n + x.cash, 0));
    const lock = t.next();
    expect(lock.room.exposure).toEqual([{ buyer: 0, borrower: 'Mill', principal: held }]);
    expect(plan(lock.room, 0).from).toBe(3);
    expect(plan(lock.room, 0).principal).toBeGreaterThan(face);
  });

  it('preserves the sealed ticket across a quarter roll', () => {
    const t = fixture({ month: 3 });
    t.run();
    const d = need(t.deliveries[0]?.[0]);
    expect(d.current.cell).toBe(t.cell + 1);
    expect(d.match.listing.lot.cell).toBe(t.cell);
    checkSpent(t, 0, after, 10_399_477);
  });

  it('matches unchanged face when the first scheduled payment rounds to zero', () => {
    const t = fixture({ month: 2, amount: 25 });
    t.run();
    expect(t.deliveries[0]?.[0]).toMatchObject({ provisional: 25, delivered: 25, ineligible: 0 });
    checkSpent(t, 0, 25, 26);
    expect(Object.isFrozen(need(t.state.loanMandates).plans)).toBe(true);
  });

  it('withdraws exhausted stock without spending the mandate', () => {
    const t = fixture({ claim: face });
    t.run();
    expect(t.attempts).toHaveLength(2);
    expect(t.receipts[0]?.issued).toEqual([]);
    expect(t.state.loanMandates?.plans).toEqual(t.prior.plans);
  });

  it('charges only the eligible replacement and invalidates the failed attempt', () => {
    const t = fixture({ refuse: true, caps: [{}, {}] });
    t.run();
    const initial = need(t.attempts[0]);
    expect(t.attempts).toHaveLength(2);
    expect(() => initial.mandates.close(initial.remaining, initial)).toThrow();
    checkSpent(t, 0, 0, 0);
    checkSpent(t, 1, after, 10_399_477);
    expect(t.next().room.exposure).toEqual([{ buyer: 1, borrower: 'Mill', principal: after }]);
  });

  const faults: Fault[] = ['early', 'duplicate', 'missing', 'reversed', 'copy', 'buyer', 'stale',
    'exposure', 'spent', 'proceeds', 'ordinary', 'journal', 'receipt', 'matches'];
  it.each(faults)('rejects %s without publishing the tentative books', fault => {
    const t = fixture({ fault, second: 1_000_000, caps: [{}, {}], refuse: fault === 'stale', fresh: fault === 'ordinary' });
    expect(t.run).toThrow();
    expect(t.attempts).toHaveLength(fault === 'stale' ? 2 : 1);
    expect(t.state.loanMandates).toBeUndefined();
    expect(t.state.industry?.matched).toBeUndefined();
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(face);
  });
});
