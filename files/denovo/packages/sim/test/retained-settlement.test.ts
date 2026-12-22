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
