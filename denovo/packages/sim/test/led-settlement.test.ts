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
      month: 0, rates, market: saleMarket(c, 0, 0), mode: 'game', fee: 0.005,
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
    expect(result.issued[0]?.primary).toMatchObject({ fee: 2500000, row: { interest: 2552083, skim: 52083 } });
    expect(result.journal.reduce((n, r) => n + r.interest, 0)).toBe(2500000);
    expect(result.journal.reduce((n, r) => n + r.cash, 0)).toBe(-497500000);
    expect(state.loans.balance).toEqual(pool);
    for (const b of before) {
      const row = need(result.journal.find(r => r.bank === b.buyer));
      expect(row.spent).toBe(b.principal);
      expect(tick.balances(b.buyer).cash - b.cash).toBeCloseTo(row.cash / 100, 5);
      expect(rwa(b.buyer) - b.rwa).toBeCloseTo(0.95 * b.principal / 100, 5);
      expect(asset(line, b.buyer) - b.stock).toBeCloseTo(b.principal / 100, 5);
      expect(Number(state.allowance[b.bp]) - b.acl).toBeCloseTo(b.principal / 400 * Number(state.allowanceRate[b.bp]), 5);
    }
    close();
  });

  it('pays the two endpoints, misses, cures and sells written-down collateral once', () => {
    const { issue, service, state } = panel();
    // Half a month at 12% on 60,000. The agent's 25 bp is the borrower's to pay on top.
    expect(issue(delivery()).journal[0]).toMatchObject({ cash: -59700, interest: 300 });
    expect(service(40000, false).journal[0]).toMatchObject({ cash: 300, interest: 300 });
    expect(service(40000, false).journal[0]).toMatchObject({ cash: 0, interest: 0 });
    // 1,200 catch-up plus 300 at the paying endpoint.
    expect(service(40000, true, [{ loan: 7, kind: 'cured', before: 40000, amount: 0, months: 2,
      interest: 800 }]).journal[0]).toMatchObject({ cash: 1500, interest: 1500 });
    expect(service(30000, true).journal[0]).toMatchObject({ cash: 15525, interest: 525 });
    service(30000, false);
    expect(service(21000, false, [{ loan: 7, kind: 'charged', before: 30000, amount: 9000 }])
      .journal[0]).toMatchObject({ cash: 0, nco: 13500 });
    expect(service(0, false, [{ loan: 7, kind: 'sold', before: 21000, amount: 21000 }])
      .journal[0]).toMatchObject({ cash: 31500, nco: 0, inKind: 0 });
    expect(state.matched).toBeUndefined();
  });

  it('requires an actual modification to resume payment without a cash cure', () => {
    const { open, issue, service } = panel();
    issue(delivery());
    service(40000, false);
    const step = open(), receipt = step.receipt(7, 40000, true);
    step.reject([], [receipt]);
    const result = step.settle([], [{ ...receipt, restructured: true }]);
    expect(result.journal[0]).toMatchObject({ interest: 300, cash: 300, nco: 0 });
    step.close();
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

  it('collects two simultaneous workout notes through their distinct final installments', () => {
    const { state, open, issue } = panel();
    const result = issue(delivery(8, office), delivery(7, office));
    expect(result.issued.map(s => s.primary?.credit.loan)).toEqual([7, 8]);
    const miss = open();
    miss.settle([], [7, 8].map(id => miss.receipt(id, 40000, false)));
    miss.close();
    const workout = open();
    const booked = workout.settle([], [8, 7].map(id => workout.receipt(id, 30000, true,
      [{ loan: id, kind: 'forgiven', amount: 10000, before: 40000, back: 3000 }])));
    expect(booked.journal[0]?.nco).toBe(30000);
    expect(booked.serviced.map(s => s.rows[1]?.claims)).toEqual([4500, 4500]);
    workout.close();
    let total = 0;
    for (let age = 1; age <= 24; age++) {
      const step = open();
      const payments = [8, 7].map(id => step.receipt(id, 0, false));
      const current = step.settle([], payments);
      // Each 3,000-cent retained note pays 18 × 157 then 174.
      // 150% of cumulative payments gives 235,236 alternately,
      // then 261 cents per note. A pooled 6,000 would pay 315.
      const paid = age < 6 ? 0 : age === 24 ? 522 : age % 2 === 0 ? 470 : 472;
      total += paid;
      expect(current.journal[0]?.nco).toBe(0 - paid);
      if (age > 1) expect(current.journal[0]?.cash).toBe(paid);
      expect(current.serviced.map(s => s.closed)).toEqual([age === 24, age === 24]);
      step.close();
    }
    expect(total).toBe(9000);
    expect(state.matched).toBeUndefined();
  });

  it('rejects altered terms, missing marks, invalid receipts and a repeated material id without writing', () => {
    const { open } = panel(), d = delivery();
    const first = open(), { match, primary } = d;
    const { listing } = match;
    const bare = { match, stock: d.stock, remaining: d.remaining };
    first.reject([bare]);
    first.reject([d, d]);
    first.reject([{ ...d, primary: { ...primary, servicingFee: 0.0024 } }]);
    first.reject([{ ...d, primary: { ...primary, agentFee: 0.051 } }]);
    first.reject([{ ...d, primary: { ...primary, close: read(7, 39999) } }]);
    first.reject([{ ...d, match: { ...match, listing: { ...listing, grade: 999 } } }]);
    for (const patch of [{ cell: 0 }, { bucket: 1 }, { agent: 0 }, { tier: c.tiers },
      { product: c.loans.findIndex(p => p.id === 'auto_direct') }]) {
      first.reject([{ ...d, match: { ...match, listing: { ...listing, lot: { ...listing.lot, ...patch } } } }]);
    }
    first.settle([{ ...d, primary: { ...primary, agentFee: 0.003 } }]);
    first.close();
    const second = open(), r = second.receipt(7, 40000, false);
    second.reject([]);
    second.reject([], [r, r]);
    second.reject([], [{ ...r, month: 0 }]);
    second.reject([], [{ ...r, servicingFee: 0.0024 }]);
    const ordinary = { id: r.id, month: 1, interest: 0, skim: 0, paying: false, movements: [] };
    second.reject([], [ordinary]);
    second.reject([], [{ ...r, ...ordinary }]);
    second.reject([delivery(7, ci, 1)], [r]);
    second.settle([], [r]);
    second.close();
    const third = open();
    const charged = { loan: 7, kind: 'charged' as const, before: 40000, amount: 10000 };
    const take = { ...charged, kind: 'taken' as const, before: 30000, amount: 30000 };
    third.reject([], [third.receipt(7, 0, false, [charged, take])]);
    third.reject([], [third.receipt(7, 20000, false, [charged, { ...charged, before: 30000 }])]);
    third.reject([], [third.receipt(7, 40000, true)]);
    third.settle([], [third.receipt(7, 30000, false, [charged])]);
    third.close();
    const fourth = open();
    fourth.reject([], [fourth.receipt(7, 0, false, [take])]);
    fourth.settle([], [fourth.receipt(7, 0, false, [{ ...take, kind: 'sold' }])]);
    fourth.close();
  });

  it('posts the ordinary purchase and whole sale alongside one real retained file, then services both', () => {
    const { open, state, runner, env } = panel();
    const s = engine.newGame(setup);
    play(s, 2);
    const bank = createPlayerBank(c, 'Originator'), { loans, ledger } = bank, { grid, material } = loans;
    s.bank = bank;
    capitalize(c, bank, { commonStock: cents(100000000), surplus: cents(0), preOpeningCosts: cents(0) });
    const month = s.meta.monthIndex;
    function ordinary(m: number) {
      beginLoanMonth(c, loans, ledger, m, m % 3 === 0, loanParams(c, rates));
      if (m === 0 || m === month) {
        const volume = new Float64Array(c.loans.length * c.tiers);
        volume[ci * c.tiers + (m ? 2 : 1)] = m ? 40000 : 10000000;
        originateLoans(c, loans, ledger, m, volume, new Float64Array(volume.length).fill(0.12), new Float64Array(volume.length));
      }
      provideForLoans(c, loans, ledger, m);
      accrueLoanInterest(c, loans, ledger, m);
    }
    for (let m = 0; m < month; m++) {
      ordinary(m);
      closePeriod(c.chart, ledger);
      runner.resolve(state, env);
    }
    sign(s, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
      poolSales: [{ product: 'ci_term', kind: 'paying', share: 1 }] });
    s.decisions = assembleDecisions(c, s.settings, s.rates, month, null, s.automation);
    const lock = need(lockLoanOrders(c, s, [], new Map()));
    const lot = need(lock.lots[0]);
    const sale: Delivery = { stock: lot.principal, remaining: lot.remaining, match: { unfilled: 0,
      listing: { month, lot, borrower: 'Pool', right: 'whole', outside: true, monthlyLoss: 0 },
      fills: [{ buyer: 'outside', price: 1, principal: lot.principal, consideration: lot.principal }] } };
    ordinary(month);
    const d = delivery(material.nextId++, ci, month);
    const listing = d.match.listing;
    const cell = (ci * grid.tiers + 2) * grid.buckets;
    d.primary.close = read(listing.lot.material, 40000, true, Number(grid.coupon[cell]));
    material.loans.push({ id: listing.lot.material, borrower: listing.borrower, industry: 0, county: 0,
      agent: 1, product: ci, tier: 2, made: month, cohort: material.quarter, lent: 40000,
      participated: 60000, balance: 40000, stage: -1, health: 0, cover: 1, rating: 2, reviewed: month,
      watch: false, secured: false, modified: false, exit: false, loanToValue: 0, debtService: 0, share: 0.4, lead: '' });
    const step = open();
    const book = books.findIndex(x => x.id === 'ci'), limit = Number.MAX_SAFE_INTEGER;
    const source = need(industryLots(c, model, state, { bank: instId(0), from: 0, expires: 3, saleRoom: limit,
      principal: 0, perBorrower: 0, cash: 0, creRoom: 0, orders: [{ book, product: ci, sell: limit, buy: 0, cre: false }] },
    book, month, new Map()).find(x => x.principal >= 100000));
    const purchase: Delivery = { stock: 100000, remaining: source.remaining, match: { unfilled: 0,
      listing: { month, lot: { ...source, principal: 100000, partial: 0 }, right: 'whole',
        borrower: 'Bought', monthlyLoss: 0, outside: false },
      fills: [{ buyer: 'player', principal: 100000, consideration: 100000, price: 1 }] } };
    const batch = [sale, d, purchase], result = step.settle(batch);
    const id = need(result.issued.find(x => x.loans[0]?.listing.borrower === 'Bought')?.loans[0]).id;
    const post = () => settlePlayerPurchases(c, bank, step.opening, result, [{ id, pastDue: false, acl: 500 }]);
    const sell = () => settlePlayerSales(c, s, lock, new Map(), batch, result);
    const before = structuredClone(bank), cash = cashBalance(c, bank);
    const issue = need(result.issued.find(x => x.primary));
    issue.retained++;
    expect(post).toThrow();
    expect(sell).toThrow();
    issue.retained--;
    d.match.listing.lot.coupon++;
    expect(sell).toThrow();
    d.match.listing.lot.coupon = 0.12;
    expect(bank).toStrictEqual(before);
    post();
    sell();
    expect(loans.matched?.rights).toBe(1);
    expect(loans.matched?.products[ci]?.face).toBe(100000);
    expect(grid.balance[cell]).toBe(40000);
    expect(cashBalance(c, bank)).toBe(cash + lot.principal - 100000);
    step.close();
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);

    ordinary(month + 1);
    const next = open();
    const primary = next.receipt(listing.lot.material, 40000, true);
    const rate = Number(grid.coupon[cell + 1]);
    const accrued = { ...primary, begin: { ...primary.begin, rate }, close: { ...primary.close, rate } };
    const payment = { month: month + 1, id, paying: true, interest: 500, skim: 0, movements: [] };
    next.reject([], [payment, { ...payment, id: primary.id }]);
    const monthly = next.settle([], [payment, accrued]);
    const previous = cashBalance(c, bank);
    settlePlayerPurchases(c, bank, next.opening, monthly, [{ id, acl: 500, pastDue: false }]);
    expect(cashBalance(c, bank) - previous).toBe(500);
    expect(loans.matched?.rights).toBe(1);
    next.close();
    closePeriod(c.chart, ledger);
    expect(checkBank(c, bank)).toEqual([]);
  });
});
