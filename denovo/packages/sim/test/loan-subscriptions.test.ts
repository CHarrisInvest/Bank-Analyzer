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
  const input: SubscriptionRequest = { month, rates, market, mode: 'game', desk, fee: 0.005, loan, book: { nextId: 7 }, room: { player, plans } };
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
    // The piece kept is serviced in the month it is made: half a month at 8.25%.
    const primary = { close: { loan: 7, balance: 500e6, paying: true, rate: 0.0825 }, servicingFee: 0.0024, agentFee: 0.005 };
    const settle = (cash: number) => prepareSettlement(model, open, {
      month, catalog: c, receipts: [], claims: new Map(), deliveries: [{ ...delivery, primary }],
    }, new Float64Array(0), () => cash);
    expect(() => settle(2499999.99)).toThrow();
    const batch = settle(2500000);
    expect(batch.reductions).toEqual([]);
    expect(batch.issued).toMatchObject([{ cash: 500e6, sold: 500e6, gain: 0, retained: 500e6 }]);
    // Each $2.5M piece earns $8,593.75, the servicing fee on top of it; the purchase is funded in full.
    expect(batch.journal.map((row) => [row.bank, row.cash, row.interest, row.spent])).toEqual([1, 2].map((bank) => [bank, -249140625, 859375, 250e6]));
    expect(batch.matched.rights).toMatchObject([{ loan: { balance: 1e9, shares: [
      { owner: 'player', face: 500e6 }, { owner: 1, face: 250e6, basis: 0 }, { owner: 2, face: 250e6, basis: 0 },
    ] } }]);
  });

  it('takes a piece where its worth as the loan is made is face, or short of it by no more than the arrangement fee', () => {
    const { subscribe, loan } = fixture();
    // 4% Treasury + 275 bp C&I is the market's rate. No skim and no discount
    // for resale. Over the expected life with a 10% annual prepayment rate.
    const life = 1 / (24 / 60 + 12 * (1 - 0.9 ** (1 / 12)));
    for (const fee of [0, 0.0025, 0.005, 0.01]) {
      const least = 0.0675 - fee / life;
      for (const coupon of [least - 0.005, least - 1e-9, least + 1e-9, 0.0675 + 1e-9, 0.0825])
        expect(subscribe({ fee, loan: { ...loan, coupon, asked: 500e6 + 1 } }).funded).toBe(coupon > least);
    }
    // Strain in the market makes a loan harder to sell on, and one just made is not sold on.
    expect(subscribe({ loan: { ...loan, coupon: 0.0676 }, market: saleMarket(c, 0, 0.025) }).funded).toBe(true);
    expect(subscribe({ loan: { ...loan, monthlyLoss: 0.01 } }).funded).toBe(false);
    for (const fee of [-0.001, 1, NaN]) expect(() => subscribe({ fee })).toThrow();
  });

  it('pays each bank what it is short of face out of the fee, in whole cents and never more than the fee', () => {
    const { subscribe, loan, input, s, plans } = fixture();
    const life = 1 / (24 / 60 + 12 * (1 - 0.9 ** (1 / 12)));
    const at = (coupon: number, fee = 0.005) => funded(subscribe({ fee, loan: { ...loan, coupon } }));
    // Three tenths of a point under the market's rate.
    const short = at(0.0645, 0.01), back = Math.round(250e6 * 0.003 * life);
    expect(back).toBeGreaterThan(1_400_000);
    expect(short).toMatchObject({ retained: 500e6, placed: 500e6 });
    expect(short.delivery.match.fills).toEqual([1, 2].map((buyer) => ({ buyer, principal: 250e6, consideration: 250e6 - back, price: (250e6 - back) / 250e6 })));
    // Its cash falls by what it paid net. Its room and what it holds of the borrower count the face.
    expect(short.remaining.batch?.spent).toEqual([1, 2].map((bank) => ({ bank, cash: 250e6 - back })));
    expect(short.remaining.exposure?.filter((x) => x.buyer !== 'player').map((x) => x.principal)).toEqual([250e6, 250e6]);
    for (const bank of [1, 2]) expect(need(plans.find((p) => p.bank === bank)).cash - need(short.remaining.plans.find((p) => p.bank === bank)).cash).toBe(250e6 - back);
    // The player's own piece is paid for whole, and nothing of the fee is held back from it here.
    expect(short.remaining.player).toMatchObject({ cash: 500e6, principal: 500e6 });
    // A bank short of loans pays more, and is paid less of the fee. The dearest goes first.
    s.loanPosture[2] = -0.4;
    const mixed = at(0.0645, 0.01).delivery.match.fills;
    expect(mixed.map((x) => x.buyer)).toEqual([2, 1]);
    expect(mixed.map((x) => 250e6 - x.consideration)).toEqual([Math.round(250e6 * (0.003 - 0.4 * q.marketDynamics.loans.rateDispersion) * life), back]);
    s.loanPosture[2] = 0;
    // The money for the whole piece must be there, though some of it comes back.
    const lean = plans.map((p) => (p.bank === 1 ? { ...p, cash: 250e6 - 1 } : p));
    expect(funded(subscribe({ fee: 0.01, loan: { ...loan, coupon: 0.0645 }, room: { player, plans: lean } })).delivery.match.fills.map((x) => x.principal)).toEqual([250e6 - 1, 250e6, 1]);
    fc.assert(fc.property(fc.double({ min: 0, max: 0.05, noNaN: true }), fc.double({ min: 0.04, max: 0.09, noNaN: true }), fc.integer({ min: 500e6 + 1, max: 1e9 }), (fee, coupon, asked) => {
      const x = subscribe({ fee, loan: { ...loan, coupon, asked } });
      if (!x.funded) return;
      const { fills } = x.delivery.match, given = fills.reduce((n, f) => n + f.principal - f.consideration, 0);
      expect(fills.reduce((n, f) => n + f.principal, 0)).toBe(asked - 500e6);
      expect(given).toBeLessThanOrEqual(Math.round((asked - 500e6) * fee));
      for (const f of fills) {
        expect(Number.isSafeInteger(f.consideration) && f.consideration <= f.principal && f.principal - f.consideration <= f.principal * fee).toBe(true);
        expect(Math.round(f.principal * f.price)).toBe(f.consideration);
        // Never a cent beyond what it was short.
        expect(f.principal - f.consideration).toBeLessThanOrEqual(Math.max(0, f.principal * (0.0675 - coupon) * life) + 1);
      }
    }));
    expect(input.fee).toBe(0.005);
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

  it('commits exact whole cents of current cash once across successive credits', () => {
    const { subscribe, s, model, desk, loan, plan } = fixture();
    const at = model.sheet.count + model.sheet.cash;
    const request = { desk: { ...desk, legal: 2000, house: 2000 }, room: { player, plans: [plan(1)] } };
    s.sheet[at] = 1.15;
    const first = funded(subscribe({ ...request, loan: { ...loan, asked: 1114 } }));
    const next = { desk: first.desk, room: first.remaining, book: { nextId: 8 } };
    expect(subscribe({ ...next, loan: { ...loan, id: 8, asked: 1002 } }).funded).toBe(false);
    expect(funded(subscribe({ ...next, loan: { ...loan, id: 8, asked: 1001 } })).remaining.batch?.spent)
      .toEqual([{ bank: 1, cash: 115 }]);
    s.sheet[at] = 1.14999;
    expect(subscribe({ ...request, loan: { ...loan, asked: 1115 } }).funded).toBe(false);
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

  it('reserves CRE, each name, book and principal across separate leads to the same borrower', () => {
    const { subscribe, loan, desk, plan } = fixture();
    const product = c.loans.findIndex((p) => p.id === 'cre_nonowner_office');
    const first = { ...loan, product, coupon: 0.15, asked: 1500 };
    const limits = { ...desk, legal: 2000, house: 2000 };
    const next = { ...first, id: 8 };
    const buyer = plan(1);
    for (const bound of ['creRoom', 'perBorrower', 'principal', 'cash', 'buy'] as const) {
      const plans = [{ ...buyer, [bound]: 999, orders: buyer.orders.map((o) =>
        bound === 'buy' ? { ...o, buy: Math.min(o.buy, 999) } : o) }];
      const a = funded(subscribe({ room: { plans, player }, loan: first, desk: limits }));
      const request = { room: a.remaining, book: { nextId: 8 }, desk: a.desk };
      expect(subscribe({ ...request, loan: next }).funded).toBe(false);
      const b = funded(subscribe({ ...request, loan: { ...next, asked: 1499 } }));
      expect(b.remaining.exposure).toEqual([{ buyer: 1, borrower: 'Orchard', principal: 999 },
        { buyer: 'player', borrower: 'Orchard', principal: 2000 }]);
      expect(b.remaining.plans[0]?.creRoom).toBe((bound === 'creRoom' ? 999 : buyer.creRoom) - 999);
      const last = { room: { ...b.remaining, plans: [plan(2)] }, desk: b.desk, book: { nextId: 9 } };
      expect(subscribe({ ...last, loan: { ...first, id: 9 } })).toMatchObject({ funded: false, reason: 'Retention' });
      expect(subscribe({ ...last, loan: { ...first, id: 9, borrower: 'Other' } }).funded).toBe(true);
    }
  });

  it('keeps signed prices and a paid look while both paths compete for the same authority', () => {
    const { subscribe, loan, desk, s, model, runs, ci, plan } = fixture();
    const lot = need(industryLots(c, model, s, plan(0), ci, month, new Map())[0]);
    const listing: LoanListing = { month, lot, right: 'part', borrower: 'Mill', monthlyLoss: 0, outside: false };
    const review = vi.fn(() => 'accept' as const);
    const signed = { month, review, purchases: [{ offer: 1, amount: 1000, diligence: 1 }],
      offers: [{ id: 1, listing, price: 1.05, amount: 1000, expires: month }] };
    const clear = (room: LoanReservations) => clearLoanBids(c, model, s, runs,
      { month, rates, market, listings: [listing], room, signed, claims: new Map() });
    const room = { plans: [plan(0), { ...plan(1), principal: 500 }], player: { ...player, cash: 602050 } };
    const request = { loan: { ...loan, asked: 1500 }, desk: { ...desk, legal: 2000, house: 2000 } };
    const primary = funded(subscribe({ ...request, room }));
    const after = clear(primary.remaining);
    expect(after.matches[0]?.fills).toEqual([{ buyer: 'player', price: 1.05, principal: 1000, consideration: 1050 }]);
    expect(after.remaining.player?.cash).toBe(0);
    const secondary = clear(room);
    expect(secondary.matches[0]?.fills).toMatchObject([{ buyer: 'player', consideration: 1050 }, { buyer: 1, principal: 500 }]);
    expect(subscribe({ ...request, room: secondary.remaining })).toEqual({
      funded: false, reason: 'Funding', remaining: secondary.remaining, desk: request.desk,
    });
    // In this ordering a second bank can replace the exhausted subscriber.
    const locked = { ...secondary.remaining, plans: [...secondary.remaining.plans, plan(2), plan(3)] };
    const attempt = funded(subscribe({ ...request, room: locked }));
    const retry = funded(subscribe({ ...request, room: locked, failed: new Set([instId(2)]) }));
    expect(attempt.delivery.match.fills[0]?.buyer).toBe(2);
    expect(retry.delivery.match.fills[0]?.buyer).toBe(3);
    expect(retry.remaining.player?.cash).toBe(0);
    expect(retry.remaining.batch?.sold).toEqual([{ bank: 0, book: ci, principal: 1500 }]);
    expect(clear(retry.remaining).matches[0]?.fills).toEqual([]);
    expect(review).toHaveBeenCalledTimes(2); // once in each independent ordering
  });

  it('respects the stressed monthly ceiling, each ticket and the last panel seat', () => {
    const { subscribe, plan, desk, loan } = fixture();
    const panel = { ...q.syndications.panel, members: 2, ticket: 500, monthly: 1201 };
    const request = { desk: { ...desk, legal: 2000, house: 2000 }, market: saleMarket(c, 0, 0.025),
      room: { plans: [{ ...plan(1), principal: 99 }, plan(2), plan(3)], player } };
    const take = (placed: number) => subscribe({ ...request, loan: { ...loan, coupon: 0.15, asked: 1000 + placed } }, panel);
    expect(funded(take(599)).delivery.match.fills).toMatchObject([{ buyer: 1, principal: 99 }, { buyer: 2, principal: 500 }]);
    const full = funded(take(600));
    expect(full.delivery.match.fills).toMatchObject([{ buyer: 2, principal: 500 }, { buyer: 3, principal: 100 }]);
    expect(full.desk.room).toBe(0);
    expect(take(601)).toMatchObject({ funded: false, reason: 'Panel' });
  });

  it('finds complete funding iff one of the possible pairs can cover every cent', () => {
    const { subscribe, plan, desk, loan } = fixture();
    const panel = { ...q.syndications.panel, members: 2, ticket: 200 };
    const cents = fc.integer({ min: 0, max: 300 });
    fc.assert(fc.property(cents, cents, cents, fc.integer({ min: 1, max: 400 }), (a, b, d, placed) => {
      const plans = [a, b, d].map((cash, i) => ({ ...plan(i + 1), cash }));
      const room = { player, plans };
      const result = subscribe({ room, desk: { ...desk, legal: 2000, house: 2000 }, loan: { ...loan, asked: 1000 + placed } }, panel);
      const pair = (x: number, y: number) => Math.min(x, 200) + Math.min(y, 200);
      expect(result.funded).toBe(Math.max(pair(a, b), pair(a, d), pair(b, d)) >= placed);
      if (!result.funded) {
        expect(result.remaining).toEqual(room);
        return;
      }
      expect(result.delivery.match.fills.length).toBeLessThanOrEqual(2);
      expect(result.delivery.match.fills.reduce((n, x) => n + x.consideration, 0)).toBe(placed);
      expect(result.remaining.plans.reduce((n, x) => n + x.cash, 0)).toBe(a + b + d - placed);
    }));
  });
});
