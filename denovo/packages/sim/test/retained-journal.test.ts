import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { accrueLoanInterest, loanParams, originateLoans, payPartnerFees, provideForLoans } from '../src/bank/loan-book';
import { checkLoanLedger, cashBalance, ledgerBalance } from '../src/bank/bank';
import { retainedPrimaries, settlePlayerPurchases } from '../src/bank/matched-book';
import { settlePlayerSales } from '../src/bank/matched-sales';
import { PAYING, type MaterialLoan } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import { tracePlayerSales } from '../src/bank/sale-delivery';
import { saleMarket } from '../src/bank/sales';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { assembleDecisions, settleSettings } from '../src/game/decisions';
import { loanClearing, lockLoanOrders } from '../src/game/loan-orders';
import type { GameState } from '../src/game/state';
import { NO_CYCLE } from '../src/index';
import type { LoanListing } from '../src/industry/loan-bids';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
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
function start(pool = false, young = false) {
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
  lend(s, pool ? 50000 : 40000);
  const costs = new Float64Array(c.loans.length);
  costs[product] = pool ? 5000 : 120;
  payPartnerFees(c, loans, ledger, 0, costs);
  provideForLoans(c, loans, ledger, 0);
  accrueLoanInterest(c, loans, ledger, 0);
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
  if (pool) loans.grid.fresh[row] = 0;
  // For the mixed case season the separate pool and file at the last
  // two ages. The 11a grid and ledger will contain all 50,000 together.
  if (pool && !young) {
    const g = loans.grid, end = cell + g.buckets - 1;
    loans.material.quarter = g.buckets - 2;
    for (const a of [g.remTerm, g.coupon]) {
      a[end - 1] = a[end] = Number(a[cell]);
      a[cell] = 0;
    }
    g.balance[end - 1] = 40000;
    g.balance[end] = 10000;
    g.balance[cell] = 0;
  }
  return s;
}

function trade(prior: GameState, speed: number, share = 0.5, pool = false, cap = 30000, young = false) {
  const roll = pool && !young;
  const reserve = pool ? 25 : 0;
  const month = prior.meta.monthIndex;
  sign(prior, { modes: { materialLoans: 'manual', mortgageSales: 'manual' },
    loanActions: [{ loan: 1, action: 'participate', share }],
    poolSales: pool ? [{ product: 'ci_term', kind: 'paying', share: 1 }] : [] });
  const decisions = assembleDecisions(c, prior.settings, prior.rates, month, null, prior.automation);
  prior.decisions = decisions;
  const claimCell = roll ? cell + c.credit.buckets - 1 : cell;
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
  const { bank } = s, { ledger, loans } = bank;
  const industry = need(s.industry), opening = need(industry.matched).rights;
  // The payments below are interest alone, so nothing amortizes and every
  // hand figure keeps its face. Read the young slice's terms the same way.
  const terms = young ? { ...c, loanInterestOnlyQuarters: new Int32Array(c.loans.length).fill(c.credit.buckets) } : c;
  const trace = tracePlayerSales(terms, s, lock, matches, roll);
  const params = loanParams(c, s.rates);
  params.interestOnlyBuckets[product] = c.credit.buckets;
  params.smm[product] = 0;
  const open = openRetainedRunoff(terms, s, need(desk(s).book.titles), roll, params, undefined, trace.firstSales);
  const paid = trace.rolled();
  const rng = derivedRng(42n, 'credit', 1, month);
  vi.spyOn(rng, 'normal').mockReturnValue(0);
  vi.spyOn(rng, 'uniform').mockReturnValue(0);
  vi.spyOn(rng, 'chance').mockReturnValue(true);
  const run = open.act({ program: 0, houseLimitShare: 1, participate: true }, lock.sales.instructions.loanActions, rng);
  run.pay(new Float64Array(loans.grid.cells).fill(speed));
  const deliver = paid();
  const runoff = run.credit(createLossRates(loans.grid), null);
  provideForLoans(c, loans, ledger, month);
  accrueLoanInterest(c, loans, ledger, month);
  const work = deliver(new Map([[claimCell, pool ? 100 : 0]]), runoff);
  if ('refused' in work) throw Error(work.reason);
  const { deliveries, reserved } = work;
  const runner = panel(), priorAcl = industry.allowance.slice();
  runner.runOff(industry, env);
  const tick = runner.open(industry, env);
  tick.accrue(industry);
  const before = banks.map((_, i) => {
    const bp = i * model.books.length + book;
    const gross = Number(industry.sheet[i * model.sheet.count + need(model.books[book]).line]) -
      (industry.matched?.positions[bp]?.basis ?? 0) / 100;
    const acl = Number(industry.allowance[bp]);
    return { ...tick.balances(i), gross, acl, target: (4 * acl - 3 * Number(priorAcl[bp])) / gross };
  });
  const receipts = [...runoff.evidence, ...runoff.initial].map(x => x.receipt);
  const result = tick.settle(industry, { catalog: terms, month, claims: new Map(), deliveries, receipts, runoff });
  for (const j of result.journal) {
    const old = need(before[j.bank]), now = tick.balances(j.bank);
    const change = (j.gross - old.gross) * old.target / 4;
    expect(Number(industry.allowance[j.bp]) - old.acl).toBeCloseTo(change, 6);
    expect(now.pretax - old.pretax).toBeCloseTo((j.interest + j.fees) / 100 - change, 5);
    expect(j.nco).toBe(0);
    expect(now.cash - old.cash).toBeCloseTo(j.cash / 100, 5);
    const position = need(industry.matched?.positions[j.bp]);
    expect(industry.sheet[j.line]).toBe(position.ordinary + (position.face + position.basis) / 100);
  }
  const original = structuredClone(bank);
  const review = (rights = opening, actual = result) => settlePlayerPurchases(terms, bank, rights, actual, []);
  review();
  expect(bank).toStrictEqual(original);
  const put = (actual = result, batch = deliveries) => settlePlayerSales(terms, s, lock, reserved, batch, actual, work);
  const sale = need(result.sales?.[0]);
  function close() {
    tick.close(industry);
    expect(industryFailures(model, industry)).toEqual([]);
    // Only the desk's history writer remains isolated here.
    desk(s).book = { credits: [sale.credit], titles: [{ loan: sale.loan, stage: PAYING }] };
    closePeriod(c.chart, ledger);
    s.meta.monthIndex = monthIndex(month + 1);
    return s;
  }
  return { s, opening, review, month, bank, loans, ledger, result, sale, original, put, close, deliveries, reserved, lock };
}

// Past its last contractual month a term loan expects no more loss, so the
// oldest vintage carries no reserve to release. Every other case has one.
function reconcile(t: ReturnType<typeof trade>, sold: number, cash: number, at: number, reserve = true) {
  const { bank, loans, original, result, ledger, sale, month } = t;
  const old = original.loans;
  const face = Number(old.grid.balance[at]);
  const release = (value: number) => Math.round(value * sold / face);
  const fee = release(Number(old.deferredFees[product]));
  const cost = release(Number(old.sales.deferredCosts[product]));
  const acl = release(Number(old.allowance[product]));
  expect(Math.min(fee, cost)).toBeGreaterThan(0);
  expect(acl > 0).toBe(reserve);
  const gain = cash - sold + fee - cost;
  const before = structuredClone(result);
  t.put();
  expect(result).toStrictEqual(before);
  expect(checkLoanLedger(c, bank)).toEqual([]);
  expect(cashBalance(c, bank) - cashBalance(c, original)).toBe(cash);
  const delta = (code: string) => ledgerBalance(c, ledger, code) - ledgerBalance(c, original.ledger, code);
  expect(delta(need(c.loans[product]).ledger.balance)).toBe(-sold);
  expect(delta(c.roles.deferredLoanFees)).toBe(fee);
  expect(delta(c.roles.deferredLoanCosts)).toBe(-cost);
  expect(delta(c.roles.loanSaleGains)).toBe(-gain);
  expect(delta(c.roles.allowance)).toBe(acl);
  expect(delta(c.roles.provision) + acl).toBe(0);
  expect(['2377', '7187', c.roles.loanServicingFees].map(delta)).toEqual([0, 0, 0]);
  expect(loans.grid.balance[at]).toBe(face - sold);
  expect(loans.sales.month.poolSold[product]).toBe(sold);
  expect(loans.sales.month.poolProceeds[product]).toBe(cash);
  expect(loans.material.month.participated).toBe(sale.sold);
  expect(loans.material.loans).toEqual([{ ...sale.file, balance: sale.credit.balance }]);
  expect(loans.chargedOff).toStrictEqual(old.chargedOff);
  expect(loans.accrued).toStrictEqual(old.accrued);
  expect(loans.matched).toBeUndefined();
  const entries = ledger.journal.slice(original.ledger.journal.length);
  expect(entries.map(x => x.source)).toEqual(reserve ? ['loans.poolSold', 'loans.provision'] : ['loans.poolSold']);
  for (const x of entries) expect(x.lines.reduce((n, l) => n + l.amount, 0)).toBe(0);
  expect(entries[0]?.lines.filter(l => l.dims?.right === sale.placement.ticket).map(x => x.amount))
    .toEqual([sale.cash, -sale.sold]);
  expect(retainedPrimaries(c, bank, month, result).serviced.get(sale.loan.id)?.primary?.balance).toBe(sale.file.balance);
  const posted = structuredClone(bank);
  expect(() => t.put()).toThrow();
  expect(bank).toStrictEqual(posted);
  return gain;
}

describe('delivery out of the retained piece on both open books', () => {
  it('pays prior owners once, then sells again with scheduled premium release on the earlier slots', () => {
    const a = trade(start(), 0.2505);
    expect(a.result.issued).toEqual([]);
    expect(a.result.serviced).toMatchObject([{ desk: { fee: 0, row: { outstanding: 44970 } },
      loan: { primary: { balance: 29980 } } }]);
    expect(a.sale).toMatchObject({ sold: 14990, cash: 15740, gain: 750, credit: { balance: 14990 },
      holding: [44970, 10000, 4990], purchases: [{ slot: 2, basis: 500 }, { slot: 3, basis: 250 }] });
    expect(a.result.journal.slice(1)).toMatchObject([{ bank: 1, cash: -10500 }, { bank: 2, cash: -5240 }]);
    expect(reconcile(a, 14990, 15740, cell)).toBeGreaterThan(750);
    const b = trade(a.close(), 0.5, 0.99);
    expect(b.sale).toMatchObject({ sold: 3747, cash: 3934, gain: 187, credit: { balance: 3748 },
      placement: { first: 4, whole: 37475 }, purchases: [{ slot: 4, owner: 1, basis: 187 }] });
    expect(b.result.serviced[0]?.rows.map(r => r.accretion)).toEqual([0, 0, -254, -127]);
    const bad = structuredClone(b.opening);
    Object.assign(need(need(bad[0]).loan.shares[2]), { basis: 499 });
    expect(() => b.review(bad)).toThrow();
    reconcile(b, 3747, 3934, cell);
    b.close();
  });

  it('keeps unfilled stock and only posts the surviving consideration', () => {
    const t = trade(start(), 0.25, 0.5, false, 1000);
    expect(t.sale.match.unfilled).toBe(4000);
    expect(t.sale.credit.balance).toBe(19000);
    reconcile(t, 11000, 11550, cell);
    t.close();
  });

  it.each([true, false])('releases the product basis once on a whole and a part, keeping reserved stock and recording a loss (young %s)', young => {
    const t = trade(start(true, young), 0, 0.5, true, 30000, young);
    const at = young ? cell : cell + c.credit.buckets - 1;
    expect(t.reserved.get(at)).toBe(125);
    // Of the 10,000 in the pool some miss this month's payment, so they are
    // not for sale. The file pays. The rest at 105% rounds half up.
    const missed = Number(t.loans.grid.late?.[at * LATE_SLOTS + LATE.missed]);
    expect(missed).toBe(60);
    const sold = 10000 - 125 - missed, cash = Math.round(sold * 105 / 100);
    expect(t.result.issued).toMatchObject([{ sold, cash }]);
    expect(t.sale).toMatchObject({ sold: 20000, cash: 21000, gain: 1000 });
    expect(t.result.journal.reduce((n, j) => n + j.spent, 0)).toBe(cash + 21000);
    expect(reconcile(t, sold + 20000, cash + 21000, at, young)).toBeLessThan(0);
    expect(t.loans.grid.balance[at]).toBe(30000 - sold);
    expect(t.loans.material.loans[0]).toMatchObject({ lent: 40000, participated: 60000, share: 0.4, balance: 20000 });
    t.close();
  });

  it('leaves all player books untouched on a false last ticket, service, old slot or evidence', () => {
    const t = trade(start(true), 0, 0.5, true);
    const { result, bank, original, deliveries } = t;
    for (const corrupt of [
      (x: typeof t.sale) => Object.assign(x, { cash: x.cash + 1 }),
      (x: typeof t.sale) => Object.assign(x.placement, { first: 1 }),
      (x: typeof t.sale) => Object.assign(need(x.purchases[0]), { slot: 0 }),
      (x: typeof t.sale) => Object.assign(need(x.loan.shares[1]), { owner: 2 }),
      (x: typeof t.sale) => Object.assign(x.credit, { rate: 0 }),
      (x: typeof t.sale) => Object.assign(x.file, { balance: 39999 }),
      (x: typeof t.sale) => Object.assign(x.match.listing, { grade: tier + 1 }),
    ]) {
      const bad = structuredClone(result);
      corrupt(need(bad.sales?.[0]));
      expect(() => t.put(bad)).toThrow();
    }
    const altered = structuredClone(result);
    Object.assign(need(altered.serviced[0]?.rows[1]), { cash: 0 });
    expect(() => t.put(altered)).toThrow();
    const unpaid = structuredClone(result);
    need(unpaid.journal.at(-1)).cash++;
    expect(() => t.put(unpaid)).toThrow();
    const changed = need(t.s.industry?.matched?.positions[model.books.length + book]);
    changed.basis++;
    expect(() => t.put()).toThrow();
    changed.basis--;
    expect(() => t.put(result, [...deliveries, need(deliveries[0])])).toThrow();
    expect(() => t.put(result, [...deliveries].reverse())).toThrow();
    expect(() => settlePlayerSales(c, t.s, t.lock, t.reserved, deliveries, result)).toThrow();
    expect(bank).toStrictEqual(original);
    t.put();
    t.close();
  });
});
