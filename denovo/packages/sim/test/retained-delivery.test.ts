import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { loanParams, originateLoans } from '../src/bank/loan-book';
import { PAYING, type MaterialLoan } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import { tracePlayerSales, traceWholeSales, verifyWholeSales, type WholeSales } from '../src/bank/sale-delivery';
import { saleMarket } from '../src/bank/sales';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { loanClearing, lockLoanOrders } from '../src/game/loan-orders';
import type { GameState } from '../src/game/state';
import { NO_CYCLE } from '../src/index';
import type { LoanListing, LoanMatch } from '../src/industry/loan-bids';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { desk, engine, need, sign } from './syndication-fixture';

const c = engine.catalog, product = c.loans.findIndex(p => p.id === 'ci_term'), tier = 1;
const row = product * c.tiers + tier, cell = row * c.credit.buckets;
const banks = ['Alder', 'Pine', 'Maple'].map(name => ({ ...need(FIXTURE_BANKS[0]), name }));
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  industryFixture({ banks }), industryCreditParts(q), true);
const book = model.books.findIndex(x => x.id === 'ci');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
  loanOriginations: new Float64Array(model.count * model.books.length) };
const panel = () => createIndustryMonth(model, { runs: q.runs, capital: q.capital,
  borrowing: q.borrowing, loans: q.loanProducts });
const borrower = 'Elm Works', rate = 0.25;
const policy = { mode: 'manual', lead: true, hold: 0.5, fee: 0.005 } as const;

function lend(s: GameState, amount: number) {
  const { loans, ledger } = s.bank;
  const volume = new Float64Array(loans.grid.rows);
  volume[row] = amount;
  originateLoans(c, loans, ledger, s.meta.monthIndex, volume, new Float64Array(volume.length).fill(rate),
    new Float64Array(volume.length));
}

// Primary subscription at par on a real open panel. The old material
// file remains the same loan even after the second buyer takes a part.
function start() {
  const s = engine.newGame(setup), industry = createIndustryState(model, rates);
  s.decisions = assembleDecisions(c, s.settings, s.rates, s.meta.monthIndex, null, s.automation);
  settleSettings(s.settings, s.decisions);
  const { loans, ledger } = s.bank;
  const file: MaterialLoan = { id: 1, agent: 1, borrower, industry: 0, county: 0, product, tier, made: 0,
    cohort: 0, lent: 40000, balance: 40000, participated: 60000, share: 0.4, stage: PAYING, health: 0,
    cover: 1, rating: tier, reviewed: 0, watch: false, secured: false, modified: false, exit: false,
    loanToValue: 0, debtService: 0, lead: '' };
  loans.material.loans.push(file);
  loans.material.nextId = 2;
  loans.material.agentEvents = [];
  lend(s, 40000);
  const lot = { owner: 'player' as const, agent: 1, material: 1, product, tier, cell, bucket: 0,
    coupon: rate, remaining: 60, principal: 100000, partial: 60000, whole: false };
  const listing: LoanListing = { lot, right: 'part', month: 0, borrower, grade: tier, outside: false, monthlyLoss: 0 };
  const match = { listing, fills: [{ buyer: instId(0), principal: 60000, price: 1, consideration: 60000 }], unfilled: 0 };
  const primary = { close: { loan: 1, paying: true, balance: 40000, rate }, servicingFee: 0.0025, agentFee: 0.005 };
  const runner = panel();
  runner.runOff(industry, env);
  const tick = runner.open(industry, env);
  tick.accrue(industry);
  const result = tick.settle(industry, { catalog: c, month: 0, claims: new Map(), receipts: [],
    deliveries: [{ match, primary, stock: 100000, remaining: 60 }] });
  const issue = need(result.issued[0]);
  tick.close(industry);
  closePeriod(c.chart, ledger);
  s.meta.monthIndex = monthIndex(1);
  s.industry = industry;
  s.entityBooks = { pending: [], children: [], syndications: [{ id: 1, expires: 180, paid: 0, seats: 1, policy,
    history: [], book: { credits: [need(issue.primary).credit], titles: [{ loan: need(issue.loans[0]), stage: PAYING }] } }] };
  return s;
}
const base = start();

function auction(prior = structuredClone(base), share = 0.5, pool = false, reserve = 0, cap = 30000) {
  const month = prior.meta.monthIndex;
  sign(prior, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
    loanActions: [{ loan: 1, action: 'participate', share }],
    poolSales: pool ? [{ product: 'ci_term', kind: 'paying', share: 1 }] : [] });
  const decisions = assembleDecisions(c, prior.settings, prior.rates, month, null, prior.automation);
  prior.decisions = decisions;
  const claimCell = pool ? cell + c.credit.buckets - 1 : cell;
  const lock = need(lockLoanOrders(c, prior, [], new Map([[claimCell, reserve]])));
  settleSettings(prior.settings, decisions);
  const listings = lock.lots.map((lot): LoanListing => ({ month, lot, borrower: lot.material ? borrower : 'Pool',
    grade: tier, outside: lot.whole, monthlyLoss: 0, right: lot.whole ? 'whole' : 'part' }));
  const plans = [10000, cap].map((principal, i) => ({
    bank: instId(i + 1), from: 0, expires: 3, principal, cash: 100000, perBorrower: 100000,
    creRoom: 0, saleRoom: 0, orders: [{ book, product, buy: principal, sell: 0, cre: false }],
  }));
  const market = { listings, month, rates, market: saleMarket(c, 0, 0), claims: new Map(), room: { plans } };
  const bids = loanClearing(c, model, need(prior.industry), need(panel().runs), market, lock, null)();
  const matches = bids.matches.filter(m => m.fills.length);
  const s = structuredClone(prior);
  function run(roll = false, altered: readonly LoanMatch[] = matches, amortize = false) {
    const trace = tracePlayerSales(c, s, lock, altered, roll);
    const params = loanParams(c, s.rates);
    if (!amortize) params.interestOnlyBuckets[product] = c.credit.buckets;
    params.smm[product] = 0;
    const titles = need(desk(s).book.titles);
    const open = openRetainedRunoff(c, s, titles, roll, params, undefined, trace.firstSales);
    const runoff = trace.rolled();
    const rng = derivedRng(42n, 'credit', 1, month);
    vi.spyOn(rng, 'normal').mockReturnValue(0);
    vi.spyOn(rng, 'uniform').mockReturnValue(0);
    vi.spyOn(rng, 'chance').mockReturnValue(true);
    function pay(speed = 0, event?: 'miss' | 'exit' | 'fresh' | 'eased' | 'cheaper') {
      const actions = [...lock.sales.instructions.loanActions];
      if (event === 'exit') actions.push({ loan: 1, action: 'secure' });
      const work = open.act({ program: 0, houseLimitShare: 1, participate: true }, actions, rng);
      if (event === 'fresh') lend(s, 40000);
      const grid = s.bank.loans.grid;
      work.pay(new Float64Array(grid.cells).fill(speed));
      if (event === 'eased' || event === 'cheaper') {
        const { material } = s.bank.loans;
        if (event === 'cheaper') for (const f of material.loans) f.modified = true;
        for (const at of [cell + grid.buckets - 1]) {
          grid.coupon[at] = Number(grid.coupon[at]) * 0.9;
          if (event === 'eased') material.easedCells?.push(at);
        }
      }
      const deliver = runoff();
      const loss = createLossRates(grid);
      if (event === 'miss') loss.hazard.fill(1);
      const close = work.credit(loss, event === 'miss' ? rng : null);
      function finish(additional = new Map<number, number>()) {
        const result = deliver(additional, close);
        if ('refused' in result) throw Error(result.reason);
        return result;
      }
      return { close, deliver, finish };
    }
    return { pay, trace };
  }
  const verify = (result: WholeSales, batch = result.deliveries) =>
    verifyWholeSales(result, c, s, lock, result.reserved, batch);
  return { s, lock, matches, run, verify };
}

function post(s: GameState, work: WholeSales) {
  const industry = need(s.industry), runoff = need(work.runoff);
  const runner = panel();
  runner.runOff(industry, env);
  const tick = runner.open(industry, env);
  tick.accrue(industry);
  const receipts = [...runoff.evidence, ...runoff.initial].map(x => x.receipt);
  const result = tick.settle(industry, { catalog: c, month: s.meta.monthIndex, claims: new Map(),
    deliveries: work.deliveries, receipts, runoff });
  tick.close(industry);
  expect(industryFailures(model, industry)).toEqual([]);
  return need(result.sales?.[0]);
}

describe('sealed player sales through the actual retained file', () => {
  it('keeps bid priority and prices the reduced fill, then sells again with both groups ahead of skin', () => {
    const a = auction(), first = a.run();
    expect(first.trace.firstSales).toEqual([1]);
    const work = first.pay(0.2505).finish();
    expect(a.verify(work).size).toBe(1);
    // 40,000 less 10,020. Half of 29,980 goes to the first bidder
    // and then the next. At 105% the latter pays 5,239.5 rounded up.
    const sale = need(work.deliveries[0]);
    expect(sale).toMatchObject({ provisional: 20000, ineligible: 5010, stock: 29980,
      delivered: 14990, remaining: 59, retained: { id: 1, balance: 29980 },
      match: { unfilled: 0, listing: { lot: { principal: 14990, partial: 14990, remaining: 59 } },
        fills: [{ buyer: 1, principal: 10000, consideration: 10500 }, { buyer: 2, principal: 4990, consideration: 5240 }] } });
    expect(desk(a.s).book.credits[0]?.balance).toBe(40000);
    const sold = post(a.s, work);
    expect(sold).toMatchObject({ cash: 15740, sold: 14990, gain: 750, placement: { whole: 74950 } });
    expect(a.verify(work).size).toBe(1);
    // Isolate the next month's opening stock pending C5 and C9.
    const { loans, ledger } = a.s.bank;
    need(loans.material.loans[0]).balance = 14990;
    loans.grid.balance[cell] = 14990;
    desk(a.s).book = { credits: [sold.credit], titles: [{ loan: sold.loan, stage: PAYING }] };
    closePeriod(c.chart, ledger);
    a.s.meta.monthIndex = monthIndex(2);
    expect(() => a.verify(work)).toThrow();
    const b = auction(a.s, 0.99), next = b.run();
    expect(next.trace.firstSales).toEqual([]);
    const second = next.pay(0.5).finish();
    // 7,495 + 7,495 + 22,485 = 37,475. Leave ceil(3,747.5).
    expect(second.deliveries[0]).toMatchObject({ stock: 7495, delivered: 3747, remaining: 58 });
    expect(post(b.s, second)).toMatchObject({ sold: 3747, credit: { balance: 3748 }, placement: { whole: 37475 } });
  });

  it('uses a single aged inventory for a whole pool and a retained sale across the final vintage merge', () => {
    const s = structuredClone(base), { material, grid } = s.bank.loans;
    const end = cell + grid.buckets - 1;
    material.quarter = grid.buckets - 2;
    for (const a of [grid.balance, grid.remTerm, grid.coupon]) {
      a[end - 1] = a[end] = Number(a[cell]);
      a[cell] = 0;
    }
    grid.balance[end] = 10000;
    grid.coupon[end] = 0.125;
    grid.fresh[row] = 0;
    const a = auction(s, 0.5, true, 25);
    a.s.bank.borrowings.discountWindow = 14950;
    const result = a.run(true).pay().finish(new Map([[end, 100]]));
    expect(a.verify(result).size).toBe(2);
    expect(result.deliveries.find(x => x.retained)).toMatchObject({ stock: 40000,
      match: { listing: { lot: { cell: end, bucket: grid.buckets - 1, coupon: Math.fround(0.225), remaining: 59 } } } });
    // 50,000 less 23,000 pledged (65%), 125 reserved and the 20,000 part.
    expect(result.reserved.get(end)).toBe(125);
    expect(result.deliveries.find(x => !x.retained)).toMatchObject({ delivered: 6875, current: { cell: end } });
    expect(() => a.verify(result, [...result.deliveries].reverse())).toThrow();
  });

  it('applies the signature to the file after scheduled payments and ages the actual right', () => {
    const s = structuredClone(base);
    s.bank.loans.grid.remTerm[cell] = 36;
    const a = auction(s);
    const result = a.run(true, a.matches, true).pay().finish();
    const i = rate / 12, paid = Math.round(40000 * i / (Math.pow(1 + i, 36) - 1));
    expect(result.deliveries[0]).toMatchObject({ stock: 40000 - paid, delivered: Math.round((40000 - paid) / 2),
      remaining: 59, current: { remaining: 35, cell: cell + 1 } });
  });

  it('rechecks original and current pledges, keeping the last cent and releasing no new face', () => {
    const prior = structuredClone(base);
    prior.bank.borrowings.discountWindow = 19500;
    const a = auction(prior);
    expect(a.lock.lots[0]?.principal).toBe(10000);
    a.s.bank.borrowings.discountWindow = 0;
    expect(a.run().pay().finish().deliveries[0]?.delivered).toBe(10000);
    const b = auction();
    b.s.bank.borrowings.discountWindow = 25999;
    expect(b.run().pay().finish().deliveries[0]).toMatchObject({ delivered: 1,
      match: { fills: [{ buyer: 1, principal: 1, consideration: 1 }] } });
    const d = auction();
    d.s.bank.borrowings.discountWindow = 26000;
    const { close, deliver } = d.run().pay();
    expect(deliver(new Map(), close)).toEqual({ refused: d.matches[0], reason: 'pledge' });
  });

  it('leaves the unbid balance with the seller after repricing only the delivered cents', () => {
    const a = auction(structuredClone(base), 0.5, false, 0, 1000);
    const row = need(a.run().pay(0.25).finish().deliveries[0]);
    expect(row).toMatchObject({ stock: 30000, delivered: 11000, ineligible: 5000, match: { unfilled: 4000 } });
  });

  it.each(['miss', 'exit', 'fresh'] as const)('withdraws after %s without substituting other principal', event => {
    const a = auction(), { deliver, close } = a.run().pay(event === 'fresh' ? 1 : 0, event);
    expect(deliver(new Map(), close)).toEqual({ refused: a.matches[0], reason: 'stock' });
  });

  it('takes easier terms of a cohort only from a loan of it restructured in the month', () => {
    // Other loans of the product, sold as a pool beside the part.
    const sale = () => {
      const prior = structuredClone(base), { grid } = prior.bank.loans, end = cell + grid.buckets - 1;
      for (const a of [grid.remTerm, grid.coupon]) a[end] = Number(a[cell]);
      grid.balance[end] = 10000;
      return auction(prior, 0.5, true);
    };
    expect(sale().matches).toHaveLength(2);
    expect(() => sale().run().pay(0, 'cheaper')).toThrow('Invalid player sale evidence');
    const { s, run } = sale();
    run().pay(0, 'eased');
    expect(s.bank.loans.material.easedCells).toBeUndefined();
  });

  it('rejects altered rights, payments, grades, buyers and duplicate listings before aging', () => {
    const a = auction(), m = need(a.matches[0]), { listing, fills } = m;
    const first = need(fills[0]), second = need(fills[1]);
    for (const bad of [
      { ...m, listing: { ...listing, outside: true } },
      { ...m, listing: { ...listing, grade: tier + 1 } },
      { ...m, listing: { ...listing, borrower: 'Other' } },
      { ...m, listing: { ...listing, lot: { ...listing.lot, agent: 2 } } },
      { ...m, fills: [second, first] },
      { ...m, fills: [first, first] },
      { ...m, fills: [{ ...first, consideration: first.consideration + 1 }, second] },
      { ...m, fills: [{ ...first, buyer: instId(3) }, second] },
      { ...m, unfilled: 1 },
    ]) expect(() => a.run(false, [bad])).toThrow();
    expect(() => a.run(false, [m, m])).toThrow();
    expect(() => traceWholeSales(c, a.s, a.lock, a.matches, false)).toThrow();
    desk(a.s).book.titles = [];
    expect(() => a.run()).toThrow();
  });

  it('binds the exact close to this bank, opening title, unaltered lock and original grants', () => {
    const a = auction(), b = auction();
    const first = a.run().pay(), other = b.run().pay();
    expect(() => first.deliver(new Map(), other.close)).toThrow();
    expect(() => first.finish()).toThrow();
    const work = other.finish();
    const d = need(work.deliveries[0]);
    expect(() => b.verify({ ...work })).toThrow();
    expect(() => b.verify(work, [{ ...d }])).toThrow();
    expect(() => b.verify(work, [d, d])).toThrow();
    expect(() => verifyWholeSales(work, c, a.s, b.lock, work.reserved, work.deliveries)).toThrow();
    expect(() => verifyWholeSales(work, c, b.s, b.lock, new Map(work.reserved), work.deliveries)).toThrow();
    expect(Object.isFrozen(d.retained) && Object.isFrozen(d.match.fills[0])).toBe(true);
    need(desk(b.s).book.credits[0]).balance--;
    expect(() => b.verify(work)).toThrow();
    need(desk(b.s).book.credits[0]).balance++;
    b.lock.sales.instructions.loanActions.length = 0;
    expect(() => b.verify(work)).toThrow();
  });
});
