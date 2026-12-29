import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { loanParams, originateLoans } from '../src/bank/loan-book';
import { cellOf, PAYING, type LoanAction, type MaterialLoan } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { NO_CYCLE } from '../src/index';
import type { LoanFill, LoanMatch } from '../src/industry/loan-bids';
import { fundLoanTrades } from '../src/industry/loan-funding';
import { marketBook } from '../src/industry/loan-market';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { assumeMatchedLoan } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryState, indexRights, industryFailures, validRights } from '../src/industry/state';
import { LATE } from '../src/kernels/loan-grid';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need, OFFICE } from './syndication-fixture';

const c = engine.catalog, base = engine.newGame(setup);
const product = c.loans.findIndex(p => p.id === OFFICE), tier = 2;
const row = product * c.tiers + tier, cell = row * c.credit.buckets;
const rate = 0.125, servicingFee = 0.0025;
const settings = { program: 0, houseLimitShare: 1, participate: true };
const banks = ['Pine', 'Birch', 'Maple'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const { books, sheet } = model;
const book = books.findIndex(x => x.id === marketBook(c, product));
const key = (bank: number) => bank * books.length + book;
const line = (bank: number) => bank * sheet.count + need(books[book]).line;
const parts = { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts };

function fill(bank: number, principal: number, price = 1): LoanFill {
  return { buyer: instId(bank), principal, price, consideration: Math.round(principal * price) };
}

function primary(id: number) {
  const lot = { owner: 'player' as const, agent: 1, material: id, product, tier, bucket: 0, cell,
    coupon: rate, remaining: 60, whole: false, principal: 100000, partial: 60000 };
  const listing = { lot, month: 0, borrower: 'Office ' + id, right: 'part' as const, grade: tier, monthlyLoss: 0, outside: false };
  const close = { loan: id, balance: 40000, paying: true, rate };
  return { match: { listing, fills: [fill(0, 60000)], unfilled: 0 }, stock: 100000, remaining: 60,
    primary: { close, servicingFee, agentFee: 0.005 } };
}

function panel(count = 1) {
  const s = structuredClone(base), { loans, ledger } = s.bank, { grid, material } = loans;
  const state = createIndustryState(model, rates), trace: IndustryAccrual[] = [];
  const runner = createIndustryMonth(model, parts, r => trace.push(r));
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * books.length) };
  const position = (bank: number) => state.matched?.positions[key(bank)];
  const file = (id: number) => need(material.loans.find(x => x.id === id));
  const volume = new Float64Array(grid.rows);
  const start = Array.from({ length: count }, (_, i) => primary(i + 1));
  material.agentEvents = [];
  for (const { match, primary } of start) {
    const { loan: id, balance } = primary.close;
    const f: MaterialLoan = { id, borrower: match.listing.borrower, agent: 1, made: 0, product, tier, stage: PAYING,
      modified: false, lead: '', balance, lent: balance, participated: 60000, share: 0.4, industry: -1, county: 0,
      cohort: 0, health: 0, cover: 1, rating: tier, reviewed: 0, watch: false, secured: false, exit: false,
      loanToValue: 0, debtService: 0 };
    material.loans.push(f);
  }
  material.nextId = count + 1;
  volume[row] = count * 40000;
  originateLoans(c, loans, ledger, 0, volume, new Float64Array(grid.rows).fill(rate), new Float64Array(grid.rows));
  const params = loanParams(c, s.rates);
  params.floating[product] = 0;
  params.interestOnlyBuckets[product] = 3;
  function open() {
    const opening = state.allowance.slice();
    const ordinary = runner.runOff(state, env);
    const tick = runner.open(state, env);
    tick.accrue(state);
    function finish() {
      const earnings = banks.map((_, i) => tick.balances(i).pretax);
      trace.length = 0;
      tick.close(state);
      expect(industryFailures(model, state)).toEqual([]);
      for (const r of trace) {
        expect(r.provision).toBeCloseTo(r.reserveChange + r.nco, 5);
        expect(r.tax).toBeCloseTo(Number(earnings[r.bank]) * Number(model.rates.tax[r.bank]), 5);
      }
      closePeriod(c.chart, ledger);
      s.meta.monthIndex = monthIndex(s.meta.monthIndex + 1);
      material.agentEvents = [];
    }
    return { tick, opening, ordinary, finish };
  }
  const first = open();
  first.tick.settle(state, { catalog: c, month: 0, claims: new Map(), deliveries: start, receipts: [] });
  first.finish();

  function step(draw?: 'trouble' | 'zero', actions: LoanAction[] = [], speed = 0) {
    const month = s.meta.monthIndex;
    const titles = need(state.matched).rights.map(({ loan }) => ({
      loan, stage: material.loans.find(f => f.id === loan.primary?.loan)?.stage ?? PAYING,
    }));
    const initial = titles.flatMap(t => t.loan.placements ? [] : [need(t.loan.primary).loan]);
    params.smm[product] = speed;
    const rng = derivedRng(42n, 'credit', 1, month);
    vi.spyOn(rng, 'normal').mockReturnValue(0);
    vi.spyOn(rng, 'uniform').mockReturnValue(0);
    vi.spyOn(rng, 'chance').mockReturnValue(true);
    const work = openRetainedRunoff(c, s, titles, month % 3 === 0, params, undefined, initial).act(settings, actions, rng);
    work.pay();
    const loss = createLossRates(grid);
    loss.loss.fill(0.5);
    if (draw === 'trouble') loss.hazard.fill(1);
    const runoff = work.credit(loss, draw ? rng : null);
    const receipts = [...runoff.evidence, ...runoff.initial].map(x => x.receipt);
    const order: IndustrySettlement = { catalog: c, month, receipts, claims: new Map(), deliveries: [], runoff };
    const { tick, opening, ordinary, finish } = open();
    function deliver(id = 1, fills = [fill(1, 4000, 0.95), fill(2, 6000, 1.05)], unfilled = 0) {
      const retained = file(id), at = cellOf(grid, material, retained);
      const principal = fills.reduce((n, f) => n + f.principal, unfilled), remaining = 60 - month;
      const source = primary(id).match.listing;
      const lot = { ...source.lot, cell: at, bucket: at - cell, principal, partial: principal, remaining };
      const match: LoanMatch = { listing: { ...source, lot, month }, fills, unfilled };
      return { match, retained, stock: retained.balance, remaining };
    }
    function reject(bad: IndustrySettlement) {
      const prior = structuredClone(state), balances = tick.balances(0);
      expect(() => tick.settle(state, bad)).toThrow();
      expect(state).toStrictEqual(prior);
      expect(tick.balances(0)).toEqual(balances);
    }
    function settle(...deliveries: IndustrySettlement['deliveries']) {
      const before = banks.map((_, b) => {
        const acl = Number(state.allowance[key(b)]);
        const gross = Number(state.sheet[line(b)]) - (position(b)?.basis ?? 0) / 100;
        // Recover this month's outlook-adjusted rate from the ordinary
        // target. 3/4 opening + 1/4 target. Include only face in gross.
        const coverage = (4 * acl - 3 * Number(opening[key(b)])) / gross;
        return { ...tick.balances(b), acl, gross, coverage };
      });
      const gridBefore = state.loans.balance.slice();
      const result = tick.settle(state, { ...order, deliveries });
      expect(() => tick.settle(state, order)).toThrow();
      expect(state.loans.balance).toStrictEqual(gridBefore);
      expect(validRights(model, state)).toBe(true);
      for (const j of result.journal) {
        const prior = need(before[j.bank]), now = tick.balances(j.bank);
        const reserve = (j.gross - prior.gross) * prior.coverage / 4;
        expect(Number(state.allowance[j.bp]) - prior.acl).toBeCloseTo(reserve, 6);
        expect(now.cash - prior.cash).toBeCloseTo(j.cash / 100, 5);
        expect(now.pretax - prior.pretax).toBeCloseTo((j.interest + j.fees - j.nco) / 100 - reserve, 5);
        expect(state.sheet[j.line]).toBe(j.carrying);
      }
      // Model only the stock change the seller's posting must make,
      // so the following month reads the real post-sale material file.
      for (const sale of result.sales ?? []) {
        const f = file(sale.file.id), at = cellOf(grid, material, f);
        f.balance -= sale.sold;
        grid.balance[at] = Number(grid.balance[at]) - sale.sold;
        expect(sale.file.balance).toBe(f.balance + sale.sold);
        expect(sale.credit.balance).toBe(f.balance);
      }
      finish();
      for (const r of trace) {
        const start = r.bank * books.length;
        const baseline = ordinary.chargedOff.slice(start, start + books.length).reduce((sum, n) => sum + n, 0);
        const extra = result.journal.find(j => j.bank === r.bank)?.nco ?? 0;
        expect(r.nco).toBeCloseTo(baseline + extra / 100, 6);
      }
      return result;
    }
    return { order, tick, runoff, deliver, settle, reject };
  }
  return { s, file, step, state, position };
}

describe('dated retained sales through the common 11a journal', () => {
  it('records a partial sale, a second sale to the original bank, and full repayment on one title', () => {
    const f = panel(2), first = f.step();
    const issued = need(f.state.matched).rights.map(x => x.loan.id);
    const one = first.settle(first.deliver(1, undefined, 123));
    expect(one.issued).toEqual([]);
    expect(one.serviced).toHaveLength(2);
    // Each 60,000 earns 625, and the agent 13 on top. Delivery earns no new agent fee.
    expect(one.journal).toMatchObject([{ bank: 0, cash: 1250, interest: 1250, fees: 0 },
      { bank: 1, spent: 3800, cash: -3800, interest: 0 }, { bank: 2, spent: 6300, cash: -6300, interest: 0 }]);
    expect(one.serviced[0]).toMatchObject({ desk: { fee: 0, row: { skim: 13, outstanding: 60000 } },
      loan: { primary: { balance: 40000 } } });
    const sold = need(one.sales?.[0]);
    expect(sold).toMatchObject({ gain: 100, sold: 10000, cash: 10100, credit: { balance: 30000 },
      outstanding: 70000, holding: [60000, 4000, 6000], placement: { month: 1, whole: 100000, first: 2 } });
    expect(sold.purchases).toMatchObject([{ slot: 2, basis: -200 }, { slot: 3, basis: 300 }]);
    expect(f.position(1)).toMatchObject({ face: 4000, basis: -200 });
    expect(f.position(2)).toMatchObject({ face: 6000, basis: 300 });
    const second = f.step();
    const two = second.settle(second.deliver(1, [fill(0, 5000, 1.05), fill(1, 1)]));
    expect(two.serviced[0]?.rows.map(x => x.accretion)).toEqual([0, 0, 3, -5]);
    expect(two.serviced[0]?.loan.primary?.balance).toBe(30000);
    expect(two.sales?.[0]).toMatchObject({ gain: 250, cash: 5251, sold: 5001, outstanding: 75001,
      holding: [60000, 4000, 6000, 5000, 1], credit: { balance: 24999 } });
    expect(f.position(0)).toMatchObject({ face: 125000, basis: 250 });
    expect(f.position(1)).toMatchObject({ face: 4001, basis: -197 });
    expect(f.position(2)).toMatchObject({ face: 6000, basis: 295 });
    expect(f.state.matched?.rights.map(x => x.loan.id)).toEqual(issued);
    Object.assign(need(two.sales?.[0]).loan.primary ?? {}, { balance: 0 });
    expect(f.state.matched?.rights[0]?.loan.primary?.balance).toBe(24999);
    const paid = f.step(undefined, [], 1).settle();
    expect(paid.serviced[0]?.rows.map(x => x.accretion)).toEqual([0, 0, 197, -295, -250, 0]);
    expect(paid.serviced[0]?.rows.map(x => x.repaid)).toEqual([24999, 60000, 4000, 6000, 5000, 1]);
    expect(paid.serviced.every(x => x.closed)).toBe(true);
    expect(f.state.matched).toBeUndefined();
  });

  it('rejects duplicate and altered tickets, and requires gross cash even for a collecting holder', () => {
    const f = panel(2), { state } = f;
    const { tick, order, reject, deliver } = f.step();
    const a = deliver(), b = deliver(2);
    const bad = (d: IndustrySettlement['deliveries'][number]) => reject({ ...order, deliveries: [a, d] });
    bad(a);
    bad({ ...b, stock: b.stock - 1 });
    bad({ ...b, remaining: 60 });
    bad({ ...b, opening: { interest: 10, skim: 1 } });
    bad({ ...b, primary: primary(2).primary });
    bad({ ...b, retained: { ...b.retained, modified: true } });
    bad({ ...b, match: { ...b.match, fills: [fill(1, 5000), fill(1, 5000)] } });
    bad({ ...b, match: { ...b.match, fills: [{ ...fill(1, 10000), consideration: 9500 }] } });
    bad({ ...b, match: { ...b.match, listing: { ...b.match.listing, borrower: 'Another' } } });
    for (const field of [state.enforcement, state.runMonths, state.emergency, state.marketed, state.closed]) {
      const old = Number(field[2]);
      field[2] = 1;
      reject({ ...order, deliveries: [a] });
      field[2] = old;
    }
    const actual = Number(state.sheet[sheet.cash]);
    state.sheet[sheet.cash] = actual - tick.balances(0).cash + 49.99;
    expect(tick.balances(0).cash).toBeCloseTo(49.99, 5);
    bad(deliver(2, [fill(0, 5000)]));
    state.sheet[sheet.cash] = actual;
    const plan = { bank: instId(0), from: 0, expires: 3, cash: 5249, principal: 5000,
      saleRoom: 0, perBorrower: 65000, creRoom: 5000, orders: [{ book, product, buy: 5000, sell: 0, cre: true }] };
    const exposure = [1, 2].map(id => ({ buyer: instId(0), borrower: 'Office ' + id, principal: 60000 }));
    const delivery = deliver(1, [fill(0, 5000, 1.05)]);
    const fund = (p: typeof plan) => fundLoanTrades(model, state, tick,
      { ...order, deliveries: [delivery] }, { plans: [p], exposure });
    expect(() => fund(plan)).toThrow('Invalid industry loan authority');
    expect(() => fund({ ...plan, cash: 5250, perBorrower: 64999 })).toThrow('Invalid industry loan authority');
    expect(() => fund({ ...plan, cash: 5250, creRoom: 4999 })).toThrow('Invalid industry loan authority');
    const funded = fund({ ...plan, cash: 5250 });
    if (!funded.funded) throw Error(JSON.stringify(funded.refusals));
    expect(funded.settlement.journal[0]).toMatchObject({ spent: 5250, cash: 1250 - 5250 });
    expect(f.position(0)).toMatchObject({ face: 125000, basis: 250 });
    tick.close(state);
    expect(industryFailures(model, state)).toEqual([]);
  });

  it('rejects stale or invented service and keeps earlier sales on an unsuccessful close', () => {
    const f = panel(), first = f.step();
    first.settle(first.deliver());
    const { order, reject, runoff, deliver, settle } = f.step();
    const { receipt, title } = need(runoff.evidence[0]);
    const forged = vi.fn(runoff.service);
    reject({ ...order, runoff: { ...runoff, service: forged } });
    expect(forged).not.toHaveBeenCalled();
    reject({ ...order, runoff: first.runoff });
    reject({ ...order, receipts: [] });
    reject({ ...order, receipts: [receipt, receipt] });
    reject({ ...order, receipts: [{ ...receipt, runoff: { ...receipt.runoff, afterScheduled: 29999 } }] });
    reject({ ...order, receipts: [{ ...receipt, month: 1 }] });
    reject({ ...order, receipts: [{ ...receipt, close: { ...receipt.close, balance: 29999 } }] });
    const { catalog, month, claims, receipts } = order;
    reject({ catalog, month, claims, receipts, deliveries: [] });
    title.stage = LATE.missed;
    reject(order);
    title.stage = PAYING;
    f.file(1).balance--;
    reject({ ...order, deliveries: [deliver()] });
    f.file(1).balance++;
    expect(settle().serviced[0]?.loan.placements).toHaveLength(1);
  });

  it('remits both workout notes after collateral calls and continues the successor’s claims to the penny', () => {
    const f = panel(2), first = f.step();
    first.settle(first.deliver(), first.deliver(2));
    f.step('trouble').settle();
    const action = f.step(undefined, [1, 2].flatMap((loan): LoanAction[] =>
      [{ loan, action: 'restructure', program: 'abNote' }, { loan, action: 'secure' }]));
    expect(action.runoff.evidence.every(x => x.receipt.runoff.exited)).toBe(true);
    const cut = action.settle();
    expect(cut.journal).toMatchObject([{ nco: 30000, cash: 90000 }, { nco: 1900, cash: 6000, interest: 300 },
      { nco: 3150, cash: 9000, interest: -450 }]);
    expect(cut.serviced.every(x => !x.closed && !x.loan.balance)).toBe(true);
    expect(f.position(2)).toMatchObject({ face: 0, basis: 0 });
    let sum = 0;
    for (let age = 1; age <= 24; age++) {
      if (age === 12) {
        const { state } = f;
        const rights = need(state.matched).rights.map(({ book, loan }) =>
          ({ book, loan: assumeMatchedLoan(loan, instId(2), instId(1)) }));
        const positions = indexRights(model, state, rights);
        for (const [k, p] of Object.entries(positions)) p.ordinary = Number(state.sheet[line(Math.floor(Number(k) / books.length))]);
        state.matched = { rights, positions };
      }
      const next = f.step().settle(), paid = age < 6 ? 0 : age < 24 ? 118 : 126;
      expect(f.s.bank.loans.recovered[product]).toBe(2 * paid);
      for (const j of next.journal) {
        expect(j.nco).toBe(0 - j.cash);
        expect(j.spent).toBe(0);
        sum += j.cash;
      }
      const collected = age < 6 ? 0 : age < 24 ? (age - 5) * 118 : 2250;
      const later = Math.floor(collected / 3);
      expect(sum).toBe(2 * (later + Math.floor(1.5 * (collected + later))));
      expect(next.journal.map(j => j.bank)).toEqual(age < 12 ? [0, 1, 2] : [0, 1]);
      expect(next.serviced.every(x => x.closed)).toBe(age === 24);
    }
    expect(sum).toBe(10500);
    expect(f.state.matched).toBeUndefined();
  });

  it('charges carrying value once and takes the remaining office in kind', () => {
    const f = panel(), first = f.step();
    first.settle(first.deliver());
    f.step('trouble').settle();
    f.step().settle();
    f.step('zero').settle();
    const loss = f.step('zero').settle();
    expect(loss.journal).toMatchObject([{ nco: 30000 }, { nco: 1900 }, { nco: 3150 }]);
    expect(f.position(1)).toMatchObject({ face: 2000, basis: -100 });
    expect(f.position(2)).toMatchObject({ face: 3000, basis: 150 });
    const last = f.step('zero'), oreo = sheet.columns.indexOf('otherRealEstate');
    const property = () => banks.map((_, b) => Number(f.state.sheet[b * sheet.count + oreo]));
    const before = property(), taken = last.settle();
    expect(taken.journal).toMatchObject([{ inKind: 30000, cash: 0, nco: 0 }, { inKind: 2000, cash: 0, fees: 100 },
      { inKind: 3000, cash: 0, fees: -150 }]);
    expect(property().map((n, b) => n - Number(before[b]))).toEqual([300, 20, 30]);
    expect(f.state.matched).toBeUndefined();
  });
});
