import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod, OPENING_PERIOD } from '../src/accounting/ledger';
import { beginBankMonth, cashBalance } from '../src/bank/bank';
import { measureCapital } from '../src/bank/capital';
import { NO_CYCLE } from '../src/bank/cycle';
import { payDiligence } from '../src/bank/loan-book';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { InvariantError } from '../src/core/invariants';
import { Rng } from '../src/core/rng';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createBookConditions } from '../src/credit/conditions';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lockLoanMandates } from '../src/game/loan-mandates';
import { lockLoanOrders, postLoanOffer } from '../src/game/loan-orders';
import type { GameState } from '../src/game/state';
import type { LoanListing } from '../src/industry/loan-bids';
import { industryLots } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { stateHash } from '../src/save/save';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, sign } from './syndication-fixture';

const calendar = createCalendar('2026-07-01');
const catalog = engine.catalog;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const banks = ['Alder', 'Willow', 'Elm', 'Oak'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };
const ci = model.books.findIndex(b => b.id === 'ci');
const product = catalog.loans.findIndex(p => p.id === 'ci_term');
const ordinary = createTickRunner<GameState, typeof q>({ calendar, config: q, steps: {}, checkInvariants: true });
type Bids = ReturnType<LoanAttempt['clear']>;
type Delivery = IndustrySettlement['deliveries'][number];
type Fault = 'stale' | 'corrupt' | 'interruption' | 'invariant' | 'observer' | 'duplicate' | 'early';
type Scenario = 'replace' | 'none' | 'suspended' | 'pledged' | 'idle';

// One seller at $220M, three buyers at $200M. Each may buy $2.5M.
// The same industry scratch is used after discards and next month.
function fixture(scenario: Scenario) {
  const state = engine.newGame({ ...setup, rates });
  state.mortgages = [];
  measureCapital(catalog, state.bank, OPENING_PERIOD, { monthsIntoQuarter: 1, monthsOpen: 0 });
  const original = createIndustryState(model, rates);
  state.industry = original;
  for (const k of [ci, model.books.findIndex(b => b.id === 'mortgage')]) {
    const line = need(model.books[k]).line, prior = Number(original.sheet[line]);
    const next = prior + (k === ci ? 20e6 : -20e6);
    original.sheet[line] = next;
    const width = model.buckets * original.loans.tiers;
    for (let i = k * width; i < (k + 1) * width; i++)
      original.loans.balance[i] = Number(original.loans.balance[i]) * (next / prior);
  }
  const trace: IndustryAccrual[] = [], reports: number[] = [];
  const attempts: LoanAttempt[] = [], clears: Bids[] = [];
  const draws: number[] = [], locks: number[] = [], commitments: number[][] = [];
  const panel = createIndustryMonth(model, parts, row => need(attempts.at(-1)).defer(() => trace.push(row)));
  const runs = need(panel.runs);
  const secondary = scenario === 'suspended' || scenario === 'pledged';
  const player = { cash: secondary ? 601000 : 1e9, principal: 1e9, perBorrower: 1e9 };
  const claims = new Map<number, Map<number, number>>();
  const market = saleMarket(catalog, 0, 0);
  const mandates = () => need(lockLoanMandates(catalog, model, need(state.industry), runs, {
    month: state.meta.monthIndex, mode: 'game', rates, market, conditions: createBookConditions(catalog.credit),
    material: state.bank.loans.material, player,
  }));
  function offer() {
    const room = mandates().attempt().room;
    const plan = need(room.plans.find(x => x.bank === 0));
    const lot = need(industryLots(catalog, model, original, plan, ci, 0, claims)[0]);
    const listing: LoanListing = { lot, month: 0, right: 'part', borrower: 'Mill', outside: false, monthlyLoss: 0 };
    const ticket = need(postLoanOffer(catalog, model, original, runs, state.programs,
      { rates, market, month: 0, room, claims, listings: [listing] }, listing,
      { kind: 1, industry: 0, amount: 5000 }, new Rng([1, 500000, 2, 3])));
    expect(ticket.file.lemon).toBe(false);
    sign(state, { participationOrders: [{ offer: ticket.id, amount: 5000, diligence: 'standard' }] });
    return ticket;
  }
  const posted = secondary ? [offer()] : [];
  const interruption = new RangeError('Replace provisional loan trades');
  function advance(fault?: Fault, fresh = false) {
    const before = stateHash(state);
    return advanceLoanMonth(state, ordinary, { catalog, model, runs, build(attempt) {
      attempts.push(attempt);
      let bids: Bids;
      let deliveries: Delivery[] = [];
      return { calendar, config: q, checkInvariants: true,
        invariants: [{ id: 'fixture', check: s => fault === 'invariant' ? ['bad close'] : industryFailures(model, need(s.industry)) }],
        steps: {
          lockDecisions: [(s, ctx) => {
            expect(stateHash(state)).toBe(before);
            expect(s).not.toBe(state);
            expect(s.meta.rng).toEqual(state.meta.rng);
            expect(s.industry).not.toBe(state.industry);
            beginBankMonth(catalog, s.bank);
            panel.decide(need(s.industry), rates);
            s.decisions = assembleDecisions(catalog, s.settings, s.rates, ctx.month, null, s.automation);
            attempt.lock(ctx, () => {
              locks.push(ctx.month);
              return { mandates: mandates(), signed: secondary ? need(lockLoanOrders(catalog, s, posted, new Map())) : null,
                listings: posted.map(x => x.listing), claims };
            });
            settleSettings(s.settings, s.decisions);
            delete s.mortgages;
          }],
          macro: [(s, ctx) => {
            const value = ctx.rng('macro').uniform();
            draws.push(value);
            s.rates = { ...s.rates, prime: s.rates.prime + value / 1000 };
            const temp = ctx.scratch.f64(1);
            expect(temp[0]).toBe(0);
            temp[0] = 42;
            attempt.defer(() => {
              if (fault === 'observer') throw interruption;
              reports.push(value);
            });
          }],
          clearing: [(_s, ctx) => {
            bids = attempt.clear(ctx);
            clears.push(bids);
          }],
          originations: [(s, ctx) => {
            attempt.open(ctx, panel, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
              loanOriginations: new Float64Array(model.count * model.books.length) });
            payDiligence(catalog, s.bank.ledger, ctx.month, bids.purchases.diligence);
            s.changes.push(...bids.changes);
            if (secondary || scenario === 'idle' || ctx.month || (fresh && scenario === 'none')) {
              const looks = bids.orders.flatMap(o => o.look ? [o.look] : []);
              bids.mandates.close(bids.remaining, { matches: bids.matches, looks });
              deliveries = bids.matches.filter(m => m.fills.length).map(match => ({
                match, remaining: match.listing.lot.remaining, stock: match.listing.lot.principal + 1,
              }));
              return;
            }
            // A fresh winning twin starts with the unavailable buyers
            // excluded. The duplicate fixture deliberately ignores them.
            const failed = fresh ? new Set([instId(1), instId(2)]) :
              fault === 'duplicate' ? new Set<LoanListing['lot']['owner']>() : attempt.failed;
            const result = subscribeLoan(catalog, model, attempt.opening, runs, {
              ...bids.mandates.attempt(), room: bids.remaining, failed, fee: 0.005,
              desk: { id: 1, month: 0, slots: 4, room: 6e9, legal: 5e8, house: 5e8, hold: 0.5, expires: 12, reason: '' },
              book: { nextId: 7 }, loan: { id: 7, borrower: 'Ash', asked: 5e8, made: 0, product, tier: 2, health: 0,
                coupon: 0.12, remaining: 60, monthlyLoss: 0 },
            });
            if (!result.funded) {
              expect(result.reason).toBe('Funding');
              commitments.push([]);
              bids.mandates.close(result.remaining, bids);
              return;
            }
            commitments.push(result.delivery.match.fills.map(x => Number(x.buyer)));
            bids.mandates.close(result.remaining, { matches: bids.matches, funded: [result] });
            deliveries = [{ ...result.delivery, primary: { close: { loan: 7, balance: 250e6, paying: true, rate: 0.12 },
              agentFee: 0.005, servicingFee: 0.0025 } }];
          }],
          opex: [(s, ctx) => {
            const tick = attempt.accrue(ctx);
            const banks = need(s.industry);
            if (scenario === 'suspended') banks.enforcement[0] = 1;
            if (scenario === 'none') banks.enforcement[3] = 1;
            if ((scenario === 'replace' || scenario === 'none') && !ctx.month) {
              // Move cash into other assets without changing gross assets.
              // Bank 1 is one cent short. Bank 2 can settle but needs new
              // borrowing to restore its 2% floor after buying $2.5M.
              for (const bank of [1, 2]) {
                const at = bank * model.sheet.count;
                const other = at + model.sheet.columns.indexOf('otherAssets');
                const current = tick.balances(bank).cash;
                const view = tick.funding(banks, bank);
                const target = bank === 1 ? 2499999.99 : view.tax + view.capital.totalAssets * 0.02 + 1e6;
                banks.sheet[at + model.sheet.cash] = Number(banks.sheet[at + model.sheet.cash]) - (current - target);
                banks.sheet[other] = Number(banks.sheet[other]) + (current - target);
              }
            }
            if (fault === 'interruption') throw interruption;
            if (fault === 'early') attempt.withdraw(ctx, need(bids.matches[0]), 'stock');
          }],
          corporate: [(_s, ctx) => {
            const first = bids.matches[0];
            if (first && scenario === 'pledged') attempt.withdraw(ctx, first, 'pledge');
            if (fault === 'corrupt') deliveries.push(...deliveries);
            const settlement = attempt.fund(ctx, { month: fault === 'stale' ? 1 : ctx.month, catalog, deliveries, receipts: [], claims });
            if (settlement.issued.length) {
              expect(settlement.journal.map(r => [r.bank, r.spent, r.cash])).toEqual([[3, 250000000, -248750000]]);
              expect(settlement.issued[0]?.primary?.fee).toBe(1250000);
            }
            attempt.close(ctx);
          }],
          postingAndCapital: [s => { closePeriod(catalog.chart, s.bank.ledger); }],
        } };
    } });
  }
  return { state, original, attempts, locks, clears, commitments, draws, trace, reports, posted, interruption, advance };
}

describe('discarding a provisional game month', () => {
  it.each(['replace', 'none'] as const)('re-clears until fully backed or refused, %s', scenario => {
    const run = fixture(scenario), twin = fixture(scenario);
    const root = run.state, before = structuredClone(root);
    const expected = new Rng(before.meta.rng.macro);
    const draw = expected.uniform();
    expect(run.advance()).toEqual({ month: 0, timings: [] });
    expect(run.state).toBe(root);
    expect(root).not.toHaveProperty('mortgages');
    expect(run.original).toStrictEqual(before.industry);
    const filled = scenario === 'replace';
    expect(run.commitments).toEqual(filled ? [[1], [2], [3]] : [[1], [2], [3], []]);
    expect(run.attempts[2]?.refusals).toEqual([
      { bank: 1, side: 'buy', stage: 'before', reason: 'cash' },
      { bank: 2, side: 'buy', stage: 'funded', reason: 'borrowing' },
    ]);
    expect(run.locks).toEqual([0]);
    expect(run.draws).toEqual(run.attempts.map(() => draw));
    expect(root.meta.rng).toEqual({ ...before.meta.rng, macro: expected.state() });
    expect(run.trace).toHaveLength(4);
    expect(run.reports).toEqual([draw]);
    expect(root.industry?.matched?.rights.length ?? 0).toBe(Number(filled));
    twin.advance(undefined, true);
    expect(twin.attempts).toHaveLength(1);
    expect(stateHash(root)).toBe(stateHash(twin.state));
    expect(run.trace).toEqual(twin.trace);
    if (!filled) {
      run.advance();
      twin.advance();
      expect(run.locks).toEqual([0, 1]);
      expect(run.trace).toHaveLength(8);
      expect(stateHash(root)).toBe(stateHash(twin.state));
    }
  });

  it.each(['suspended', 'pledged'] as const)('keeps exactly one paid partial look after withdrawal, %s', scenario => {
    const run = fixture(scenario);
    const cash = cashBalance(catalog, run.state.bank);
    run.advance();
    expect(run.locks).toEqual([0]);
    expect(run.clears).toHaveLength(2);
    const ticket = need(run.posted[0]), initial = need(run.clears[0]), final = need(run.clears[1]);
    const affordable = Math.max(...Array.from({ length: 5001 }, (_, i) => i).filter(n => Math.round(ticket.price * n) <= 1000));
    expect(initial.purchases).toMatchObject({ bought: affordable, unfunded: 5000 - affordable, diligence: 600000 });
    expect(initial.orders[0]?.purchase?.fill.price).toBe(ticket.price);
    expect(final.matches).toEqual([]);
    expect(final.orders[0]?.look).toEqual({ offer: ticket.id, cost: 600000, declined: false });
    expect(final.orders[0]?.purchase).toBeNull();
    expect(final.purchases).toMatchObject({ bought: 0, diligence: 600000 });
    expect(final.remaining.player?.cash).toBe(1000);
    expect(run.state.settings.participationOrders).toEqual([]);
    expect(run.state.changes).toEqual([]);
    expect(cashBalance(catalog, run.state.bank)).toBe(cash - 600000);
    expect(run.state.bank.ledger.journal.filter(j => j.source === 'loans.diligence')).toHaveLength(1);
    expect(run.attempts[1]?.refusals).toEqual(scenario === 'suspended' ?
      [{ bank: 0, stage: 'before', side: 'sell', reason: 'enforcement' }] : []);
    expect(run.trace).toHaveLength(model.count);
  });

  it('stops immediately when a previously failed buyer is presented again', () => {
    const run = fixture('replace'), original = stateHash(run.state);
    expect(() => run.advance('duplicate')).toThrow(/Repeated loan funding refusal/);
    expect(run.commitments).toEqual([[1], [1]]);
    expect(stateHash(run.state)).toBe(original);
    expect(run.trace).toEqual([]);
    expect(run.reports).toEqual([]);
  });

  it.each(['interruption', 'observer', 'corrupt', 'stale', 'invariant', 'early'] as const)('propagates %s without retry', fault => {
    const run = fixture(fault === 'early' ? 'suspended' : fault === 'corrupt' ? 'replace' : 'idle');
    const before = stateHash(run.state);
    expect(() => run.advance(fault)).toThrow(fault === 'observer' || fault === 'interruption' ? run.interruption :
      fault === 'invariant' ? InvariantError : fault === 'corrupt' ? /Invalid industry loan authority/ : /continuation/);
    expect(run.attempts).toHaveLength(1);
    expect(stateHash(run.state)).toBe(before);
    expect(run.trace).toEqual([]);
    expect(run.reports).toEqual([]);
    expect(() => need(run.attempts[0]).defer(() => run.reports.push(1))).toThrow(/continuation/);
    run.advance();
    expect(run.state.meta.monthIndex).toBe(1);
  });

  it('passes the same state and runner through without an auction or a copy', () => {
    const s = engine.newGame(setup), before = s.bank;
    const runner = createTickRunner<GameState, typeof q>({ calendar, config: q, mode: 'expectation', checkInvariants: true,
      steps: { reports: [state => { expect(state).toBe(s); }] } });
    expect(advanceLoanMonth(s, runner, null).month).toBe(0);
    expect(s.bank).toBe(before);
  });
});
