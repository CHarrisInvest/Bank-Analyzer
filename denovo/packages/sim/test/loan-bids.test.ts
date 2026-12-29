import { bankConfig as q } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { createPlayerBank } from '../src/bank/bank';
import { playerLots } from '../src/bank/loan-inventory';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { clearLoanBids, loanQuote, type LoanAuction, type LoanListing, type SignedLoanOrders } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket, type BankOrders, type LoanLot } from '../src/industry/loan-market';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog, month = 3;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const market = saleMarket(c, 0, 0);
const listing = (lot: LoanLot, right: LoanListing['right'] = 'whole'): LoanListing =>
  ({ month, lot, borrower: 'Maple', right, monthlyLoss: 0, outside: false });

function marketOf(book = 'ci', pooled = true) {
  const banks = ['Alder', 'Elm', 'Ash', 'Willow'].map((name) => ({ ...need(FIXTURE_BANKS[0]), name }));
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture({ banks }), industryCreditParts(q), pooled);
  const s = createIndustryState(model, rates);
  const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const target = model.books.findIndex((x) => x.id === book);
  // Two sellers shift $100M of mortgages to the named book. The two
  // unaltered peers have positive appetite and $4M each to spend.
  for (const b of [0, 3]) for (const name of [book, 'mortgage']) {
    const k = model.books.findIndex((x) => x.id === name);
    const pos = b * model.sheet.count + need(model.books[k]).line;
    const before = Number(s.sheet[pos]);
    const after = before + (name === book ? 1 : -1) * 100e6;
    s.sheet[pos] = after;
    const width = model.buckets * s.loans.tiers;
    const start = (b * model.books.length + k) * width;
    for (let i = start; i < start + width; i++) s.loans.balance[i] = Number(s.loans.balance[i]) * (after / before);
  }
  expect(industryFailures(model, s)).toEqual([]);
  const plans = quarterlyLoanMarket(c, model, s, runs, month, 'game', 1);
  const plan = (b: number) => need(plans.find((p) => p.bank === b));
  const lots = (b: number) => industryLots(c, model, s, plan(b), target, month, new Map());
  const lot = need(lots(0)[0]);
  const input: LoanAuction = { month, rates, market, room: { plans }, listings: [listing(lot)], claims: new Map() };
  const clear = (changes: Partial<LoanAuction> = {}) => clearLoanBids(c, model, s, runs, { ...input, ...changes });
  return { model, s, plan, lots, target, input, lot, clear };
}

function cap(plan: BankOrders, buy: number) {
  return { ...plan, orders: plan.orders.map((o) => ({ ...o, buy: Math.min(buy, o.buy) })) };
}

describe('07 §11 bids from existing stock', () => {
  it('prices the term, credit tier, coupon, stress, loss and servicing against a hand calculation', () => {
    const { model, lot } = marketOf();
    const x = listing({ ...lot, coupon: 0.075, remaining: 60, tier: 2 });
    const normal = loanQuote(c, model, x, rates, market);
    // Five-year Treasury 4%, C&I spread 275bp. CPR 10%, 60 months.
    const life = 1 / (2 / 5 + 12 * (1 - 0.9 ** (1 / 12)));
    expect(normal.life).toBeCloseTo(life, 10);
    expect(normal.yieldRate).toBeCloseTo(0.0675, 12);
    expect(normal.reserve).toBeCloseTo(1 + 0.0075 * life - 0.02, 10);
    expect(normal.price(-1)).toBeCloseTo(1 + 0.0125 * life - 0.02, 10);
    const thin = loanQuote(c, model, { ...x, monthlyLoss: normal.ordinary + 0.001, right: 'part' },
      rates, saleMarket(c, 0, 0.025));
    expect(thin.price(0)).toBeCloseTo(1 + 0.005 * life - 0.04 - 1.5 * 0.012 * life, 10);
    expect(loanQuote(c, model, listing({ ...x.lot, tier: 3 }), rates, market).reserve).toBeCloseTo(0.98, 10);
    expect(loanQuote(c, model, { ...x, monthlyLoss: 1 }, rates, market).reserve).toBe(0.5);
  });

  it.each([true, false])('takes the highest bid then reallocates the residue, pooled=%s', (pooled) => {
    const { clear, s, input, lot, model, plan } = marketOf('ci', pooled);
    s.loanPosture[2] = -1;
    const room = { plans: [plan(0), cap(plan(1), 8500), cap(plan(2), 3000)] };
    const before = structuredClone({ s, input, room });
    const { matches, remaining } = clear({ room });
    const quote = loanQuote(c, model, listing(lot), rates, market);
    const fills = need(matches[0]).fills;
    expect(fills).toEqual([{ buyer: 2, principal: 3000, consideration: Math.round(3000 * quote.price(-1)), price: quote.price(-1) },
      { buyer: 1, principal: 8500, consideration: Math.round(8500 * quote.reserve), price: quote.reserve }]);
    expect(matches[0]?.unfilled).toBe(lot.principal - 11500);
    expect(remaining.plans[0]?.saleRoom).toBe(plan(0).saleRoom - 11500);
    expect(remaining.plans[1]?.cash).toBe(400e6 - need(fills[1]).consideration);
    expect({ s, input, room }).toEqual(before);
    for (const fail of ['withdraw', 'closed', 'cash', 'enforcement', 'runMonths'] as const) {
      const copy = structuredClone(s);
      if (fail === 'cash') s.sheet[2 * model.sheet.count + model.sheet.cash] = 0;
      else if (fail !== 'withdraw') s[fail][2] = 1;
      const failed = fail === 'withdraw' ? new Set([instId(2)]) : new Set<never>();
      const next = clear({ room, failed });
      expect(next.matches[0]?.fills).toEqual(fills.slice(1));
      expect(next.remaining.plans[2]?.cash).toBe(plan(2).cash);
      Object.assign(s, copy);
    }
  });

  it('breaks equal bids by id, accepts the outside bid only on an offered whole and keeps a part with no match', () => {
    const { clear, lot, s, plan } = marketOf();
    const room = { plans: [plan(0), cap(plan(1), 2), cap(plan(2), 1)] };
    const whole = { ...listing(lot), outside: true };
    const match = need(clear({ listings: [whole], room }).matches[0]);
    expect(match.fills.map((x) => [x.buyer, x.principal])).toEqual([[1, 2], [2, 1], ['outside', lot.principal - 3]]);
    expect(match.unfilled).toBe(0);
    expect(clear({ listings: [listing(lot, 'part')], room }).matches[0]?.unfilled).toBe(lot.partial - 3);
    s.loanPosture[1] = 1;
    s.loanPosture[2] = 1;
    expect(clear({ listings: [listing(lot, 'part')], room }).matches[0]?.fills).toEqual([]);
    expect(clear({ listings: [whole], room }).matches[0]?.fills).toMatchObject([{ buyer: 'outside' }]);
    expect(clear({ room: { plans: [plan(0)] } }).matches[0]?.fills).toEqual([]);
  });

  it('shares cash at the lock even when less than the quarter authority and batches arrive separately', () => {
    const { clear, lots, model, s, plan } = marketOf();
    const a = listing(need(lots(0)[0])), b = listing(need(lots(3)[0]));
    s.sheet[model.sheet.count + model.sheet.cash] = 10;
    const room = { plans: [plan(0), plan(1), plan(3)] };
    const first = clear({ room, listings: [a] });
    const next = clear({ room: first.remaining, listings: [a, b] });
    const paid = need(first.matches[0]?.fills[0]).consideration;
    expect(paid).toBeGreaterThanOrEqual(999);
    const total = next.matches.flatMap((m) => m.fills).reduce((n, f) => n + f.consideration, paid);
    expect(total).toBeLessThanOrEqual(1000);
    expect(next.matches[0]?.fills).toEqual([]);
    expect(next.remaining.plans[1]?.cash).toBe(400e6 - total);
    const later = clear({ month: 4, listings: [{ ...b, month: 4 }], room: next.remaining });
    expect(later.matches[0]?.fills.length).toBe(1);
  });

  it('shares borrower exposure across sellers, CRE and principal across names and order room across batches', () => {
    const { clear, lots, plan } = marketOf('creOffice');
    const a = listing(need(lots(0)[0]), 'part'), b = listing(need(lots(3)[0]), 'part');
    for (const [principal, creRoom, buy, expected] of [[17, 20, 23, 17], [20, 15, 23, 15], [17, 20, 12, 12]] as const) {
      const room = { plans: [plan(0), { ...cap(plan(1), buy), perBorrower: 13, principal, creRoom }, plan(3)],
        exposure: [{ buyer: instId(1), borrower: 'Maple', principal: 6 }] };
      const first = clear({ room, listings: [a] });
      expect(first.matches[0]?.fills).toMatchObject([{ principal: 7 }]);
      expect(clear({ room: first.remaining, listings: [b] }).matches[0]?.fills).toEqual([]);
      const later = clear({ room: first.remaining, listings: [{ ...b, borrower: 'Birch' }] });
      expect(later.matches[0]?.fills).toMatchObject([{ principal: expected - 7 }]);
      expect(later.remaining.plans[1]).toMatchObject({ creRoom: creRoom - expected, principal: principal - expected });
    }
  });

  it('rejects stale stock, expiry, duplicate dispositions, claims, forged directions and invalid cents', () => {
    const { clear, lot, plan } = marketOf();
    const x = listing(lot);
    for (const bad of [{ coupon: 0 }, { principal: lot.principal + 1 }, { owner: instId(1) }]) {
      expect(clear({ listings: [listing({ ...lot, ...bad })] }).matches[0]?.fills).toEqual([]);
    }
    expect(clear({ listings: [{ ...x, month: 2 }] }).matches[0]?.fills).toEqual([]);
    expect(clear({ claims: new Map([[lot.cell, new Map([[lot.tier, 1e12]])]]) }).matches[0]?.fills).toEqual([]);
    expect(clear({ month: 6, listings: [{ ...x, month: 6 }] }).matches[0]?.fills).toEqual([]);
    expect(() => clear({ listings: [x, { ...x, right: 'part' }] })).toThrow();
    expect(() => clear({ room: { plans: [plan(1), plan(1)] } })).toThrow();
    const order = need(plan(1).orders[0]);
    expect(() => clear({ room: { plans: [{ ...plan(1), orders: [{ ...order, buy: 1, sell: 1 }] }] } })).toThrow();
    for (const cash of [-1, 0.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => clear({ room: { plans: [{ ...plan(1), cash }] } })).toThrow();
    }
  });
});

describe('signed authority and funded purchases', () => {
  it.each(['sell', 'participate', 'pool'] as const)('rechecks a player %s against actual playerLots and leaves no implied authority', (action) => {
    const { clear, plan } = marketOf();
    const bank = createPlayerBank(c, 'Fixture'), { material, grid } = bank.loans;
    const product = c.loans.findIndex((p) => p.id === 'ci_term'), tier = 2;
    const cell = (product * grid.tiers + tier) * grid.buckets;
    grid.balance[cell] = 10000;
    grid.coupon[cell] = 0.1;
    grid.remTerm[cell] = 36;
    if (action !== 'pool') material.loans.push({ id: 1, product, tier, made: 1, cohort: 0, borrower: 'Maple',
      lent: 10000, balance: 10000, share: 1, participated: 0, stage: -1, health: 0, cover: 1, rating: 2,
      reviewed: 0, watch: false, secured: false, modified: false, exit: false, loanToValue: 0, debtService: 0,
      industry: 0, county: 0, lead: '' });
    const sales = { state: { bank, meta: { monthIndex: month } }, instructions: {
      loanActions: action === 'pool' ? [] : action === 'sell' ? [{ loan: 1, action } as const] : [{ loan: 1, action, share: 0.5 } as const],
      poolSales: action === 'pool' ? [{ kind: 'paying', product, share: 1 } as const] : [],
    }, reserved: new Map<number, number>() };
    const lot = need(playerLots(c, sales.state, sales.instructions, sales.reserved)[0]);
    const x = { ...listing(lot, action === 'participate' ? 'part' : 'whole'), grade: 2 };
    const signed: SignedLoanOrders = { month, sales, purchases: [], offers: [], review: () => 'accept' };
    const room = { plans: [cap(plan(1), 2000), plan(2)] };
    const sell = (auth?: SignedLoanOrders) => clear({ room, listings: [x], ...(auth && { signed: auth }) });
    expect(sell().matches[0]?.fills).toEqual([]);
    expect(sell({ ...signed, month: month - 1 }).matches[0]?.fills).toEqual([]);
    const fills = need(sell(signed).matches[0]).fills;
    expect(fills.map((f) => [f.buyer, f.principal])).toEqual(action === 'sell' ? [[2, 10000]] :
      action === 'pool' ? [[1, 2000], [2, 8000]] : [[1, 2000], [2, 3000]]);
    grid.balance[cell] = 0;
    if (action === 'pool') expect(sell(signed).matches[0]?.fills).toEqual([]);
    else expect(() => sell(signed)).toThrow();
  });

  it.each(['whole', 'part'] as const)('binds a signed %s to the displayed seller, terms, quantity and month', (right) => {
    const { clear, lot, plan } = marketOf();
    const x = listing(lot, right);
    const room = { plans: [plan(0)], player: { cash: 601050, principal: 5000, perBorrower: 5000 } };
    const review = vi.fn(() => 'accept' as const);
    const order = { offer: 1, amount: 5000, diligence: 1 };
    const offer = { id: 1, listing: x, amount: 5000, price: 1.05, expires: month };
    const signed = { month, purchases: [order], offers: [offer], review };
    const take = (auth: SignedLoanOrders) => clear({ listings: [x], room, signed: auth });
    for (const changed of [{ purchases: [] }, { month: month - 1 }, { offers: [] },
      { offers: [{ ...offer, listing: { ...x, borrower: 'Other' } }] },
      { offers: [{ ...offer, listing: { ...x, month: month - 1 }, expires: month - 1 }] }]) {
      expect(take({ ...signed, ...changed }).matches[0]?.fills).toEqual([]);
    }
    expect(() => take({ ...signed, purchases: [order, order] })).toThrow();
    expect(() => take({ ...signed, purchases: [{ ...order, amount: 5001 }] })).toThrow();
    expect(review).not.toHaveBeenCalled();
    const first = take(signed);
    expect(first.matches[0]).toMatchObject({ look: { cost: 600000, declined: false },
      fills: [{ buyer: 'player', principal: 1000, consideration: 1050 }] });
    expect(first.remaining.player).toEqual({ cash: 0, principal: 4000, perBorrower: 5000 });
    expect(clear({ signed, room: first.remaining, listings: [x] }).matches[0]?.fills).toEqual([]);
    expect(review).toHaveBeenCalledTimes(1);
  });

  it('reserves a funded look before limiting principal, including a decline or zero fill', () => {
    const { clear, lot, plan } = marketOf();
    const x = listing(lot, 'part');
    const review = vi.fn((): 'accept' | 'decline' => 'decline');
    const signed = { month, purchases: [{ offer: 1, amount: 1000, diligence: 1 }], review,
      offers: [{ id: 1, listing: x, amount: 1000, price: 1.05, expires: month }] };
    const take = (cash: number) => clear({ listings: [x], signed, room: {
      plans: [plan(0), cap(plan(1), 3000)], player: { cash, principal: 1000, perBorrower: 1000 } } });
    const short = take(599999);
    expect(short.remaining.player?.cash).toBe(599999);
    expect(review).not.toHaveBeenCalled();
    const declined = take(700000);
    expect(declined.matches[0]).toMatchObject({ look: { declined: true, cost: 600000 },
      fills: [{ buyer: 1, principal: 3000 }] });
    expect(declined.remaining.player?.cash).toBe(100000);
    review.mockReturnValue('accept');
    const empty = take(600000);
    expect(empty.matches[0]).toMatchObject({ look: { declined: false, cost: 600000 },
      fills: [{ buyer: 1, principal: 3000 }] });
    expect(empty.remaining.player?.cash).toBe(0);
    expect(review).toHaveBeenCalledTimes(2);
  });

  it('conserves the signed maximum, seller room, cash and every face cent under permutations', () => {
    const { clear, plan, lots } = marketOf();
    const listings = [listing(need(lots(0)[0])), listing(need(lots(3)[0]), 'part')];
    const offers = listings.map((listing, at) => ({ listing, amount: 10000, id: at + 1, expires: month, price: 1.05 }));
    const signed: SignedLoanOrders = { month, purchases: [2, 1].map((offer) => ({ offer, amount: 10000, diligence: 0 })),
      offers, review: () => 'accept' };
    const limit = fc.integer({ min: 0, max: 25000 });
    fc.assert(fc.property(limit, limit, limit, limit, (cash, principal, perBorrower, buy) => {
      const room = { plans: [plan(0), cap(plan(1), buy), plan(3)], player: { cash, principal, perBorrower } };
      const a = clear({ listings, room, signed });
      const b = clear({ listings: [...listings].reverse(), signed: { ...signed, offers: [...offers].reverse() },
        room: { ...room, plans: room.plans.map((p) => ({ ...p, orders: [...p.orders].reverse() })).reverse() } });
      expect(a).toEqual(b);
      let paid = 0, purchased = 0, other = 0;
      for (const m of a.matches) {
        const face = m.listing.right === 'whole' ? m.listing.lot.principal : m.listing.lot.partial;
        const sold = m.fills.reduce((n, f) => n + f.principal, 0);
        expect(sold + m.unfilled).toBe(face);
        const seller = Number(m.listing.lot.owner);
        expect(need(a.remaining.plans.find((p) => p.bank === seller)).saleRoom + sold).toBe(plan(seller).saleRoom);
        for (const f of m.fills) if (f.buyer === 'player') {
          expect(f.principal).toBeLessThanOrEqual(10000);
          expect(f.consideration).toBe(Math.floor((105 * f.principal + 50) / 100));
          purchased += f.principal;
          paid += f.consideration;
        } else other += f.principal;
      }
      expect(purchased).toBeLessThanOrEqual(Math.min(principal, perBorrower));
      expect(other).toBeLessThanOrEqual(buy);
      expect(paid).toBeLessThanOrEqual(cash);
      expect(a.remaining.player).toEqual({ cash: cash - paid, principal: principal - purchased, perBorrower });
    }));
  });
});
