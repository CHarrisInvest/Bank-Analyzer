import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { leafOf } from '../src/accounting/coa';
import { actOnRetainedLoans, createClosings } from '../src/bank/loan-book';
import { clearSyndications, costSyndications, invalidSyndications, lockSyndications,
  settleSyndications } from '../src/businesses/syndications';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createConditionsWork } from '../src/game/credit';
import { assembleDecisions } from '../src/game/decisions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { MATERIAL_LOANS } from '../src/game/month/parts';
import { clearPrimaryLoans, formPrimaryLoans, primaryCounties, primaryMandates, primaryOpening,
  servicePrimaryLoans, settlePrimaryLoans } from '../src/game/primary-loans';
import type { GameState } from '../src/game/state';
import { accrueLoanInterest, beginLoanMonth, buildIndustryModel, buildMarketModel, capitalize, cashBalance,
  closePeriod, createDepositClearing, createIndustryMonth, createIndustryState, createLoanClearing,
  createMarketState, createPlayerBank, industryCreditParts, industryFailures, loanParams, marketFailures,
  NO_CYCLE, originateLoans, provideForLoans } from '../src/index';
import type { ParticipantPair } from '../src/markets/loan-transfers';
import { marketsFixture } from './markets-fixture';
import { desk, engine, last, mandate, need, OFFICE, openDesk, play } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, calendar = createCalendar('2026-07-01');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const markets = buildMarketModel(q.markets, q.marketDynamics, model, marketsFixture());
const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
  loanOriginations: new Float64Array(model.count * model.books.length) };
const initial = openDesk({ line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500000 } });
while (initial.meta.monthIndex % 3) play(initial);
const ordinary = createTickRunner<GameState, typeof q>({ calendar, config: q, steps: {}, checkInvariants: true });
const product = (id: string) => c.loans.findIndex(x => x.id === id);
const term = product('ci_term'), office = product(OFFICE), auto = product('auto_direct');
const capital = 100000000, retained = 7500000, placed = 12500000;
const pooled = 900, named = 1000000, approved = retained + named + pooled;
type Bids = ReturnType<LoanAttempt['clear']>;
type Formed = ReturnType<typeof formPrimaryLoans>;
type Service = Parameters<typeof servicePrimaryLoans>[2];

function begin(s: GameState) {
  const { loans, ledger } = s.bank, m = s.meta.monthIndex;
  s.decisions = assembleDecisions(c, s.settings, s.rates, m, null, s.automation);
  lockSyndications(c, s);
  beginLoanMonth(c, loans, ledger, m, m % 3 === 0, loanParams(c, rates));
  const opening = need(primaryOpening(s));
  const { workouts } = actOnRetainedLoans(c, loans, ledger, m, s.decisions.material, [], null, opening);
  return { opening, workouts };
}

function accrue(s: GameState) {
  const { loans, ledger } = s.bank, m = s.meta.monthIndex;
  provideForLoans(c, loans, ledger, m);
  accrueLoanInterest(c, loans, ledger, m);
  costSyndications(c, s);
}

function finish(s: GameState) {
  const { ledger } = s.bank;
  expect(ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
  closePeriod(c.chart, ledger);
  expect(invalidSyndications(c, s, false, false)).toBe(false);
}

function clear(s: GameState, panel: ReturnType<typeof createIndustryMonth>,
  counties: ReturnType<typeof primaryCounties>) {
  const banks = need(s.industry);
  if (!counties) return env;
  const depositLineFactor = createDepositClearing(q.marketDynamics, markets, model)
    .clear(need(s.markets), banks, [0, 0, 0]);
  const { repaid, chargedOff } = panel.runOff(banks, env);
  const loanOriginations = counties.clear(createLoanClearing(q.marketDynamics, markets, model),
    repaid, chargedOff, [0, 0, 0], 0);
  return { ...env, loanOriginations, depositLineFactor };
}

// Use the launched desk and a separate, initially empty retained book.
// Bring both books to the same quarter start before admitting borrowers.
function fixture(geography?: 'county') {
  const state = structuredClone(initial), panel = createIndustryMonth(model, parts);
  const bank = createPlayerBank(c, 'Agent'), runs = need(panel.runs);
  bank.capital = { ...need(state.bank.capital), totalCapital: capital };
  state.bank = bank;
  state.rates = rates;
  state.industry = createIndustryState(model, rates);
  capitalize(c, bank, { commonStock: cents(capital), surplus: cents(0), preOpeningCosts: cents(0) });
  function reconcile() {
    const banks = need(state.industry);
    expect(industryFailures(model, banks)).toEqual([]);
    expect(marketFailures(markets, model, need(state.markets), banks)).toEqual([]);
  }
  // Counties start from the original filing and must see every month's runoff.
  if (geography) {
    state.markets = createMarketState(markets, model, state.industry);
    reconcile();
  }
  for (let m = 0; m < state.meta.monthIndex; m++) {
    closePeriod(c.chart, bank.ledger);
    if (geography) {
      const counties = primaryCounties(c, model, markets, state);
      panel.resolve(state.industry, clear(state, panel, counties));
      reconcile();
    } else panel.resolve(state.industry, env);
  }
  desk(state).policy = { mode: 'manual', hold: 0.5, fee: 0.005, lead: true };
  const formed: Formed[] = [], attempts: LoanAttempt[] = [];
  const paid: ReturnType<typeof settlePrimaryLoans>[] = [];
  const cash: number[] = [];
  function issue(test: 'open' | 'short' | 'cheap' | 'corrupt' | 'after' | 'replace' | 'paused' = 'open') {
    if (test === 'paused') desk(state).policy = { ...desk(state).policy, lead: false };
    const held = test === 'paused' ? 15000000 : retained;
    const limit = approved + held - retained;
    const player = { cash: limit + 200, principal: limit + 300, perBorrower: 15000000 };
    advanceLoanMonth(state, ordinary, { catalog: c, model, runs, build(attempt) {
      attempts.push(attempt);
      let bids: Bids, batch: Formed, service: Service, counties: ReturnType<typeof primaryCounties>;
      return { calendar, config: q, checkInvariants: true, steps: {
        lockDecisions: [(s, ctx) => {
          attempt.lock(ctx, () => ({
            mandates: primaryMandates(c, model, runs, state, player, { regional: null, franchise: null },
              createConditionsWork(c)), listings: [], claims: new Map(), signed: null,
          }));
          counties = primaryCounties(c, model, s.markets ? markets : null, s);
          service = begin(s);
          panel.decide(need(s.industry), rates);
        }],
        clearing: [(s, ctx) => {
          bids = attempt.clear(ctx);
          clearPrimaryLoans(c, s, bids);
        }],
        originations: [(s, ctx) => {
          const { loans, ledger } = s.bank, closing = createClosings(c);
          const row = (p: number) => p * c.tiers + 2;
          closing.volume[row(auto)] = pooled;
          closing.volume[row(office)] = loans.material.forming[office] = named;
          closing.volume[row(term)] = held;
          closing.coupon[row(term)] = test === 'cheap' ? 0 : 0.12;
          loans.material.forming[term] = retained + placed;
          loans.material.pending[term] = retained + placed - held;
          const available = { cash: limit - Number(test === 'short'), principal: limit };
          batch = formPrimaryLoans(c, model, runs, s, attempt, bids, { closing, available,
            where: { counties: [2], weights: [1] }, spare: 0, rng: ctx.rngFor('credit', MATERIAL_LOANS) });
          formed.push(batch);
          originateLoans(c, loans, ledger, ctx.month, closing.volume, closing.coupon, closing.spread, closing);
          attempt.open(ctx, panel, clear(s, panel, counties));
        }],
        opex: [(s, ctx) => {
          accrue(s);
          attempt.accrue(ctx);
          if (test === 'replace' && !attempt.failed.size) {
            const buyer = need(batch.funded[0]?.delivery.match.fills[0]?.buyer);
            if (typeof buyer !== 'number') throw Error('Expected participant');
            need(s.industry).enforcement[buyer] = 1;
          }
        }],
        corporate: [(s, ctx) => {
          if (test === 'corrupt') need(batch.ordinary[0]).principal++;
          const before = cashBalance(c, s.bank);
          paid.push(settlePrimaryLoans(c, s, ctx, attempt, bids, batch, service, counties));
          cash.push(cashBalance(c, s.bank) - before);
          if (test === 'after') throw Error('Interrupted after journals');
          attempt.close(ctx);
        }],
        postingAndCapital: [finish],
      } };
    } });
    expect(industryFailures(model, need(state.industry))).toEqual([]);
    return need(paid.at(-1));
  }
  return { state, formed, attempts, paid, cash, issue };
}

function follow(s: GameState, pairs: ParticipantPair[] = []) {
  const panel = createIndustryMonth(model, parts);
  const counties = s.industry ? primaryCounties(c, model, s.markets ? markets : null, s, pairs) : null;
  const service = begin(s);
  clearSyndications(c, s);
  const tick = s.industry && panel.open(s.industry, clear(s, panel, counties));
  accrue(s);
  if (s.industry) need(tick).accrue(s.industry);
  const paid = servicePrimaryLoans(c, s, service, tick, counties);
  if (s.industry) need(tick).close(s.industry);
  finish(s);
  s.meta.monthIndex = monthIndex(s.meta.monthIndex + 1);
  return paid;
}

describe('primary delivery on the open books', () => {
  it('posts the retained piece, approved ordinary advances and one funded placement', () => {
    const { issue, state, formed, cash } = fixture();
    const { result, mandates } = issue();
    const batch = need(formed[0]), ordinaryFile = need(state.bank.loans.material.loans.find(x => x.product === office));
    expect(batch.ordinary).toEqual([{ principal: pooled }, { principal: named, borrower: ordinaryFile.borrower }]);
    expect(batch.remaining.player).toEqual({ cash: 200, principal: 300, perBorrower: 15000000 });
    expect(mandates.plans).toEqual(batch.remaining.plans);
    expect(state.bank.loans.interest[term]).toBe(37500);
    // 12.5M cents at 12% for half a month, and 25 bp on the same
    // balance on top for the agent. 50 bp on the placement, of which 40% goes to the partner.
    expect(result.journal).toMatchObject([{ spent: placed, cash: -12437500, interest: 62500 }]);
    expect(last(state)).toMatchObject({ retained, placed, fee: 62500, partner: 25000, interest: 63802,
      skim: 1302, remitted: 62500 });
    expect(cash).toEqual([38802]);
    expect(need(state.industry).matched?.rights[0]?.loan).toEqual(need(desk(state).book.titles)[0]?.loan);
  });

  it.each(['short', 'cheap'] as const)('refuses the whole request, retaining mandatory evidence (%s)', test => {
    const { issue, state, formed } = fixture();
    expect(issue(test).result.issued).toEqual([]);
    const batch = need(formed[0]);
    expect(batch.refusals).toContainEqual({ product: term, asked: retained + placed,
      reason: test === 'short' ? 'Retention' : 'Funding' });
    expect(batch.remaining.player?.cash).toBe(retained + 200);
    expect(state.bank.loans.material.month.overLimit).toBe(retained + placed);
    expect(last(state)).toMatchObject({ fee: 0, placed: 0, tape: { primary: { subscriptions: [] } } });
    const projected = structuredClone(state);
    projected.industry = null;
    follow(projected);
    expect(last(projected).tape.primary?.service).toEqual([]);
  });

  it('keeps an ordinary overline at the house limit while leading is paused', () => {
    const { issue, formed, state } = fixture();
    expect(issue('paused').result.issued).toEqual([]);
    const file = need(state.bank.loans.material.loans.find(x => x.product === term));
    expect(file.agent).toBeUndefined();
    expect(file).toMatchObject({ lent: 15000000, participated: 5000000 });
    expect(formed[0]?.ordinary).toContainEqual({ borrower: file.borrower, principal: 15000000 });
    expect(last(state)).toMatchObject({ reason: 'Paused', fee: 0, led: [] });
  });

  it('replaces a restricted buyer and records only the approved commitment', () => {
    const { state, issue, attempts, paid, formed } = fixture();
    const { result } = issue('replace');
    const buyer = need(formed[0]?.funded[0]?.delivery.match.fills[0]?.buyer);
    expect(attempts[1]?.refusals).toContainEqual({ bank: buyer, side: 'buy', stage: 'before', reason: 'enforcement' });
    expect(result.journal.every(x => x.bank !== buyer)).toBe(true);
    expect(paid).toHaveLength(1);
    expect(last(state).fee).toBe(62500);
  });

  it.each(['after', 'corrupt'] as const)('discards both tentative books on %s', test => {
    const { state, issue, paid } = fixture(), prior = structuredClone(state);
    expect(() => issue(test)).toThrow(test === 'after' ? 'Interrupted after journals' : 'Invalid loan mandate');
    expect(paid).toHaveLength(Number(test === 'after'));
    expect(state).toStrictEqual(prior);
  });

  it('services identical rights through a driven panel and a detached projection', () => {
    const { state, issue } = fixture('county');
    const { pairs } = issue();
    expect(marketFailures(markets, model, need(state.markets), need(state.industry))).toEqual([]);
    const before = structuredClone(state), projected = structuredClone(state);
    projected.industry = projected.markets = null;
    expect(follow(projected)).toEqual({ result: null, pairs: [], mandates: null });
    expect(projected.meta.rng).toEqual(before.meta.rng);
    expect(state).toStrictEqual(before);
    const next = follow(state, pairs);
    expect(next.mandates).toBeNull();
    expect(next.result?.issued).toEqual([]);
    expect(next.result?.journal).toMatchObject([{ spent: 0, cash: 125000 }]);
    expect(last(state)).toEqual(last(projected));
    expect(last(state)).toMatchObject({ interest: 127604, fee: 0, skim: 2604, remitted: 125000 });
    expect(marketFailures(markets, model, need(state.markets), need(state.industry))).toEqual([]);
    expect(state.meta.rng).toEqual(before.meta.rng);
  });

  it('selects the standalone harness only before the first actual proof', () => {
    expect(primaryOpening(initial)).toBeNull();
    const { state, issue } = fixture();
    issue();
    state.industry = null;
    const service = begin(state);
    expect(service.opening).toHaveLength(1);
    service.opening.pop();
    expect(() => servicePrimaryLoans(c, state, service, null, null)).toThrow('Invalid syndicated settlement');
  });

  it('does not project a live panel, substitute a synthetic close or issue on a projection', () => {
    const { state, issue } = fixture();
    issue();
    const service = begin(state);
    expect(() => servicePrimaryLoans(c, state, service, null, null)).toThrow();
    state.industry = null;
    expect(() => settleSyndications(c, state)).toThrow('Missing actual');
    need(desk(state).plan).led.push({ loan: 3, asked: 2, retained: 1, placed: 1 });
    expect(() => servicePrimaryLoans(c, state, service, null, null)).toThrow('detached');
  });
});
