import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import {
  accrueLoanInterest, beginLoanMonth, buildIndustryModel, capitalize, cashBalance, checkBank, closePeriod,
  createIndustryMonth, createIndustryState, createPlayerBank, industryCreditParts, LATE, LATE_SLOTS,
  loanParams, NO_CYCLE, originateLoans, provideForLoans, runOffLoans, type GameState, type PlayerBank,
} from '../src/index';
import type { WholeSales } from '../src/bank/sale-delivery';
import { saleMarket } from '../src/bank/sales';
import { cents } from '../src/core/money';
import { createTickRunner } from '../src/core/tick';
import { createCalendar } from '../src/core/time';
import { createBookConditions } from '../src/credit/conditions';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { advanceLoanMonth, type LoanAttempt } from '../src/game/loan-attempt';
import { lockLoanMandates } from '../src/game/loan-mandates';
import { lockLoanOrders } from '../src/game/loan-orders';
import type { LoanListing } from '../src/industry/loan-bids';
import { quarterlyLoanMarket } from '../src/industry/loan-market';
import { industryFailures } from '../src/industry/state';
import { industryFixture } from './industry-fixture';
import { engine, need, play, sign } from './syndication-fixture';

const c = engine.catalog, p = c.loans.findIndex(x => x.id === 'ci_term'), row = p * c.tiers + 1;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture(), industryCreditParts(q), true);
const calendar = createCalendar('2026-07-01');
const ordinary = createTickRunner<GameState, typeof q>({ config: q, calendar, steps: {}, checkInvariants: true });
const start = engine.newGame(setup);
play(start, 2);
const quarter = structuredClone(start);
play(quarter);

const face = 10_000_000;
const monthly = Math.fround(0.2) / 12;
const scheduled = Math.round(face * monthly / (Math.pow(1 + monthly, 61) - 1));
const outstanding = face - scheduled;

function make(bank: PlayerBank, month: number, amount: number, coupon: number) {
  const volume = new Float64Array(c.loans.length * c.tiers);
  volume[row] = amount;
  originateLoans(c, bank.loans, bank.ledger, month, volume, new Float64Array(volume.length).fill(coupon),
    new Float64Array(volume.length));
}

function accrue(bank: PlayerBank, month: number) {
  provideForLoans(c, bank.loans, bank.ledger, month);
  accrueLoanInterest(c, bank.loans, bank.ledger, month);
}

interface Options {
  cap?: number;
  outside?: boolean;
  reserve?: number;
  additional?: number;
  file?: number;
  roll?: boolean;
  merge?: boolean;
  reverse?: boolean;
  share?: number;
  fresh?: number;
  prepay?: boolean;
  pledge?: number;
  change?: 'borrower' | 'id' | 'modified' | 'late' | 'pool';
  corrupt?: 'sale' | 'missing' | 'terms' | 'claims' | 'replay' | 'roll';
}

function scenario({ cap = face, outside = true, reserve = 0, additional = 0, file = 0, roll = false,
  merge = false, reverse = false, share = 1, fresh = 0, prepay = false, pledge = 0, change, corrupt }: Options) {
  const state = structuredClone(roll ? quarter : start), month = state.meta.monthIndex;
  const bank = createPlayerBank(c, 'Seller'), { ledger, loans } = bank;
  state.bank = bank;
  capitalize(c, bank, { commonStock: cents(100_000_000), surplus: cents(0), preOpeningCosts: cents(0) });
  const opening = createIndustryState(model, rates);
  const panel = createIndustryMonth(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
  const runs = need(panel.runs);
  const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
    loanOriginations: new Float64Array(model.count * model.books.length) };
  const plan = need(quarterlyLoanMarket(c, model, opening, runs, 0, 'game', 1).find(b => b.bank === 0));
  for (let i = 0; i < month; i++) {
    beginLoanMonth(c, loans, ledger, i, !i, loanParams(c, rates));
    if (!i) make(bank, i, face, 0.2);
    accrue(bank, i);
    closePeriod(c.chart, ledger);
    panel.resolve(opening, env);
  }
  const { material, grid } = loans;
  if (file) material.loans.push({ id: material.nextId++, borrower: 'Willow', industry: 0, county: 0, product: p,
    tier: 1, made: 0, cohort: material.quarter, lent: file, participated: 0, balance: file, stage: -1, health: 0,
    cover: 1, rating: 1, reviewed: 0, watch: false, secured: false, modified: false, exit: false,
    loanToValue: 0, debtService: 0, share: 1, lead: '' });
  const first = row * grid.buckets;
  const cell = merge ? first + grid.buckets - 2 : first;
  const destination = cell + Number(roll);
  if (merge) {
    // Same total book and terms, with two vintages about to converge.
    for (const a of [grid.balance, grid.coupon, grid.remTerm]) {
      a[cell] = a[cell + 1] = Number(a[first]);
      a[first] = 0;
    }
    grid.balance[cell] = 4_000_000;
    grid.balance[cell + 1] = 6_000_000;
  }
  sign(state, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
    loanActions: file ? [{ loan: 1, action: 'sell' }] : [], poolSales: [{ product: 'ci_term', kind: 'paying', share }] });
  state.industry = opening;
  const attempts: string[][] = [];
  const completed: WholeSales[] = [];
  const books: ReturnType<LoanAttempt['fund']>[] = [];
  const gains: number[] = [];
  const run = () => advanceLoanMonth(state, ordinary, { catalog: c, model, runs, build(attempt) {
    return { calendar, config: q, checkInvariants: true,
      invariants: [{ id: 'books', check: s => [...industryFailures(model, need(s.industry)), ...checkBank(c, s.bank)] }],
      steps: {
        lockDecisions: [(s, ctx) => {
          const decisions = assembleDecisions(c, s.settings, s.rates, month, null, s.automation);
          s.decisions = decisions;
          attempt.lock(ctx, () => {
            const signed = need(lockLoanOrders(c, s, [], new Map([[cell, reserve]])));
            const listings = signed.lots.map((lot): LoanListing => ({ month, lot, grade: 1,
              borrower: lot.material ? 'Willow' : 'Pool ' + lot.cell, outside, monthlyLoss: 0, right: 'whole' }));
            const mandates = need(lockLoanMandates(c, model, opening, runs, { month, mode: 'game', rates,
              market: saleMarket(c, 0, 0), material, conditions: createBookConditions(c.credit),
              player: { principal: 0, cash: 0, perBorrower: 0 },
              prior: { month: month - 1, plans: cap ? [{ ...plan, principal: cap }] : [] } }));
            return { signed, listings: reverse ? listings.reverse() : listings, mandates, claims: new Map() };
          });
          settleSettings(s.settings, decisions);
          panel.decide(need(s.industry), rates);
        }],
        clearing: [(_s, ctx) => {
          const bids = attempt.clear(ctx);
          attempts.push(bids.matches.filter(m => m.fills.length).map(m => m.listing.borrower));
          for (const m of bids.matches) expect(Object.isFrozen(m) && Object.isFrozen(m.fills)).toBe(true);
        }],
        originations: [(s, ctx) => {
          attempt.open(ctx, panel, env);
          beginLoanMonth(c, s.bank.loans, s.bank.ledger, month, roll, loanParams(c, rates));
          if (corrupt === 'roll') s.bank.loans.material.quarter++;
          attempt.rollSales(ctx);
          if (fresh) make(s.bank, month, fresh, 0.05);
        }],
        runoff: [(s, ctx) => {
          const speed = new Float64Array(grid.cells);
          if (prepay) speed[destination] = 1;
          runOffLoans(c, s.bank.loans, s.bank.ledger, month, loanParams(c, rates), speed);
          attempt.runoffSales(ctx);
        }],
        credit: [(s) => {
          const { material, grid } = s.bank.loans;
          if (change === 'pool') {
            need(grid.modified)[destination] = 100;
            need(grid.late)[destination * LATE_SLOTS + LATE.missed] = 200;
          } else if (change) {
            const loan = need(material.loans[0]);
            if (change === 'late') {
              loan.stage = LATE.missed;
              need(grid.late)[destination * LATE_SLOTS + LATE.missed] = loan.balance;
            } else if (change === 'modified') loan.modified = true;
            else if (change === 'id') material.loans[0] = { ...loan, id: material.nextId++ };
            else material.loans[0] = { ...loan, borrower: 'Someone else' };
          }
          accrue(s.bank, month);
        }],
        opex: [(_s, ctx) => { attempt.accrue(ctx); }],
        corporate: [(s, ctx) => {
          s.bank.borrowings.discountWindow = pledge;
          const claims = new Map([[destination, additional]]);
          const work = attempt.deliverSales(ctx, claims);
          const sales = work?.deliveries ?? [];
          if (corrupt === 'terms') s.bank.loans.grid.coupon[destination] = 0.12;
          if (corrupt === 'claims') claims.clear();
          const deliveries = corrupt === 'sale' ? structuredClone(sales) : corrupt === 'missing' ? [] : sales;
          const before = cashBalance(c, s.bank);
          const order = { month, catalog: c, deliveries, receipts: [], claims: new Map() };
          const result = attempt.fund(ctx, order);
          if (corrupt === 'replay') attempt.fund(ctx, order);
          if (work) completed.push(work);
          gains.push(cashBalance(c, s.bank) - before);
          books.push(result);
          attempt.close(ctx);
          // A synthetic collateral demand isolates inventory. The funded
          // borrowing and lender boundary cases are in loan-market-pledge.
          s.bank.borrowings.discountWindow = 0;
          closePeriod(c.chart, s.bank.ledger);
        }],
      } };
  } });
  return { run, state, attempts, completed, books, gains, cell, destination };
}

describe('signed player whole sales through 11a', () => {
  it.each([
    { cap: 4_000_000, outside: true, actual: outstanding },
    { cap: 4_000_000, outside: false, actual: 4_000_000 },
    { cap: 0, outside: true, actual: outstanding },
    { cap: face, outside: true, actual: outstanding },
  ])('preserves priority and price, cap $cap, outside $outside', ({ cap, outside, actual }) => {
    const t = scenario({ cap, outside });
    t.run();
    const sale = need(t.completed[0]?.deliveries[0]), paid = Math.min(cap, actual);
    const proceeds = Math.round(paid * 1.05) + Math.round((actual - paid) * 1.05);
    expect(sale.original.listing.lot.principal).toBe(face);
    expect(sale.provisional).toBe(outside ? face : cap);
    expect(sale.ineligible).toBe(scheduled);
    expect(sale.delivered).toBe(actual);
    expect(sale.match.unfilled).toBe(outstanding - actual);
    expect(sale.match.fills.map(x => [x.buyer, x.principal])).toEqual([
      ...(paid ? [[0, paid]] : []), ...(actual > paid ? [['outside', actual - paid]] : [])]);
    expect(sale.remaining).toBe(60);
    expect(t.books[0]?.issued[0]).toMatchObject({ cash: proceeds, sold: actual, retained: outstanding - actual });
    expect(t.gains).toEqual([proceeds]);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(outstanding - actual);
    if (paid) expect(t.books[0]?.journal).toMatchObject([{ bank: 0, cash: -Math.round(paid * 1.05) }]);
    else expect(t.books[0]?.journal).toEqual([]);
  });

  it('keeps two merged tickets and floors each survivor separately, regardless of input order', () => {
    const a = scenario({ roll: true, merge: true }), b = scenario({ roll: true, merge: true, reverse: true });
    a.run();
    b.run();
    expect(a.books).toEqual(b.books);
    const rows = need(a.completed[0]).deliveries;
    const expected = [Math.floor(outstanding * 0.4), Math.floor(outstanding * 0.6)] as const;
    expect(rows.map(d => d.delivered)).toEqual(expected);
    expect(rows.map(d => d.current.cell)).toEqual([a.destination, a.destination]);
    expect(rows.map(d => d.match.listing.lot.cell)).toEqual([a.cell, a.destination]);
    expect(a.state.bank.loans.grid.balance[a.destination]).toBe(outstanding - expected[0] - expected[1]);
  });

  it('rolls prior claims and limits by new claims on the current source', () => {
    const t = scenario({ roll: true, reserve: 111, additional: 1_000, fresh: face });
    t.run();
    const sale = need(t.completed[0]?.deliveries[0]);
    expect(t.completed[0]?.reserved.get(t.destination)).toBe(1111);
    expect(sale.original.listing.lot.cell).toBe(t.cell);
    expect(sale.current.cell).toBe(t.destination);
    expect(sale.delivered).toBe(outstanding - 1111);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(face);
    expect(t.state.bank.loans.grid.balance[t.destination]).toBe(1111);
  });

  it('limits a signed half to unmodified paying survivors', () => {
    const t = scenario({ change: 'pool', share: 0.5 });
    t.run();
    expect(t.completed[0]?.deliveries[0]?.delivered).toBe(Math.floor((outstanding - 300) / 2));
  });

  it('places one whole borrower and a separate pool without reallocating the last cent', () => {
    const t = scenario({ file: 4_000_000, reverse: true });
    t.run();
    const rows = need(t.completed[0]).deliveries;
    const file = need(rows.find(d => d.current.material));
    expect(file.match.fills).toHaveLength(1);
    expect(file.delivered).toBe(Math.floor(outstanding * 0.4));
    expect(t.books[0]?.issued).toHaveLength(2);
    expect(t.state.bank.loans.material.loans).toEqual([]);
  });

  it.each(['modified', 'borrower', 'late', 'id'] as const)('withdraws only an ineligible %s file', change => {
    const t = scenario({ file: 4_000_000, change });
    t.run();
    expect(t.attempts).toEqual([['Pool ' + t.cell, 'Willow'], ['Pool ' + t.cell]]);
    expect(t.completed[0]?.deliveries).toHaveLength(1);
    expect(t.state.bank.loans.material.loans).toHaveLength(1);
  });

  const noFill: Options[] = [{ cap: 0, outside: false }, { file: face, cap: face - 1, outside: false }];
  it.each(noFill)('does not invent a fill, case %$', (options: Options) => {
    const t = scenario(options);
    t.run();
    expect(t.attempts).toEqual([[]]);
    expect(t.books[0]?.issued).toEqual([]);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(outstanding);
  });

  const exhausted: Options[] = [{ prepay: true, fresh: face }, { additional: face }, { pledge: 7_000_000 }];
  it.each(exhausted)('withdraws an exhausted source, case %$', (options: Options) => {
    const t = scenario(options);
    t.run();
    expect(t.attempts).toEqual([['Pool ' + t.cell], []]);
    expect(t.gains).toEqual([0]);
    expect(t.books[0]?.issued).toEqual([]);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(options.fresh ?? outstanding);
  });

  it('rejects a fractional new claim even when the remaining stock would cover a partial fill', () => {
    const t = scenario({ additional: 0.5, cap: 1_000, outside: false });
    expect(t.run).toThrow('Invalid player sale evidence');
    expect(t.attempts).toHaveLength(1);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(face);
  });

  it('preserves original terms through fresh production and still covers the window at 65%', () => {
    const t = scenario({ fresh: 100_000, pledge: 650_000 });
    t.run();
    const row = need(t.completed[0]?.deliveries[0]);
    expect(row.match.listing.lot.coupon).toBe(Math.fround(0.2));
    expect(row.remaining).toBe(60);
    expect(row.current.coupon).toBeLessThan(0.2);
    expect(t.state.bank.loans.grid.balance[t.cell]).toBe(1_000_000);
  });

  it.each(['missing', 'sale', 'claims', 'roll', 'terms', 'replay'] as const)('throws on %s corruption, without a retry', corrupt => {
    const t = scenario({ corrupt, additional: 1 });
    const before = structuredClone(t.state.bank);
    expect(t.run).toThrow();
    expect(t.attempts).toHaveLength(1);
    expect(t.state.bank).toStrictEqual(before);
  });
});
