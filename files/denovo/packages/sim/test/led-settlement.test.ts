import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { accrueLoanInterest, beginLoanMonth, capitalize, cashBalance, checkBank, closePeriod, createPlayerBank,
  loanParams, NO_CYCLE, originateLoans, provideForLoans } from '../src/index';
import { settlePlayerPurchases } from '../src/bank/matched-book';
import { settlePlayerSales } from '../src/bank/matched-sales';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { cents } from '../src/core/money';
import { assembleDecisions } from '../src/game/decisions';
import { lockLoanOrders } from '../src/game/loan-orders';
import type { LeadMonth } from '../src/industry/led-loans';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures, RESULT_AT, RESULT_LINES } from '../src/industry/state';
import { engine, need, OFFICE, play, sign } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, ci = c.loans.findIndex(p => p.id === 'ci_term');
const office = c.loans.findIndex(p => p.id === OFFICE);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const { sheet, books } = model;
const read = (loan: number, balance: number, paying = balance > 0, rate = 0.12) => ({ loan, balance, paying, rate });
const servicingFee = 0.0025;
type Delivery = IndustrySettlement['deliveries'][number];

// A small par contract for exact event examples. Set the desk's terms
// separately from the actual coupon on the retained grid.
function delivery(loan = 7, product = ci, month = 0) {
  const lot = { owner: 'player' as const, agent: 1, material: loan, product, bucket: 0, tier: 2,
    cell: (product * c.tiers + 2) * c.credit.buckets, coupon: 0.12, remaining: 60,
    principal: 100000, whole: false, partial: 60000 };
  const listing = { lot, month, borrower: 'Oak ' + loan, grade: 2, right: 'part' as const, outside: false, monthlyLoss: 0 };
  const fills = [{ buyer: instId(0), principal: 60000, consideration: 60000, price: 1 }];
  return { match: { listing, fills, unfilled: 0 }, stock: lot.principal, remaining: lot.remaining,
    primary: { close: read(loan, 40000), agentFee: 0.005, servicingFee } };
}

function panel() {
  const state = createIndustryState(model, rates);
  const trace: IndustryAccrual[] = [];
  const runner = createIndustryMonth(model, undefined, r => trace.push(r));
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * books.length) };
  const rwa = (bank = 0) => runs.capital.measure(state, bank).riskWeightedAssets;
  const asset = (line: number, bank = 0) => Number(state.sheet[bank * sheet.count + line]);
  function open() {
    const month = state.creditMonths, slot = state.resultsAt;
    const opening = state.matched?.rights ?? [];
    runner.runOff(state, env);
    const tick = runner.open(state, env);
    tick.accrue(state);
    const settle = (deliveries: IndustrySettlement['deliveries'], receipts: IndustrySettlement['receipts'] = []) =>
      tick.settle(state, { month, catalog: c, deliveries, receipts, claims: new Map() });
    function reject(deliveries: IndustrySettlement['deliveries'], receipts: IndustrySettlement['receipts'] = []) {
      const before = structuredClone(state);
      const funds = tick.balances(0);
      expect(() => settle(deliveries, receipts)).toThrow();
      expect(state).toStrictEqual(before);
      expect(tick.balances(0)).toEqual(funds);
    }
    function close() {
      trace.length = 0;
      const net = model.banks.map((_, b) => tick.balances(b).pretax);
      const retained = model.banks.map((_, b) => asset(sheet.retainedEarnings, b));
      tick.close(state);
      expect(industryFailures(model, state)).toEqual([]);
      for (const r of trace) {
        const b = r.bank, at = (slot * model.count + b) * RESULT_LINES.length;
        expect(r.provision).toBeCloseTo(r.reserveChange + r.nco, 5);
        expect(r.tax).toBeCloseTo(Number(net[b]) * Number(model.rates.tax[b]), 6);
        expect(asset(sheet.retainedEarnings, b)).toBeCloseTo(Number(retained[b]) + r.net - r.dividends, 5);
        expect(state.results[at + RESULT_AT.netIncome]).toBe(Math.fround(r.net));
        expect(state.results[at + RESULT_AT.chargeOffs]).toBe(Math.fround(r.nco));
      }
    }
    function receipt(id: number, balance: number, paying: boolean, events: LeadMonth['events'] = []): LeadMonth {
      const loan = need(opening.find(x => x.loan.primary?.loan === id)).loan;
      return { id: loan.id, month, begin: need(loan.primary), close: read(id, balance, paying), events, servicingFee };
    }
    return { tick, settle, close, reject, receipt, opening };
  }
  function service(balance: number, paying: boolean, events: LeadMonth['events'] = []) {
    const step = open();
    const result = step.settle([], [step.receipt(7, balance, paying, events)]);
    step.close();
    return result;
  }
  function issue(...batch: Delivery[]) {
    const step = open(), result = step.settle(batch);
    step.close();
    return result;
  }
  return { state, open, service, issue, rwa, asset, runner, env };
}

describe('real participant books at 11a', () => {
  it('funds a complete par subscription from actual balances before any opening income', () => {
    const { state, open, asset, rwa } = panel();
    const plans = quarterlyLoanMarket(c, model, state, runs, 0, 'game', 1);
    const funded = subscribeLoan(c, model, state, runs, {
      month: 0, rates, market: saleMarket(c, 0, 0), mode: 'game',
      desk: { id: 1, month: 0, slots: 4, room: 6e9, legal: 1e9, house: 1e9, hold: 0.5, expires: 12, reason: '' },
      loan: { id: 7, made: 0, borrower: 'Oak', asked: 1e9, product: ci, tier: 2, health: 0,
        coupon: 0.12, remaining: 60, monthlyLoss: 0 }, book: { nextId: 7 },
      room: { plans, player: { cash: 1e9, principal: 1e9, perBorrower: 1e9 } },
    });
    if (!funded.funded) throw Error(funded.reason);
    const d = { ...funded.delivery, primary: { close: read(7, 500e6), servicingFee, agentFee: 0.005 } };
    const { tick, settle, reject, close } = open();
    const last = need(d.match.fills.at(-1));
    if (typeof last.buyer !== 'number') throw Error('No real participant');
    const at = last.buyer * sheet.count + sheet.cash, prior = Number(state.sheet[at]);
    state.sheet[at] = prior - tick.balances(last.buyer).cash + (last.consideration - 1) / 100;
    reject([d]);
    state.sheet[at] = prior;
    const book = books.findIndex(b => b.id === 'ci'), line = need(books[book]).line;
    const before = d.match.fills.map(({ buyer, principal }) => {
      if (typeof buyer !== 'number') throw Error('Unfunded');
      const bp = buyer * books.length + book;
      return { buyer, principal, bp, cash: tick.balances(buyer).cash, rwa: rwa(buyer),
        acl: Number(state.allowance[bp]), stock: asset(line, buyer) };
    });
    const pool = state.loans.balance.slice();
    const result = settle([d]);
    expect(result.issued[0]?.primary).toMatchObject({ fee: 2500000, row: { interest: 2500000, skim: 52083 } });
    expect(result.journal.reduce((n, r) => n + r.interest, 0)).toBe(2447917);
    expect(result.journal.reduce((n, r) => n + r.cash, 0)).toBe(-497552083);
    expect(state.loans.balance).toEqual(pool);
    for (const b of before) {
      const row = need(result.journal.find(r => r.bank === b.buyer));
      expect(row.spent).toBe(b.principal);
      expect(tick.balances(b.buyer).cash - b.cash).toBeCloseTo(row.cash / 100, 5);
      expect(rwa(b.buyer) - b.rwa).toBeCloseTo(b.principal / 100, 5);
      expect(asset(line, b.buyer) - b.stock).toBeCloseTo(b.principal / 100, 5);
      expect(Number(state.allowance[b.bp]) - b.acl).toBeCloseTo(b.principal / 400 * Number(state.allowanceRate[b.bp]), 5);
    }
    close();
  });

  it('pays the two endpoints, misses, cures and sells written-down collateral once', () => {
    const { issue, service, state } = panel();
    // On 60,000 the annual skim is 150. Half a month rounds to 6.
    expect(issue(delivery()).journal[0]).toMatchObject({ cash: -59706, interest: 294 });
    expect(service(40000, false).journal[0]).toMatchObject({ cash: 294, interest: 294 });
    expect(service(40000, false).journal[0]).toMatchObject({ cash: 0, interest: 0 });
    // 1,200 catch-up less 25 plus 294 at the paying endpoint.
    expect(service(40000, true, [{ loan: 7, kind: 'cured', before: 40000, amount: 0, months: 2,
      monthly: 0.01 }]).journal[0]).toMatchObject({ cash: 1469, interest: 1469 });
    expect(service(30000, true).journal[0]).toMatchObject({ cash: 15514, interest: 514 });
    service(30000, false);
    expect(service(21000, false, [{ loan: 7, kind: 'charged', before: 30000, amount: 9000 }])
      .journal[0]).toMatchObject({ cash: 0, nco: 13500 });
    expect(service(0, false, [{ loan: 7, kind: 'sold', before: 21000, amount: 21000 }])
      .journal[0]).toMatchObject({ cash: 31500, nco: 0, inKind: 0 });
    expect(state.matched).toBeUndefined();
  });

  it.each([0, 12000])('carries the liquidation state across unpaid closes after a %i write-down', loss => {
    const { state, open, service, issue, asset, rwa } = panel();
    issue(delivery(7, office));
    service(40000, false);
    const take = { loan: 7, kind: 'taken' as const, before: 40000, amount: 40000 };
    const first = open();
    first.reject([], [first.receipt(7, 0, false, [take])]);
    const left = 40000 - loss;
    first.settle([], [first.receipt(7, left, false, [{ ...take, kind: 'charged', amount: loss }])]);
    first.close();
    service(left, false);
    expect(state.matched?.rights[0]?.loan).toHaveProperty('liquidating', true);
    const final = open(), oreo = sheet.columns.indexOf('otherRealEstate');
    const price = left - 2000, short = { ...take, kind: 'charged' as const, before: left, amount: 2000 };
    const booked = { ...take, before: price, amount: price };
    final.reject([], [final.receipt(7, 0, false, [short, { ...booked, amount: price - 1 }])]);
    final.reject([], [final.receipt(7, 0, false, [short, { ...booked, kind: 'sold' }])]);
    const before = asset(oreo), cash = final.tick.balances(0).cash, risk = rwa();
    const result = final.settle([], [final.receipt(7, 0, false, [short, booked])]);
    expect(result.journal).toMatchObject([{ nco: 3000, cash: 0, interest: 0, fees: 0, inKind: price * 1.5 }]);
    expect(final.tick.balances(0).cash).toBe(cash);
    expect(asset(oreo) - before).toBe(price * 1.5 / 100);
    expect(rwa() - risk).toBeCloseTo(-30, 5);
    final.close();
    expect(asset(oreo) - before).toBe(price * 1.5 / 100);
    expect(state.matched).toBeUndefined();
  });
