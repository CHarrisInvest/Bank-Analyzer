import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { NO_CYCLE } from '../src/index';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { createBookConditions } from '../src/credit/conditions';
import { lockLoanMandates } from '../src/game/loan-mandates';
import { fundLoanTrades, type FundingRefusal } from '../src/industry/loan-funding';
import { industryLots } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryState, industryFailures, RESULT_AT, RESULT_LINES, RESULT_MONTHS } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE } from './syndication-fixture';

const catalog = engine.catalog;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const banks = ['Maple', 'Willow', 'Elm', 'Oak'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };
const { books, sheet } = model;
const ci = books.findIndex(b => b.id === 'ci'), product = catalog.loans.findIndex(p => p.id === 'ci_term');
const office = catalog.loans.findIndex(p => p.id === OFFICE);
const servicingFee = 0.0025;
type Delivery = IndustrySettlement['deliveries'][number];

function primary(id = 7, buyer = 1, face = 60000, p = product, month = 0): Delivery {
  const lot = { owner: 'player' as const, material: id, agent: 1, product: p, tier: 2, bucket: 0,
    cell: (p * catalog.tiers + 2) * catalog.credit.buckets, principal: face * 2, partial: face,
    coupon: 0.12, remaining: 60, whole: false };
  const listing = { lot, month, borrower: 'Birch', grade: 2, right: 'part' as const, outside: false, monthlyLoss: 0 };
  const fills = [{ buyer: instId(buyer), principal: face, consideration: face, price: 1 }];
  return { match: { listing, fills, unfilled: 0 }, stock: lot.principal, remaining: 60,
    primary: { close: { loan: id, balance: face, rate: 0.12, paying: true }, agentFee: 0.005, servicingFee } };
}

function panel() {
  const original = createIndustryState(model, rates);
  const trace: IndustryAccrual[] = [];
  const runner = createIndustryMonth(model, parts, row => trace.push(row));
  const runs = need(runner.runs);
  // A $100M shift into C&I makes bank zero a seller. The other
  // three have $2.5M C&I authority each and $4M quarterly cash.
  for (const k of [ci, books.findIndex(x => x.id === 'mortgage')]) {
    const line = need(books[k]).line, old = Number(original.sheet[line]);
    const next = old + (k === ci ? 100e6 : -100e6);
    original.sheet[line] = next;
    const width = original.loans.tiers * model.buckets;
    for (let i = k * width; i < (k + 1) * width; i++) original.loans.balance[i] = Number(original.loans.balance[i]) * (next / old);
  }
  const lock = need(lockLoanMandates(catalog, model, original, runs, {
    month: 0, mode: 'game', rates, market: saleMarket(catalog, 0, 0), conditions: createBookConditions(catalog.credit),
    material: { loans: [] }, player: { cash: 1e9, principal: 1e9, perBorrower: 1e9 },
  }));
  const opening = lock.attempt().room;
  function open(source = original, quarterEnd = false) {
    const state = structuredClone(source);
    const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd,
      loanOriginations: new Float64Array(model.count * books.length) };
    const month = state.creditMonths;
    runner.decide(state, rates);
    const tick = runner.open(state, env);
    tick.accrue(state);
    const order: IndustrySettlement = { month, catalog, claims: new Map(), deliveries: [], receipts: [] };
    function sale(price = 1.05, part = true): Delivery {
      const seller = need(opening.plans.find(p => p.bank === 0));
      const lots = industryLots(catalog, model, state, seller, ci, 0, new Map());
      const source = need(lots.find(l => l.partial >= 1e7));
      const principal = 5e6;
      const listing = { lot: { ...source, principal, partial: part ? principal : 0 }, month, borrower: 'Mill',
        right: part ? 'part' as const : 'whole' as const, outside: false, monthlyLoss: 0 };
      const fills = [{ buyer: instId(1), principal, price, consideration: Math.round(principal * price) }];
      return { match: { listing, fills, unfilled: 0 }, stock: 1e7, remaining: source.remaining };
    }
    function trade(deliveries: Delivery[], failed?: FundingRefusal[]) {
      return fundLoanTrades(model, state, tick, { ...order, deliveries }, opening, failed);
    }
    function setCash(bank: number, dollars: number) {
      const at = bank * sheet.count + sheet.cash;
      state.sheet[at] = Number(state.sheet[at]) - tick.balances(bank).cash + dollars;
    }
    function setCapital(bank: number, amount: number) {
      const delta = amount - tick.funding(state, bank).capital.totalCapital;
      const at = bank * sheet.count;
      const liabilities = at + sheet.columns.indexOf('otherLiabilities');
      state.sheet[at + sheet.retainedEarnings] = Number(state.sheet[at + sheet.retainedEarnings]) + delta;
      state.sheet[liabilities] = Number(state.sheet[liabilities]) - delta;
    }
    return { state, tick, order, sale, trade, setCash, setCapital };
  }
  return { original, lock, opening, trace, runs, open };
}

describe('AI authority on open and funded books', () => {
  it.each([true, false])('ties each pro forma to tax, quarterly payout, maturity and the final close, part=%s', part => {
    const { original, open, runs, trace } = panel();
    for (const back of [1, 2]) {
      const at = ((RESULT_MONTHS - back) * model.count + 1) * RESULT_LINES.length;
      original.results[at + RESULT_AT.netIncome] = back * 1e6;
    }
    const { state, tick, trade, sale } = open(original, true);
    expect(tick.balances(1).maturing).toBeCloseTo(1e7 / 3, 0);
    const before = structuredClone(state);
    const first = tick.funding(state, 1);
    expect(tick.funding(state, 1)).toStrictEqual(first);
    expect(state).toStrictEqual(before);
    const price = part ? 1.05 : 0.95;
    const batch = [sale(price, part), primary()];
    const saved = structuredClone(batch);
    const result = trade(batch);
    if (!result.funded) throw Error(JSON.stringify(result.refusals));
    expect(batch).toEqual(saved);
    const row = need(result.settlement.journal.find(x => x.bank === 1));
    // $600 primary accrues $3.00, the servicing fee on top of it. Gross
    // spending includes the secondary's premium or discount.
    expect(row.spent).toBe(5e6 * price + 60000);
    expect(row.cash).toBe(300 - row.spent);
    expect(state.matched?.positions[books.length + ci]?.basis).toBe(part ? 250000 : -250000);
    const snapshot = structuredClone(state);
    const projected = [0, 1].map(b => tick.funding(state, b));
    expect(state).toStrictEqual(snapshot);
    expect(trace).toEqual([]);
    const { pretax } = tick.balances(1);
    const funded = need(projected[1]);
    expect(funded.tax).toBeCloseTo(pretax * 3 / 14.9, 5);
    expect(funded.dividends).toBeCloseTo((3e6 + pretax - funded.tax) * Math.fround(0.4), 5);
    expect(funded.capital.allowance - first.capital.allowance)
      .toBeCloseTo(50600 * Number(state.allowanceRate[books.length + ci]) / 4, 5);
    expect(funded.capital.totalCapital - funded.capital.tier1).toBeCloseTo(0.0125 * funded.capital.riskWeightedAssets, 5);
    tick.close(state);
    expect(trace).toHaveLength(model.count);
    expect(industryFailures(model, state)).toEqual([]);
    projected.forEach((v, b) => {
      expect(v.capital).toEqual(runs.capital.measure(state, b));
      expect(v.capacity).toBe(runs.capacity(state, b, v.capital.totalAssets, false));
      expect(trace[b]).toMatchObject({ tax: v.tax, dividends: v.dividends, cash: v.cash, borrowing: v.owed });
    });
    expect(() => tick.funding(state, 1)).toThrow(/continuation/);
  });

  it('rejects gross purchases one cent short before seller cash or opening interest, then checks the cash floor separately', () => {
    const { open, trace } = panel();
    const { trade, setCash, sale, tick, state } = open();
    const deliveries = [sale(), primary(7, 0, 60000, office), primary(8, 0, 60000, office)];
    setCash(0, 1199.99);
    const before = structuredClone(state);
    expect(trade(deliveries)).toEqual({ funded: false, refusals: [
      { bank: 0, side: 'buy', stage: 'before', reason: 'cash' },
    ] });
    expect(state).toStrictEqual(before);
    setCash(0, 1201);
    expect(trade(deliveries)).toMatchObject({ funded: false, refusals: [{ bank: 0, reason: 'borrowing' }] });
    tick.discard();
    expect(trace).toEqual([]);
  });

  it('cannot spend the cash that the funded waterfall would have to borrow back', () => {
    const { open, trace } = panel();
    const { tick, state, trade, setCash } = open();
    // Solve for exactly $1M spare after the existing 2% cash floor.
    const current = tick.balances(1).cash;
    const { capital, tax } = tick.funding(state, 1);
    const spare = current - tax - 0.02 * capital.totalAssets;
    setCash(1, current - (spare - 1e6) / 0.98);
    expect(tick.funding(state, 1).borrowed).toBe(0);
    expect(tick.balances(1).cash).toBeGreaterThan(2e6);
    expect(trade([primary(7, 1, 200e6)])).toEqual({ funded: false, refusals: [
      { bank: 1, side: 'buy', stage: 'funded', reason: 'borrowing' },
    ] });
    expect(tick.funding(state, 1).borrowed).toBeGreaterThan(0);
    expect(trace).toEqual([]);
    tick.discard();
  });

  it('restores temporary funding writes even if the collateral calculation throws', () => {
    const { open, runs, trace } = panel();
    const { tick, state } = open();
    const before = structuredClone(state);
    const capacity = vi.spyOn(runs, 'capacity').mockImplementationOnce(() => { throw Error('interrupted'); });
    expect(() => tick.funding(state, 1)).toThrow(/interrupted/);
    capacity.mockRestore();
    expect(state).toStrictEqual(before);
    expect(trace).toEqual([]);
    const view = tick.funding(state, 1);
    tick.close(state);
    expect(runs.capital.measure(state, 1)).toEqual(view.capital);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it('replaces a failed commitment with full backing from the same opening', () => {
    const { original, open, lock, runs, trace } = panel();
    const before = structuredClone(original);
    const attempt = (failures: FundingRefusal[]) => {
      const funded = subscribeLoan(catalog, model, original, runs, {
        ...lock.attempt(), failed: new Set(failures.map(f => f.bank)), fee: 0.005,
        desk: { month: 0, id: 1, slots: 4, room: 6e9, legal: 1e9, house: 1e9, hold: 0.5, expires: 12, reason: '' },
        book: { nextId: 7 }, loan: { id: 7, borrower: 'Ash', asked: 1e9, made: 0, product, tier: 2, health: 0,
          coupon: 0.12, remaining: 60, monthlyLoss: 0 },
      });
      if (!funded.funded) throw Error(funded.reason);
      return { ...funded.delivery, primary: { close: { loan: 7, balance: 500e6, paying: true, rate: 0.12 },
        agentFee: 0.005, servicingFee } };
    };
    const first = attempt([]);
    const a = open();
    a.setCash(1, 2499999.99);
    const failed = a.trade([first]);
    if (failed.funded) throw Error('Expected funding failure');
    expect(failed.refusals).toEqual([{ bank: 1, side: 'buy', stage: 'before', reason: 'cash' }]);
    a.tick.discard();
    const b = open();
    expect(b.trade([first], failed.refusals)).toMatchObject({ funded: false, refusals: [{ bank: 1, reason: 'failed' }] });
    const result = b.trade([attempt(failed.refusals)], failed.refusals);
    if (!result.funded) throw Error(JSON.stringify(result.refusals));
    expect(result.settlement.journal.map(r => [r.bank, r.spent])).toEqual([[2, 250e6], [3, 250e6]]);
    expect(result.settlement.issued[0]?.primary?.fee).toBe(2500000);
    expect(original).toStrictEqual(before);
    expect(trace).toEqual([]);
    b.tick.close(b.state);
    expect(trace).toHaveLength(model.count);
    expect(industryFailures(model, b.state)).toEqual([]);
  });

  it.each([1000, 10000])('checks capital on the actual funded basis with $%i initial total-ratio headroom', room => {
    const { open, runs, trace } = panel();
    const { tick, state, setCapital, trade, sale } = open();
    const rwa = tick.funding(state, 1).capital.riskWeightedAssets;
    setCapital(1, rwa / 10 + room);
    const prior = tick.funding(state, 1).capital;
    expect(prior.totalCapital).toBeCloseTo(rwa / 10 + room, 4);
    expect(prior.category).toBe('wellCapitalized');
    const result = trade([sale()]);
    const after = tick.funding(state, 1).capital;
    // $52,500 of C&I carrying value replaces cash or investments.
    // Even replacing 30%-weighted securities consumes over $1,000.
    expect(after.riskWeightedAssets - rwa).toBeGreaterThan(35000);
    if (room === 1000) {
      expect(result).toEqual({ funded: false, refusals: [
        { bank: 1, side: 'buy', stage: 'funded', reason: 'category' },
      ] });
      expect(after.totalRatio).toBeLessThan(0.1);
      expect(trace).toEqual([]);
      tick.discard();
    } else {
      expect(result.funded).toBe(true);
      tick.close(state);
      expect(runs.capital.measure(state, 1)).toEqual(after);
      expect(after.totalRatio).toBeGreaterThan(0.1);
    }
  });

  it('keeps servicing due when current restrictions bar new positions, including on a failed attempt', () => {
    const { open, opening, trace } = panel();
    const first = open();
    const result = first.trade([primary()]);
    if (!result.funded) throw Error('Expected a placed credit');
    first.tick.close(first.state);
    const loan = need(first.state.matched?.rights[0]?.loan);
    const begin = need(loan.primary);
    const receipt = { id: loan.id, month: 1, begin, close: { ...begin, balance: 30000 }, events: [], servicingFee };
    const room = { ...opening, exposure: [{ buyer: instId(1), borrower: 'Birch', principal: 60000 }] };
    const pending = primary(8, 1, 60000, product, 1);
    const short = open(first.state);
    short.setCash(1, 599.99);
    expect(fundLoanTrades(model, short.state, short.tick, { ...short.order, deliveries: [pending], receipts: [receipt] }, room))
      .toMatchObject({ funded: false, refusals: [{ bank: 1, reason: 'cash' }] });
    short.tick.discard();
    const a = open(first.state);
    a.state.enforcement[1] = 1;
    const refused = fundLoanTrades(model, a.state, a.tick,
      { ...a.order, deliveries: [pending], receipts: [receipt] }, room);
    expect(refused).toMatchObject({ funded: false, refusals: [{ bank: 1, reason: 'enforcement' }] });
    a.tick.discard();
    const b = open(first.state);
    b.state.enforcement[1] = 1;
    const paid = fundLoanTrades(model, b.state, b.tick, { ...b.order, receipts: [receipt] }, room);
    if (!paid.funded) throw Error('Existing service was refused');
    // $300 principal paid plus $4.50 interest. The $0.09 for servicing is the borrower's.
    expect(paid.settlement.journal[0]).toMatchObject({ bank: 1, spent: 0, interest: 450, cash: 30450 });
    expect(trace).toHaveLength(model.count);
    b.tick.close(b.state);
    expect(trace).toHaveLength(2 * model.count);
    expect(industryFailures(model, b.state)).toEqual([]);
  });

  it('shares the name ceiling across purchases even if prior principal is due back now', () => {
    const { open, opening } = panel();
    const a = open();
    // Two old credits, each with $5M placed. Supply their titles as
    // history, independently of the current quarterly mandate.
    a.tick.settle(a.state, { ...a.order, deliveries: [primary(7, 1, 500e6), primary(8, 1, 500e6)] });
    a.tick.close(a.state);
    const { tick, state, order, setCapital } = open(a.state);
    const exposure = [{ buyer: instId(1), borrower: 'Birch', principal: 1e9 }];
    const receipts = need(state.matched).rights.map(({ loan }) => {
      const begin = need(loan.primary);
      return { id: loan.id, month: 1, begin, close: { ...begin, balance: 0, paying: false }, events: [], servicingFee };
    });
    const deliveries = [primary(9, 1, 60000, product, 1), primary(10, 1, 60000, product, 1)];
    const batch = { ...order, deliveries, receipts };
    expect(() => fundLoanTrades(model, state, tick, batch, opening)).toThrow(/authority/);
    setCapital(1, (10e6 + 1200 - 0.01) / 0.15);
    expect(tick.funding(state, 1).capital.category).toBe('wellCapitalized');
    expect(fundLoanTrades(model, state, tick, batch, { ...opening, exposure })).toEqual({
      funded: false, refusals: [{ bank: 1, side: 'buy', stage: 'before', reason: 'borrower' }],
    });
    tick.discard();
  });

  it('reports both sides in bank order and distinguishes an overdrawn lock or stale delivery', () => {
    const { open, opening } = panel();
    const { tick, state, sale, trade } = open();
    const secondary = sale();
    expect(() => trade([secondary, secondary])).toThrow(/authority/);
    expect(() => trade([primary(7, 1, 250e6), primary(8, 1, 1)])).toThrow(/authority/);
    expect(() => trade([primary(7, 1, 1, product, 1)])).toThrow(/authority/);
    expect(() => tick.funding(structuredClone(state), 0)).toThrow(/continuation/);
    const before = structuredClone(opening);
    for (const [key, reason] of [['marketed', 'marketed'], ['runMonths', 'run'], ['emergency', 'emergency'],
      ['closed', 'closed'], ['enforcement', 'enforcement']] as const) {
      const old = Number(state[key][0]);
      state[key][0] = 1;
      state[key][1] = 1;
      expect(trade([secondary])).toEqual({ funded: false, refusals: [
        { bank: 0, stage: 'before', side: 'sell', reason }, { bank: 1, stage: 'before', side: 'buy', reason },
      ] });
      state[key][0] = old;
      state[key][1] = old;
    }
    expect(opening).toStrictEqual(before);
    tick.discard();
  });

  it('rechecks pledged room without relying on the legacy emergency flag', () => {
    const { open } = panel();
    const { tick, state, sale, trade } = open();
    const secondary = sale();
    const at = sheet.columns.indexOf('fhlbAdvances');
    state.sheet[at] = 800e6;
    const preview = tick.funding(state, 0);
    expect(preview.emergency).toBe(0);
    expect(preview.capacity).toBeLessThan(preview.owed);
    expect(trade([secondary])).toEqual({ funded: false, refusals: [
      { bank: 0, stage: 'before', side: 'sell', reason: 'collateral' },
    ] });
    tick.discard();
  });

  it('measures current CRE against capital even with an unspent opening order', () => {
    const { open } = panel();
    const { tick, state, trade } = open();
    // Same assets, much more office exposure since the lock.
    const mortgage = sheet.count + sheet.columns.indexOf('loanMortgage');
    const property = sheet.count + sheet.columns.indexOf('loanCreOffice');
    state.sheet[property] = Number(state.sheet[property]) + 285e6;
    state.sheet[mortgage] = Number(state.sheet[mortgage]) - 285e6;
    const preview = tick.funding(state, 1);
    expect(preview.capital.category).toBe('wellCapitalized');
    expect(trade([primary(7, 1, 60000, office)])).toMatchObject({
      funded: false, refusals: [{ bank: 1, stage: 'before', reason: 'cre' }],
    });
    tick.discard();
  });
});
