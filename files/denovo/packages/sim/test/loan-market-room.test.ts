import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { accrueLoanInterest, beginLoanMonth, buildIndustryModel, capitalize, cashBalance, closePeriod,
  createIndustryMonth, createIndustryState, createPlayerBank, industryCreditParts, industryFailures,
  loanParams, NO_CYCLE, provideForLoans, type GameState } from '../src/index';
import { credit, debit, post } from '../src/accounting/ledger';
import { fundBank, houseFundingPlan, lendingCapacity } from '../src/bank/funding';
import { payDiligence } from '../src/bank/loan-book';
import { costSyndications, lockSyndications } from '../src/businesses/syndications';
import { cents } from '../src/core/money';
import { createTickRunner, type TickRunnerOptions } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { craProducts } from '../src/game/cra';
import { assembleDecisions } from '../src/game/decisions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lendingSteps } from '../src/game/month/lending';
import { lockPrimary, ownLoanFunds, settleLoanMonth } from '../src/game/month/loans';
import { createMonthWork, type EngineParts, type MonthWork } from '../src/game/month/parts';
import { clearPrimaryLoans, primaryOpening } from '../src/game/primary-loans';
import { fundingStandingOf } from '../src/game/sales';
import { desk, engine, last, mandate, need, openDesk, play } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, calendar = createCalendar('2026-07-01');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const initial = openDesk({ line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500000 } });
while (initial.meta.monthIndex % 3) play(initial);
const auto = c.loans.findIndex(x => x.id === 'auto_direct'), term = c.loans.findIndex(x => x.id === 'ci_term');
const retained = 7500000, asked = 20000000, pooled = 900, purchase = 10000, diligence = 600000;
const row = (p: number) => p * c.tiers + 2;

type Options = { mode: 'absent' | 'paused' | 'active'; cash: number; due: number; named?: number;
  shortNow?: boolean; buy?: boolean; borrow?: boolean; blocked?: boolean; priorShort?: boolean };

// Isolate the actual lending, primary and corporate steps on a clean book.
// The last capital measurement stays at $1M while cash varies independently.
function run(o: Options) {
  const state = structuredClone(initial), month = state.meta.monthIndex;
  const panel = createIndustryMonth(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const parts: EngineParts = { calendar, config: q, catalog: c, industry: model, industryMonth: panel,
    regional: null, franchise: null, markets: null, depositClearing: null, loanClearing: null,
    fundingNeed: { deposits: q.marketDynamics.deposits.fundingNeed, loans: q.marketDynamics.loans.fundingNeed },
    processes: null, supervision: null, incomeAreas: null, industryCra: null, craProducts: craProducts(c),
    industryAssessments: null, industryResolution: null, media: null, industryMarketing: null };
  const bank = createPlayerBank(c, 'Agent');
  bank.capital = { ...need(state.bank.capital), totalCapital: 100000000 };
  state.bank = bank;
  state.summaries = [];
  state.staff.lenders.fill(6);
  state.rates = rates;
  state.industry = createIndustryState(model, rates);
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * model.books.length) };
  capitalize(c, bank, { commonStock: cents(o.cash), surplus: cents(0), preOpeningCosts: cents(0) });
  for (let m = 0; m < month; m++) {
    closePeriod(c.chart, bank.ledger);
    panel.resolve(state.industry, env);
  }
  if (o.mode === 'absent') delete state.entityBooks;
  else desk(state).policy = { mode: 'manual', hold: 0.5, fee: 0.005, lead: o.mode === 'active' };
  state.settings.modes.loanPricing = 'manual';
  state.settings.modes.funding = 'manual';
  if (o.buy) {
    const offers = state.programs.participations;
    const id = offers.nextId++;
    offers.offers = [{ id, kind: 1, lead: 'nearby:0', borrower: 'Juniper', industry: 0, product: auto,
      tier: 1, amount: purchase, share: 0.5, spread: 0.03, expires: month, odds: 0.12, lemon: false }];
    state.settings.participationOrders = [{ offer: id, amount: purchase,
      diligence: q.programs.participations.diligence.findIndex(x => x.id === 'standard') }];
  }
  const pipe = bank.loans.pipeline;
  function due(p: number, n: number) {
    const i = row(p) * c.pipelineSlots;
    pipe.volume[i] = n;
    pipe.coupon[i] = 0.15;
    pipe.amort[i] = 60;
    pipe.severity[i] = 1;
  }
  due(auto, o.due);
  if (o.named) {
    due(term, o.named);
    bank.loans.material.forming[term] = o.mode === 'active' ? asked : o.named;
    bank.loans.material.pending[term] = o.mode === 'active' ? asked - o.named : 0;
  }
  const observed: Pick<MonthWork['loans'], 'formation'> = {};
  let funds = 0, maximum = 0;
  function build(attempt?: LoanAttempt): TickRunnerOptions<GameState, typeof q> {
    const work = createMonthWork(parts);
    if (attempt) work.loans.trade = { attempt, prior: state };
    const lending = lendingSteps(parts, work);
    return { calendar, config: q, checkInvariants: true, steps: {
      lockDecisions: [(s, ctx) => {
        const d = assembleDecisions(c, s.settings, rates, month, null, s.automation);
        s.decisions = { ...d, waterfall: d.waterfall.map(x => ({ ...x, use: o.borrow !== false && x.step === 'fedFunds' })) };
        funds = ownLoanFunds(c, s, s.decisions).cash;
        maximum = lendingCapacity(c, s.bank, rates, 0, fundingStandingOf(c, s), s.decisions.waterfall);
        if (attempt) {
          lockPrimary(parts, work, s, ctx);
          lockSyndications(c, s);
          panel.decide(need(s.industry), rates);
        }
        work.params = loanParams(c, rates);
        beginLoanMonth(c, s.bank.loans, s.bank.ledger, month, true, work.params);
        if (attempt) work.loans.opening = primaryOpening(s);
        if (o.priorShort) post(c.chart, s.bank.ledger, { period: month, phase: 'originations', source: 'fixture.receipt',
          lines: [debit(c.roles.cash, cents(1)), credit(c.roles.surplus, cents(1))] });
        if (o.shortNow) payDiligence(c, s.bank.ledger, month, 1);
        if (o.blocked) work.hold.borrowRoom = 0;
      }],
      clearing: [(s, ctx) => {
        if (!attempt) return;
        work.loans.bids = attempt.clear(ctx);
        clearPrimaryLoans(c, s, work.loans.bids);
      }],
      originations: [...need(lending.originations), (_s, ctx) => {
        if (work.loans.formation) observed.formation = work.loans.formation;
        if (attempt) attempt.open(ctx, panel, env);
      }],
      opex: [(s, ctx) => {
        provideForLoans(c, s.bank.loans, s.bank.ledger, month);
        accrueLoanInterest(c, s.bank.loans, s.bank.ledger, month);
        if (!attempt) return;
        costSyndications(c, s);
        attempt.accrue(ctx);
      }],
      corporate: [(s, ctx) => {
        if (attempt) settleLoanMonth(c, work, s, ctx);
      }],
    } };
  }
  const runner = createTickRunner(build());
  advanceLoanMonth(state, runner, o.mode === 'absent' ? null : { catalog: c, model, runs: need(panel.runs), build });
  if (o.mode !== 'absent') expect(industryFailures(model, need(state.industry))).toEqual([]);
  const { loans, ledger } = state.bank;
  const economics = { flows: loans.flows, grid: loans.grid, pending: loans.material.pending,
    forming: loans.material.forming, files: loans.material.loans, fees: loans.deferredFees, rng: state.meta.rng,
    journal: ledger.journal.filter(x => x.phase === 'originations') };
  return { state, batch: observed.formation, funds, maximum, economics };
}

describe('ordinary lending authority and cash for a new lead', () => {
  it('preserves the no-desk cash waterfall, files, fees and draws through a paused desk', () => {
    const input = { cash: 100000000, due: 102000000, named: 1000000 };
    const a = run({ ...input, mode: 'absent' }), b = run({ ...input, mode: 'paused' });
    expect(b.funds).toBe(input.cash);
    expect(b.maximum).toBeGreaterThanOrEqual(input.due + input.named);
    expect(b.economics).toEqual(a.economics);
    expect(b.economics.flows.originated[term]).toBe(input.named);
    expect(b.economics.flows.originated[auto]).toBe(input.due);
    expect(b.batch?.funded).toEqual([]);
    expect(b.batch?.remaining.player?.cash).toBe(0);
    const s = b.state;
    expect(cashBalance(c, s.bank)).toBeLessThan(0);
    const result = fundBank(c, s.bank, s.meta.monthIndex - 1, rates, fundingStandingOf(c, s), houseFundingPlan(c, 0));
    expect(result.borrowedChange).toBeGreaterThan(0);
    expect(result.cash).toBeGreaterThanOrEqual(0);
  });

  it.each([{ borrow: false }, { blocked: true }])('does not add room when lending is held %j', restriction => {
    const input = { cash: 10000000, due: 10200000, ...restriction };
    const a = run({ ...input, mode: 'absent' }), b = run({ ...input, mode: 'paused' });
    expect(b.economics).toEqual(a.economics);
    expect(b.economics.flows.originated[auto]).toBe(input.cash);
    expect(b.batch?.ordinary).toEqual([{ principal: input.cash }]);
  });

  it.each([false, true])('reserves other advances, the signed part and the look once (buy %s)', buy => {
    const cash = retained + pooled + (buy ? purchase + diligence : 0);
    const options = { mode: 'active' as const, cash, due: pooled, named: retained, buy };
    const exact = run(options);
    expect(last(exact.state)).toMatchObject({ placed: 12500000, fee: 62500 });
    expect(exact.batch?.ordinary).toEqual([{ principal: pooled }]);
    expect(exact.batch?.funded[0]?.delivery.match.fills).toEqual([
      expect.objectContaining({ principal: 12500000, consideration: 12500000, price: 1 }),
    ]);
    for (const trial of [run({ ...options, cash: cash - 1, priorShort: true }), run({ ...options, shortNow: true })]) {
      expect(last(trial.state)).toMatchObject({ placed: 0, fee: 0 });
      expect(trial.batch?.refusals).toContainEqual({ product: term, asked, reason: 'Retention' });
      expect(trial.batch?.ordinary).toEqual([{ principal: pooled }]);
      expect(trial.state.bank.loans.flows.originated[auto]).toBe(pooled + (buy ? purchase : 0));
      expect(trial.state.bank.loans.flows.originated[term]).toBe(0);
      expect(trial.state.programs.participations.month.diligence).toBe(buy ? diligence : 0);
      expect(trial.state.industry?.matched).toBeUndefined();
    }
  });

  it('does not use pending face to enlarge the spare', () => {
    const short = run({ mode: 'active', due: 0, cash: retained - 1, named: retained - 100, borrow: false });
    expect(short.batch?.funded).toEqual([]);
    expect(short.state.bank.loans.flows.originated[term]).toBe(0);
    expect(last(short.state).fee).toBe(0);
  });
});
