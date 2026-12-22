import { bankConfig as q } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { clearLoanBids, type LoanListing, type LoanReservations } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { subscribeLoan, type SubscriptionRequest } from '../src/industry/loan-subscriptions';
import { prepareSettlement } from '../src/industry/matched-book';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog, month = 3;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const market = saleMarket(c, 0, 0);
const player = { cash: 1e9, principal: 1e9, perBorrower: 1e9 };

function fixture(pooled = true) {
  const banks = ['Maple', 'Willow', 'Elm', 'Oak'].map((name) => ({ ...need(FIXTURE_BANKS[0]), name }));
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture({ banks }), industryCreditParts(q), pooled);
  const s = createIndustryState(model, rates);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  // Give the first bank a C&I concentration, all others hold the filing mix.
  const ci = model.books.findIndex((x) => x.id === 'ci');
  for (const k of [ci, model.books.findIndex((x) => x.id === 'mortgage')]) {
    const line = need(model.books[k]).line, old = Number(s.sheet[line]);
    const next = old + (k === ci ? 100e6 : -100e6);
    s.sheet[line] = next;
    const width = s.loans.tiers * model.buckets;
    for (let i = k * width; i < (k + 1) * width; i++) s.loans.balance[i] = Number(s.loans.balance[i]) * (next / old);
  }
  expect(industryFailures(model, s)).toEqual([]);
  const plans = quarterlyLoanMarket(c, model, s, runs, month, 'game', 1);
  const plan = (bank: number) => need(plans.find((p) => p.bank === bank));
  const loan = { asked: 1e9, borrower: 'Orchard', id: 7, made: month, product: c.loans.findIndex((x) => x.id === 'ci_term'),
    tier: 2, health: 0, coupon: 0.0825, remaining: 60, monthlyLoss: 0 };
  const desk = { id: 1, month, slots: 4, room: 6e9, legal: 1e9, house: 1e9, hold: 0.5, expires: 12, reason: '' };
  const input: SubscriptionRequest = { month, rates, market, mode: 'game', desk, loan, book: { nextId: 7 }, room: { player, plans } };
  const subscribe = (changes: Partial<SubscriptionRequest> = {}, panel = q.syndications.panel) =>
    subscribeLoan({ ...c, config: { ...q, syndications: { ...q.syndications, panel } } }, model, s, runs, { ...input, ...changes });
  return { subscribe, s, model, runs, ci, plans, plan, input, desk, loan };
}

function funded(result: ReturnType<typeof subscribeLoan>) {
  if (!result.funded) throw Error(result.reason);
  return result;
}

describe('binding primary loan subscriptions', () => {
  it.each([true, false])('places the whole amount at par and delivers one right, pooled=%s', (pooled) => {
    const { s, model, ci, subscribe, input, plans } = fixture(pooled);
    s.loanPosture[2] = -1;
    const before = structuredClone({ s, input });
    const result = funded(subscribe());
    expect(subscribe({ room: { player, plans: [...plans].reverse() } })).toEqual(result);
    // $200M C&I × 5% × 25% = $2.5M of authority each. Best yield
    // first, then lower bank id among equal valuations.
    const { delivery, remaining } = result;
    expect(result).toMatchObject({ retained: 500e6, placed: 500e6, desk: { slots: 3, room: 5500e6 } });
    expect(delivery.match.fills).toEqual([2, 1].map((buyer) => ({ buyer, price: 1, principal: 250e6, consideration: 250e6 })));
    for (const bank of [1, 2]) {
      const plan = need(remaining.plans.find((p) => p.bank === bank));
      expect(plan.cash).toBe(150e6);
      expect(plan.orders.find((x) => x.book === ci)?.buy).toBe(0);
    }
    expect(remaining.player).toMatchObject({ principal: 500e6, cash: 500e6 });
    expect(subscribe({ room: remaining })).toMatchObject({ funded: false, reason: 'Already committed' });
    expect({ s, input }).toEqual(before);
    const open = { ...s, creditMonths: month + 1 };
    const settle = (cash: number) => prepareSettlement(model, open, {
      month, catalog: c, receipts: [], claims: new Map(), deliveries: [delivery],
    }, new Float64Array(0), () => cash);
    expect(() => settle(2499999.99)).toThrow();
    const batch = settle(2500000);
    expect(batch.reductions).toEqual([]);
    expect(batch.issued).toMatchObject([{ cash: 500e6, sold: 500e6, gain: 0, retained: 500e6 }]);
    expect(batch.journal.map((row) => [row.bank, row.cash, row.spent])).toEqual([[1, -250e6, 250e6], [2, -250e6, 250e6]]);
    expect(batch.matched.rights).toMatchObject([{ loan: { balance: 1e9, shares: [
      { owner: 'player', face: 500e6 }, { owner: 1, face: 250e6, basis: 0 }, { owner: 2, face: 250e6, basis: 0 },
    ] } }]);
  });

  it('requires par before rounding money, including the servicing skim, stress and credit', () => {
    const { subscribe, loan } = fixture();
    // 4% Treasury + 275 bp C&I, 25 bp skim, recover the 2% liquidity
    // discount over the expected life with a 10% annual prepayment rate.
    const par = 0.0675 + 0.0025 + 0.02 * (24 / 60 + 12 * (1 - 0.9 ** (1 / 12)));
    for (const coupon of [0.075, 0.08, par - 1e-9, par + 1e-9, 0.0825]) {
      expect(subscribe({ loan: { ...loan, coupon, asked: 500e6 + 1 } }).funded).toBe(coupon > par);
    }
    expect(subscribe({ market: saleMarket(c, 0, 0.025) }).funded).toBe(false);
    expect(subscribe({ loan: { ...loan, monthlyLoss: 0.01 } }).funded).toBe(false);
  });

  it('replaces a failed bank from the lock or releases the whole placement', () => {
    const { subscribe, s, model, input } = fixture();
    const first = funded(subscribe());
    const replacement = funded(subscribe({ failed: new Set([instId(1)]) }));
    expect(replacement.delivery.match.fills.map((x) => x.buyer)).toEqual([2, 3]);
    expect(replacement.remaining.batch?.spent).toEqual([{ bank: 2, cash: 250e6 }, { bank: 3, cash: 250e6 }]);
    for (const key of ['closed', 'marketed', 'enforcement', 'emergency', 'runMonths'] as const) {
      const prior = Number(s[key][1]);
      s[key][1] = 1;
      expect(subscribe()).toEqual(replacement);
      s[key][1] = prior;
    }
    expect(subscribe()).toEqual(first);
    s.sheet[model.sheet.count + model.sheet.cash] = 2499999.999;
    const short = subscribe({ failed: new Set([instId(3)]) });
    expect(short).toEqual({ funded: false, reason: 'Funding', desk: input.desk, remaining: input.room });
    expect(subscribe({ room: { player, plans: [] } }).funded).toBe(false);
  });

  it('enforces the lead authority and excludes existing loans, forecasts, replays and stale mandates', () => {
    const { subscribe, loan, desk, plans } = fixture();
    for (const changes of [{ mode: 'forecast' }, { mode: 'replay' }, { book: { nextId: 8 } },
      { loan: { ...loan, made: month - 1 } }, { loan: { ...loan, product: c.loans.findIndex((x) => x.id === 'auto_direct') } },
      { desk: { ...desk, reason: 'Capital' } }, { desk: { ...desk, expires: month } }, { desk: { ...desk, slots: 0 } },
      { desk: { ...desk, room: 500e6 - 1 } }, { desk: { ...desk, legal: 0 } }, { loan: { ...loan, asked: 5e9 + 1 } },
      { loan: { ...loan, asked: 500e6 } }, { failed: new Set<'player'>(['player']) },
      { room: { plans, player: { ...player, cash: 500e6 - 1 } } }] as const) expect(subscribe(changes).funded).toBe(false);
    for (const at of [2, 3, 5, 6])
      expect(subscribe({ month: at, loan: { ...loan, made: at }, desk: { ...desk, month: at } }).funded).toBe(at === 3 || at === 5);
    for (const asked of [-1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) expect(() => subscribe({ loan: { ...loan, asked } })).toThrow();
  });
