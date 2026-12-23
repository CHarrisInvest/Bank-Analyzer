import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { NO_CYCLE } from '../src/index';
import { instId } from '../src/core/ids';
import { industryLots, type BankOrders, type LoanLot } from '../src/industry/loan-market';
import type { IndustrySettlement } from '../src/industry/matched-book';
import type { MatchedMonth } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryState, industryFailures, RESULT_AT, RESULT_LINES } from '../src/industry/state';
import { industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const catalog = engine.catalog, product = catalog.loans.findIndex((p) => p.id === 'ci_term');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const seller = instId(0), buyer = instId(1);
const face = 10_000_000, sold = face / 2, cost = 5_250_000;

function panel(pooled = true) {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
    industryFixture(), industryCreditParts(q), pooled);
  const state = createIndustryState(model, rates);
  const observed: IndustryAccrual[] = [];
  const month = createIndustryMonth(model, undefined, (row) => observed.push(row));
  const B = model.books.length, book = model.books.findIndex((b) => b.id === 'ci');
  const line = need(model.books[book]).line;
  const bp = (bank: number) => bank * B + book;
  const balance = (bank: number) => Number(state.sheet[bank * model.sheet.count + line]);
  const acl = (bank: number) => Number(state.allowance[bp(bank)]);
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * B) };
  const source = () => {
    const limit = Number.MAX_SAFE_INTEGER;
    const plan: BankOrders = { bank: seller, from: 0, expires: 3, saleRoom: limit, principal: 0,
      perBorrower: 0, cash: 0, creRoom: 0, orders: [{ book, product, sell: limit, buy: 0, cre: false }] };
    const lots = industryLots(catalog, model, state, plan, book, 0, new Map());
    return need(lots.find((l) => l.bucket === 1 && l.partial >= face));
  };
  function open() {
    const runoff = month.runOff(state, env);
    const tick = month.open(state, env);
    tick.accrue(state);
    const order: IndustrySettlement = { catalog, month: state.creditMonths - 1, deliveries: [], receipts: [], claims: new Map() };
    function close() {
      observed.length = 0;
      tick.close(state);
      expect(industryFailures(model, state)).toEqual([]);
      for (const r of observed) {
        expect(r.provision).toBeCloseTo(r.nco + r.reserveChange, 5);
        const offset = ((order.month % 12) * model.count + r.bank) * RESULT_LINES.length;
        expect(state.results[offset + RESULT_AT.netIncome]).toBe(Math.fround(r.net));
        expect(state.results[offset + RESULT_AT.chargeOffs]).toBe(Math.fround(r.nco));
      }
    }
    return { tick, order, runoff, close };
  }
  return { model, state, month, open, env, balance, acl, book, bp, observed, source };
}

function trade(lot: LoanLot, part = true, price = 1.05) {
  return { match: { listing: { month: 0, borrower: 'Oak', right: part ? 'part' as const : 'whole' as const,
    monthlyLoss: 0, outside: false, lot: { ...lot, principal: sold, partial: part ? sold : 0 } },
    fills: [{ buyer, principal: sold, price, consideration: Math.round(price * sold) }], unfilled: 0 },
    stock: face, remaining: lot.remaining };
}

describe('AI loan settlement before tax and funding', () => {
  it.each([true, false])('transfers paying stock, basis and ACL once (pooled %s)', (pooled) => {
    const { state, model, open, balance, acl, book, bp, source, observed } = panel(pooled);
    // A bank reports all its books. The industry C&I series spans all banks.
    // Runoff contains ordinary losses in dollars, matched amounts are cents.
    function checkLosses({ runoff }: ReturnType<typeof open>, sellerLoss: number, buyerLoss: number) {
      const width = model.books.length;
      for (const bank of [seller, buyer]) {
        const ordinary = runoff.chargedOff.subarray(bank * width, (bank + 1) * width)
          .reduce((sum, amount) => sum + amount, 0);
        const matched = bank === seller ? sellerLoss : buyerLoss;
        expect(observed.find((row) => row.bank === bank)?.nco).toBeCloseTo(ordinary + matched / 100, 6);
      }
      let ordinaryCi = 0;
      for (let bank = 0; bank < model.count; bank++) ordinaryCi += Number(runoff.chargedOff[bp(bank)]);
      expect(state.bookChargeOffs[book]).toBeCloseTo(ordinaryCi + (sellerLoss + buyerLoss) / 100, 6);
    }
    const { tick, order, close } = open();
    const lot = source(), before = Number(state.loans.balance[lot.cell]);
    const banks = [seller, buyer].map((b) => ({ ...tick.balances(b), balance: balance(b), acl: acl(b) }));
    const result = tick.settle(state, { ...order, deliveries: [trade(lot)] });
    expect(result.issued[0]).toMatchObject({ sold, cash: cost, gain: 250000 });
    expect(state.loans.balance[lot.cell]).toBe(before - 100000);
    expect(state.matched?.positions[bp(seller)]).toMatchObject({ face: sold, basis: 0 });
    expect(state.matched?.positions[bp(buyer)]).toMatchObject({ face: sold, basis: 250000 });
    expect(source().principal).toBeLessThan(lot.principal);
    expect(() => tick.settle(state, order)).toThrow();
    // The first credit outlook is one. Only face enters the ACL target.
    banks.forEach((prior, b) => {
      const sale = b === seller;
      const change = (sale ? -50000 : 50000) * Number(state.allowanceRate[bp(b)]) / 4;
      expect(acl(b) - prior.acl).toBeCloseTo(change, 6);
      expect(balance(b) - prior.balance).toBeCloseTo(sale ? -50000 : 52500, 5);
      expect(tick.balances(b).cash - prior.cash).toBeCloseTo(sale ? 52500 : -52500, 5);
      expect(tick.balances(b).pretax - prior.pretax).toBeCloseTo((sale ? 2500 : 0) - change, 5);
    });
    const pretax = tick.balances(seller).pretax;
    close();
    expect(observed[0]?.tax).toBeCloseTo(pretax * (3 / 14.9), 4);
    expect(observed[0]?.net).toBeCloseTo(pretax * (11.9 / 14.9), 4);

    const loan = need(result.issued[0]?.loans[0]);
    expect(state.matched?.rights[0]?.loan).not.toBe(loan);
    const next = open();
    const cash = next.tick.balances(buyer).cash;
    const receipt: MatchedMonth = { id: loan.id, month: 1, paying: true, interest: 120000, skim: 10000,
      movements: [{ kind: 'scheduled', before: face, face: 1000000 }] };
    const release = Math.round(250000 / Math.ceil(lot.remaining));
    const held = balance(buyer);
    const posted = next.tick.settle(state, { ...next.order, receipts: [receipt] });
    expect(posted.journal).toMatchObject([{ cash: 570000, interest: 60000, fees: 10000 },
      { cash: 550000, interest: 50000 - release, fees: 0 }]);
    expect(next.tick.balances(buyer).cash - cash).toBeCloseTo(5500, 5);
    expect(held - balance(buyer)).toBeCloseTo(5000 + release / 100, 5);
    next.close();

    const loss = open(), pooledLoss = Number(state.bookChargeOffs[book]);
    const charged = loss.tick.settle(state, { ...loss.order, receipts: [{ ...receipt, month: 2, paying: false,
      interest: 0, skim: 0, movements: [{ kind: 'charged', before: 9000000, face: 9000000, back: 1918 }] }] });
    expect(charged.journal).toMatchObject([{ nco: 4500000, cash: 0 }, { nco: 4750000 - release, cash: 0 }]);
    loss.close();
    expect(state.bookChargeOffs[book]).toBeCloseTo(pooledLoss + (9250000 - release) / 100, 6);
    checkLosses(loss, 4500000, 4750000 - release);
    for (let age = 1; age <= 24; age++) {
      const step = open();
      const beforeCash = [seller, buyer].map((bank) => step.tick.balances(bank).cash);
      const collected = step.tick.settle(state, { ...step.order, receipts: [{ ...receipt,
        month: 2 + age, paying: false, interest: 0, skim: 0, movements: [] }] });
      const due = age < 6 ? 0 : age < 24 ? 50 : 59;
      expect(collected.journal.map((row) => row.bank)).toEqual([seller, buyer]);
      for (const row of collected.journal) {
        expect(row.cash).toBe(due);
        expect(row.nco).toBe(0 - due);
        expect(step.tick.balances(row.bank).cash - need(beforeCash[row.bank])).toBeCloseTo(due / 100, 5);
      }
      step.close();
      checkLosses(step, -due, -due);
      expect(collected.serviced[0]?.closed).toBe(age === 24);
    }
    expect(state).not.toHaveProperty('matched');
  });

  it('refuses stale terms, duplicate, blocked or uncovered stock and unfunded cash before writing', () => {
    const { model, open, state, source, month, env } = panel();
    const { tick, order, close } = open();
    const lot = source(), d = trade(lot, false, 0.95);
    const before = structuredClone(state), balances = tick.balances(buyer);
    for (const rejected of [
      { ...order, deliveries: [d, d] },
      { ...order, deliveries: [{ ...d, stock: lot.principal + 1 }] },
      { ...order, deliveries: [{ ...d, remaining: lot.remaining + 1 }] },
      { ...order, deliveries: [d], claims: new Map([[lot.cell, new Map([[lot.tier, lot.principal]])]]) },
      { ...order, deliveries: [trade(lot, false, 100000)] },
    ]) {
      expect(() => tick.settle(state, rejected)).toThrow();
      expect(state).toStrictEqual(before);
      expect(tick.balances(buyer)).toStrictEqual(balances);
    }
    const result = tick.settle(state, { ...order, deliveries: [d] });
    expect(result.journal).toMatchObject([{ removed: sold, cash: 4750000, fees: -250000 },
      { spent: 4750000, cash: -4750000, interest: 0 }]);
    expect(state.loans.balance[lot.cell]).toBe(Number(before.loans.balance[lot.cell]) - 50000);
    close();
    expect(() => month.resolve(state, env)).toThrow();
    const corrupt = structuredClone(state);
    need(corrupt.matched?.positions[model.books.length + model.books.findIndex((b) => b.id === 'ci')]).basis++;
    expect(industryFailures(model, corrupt)).toContain('Invalid matched loan book');
    const next = open(), id = need(result.issued[0]?.loans[0]).id;
    const receipt: MatchedMonth = { id, month: 1, paying: false, interest: 0, skim: 0, movements: [] };
    expect(() => next.tick.close(state)).toThrow();
    expect(() => next.tick.settle(state, next.order)).toThrow();
    expect(() => next.tick.settle(state, { ...next.order, receipts: [receipt, receipt] })).toThrow();
    expect(() => next.tick.settle(state, { ...next.order, receipts: [{ ...receipt,
      movements: [{ kind: 'taken', before: sold, face: sold, value: sold }] }] })).toThrow();
    const recovery = next.tick.settle(state, { ...next.order, receipts: [{ ...receipt,
      movements: [{ kind: 'sold', before: sold, face: sold, value: 4800000 }] }] });
    expect(recovery.journal).toMatchObject([{ cash: 4800000, fees: 50000, nco: 0 }]);
    next.close();
    expect(state).not.toHaveProperty('matched');
  });

  it.each([true, false])('refuses this month’s fresh volume (pooled %s)', (pooled) => {
    const { state, model, open, bp, env } = panel(pooled);
    const book = bp(seller), width = model.buckets * model.cohortTiers;
    // Move the entire opening cohort out of bucket zero. Only this
    // month's own production is in that bucket after aging.
    for (let cell = book * width; cell < (book + 1) * width; cell += model.buckets) {
      state.loans.balance[cell + 1] = Number(state.loans.balance[cell + 1]) + Number(state.loans.balance[cell]);
      state.loans.balance[cell] = 0;
    }
    env.loanOriginations[book] = 50000000;
    const { tick, order, close } = open();
    const plan: BankOrders = { bank: seller, from: 0, expires: 3, saleRoom: 5000000000, principal: 0, cash: 0,
      perBorrower: 0, creRoom: 0, orders: [{ book, product, sell: 5000000000, buy: 0, cre: false }] };
    const lot = need(industryLots(catalog, model, state, plan, book, 0, new Map())
      .find((x) => x.bucket === 0 && x.partial >= face));
    expect(() => tick.settle(state, { ...order, deliveries: [trade(lot)] })).toThrow();
    close();
  });

  it.each([true, false])('holds a purchased part apart from exhausted inventory (pooled %s)', (pooled) => {
    const { model, state, open, bp, balance, acl, source, env } = panel(pooled);
    const { sheet } = model, book = bp(seller);
    const at = sheet.count, line = at + need(model.books[book]).line;
    const width = model.buckets * model.cohortTiers, start = bp(buyer) * width;
    // A sub-cent binary64 residue on an extinguished $3B filing.
    const residue = -1e-7;
    state.sheet[at + sheet.cash] = Number(state.sheet[at + sheet.cash]) + balance(buyer) - residue - acl(buyer);
    state.sheet[at + sheet.allowance] = Number(state.sheet[at + sheet.allowance]) - acl(buyer);
    state.allowance[bp(buyer)] = 0;
    state.sheet[line] = residue;
    state.loans.balance.fill(0, start, start + width);
    const first = open(), lot = source();
    const delivery = trade({ ...lot, owner: 'player' }, true, 1);
    const result = first.tick.settle(state, { ...first.order, deliveries: [{ ...delivery,
      opening: { interest: 6000, skim: 500 } }] });
    expect(result.journal).toMatchObject([{ bank: buyer, spent: sold, cash: 2500 - sold, interest: 2500 }]);
    first.close();
    const held = acl(buyer);
    expect(held).toBeCloseTo(Number(state.allowanceRate[bp(buyer)]) * 50000 / 4, 8);
    expect(held).toBeGreaterThan(0);
    // The residual matched ACL permits no fresh supply or replacement.
    const plan: BankOrders = { bank: buyer, from: 0, expires: 3, saleRoom: sold, principal: 0, cash: 0,
      perBorrower: 0, creRoom: 0, orders: [{ book, product, sell: sold, buy: 0, cre: false }] };
    expect(industryLots(catalog, model, state, plan, book, 1, new Map())).toEqual([]);
    env.loanOriginations[bp(buyer)] = 1e6;
    const step = open();
    expect(step.runoff.repaid[bp(buyer)]).toBe(0);
    expect(step.runoff.chargedOff[bp(buyer)]).toBe(0);
    expect(balance(buyer)).toBe(50000 + residue);
    expect(state.loans.balance.subarray(start, start + width).every((x) => x === 0)).toBe(true);
    expect(acl(buyer)).toBeGreaterThan(held);
    const accrued = acl(buyer);
    const id = need(result.issued[0]?.loans[0]).id;
    step.tick.settle(state, { ...step.order, receipts: [{ id, month: 1, paying: false,
      interest: 0, skim: 0, movements: [] }] });
    expect(acl(buyer)).toBe(accrued);
    step.close();
  });

  it('keeps the ordinary grid and results identical to historical resolution with no match', () => {
    const { model, state, open, env } = panel();
    const twin = createIndustryState(model, rates), historical = createIndustryMonth(model);
    for (let m = 0; m < 3; m++) {
      historical.resolve(twin, env);
      const step = open();
      expect(step.tick.settle(state, step.order)).toEqual({ serviced: [], issued: [], journal: [] });
      step.close();
      expect(state).toStrictEqual(twin);
      expect(state).not.toHaveProperty('matched');
    }
  });
});
