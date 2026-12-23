/** Loans traded between lenders, in the county markets (05 §§2–5, 07 §10).
 * Seven invented banks and three counties. C&I as filed, in dollars:
 *   Alder (0)  120M in Fir, 80M in Larch, nothing remote: 60% and 40%.
 *   Birch (1)  offices in Fir and Maple.   Cedar (2)  one in Larch.
 *   Elm, Fir and Grove (4, 5, 6)  no office here. All they lend is remote. */
import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { loanParams, originateLoans } from '../src/bank/loan-book';
import { cellOf, PAYING } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { NO_CYCLE, buildIndustryModel, buildMarketModel, createDepositClearing, createIndustryCapital, createIndustryMonth,
  createIndustryResolution, createIndustryState, createLoanClearing, createMarketState, industryCreditParts,
  industryFailures, marketFailures } from '../src/index';
import type { LeadMonth } from '../src/industry/led-loans';
import { deliverableLots, marketBook, type LoanLot } from '../src/industry/loan-market';
import type { IndustrySettlement } from '../src/industry/matched-book';
import { assumeMatchedLoan, type MatchedLoan, type MatchedMonth } from '../src/industry/matched-loans';
import { indexRights } from '../src/industry/state';
import { participantCounties, type ParticipantPair } from '../src/markets/loan-transfers';
import { marketsFixture } from './markets-fixture';
import { engine, need, OFFICE } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, ci = c.loans.findIndex(p => p.id === 'ci_term');
const office = c.loans.findIndex(p => p.id === OFFICE);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const industry = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const { books, sheet } = industry, B = books.length;
const ALDER = 0, BIRCH = 1, CEDAR = 2, ELM = 4, GROVE = 6;
type Delivery = IndustrySettlement['deliveries'][number];
type Buyer = number | 'player' | 'outside';
type File = Parameters<typeof participantCounties>[5][number];
const fee = q.sales.participations.servicingFee;

function panel(options: { without?: string; payoff?: boolean } = {}) {
  const full = buildMarketModel(q.markets, q.marketDynamics, industry, marketsFixture());
  const model = { ...full, loanMarkets: full.loanMarkets.filter(x => x.id !== options.without) };
  const banks = createIndustryState(industry, rates), markets = createMarketState(model, industry, banks);
  banks.camels.fill(2);
  const runner = createIndustryMonth(industry);
  const loans = createLoanClearing(q.marketDynamics, model, industry);
  const deposits = createDepositClearing(q.marketDynamics, model, industry);
  const M = model.loanMarkets.length;
  const at = (id: string) => ({ m: model.loanMarkets.findIndex(x => x.id === id), book: books.findIndex(x => x.id === id) });
  const pair = (bank: number, county: number) => model.pairBank.findIndex((b, i) => b === bank && model.pairCounty[i] === county);
  const local = (bank: number, county: number, m = at('ci').m) => Number(markets.loanLocal[pair(bank, county) * M + m]);
  const remote = (county: number, m = at('ci').m) => Number(markets.loanRemote[county * M + m]);
  const away = (bank: number, m = at('ci').m) => Number(markets.remoteShare[bank * M + m]) * [0, 1, 2].reduce((sum, k) => sum + remote(k, m), 0);
  const other = (county: number, m = at('ci').m) => Number(markets.loanOther[county * M + m]);
  /** All the banks and outside lenders hold in a county. */
  const county = (k: number, m = at('ci').m) => [ALDER, BIRCH, CEDAR].reduce((sum, b) => sum + (pair(b, k) < 0 ? 0 : local(b, k, m)), remote(k, m) + other(k, m));
  const rights = () => (banks.matched?.rights ?? []).map(x => x.loan);
  const position = (bank: number, id = 'ci') => banks.matched?.positions[bank * B + at(id).book];
  let links: ParticipantPair[] = [], files: File[] = [];

  function tie() {
    expect(industryFailures(industry, banks)).toEqual([]);
    expect(marketFailures(model, industry, markets, banks)).toEqual([]);
    for (const a of [markets.loanLocal, markets.loanRemote, markets.remoteShare, markets.loanOther])
      expect(a.every(v => Number.isFinite(v) && v >= 0)).toBe(true);
  }
  function open() {
    const month = banks.creditMonths, opening = rights();
    const transfers = participantCounties(c, model, industry, markets, banks, files, links);
    const depositLineFactor = deposits.clear(markets, banks, [0.05, 0.02, -0.01]);
    const left = runner.runOff(banks, { rates, cycle: NO_CYCLE });
    const lent = transfers.clear(loans, left.repaid, left.chargedOff, [0.06, 0.01, -0.02], 0).slice();
    const tick = runner.open(banks, { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: month % 3 === 2,
      depositLineFactor, loanOriginations: lent });
    tick.accrue(banks);
    function lot(owner: number, product = ci, least = 1e6): LoanLot {
      const book = books.findIndex(x => x.id === marketBook(c, product));
      const order = { book, product, sell: Number.MAX_SAFE_INTEGER, buy: 0 };
      const lots = deliverableLots(c, industry, banks, instId(owner), order, order.sell, month, new Map(), banks.loans.fresh);
      return need(lots.find(x => x.bucket > 0 && x.principal > least));
    }
    /** `fills` are buyer, cents and price. A part keeps `stock` less what is sold. */
    function sale(source: LoanLot, fills: readonly (readonly [Buyer, number, number?])[], stock?: number): Delivery {
      const sold = fills.reduce((sum, [, n]) => sum + n, 0), part = stock !== undefined;
      const listing = { month, borrower: 'Slice', monthlyLoss: 0, right: part ? 'part' as const : 'whole' as const,
        outside: fills.some(([b]) => b === 'outside'), lot: { ...source, principal: stock ?? sold, partial: part ? sold : 0 } };
      return { match: { listing, unfilled: 0, fills: fills.map(([b, principal, price = 1]) => ({
        buyer: typeof b === 'number' ? instId(b) : b, principal, price, consideration: Math.round(principal * price) })) },
        stock: stock ?? sold, remaining: source.remaining };
    }
    function settle(deliveries: readonly Delivery[] = [], plan: (loan: MatchedLoan) => Partial<MatchedMonth> | LeadMonth = () => ({}), closing: File[] = files,
      runoff?: IndustrySettlement['runoff']) {
      const receipts = opening.map((loan): MatchedMonth | LeadMonth => {
        const p = plan(loan);
        return 'begin' in p ? p : { id: loan.id, month, paying: loan.balance > 0, interest: 0, skim: 0, movements: [], ...p };
      });
      const result = tick.settle(banks, { month, catalog: c, deliveries, receipts, claims: new Map(), ...(runoff && { runoff }) });
      const apply = (batch = result, end = closing) => transfers.settle(batch, end);
      function finish() {
        links = apply();
        files = closing;
        tick.close(banks);
        tie();
        return result;
      }
      return { result, apply, finish };
    }
    return { month, lent, lot, sale, settle };
  }
  /** The real resolution, then the titles as their new owner must hold them. */
  function fail(bank: number, heir: number | 'outside') {
    const month = banks.creditMonths - 1, L = sheet.count;
    let equity = 0;
    for (const line of sheet.equity) equity += Number(banks.sheet[bank * L + line]);
    const owed = bank * L + sheet.columns.indexOf('otherLiabilities'), kept = bank * L + sheet.retainedEarnings;
    banks.sheet[kept] = Number(banks.sheet[kept]) - equity - 1e6;
    banks.sheet[owed] = Number(banks.sheet[owed]) + equity + 1e6;
    const before = banks.matched;
    const config = options.payoff ? { ...q.resolution, bidders: { ...q.resolution.bidders, most: 0 } } : q.resolution;
    const done = createIndustryResolution(industry, model, { config, capital: createIndustryCapital(industry, q.capital), loans: q.loanProducts })
      .step(banks, markets, { month, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null, fund: true, quarterEnd: false, playerUninsured: 0 });
    expect(done.closed.map(x => [x.bank, x.buyer])).toEqual([[bank, heir === 'outside' ? -1 : heir]]);
    if (!before) return;
    const to = heir === 'outside' ? heir : instId(heir);
    const next = before.rights.map(x => ({ ...x, loan: x.loan.shares.some(s => s.owner === bank) ? assumeMatchedLoan(x.loan, instId(bank), to) : x.loan }));
    const positions = indexRights(industry, banks, next);
    for (const [bp, p] of Object.entries(positions)) {
      const line = Math.floor(Number(bp) / B) * L + need(books[Number(bp) % B]).line;
      p.ordinary = Number(banks.sheet[line]) - (p.face + p.basis) / 100;
      banks.sheet[line] = p.ordinary + (p.face + p.basis) / 100;
    }
    banks.matched = { rights: next, positions };
  }
  return { open, tie, fail, banks, markets, model, local, remote, away, other, county, rights, position, at, pair,
    links: () => links, use: (list: File[], pairs = links) => { files = list; links = pairs; } };
}
type Panel = ReturnType<typeof panel>;
type Step = ReturnType<Panel['open']>;
const places = (p: Panel) => ({ alder: [p.local(ALDER, 0), p.local(ALDER, 1)], birch: [p.local(BIRCH, 0), p.local(BIRCH, 2)],
  cedar: p.local(CEDAR, 1), remote: [0, 1, 2].map(k => p.remote(k)), other: [0, 1, 2].map(k => p.other(k)),
  away: [ALDER, BIRCH, CEDAR, ELM, GROVE].map(b => p.away(b)) });
const close = (actual: readonly number[], expected: readonly number[], digits = 3) =>
  actual.forEach((n, i) => expect(n).toBeCloseTo(Number(expected[i]), digits));
const diff = (a: readonly number[], b: readonly number[]) => a.map((n, i) => n - Number(b[i]));
/** A month in which each title loses the same share of its principal. */
const paid = (share: number, kind: 'scheduled' | 'prepaid' = 'prepaid') => (loan: MatchedLoan): Partial<MatchedMonth> => {
  const face = Math.round(loan.balance * share);
  return { paying: face < loan.balance, movements: face ? [{ kind, before: loan.balance, face }] : [] };
};

describe('traded slices in the county markets', () => {
  it('moves a whole slice to its buyers at carrying amount and leaves the borrowers in the seller’s counties', () => {
    const p = panel(), t = p.open(), before = places(p), counties = [0, 1, 2].map(k => p.county(k));
    const total = before.alder.reduce((a, b) => a + b, 0), here = Number(before.alder[0]) / total;
    // 10,000 at 105, 20,000 at 97 and 5,000 outside. In dollars.
    t.settle([t.sale(t.lot(ALDER), [[BIRCH, 1000000, 1.05], [ELM, 2000000, 0.97], ['outside', 500000]])]).finish();
    const after = places(p);
    // The seller gives up 35,000 of face over what it holds in each county.
    close(diff(after.alder, before.alder), [-35000 * here, -35000 * (1 - here)]);
    // Birch holds 10,500: 60% at its Fir office, 40% remotely in Larch. Elm holds 19,400, all remote.
    close(diff(after.birch, before.birch), [6300, 0]);
    close(diff(after.away, before.away), [0, 4200, 0, 19400, 0]);
    close(diff(after.remote, before.remote), [0.6 * 19400, 0.4 * (10500 + 19400), 0]);
    close(diff(after.other, before.other), [5000 * here, 5000 * (1 - here), 0]);
    expect(after.cedar).toBe(before.cedar);
    // The market changes by the 500 premium and the 600 discount alone.
    const all = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
    expect(all([0, 1, 2].map(k => p.county(k))) - all(counties)).toBeCloseTo(-100, 3);
    expect(p.position(BIRCH)).toMatchObject({ face: 1000000, basis: 50000 });
    expect(p.links()).toEqual([]);
  });

  it('keeps a retained piece at the seller’s own offices and follows a part to its last claim', () => {
    const p = panel(), t = p.open(), before = places(p);
    // 100,000.01 of stock, 60,000.01 sold: a premium, a discount and one odd cent.
    t.settle([t.sale(t.lot(ALDER), [[BIRCH, 3000000, 1.05], [CEDAR, 1, 1], [GROVE, 3000000, 0.9]], 10000001)]).finish();
    const after = places(p);
    expect(before.alder.reduce((a, b) => a + b) - after.alder.reduce((a, b) => a + b)).toBeCloseTo(60000.01, 3);
    close(diff(after.away, before.away), [0, 0.4 * 31500, 0.6 * 0.01, 0, 27000]);
    expect(after.cedar - before.cedar).toBeCloseTo(0.004, 6);
    const step = (plan: Parameters<Step['settle']>[1]) => p.open().settle([], plan).finish();
    for (let i = 0; i < 3; i++) step(paid(0.1, 'scheduled'));
    const loan = need(p.rights()[0]), half = Math.floor(loan.balance / 2);
    step(() => ({ paying: false, movements: [{ kind: 'charged', before: loan.balance, face: half, back: 1918 }] }));
    const rest = loan.balance - half;
    const last = step(() => ({ paying: false, movements: [{ kind: 'sold', before: rest, face: rest, value: Math.floor(rest * 0.8) }] }));
    expect(last.serviced[0]?.closed).toBe(false);
    expect(p.rights()[0]).toMatchObject({ balance: 0 });
    // Only a claim is left. Its collections are cash, never a loan.
    let months = 0;
    while (p.rights().length) {
      const held = places(p);
      expect(held.alder.every(n => n > 0)).toBe(true);
      step(() => ({ paying: false }));
      months++;
    }
    expect(months).toBeGreaterThan(6);
  });

  it('clears the ordinary books alone: banks that buy lend what they would had the player bought', () => {
    const bank = panel(), twin = panel(), none = panel(), face = 30000000;
    const a = bank.open(), y = twin.open();
    a.settle([a.sale(a.lot(ALDER), [[BIRCH, face, 1.05], [ELM, face, 0.95]])]).finish();
    y.settle([y.sale(y.lot(ALDER), [['player', face * 2]])]).finish();
    none.open().settle().finish();
    for (let i = 0; i < 5; i++) {
      const lent = bank.open(), same = twin.open(), idle = none.open();
      const sum = (list: Float64Array) => list.reduce((s, n) => s + Math.max(0, n), 0);
      lent.lent.forEach((n, bp) => expect(Math.abs(n - Number(same.lent[bp]))).toBeLessThan(1e-3));
      // What Alder sold is no one's turnover, so all of them together lend less than untraded.
      expect(sum(lent.lent)).toBeLessThan(sum(idle.lent));
      lent.settle([], paid(0.2)).finish();
      same.settle([], paid(0.2)).finish();
      idle.settle().finish();
    }
  });

  it('gives a buyer with no book of its own a holding and no lending, and takes it away exactly', () => {
    // Alder's office loans. Of the banks only Alder makes any.
    const p = panel(), { m, book } = p.at('creOffice'), t = p.open();
    t.settle([t.sale(t.lot(ALDER, office), [[ELM, 100001, 1.03], [CEDAR, 33333, 0.99]])]).finish();
    expect(p.away(ELM, m)).toBeCloseTo(1030.01, 8);
    expect(p.remote(0, m)).toBeCloseTo(1030.01 + 330, 8);
    for (let i = 0; i < 4; i++) {
      const next = p.open();
      expect(next.lent[ELM * B + book]).toBe(0);
      expect(next.lent[CEDAR * B + book]).toBe(0);
      next.settle([], i < 3 ? paid(1 / 3) : loan => ({ paying: false, movements: [{ kind: 'prepaid', before: loan.balance, face: loan.balance }] })).finish();
      if (i < 3) expect(p.away(ELM, m)).toBeCloseTo((need(p.position(ELM, 'creOffice')).face + need(p.position(ELM, 'creOffice')).basis) / 100, 8);
    }
    expect([p.away(ELM, m), p.away(CEDAR, m), p.remote(0, m), p.remote(1, m), p.remote(2, m)]).toEqual([0, 0, 0, 0, 0]);
  });

  it('moves a remote lender’s slice sold outside to the other lenders of the same counties', () => {
    const p = panel(), t = p.open(), before = places(p), lot = t.lot(ELM), face = Math.floor(lot.principal * 0.9);
    t.settle([t.sale(lot, [['outside', face]])]).finish();
    const after = places(p), sold = face / 100;
    expect(Number(before.away[3]) - Number(after.away[3])).toBeCloseTo(sold, 2);
    expect(diff(after.other, before.other).reduce((a, b) => a + b)).toBeCloseTo(sold, 2);
    // Its counties are the pool's, so each keeps its loans whoever holds them.
    close(after.remote.map((n, k) => n + Number(after.other[k])), before.remote.map((n, k) => n + Number(before.other[k])), 2);
    expect(p.banks.matched).toBeUndefined();
    p.open().settle().finish();
  });

  it('keeps the player outside the banks’ markets as a buyer, and places what the player sells', () => {
    const p = panel(), t = p.open(), before = places(p);
    t.settle([t.sale(t.lot(ALDER), [['player', 2000001, 1.02]])]).finish();
    const bought = places(p);
    expect(diff(bought.alder, before.alder).reduce((a, b) => a + b)).toBeCloseTo(-20000.01, 3);
    expect([bought.birch, bought.cedar, bought.other]).toEqual([before.birch, before.cedar, before.other]);
    // A pool of the player's names no county: by the market's stock. One loan's file does.
    const next = p.open();
    const cell = (ci * c.tiers + 2) * c.credit.buckets;
    const pool: LoanLot = { owner: 'player', product: ci, tier: 2, cell, bucket: 0, coupon: 0.08, remaining: 40, principal: 1, whole: true, partial: 0 };
    const file: File = { id: 9, county: 1, balance: 500000, product: ci };
    // The file must be there before the month opens.
    expect(() => next.settle([next.sale({ ...pool, material: 9 }, [[ALDER, 500000, 1.1]])]).apply()).toThrow();
    const q2 = panel();
    q2.use([file, { ...file, id: 10 }]);
    const s = q2.open(), was = places(q2), whole = (id: number, buyer: number) => s.sale({ ...pool, material: id }, [[buyer, 500000, 1.1]]);
    s.settle([whole(9, ALDER), whole(10, ELM), s.sale(pool, [[BIRCH, 1000000, 0.98]])], undefined, []).finish();
    const now = places(q2);
    close(diff(now.alder, was.alder), [0, 5500]);
    close(diff(now.away, was.away), [0, 9800, 0, 5500, 0]);
    const stock = Float64Array.from(need(q2.model.loanMarkets[q2.at('ci').m]).stock), all = stock.reduce((a, b) => a + b, 0);
    close(diff(now.remote, was.remote), Array.from(stock, n => 15300 * n / all));
    expect(q2.links().map(x => x.pair).sort((a, b) => a - b)).toEqual([-1, q2.pair(ALDER, 1)]);
    // The saved office is needed while the loan lives, and goes with it.
    const links = q2.links();
    for (const bad of [[], links.slice(1), links.map(x => ({ ...x, pair: q2.pair(BIRCH, 0) })), [...links, { ...need(links[0]), id: 'x' }]]) {
      q2.use([], bad);
      expect(() => q2.open()).toThrow();
    }
    q2.use([], links);
    q2.open().settle([], paid(0.4)).finish();
    expect(q2.links()).toEqual(links);
    q2.open().settle([], paid(1)).finish();
    expect(q2.links()).toEqual([]);
  });

  it('follows a buyer that fails into the bank that assumes it, at the offices it had', () => {
    const p = panel(), t = p.open();
    t.settle([t.sale(t.lot(ALDER), [[CEDAR, 2000000, 1.04]], 5000000), t.sale(t.lot(BIRCH), [[CEDAR, 700001, 0.93]])]).finish();
    p.open().settle([], paid(0.1)).finish();
    const cedar = p.local(CEDAR, 1), away = p.away(CEDAR) + p.away(ALDER);
    p.fail(CEDAR, ALDER);
    expect(p.markets.owner[CEDAR]).toBe(ALDER);
    p.tie();
    expect(p.local(CEDAR, 1)).toBe(cedar);
    expect(p.away(ALDER)).toBeCloseTo(away, 4);
    expect(p.position(CEDAR)).toBeUndefined();
    for (let i = 0; i < 4; i++) p.open().settle([], paid(0.25)).finish();
    p.open().settle([], paid(1)).finish();
    expect(p.banks.matched).toBeUndefined();
  });

  it('follows the seller’s retained piece into its buyer, and lets a receiver’s titles go to the other lenders', () => {
    const p = panel({ payoff: true });
    // The player's own loan too, which Grove buys. Its saved place outlives the bank.
    p.use([{ id: 9, county: 1, balance: 500000, product: ci }]);
    const t = p.open();
    const own: LoanLot = { owner: 'player', material: 9, product: ci, tier: 2, cell: (ci * c.tiers + 2) * c.credit.buckets, bucket: 0,
      coupon: 0.08, remaining: 40, principal: 1, whole: true, partial: 0 };
    // Grove's book is all remote. Elm buys Alder's slice: remote in Fir and Larch alone.
    t.settle([t.sale(t.lot(ALDER, office), [[ELM, 4000000, 1.05], [GROVE, 3000000, 1.05]]),
      t.sale(t.lot(GROVE), [[ALDER, 1000000, 1.01]], 3000000), t.sale(own, [[GROVE, 500000, 1.02]])], undefined, []).finish();
    p.fail(GROVE, 'outside');
    p.tie();
    const { m } = p.at('creOffice');
    // The receiver thinned the pool evenly over the counties. Elm still holds all of its own.
    expect(p.away(ELM, m)).toBeCloseTo(42000, 4);
    expect(p.away(GROVE, m)).toBe(0);
    for (let i = 0; i < 3; i++) p.open().settle([], paid(0.5)).finish();
    expect(p.links()).toHaveLength(1);
    expect(p.away(ELM, m)).toBeCloseTo(need(p.position(ELM, 'creOffice')).face / 100 + need(p.position(ELM, 'creOffice')).basis / 100, 4);
    p.open().settle([], paid(1)).finish();
    expect(p.away(ELM, m)).toBe(0);
  });

  it('takes from the other counties what a receiver’s even release left short in one', () => {
    // The pool holds two titles in two places. Releasing one bank thins both.
    function halved(closing: boolean) {
      const p = panel(), t = p.open(), { m } = p.at('creOffice'), M = p.model.loanMarkets.length;
      t.settle([t.sale(t.lot(ALDER, office), [[ELM, 4000000, 1.05]])]).finish();
      if (closing) p.fail(GROVE, 'outside');
      const county = p.remote(0, m);
      p.markets.loanRemote[M * 2 + m] = county / 2;
      p.markets.loanRemote[m] = county / 2;
      return { p, m };
    }
    // Only the month after a bank closes may find a county short of what was lent in it.
    expect(() => halved(false).p.open()).toThrow('Invalid participant geography');
    const { p, m } = halved(true);
    p.open().settle([], paid(0.5)).finish();
    // The next month puts the title back where its seller lent.
    expect(p.remote(2, m)).toBeCloseTo(0, 6);
    expect(p.remote(0, m)).toBeCloseTo(p.away(ELM, m), 6);
  });

  it('takes a share of the whole pool for one within a rounding, and no more', () => {
    for (const [over, taken] of [[0, true], [Number.EPSILON, true], [1e-12, false]] as const) {
      const p = panel(), t = p.open(), { m } = p.at('creOffice'), M = p.model.loanMarkets.length;
      t.settle([t.sale(t.lot(ALDER, office), [[ELM, 4000000, 1.05]])]).finish();
      // One bank has taken over every other that lent there from away.
      for (let b = 0; b * M < p.markets.remoteShare.length; b++) p.markets.remoteShare[b * M + m] = b === ELM ? 1 + over : 0;
      if (taken) expect(() => p.open()).not.toThrow();
      else expect(() => p.open()).toThrow('Invalid participant geography');
    }
  });

  it('refuses titles that do not come to what their owner holds', () => {
    const p = panel(), t = p.open(), { book } = p.at('creOffice');
    t.settle([t.sale(t.lot(ALDER, office), [[ELM, 4000000, 1.05]])]).finish();
    const { positions } = need(p.banks.matched), at = ELM * books.length + book, held = need(positions[at]);
    (positions as Record<number, typeof held>)[at] = { ...held, face: held.face + 1 };
    expect(() => p.open()).toThrow('Invalid participant geography');
  });

  it('leaves every county as it was for a book that is no county market', () => {
    const p = panel({ without: 'ci' }), twin = panel({ without: 'ci' });
    const t = p.open(), z = twin.open();
    t.settle([t.sale(t.lot(ALDER), [[BIRCH, 2000000, 1.05], ['outside', 1000000]]), t.sale(t.lot(BIRCH), [[ELM, 5000]], 9000)]).finish();
    z.settle().finish();
    for (const share of [0.5, 1]) {
      const a = p.open(), b = twin.open();
      expect(p.markets.loanLocal).toEqual(twin.markets.loanLocal);
      a.settle([], paid(share)).finish();
      b.settle().finish();
    }
    expect(p.markets.loanLocal).toEqual(twin.markets.loanLocal);
    expect(p.markets.loanOther).toEqual(twin.markets.loanOther);
  });

  it('ties a batch of primaries and trades, with each placed by its own rule', () => {
    const p = panel(), t = p.open(), before = places(p);
    const lot = { owner: 'player' as const, agent: 1, material: 7, product: ci, bucket: 0, tier: 2,
      cell: (ci * c.tiers + 2) * c.credit.buckets, coupon: 0.12, remaining: 60, principal: 100000, whole: false, partial: 60000 };
    const fills = ([[BIRCH, 20000], [ELM, 40000]] as const).map(([b, principal]) => ({ buyer: instId(b), principal, consideration: principal, price: 1 }));
    const primary: Delivery = { match: { listing: { lot, month: 0, borrower: 'Oak', grade: 2, right: 'part', outside: false, monthlyLoss: 0 }, fills, unfilled: 0 },
      stock: 100000, remaining: 60, primary: { close: { loan: 7, balance: 40000, paying: true, rate: 0.12 }, agentFee: 0.005, servicingFee: fee } };
    const file = (balance: number): File[] => balance ? [{ id: 7, agent: 1, county: 2, balance, product: ci }] : [];
    t.settle([primary, t.sale(t.lot(ALDER), [[BIRCH, 1000000, 1.05], [ELM, 777777, 0.913]])], undefined, file(40000)).finish();
    const after = places(p), elm = Math.round(777777 * 0.913) / 100;
    // The credit is in Maple. Birch has an office there, and one in Fir for its part of the slice.
    close(diff(after.birch, before.birch), [6300, 200]);
    close(diff(after.away, before.away), [0, 4200, 0, 400 + elm, 0]);
    close(diff(after.remote, before.remote), [0.6 * elm, 4200 + 0.4 * elm, 400]);
    for (const balance of [30000, 7, 0]) {
      const next = p.open(), cleared = places(p);
      next.settle([next.sale(next.lot(BIRCH), [[ALDER, 100001, 1.01]], 200003)], loan => loan.primary ? { id: loan.id, month: next.month, begin: loan.primary,
        close: { loan: 7, balance, paying: balance > 0, rate: 0.12 }, events: [], servicingFee: fee } : paid(0.3)(loan), file(balance)).finish();
      expect(cleared.other).toEqual(places(p).other);
    }
    expect(p.rights().some(x => x.primary)).toBe(false);
    p.open().settle([], paid(1)).finish();
    expect(p.banks.matched).toBeUndefined();
  });

  it('refuses altered, repeated or missing evidence before it changes a county', () => {
    const p = panel(), t = p.open();
    const issue = t.settle([t.sale(t.lot(ALDER), [[BIRCH, 1000000, 1.05], ['outside', 500000]])]);
    const { result } = issue, sale = need(result.issued[0]), before = structuredClone(p.markets);
    const loan = need(sale.loans[0]), share = need(loan.shares[0]);
    for (const bad of [{ issued: [] }, { issued: [sale, sale] }, { issued: [{ ...sale, sold: sale.sold + 1 }] }, { journal: [] },
      { journal: result.journal.map(j => ({ ...j, removed: j.removed ? j.removed + 1 : 0 })) },
      { issued: [{ ...sale, loans: [{ ...loan, shares: [{ ...share, basis: share.basis - 1 }] }] }] }])
      expect(() => issue.apply({ ...result, ...bad })).toThrow();
    expect(p.markets).toEqual(before);
    issue.finish();
    expect(() => issue.apply()).toThrow();
    const next = p.open().settle([], paid(0.5)), row = need(next.result.serviced[0]);
    const held = structuredClone(p.markets);
    if ('desk' in row) throw Error('Not a primary');
    for (const serviced of [[], [row, row], [{ ...row, rows: row.rows.map(r => ({ ...r, repaid: r.repaid - 1 })) }],
      [{ ...row, rows: row.rows.map(r => ({ ...r, basis: r.basis + 1 })) }]])
      expect(() => next.apply({ ...next.result, serviced })).toThrow();
    expect(p.markets).toEqual(held);
    next.finish();
  });

  it('places parts sold later out of a retained credit beside trades, on the bank’s first place in it', () => {
    // 1,000.00 on an office in Larch: 400.00 kept, 200.00 at Alder’s office there and 400.00 with Elm.
    const p = panel(), { m } = p.at('creOffice'), s = engine.newGame(setup), { loans, ledger } = s.bank, { grid, material } = loans;
    const tier = 2, row = office * c.tiers + tier, rate = 0.125;
    material.agentEvents = [];
    material.loans.push({ id: 1, borrower: 'Oak', agent: 1, made: 0, product: office, tier, stage: PAYING, modified: false, lead: '',
      balance: 40000, lent: 40000, participated: 60000, share: 0.4, industry: -1, county: 1, cohort: 0, health: 0, cover: 1, rating: tier,
      reviewed: 0, watch: false, secured: false, exit: false, loanToValue: 0, debtService: 0 });
    material.nextId = 2;
    const volume = new Float64Array(grid.rows);
    volume[row] = 40000;
    originateLoans(c, loans, ledger, 0, volume, new Float64Array(grid.rows).fill(rate), new Float64Array(grid.rows));
    const params = loanParams(c, s.rates);
    params.floating[office] = 0;
    params.interestOnlyBuckets[office] = 3;
    const file = () => need(material.loans.find(f => f.id === 1));
    const files = (): File[] => material.loans.filter(f => f.id === 1).map(({ id, agent, county, balance, product }) =>
      ({ id, county, balance, product, ...(agent !== undefined && { agent }) }));
    const lot = { owner: 'player' as const, agent: 1, material: 1, product: office, tier, bucket: 0, cell: row * c.credit.buckets,
      coupon: rate, remaining: 60, whole: false, principal: 100000, partial: 60000 };
    const listing = { lot, month: 0, borrower: 'Oak', right: 'part' as const, grade: tier, monthlyLoss: 0, outside: false };
    const fill = (b: number, principal: number, price = 1) => ({ buyer: instId(b), principal, price, consideration: Math.round(principal * price) });
    const next = () => {
      closePeriod(c.chart, ledger);
      s.meta.monthIndex = monthIndex(s.meta.monthIndex + 1);
      material.agentEvents = [];
    };
    p.open().settle([{ match: { listing, fills: [fill(ALDER, 20000), fill(ELM, 40000)], unfilled: 0 }, stock: 100000, remaining: 60,
      primary: { close: { loan: 1, balance: 40000, paying: true, rate }, servicingFee: fee, agentFee: 0.005 } }], undefined, files()).finish();
    next();
    expect(p.links()).toEqual([{ id: '0:lot:player:loan:1:part', member: ELM, pair: -1 }]);

    function step(speed: number, sales: ReturnType<typeof fill>[] = [], trade = false) {
      const month = s.meta.monthIndex, t = p.open();
      const titles = p.rights().filter(x => x.primary).map(loan => ({ loan, stage: material.loans.find(f => f.id === 1)?.stage ?? PAYING }));
      params.smm[office] = speed;
      const work = openRetainedRunoff(c, s, titles, month % 3 === 0, params, undefined, titles.flatMap(x => x.loan.placements ? [] : [1]))
        .act({ program: 0, houseLimitShare: 1, participate: true }, [], derivedRng(42n, 'credit', 1, month));
      work.pay();
      const runoff = work.credit(createLossRates(grid), null);
      const receipts = [...runoff.evidence, ...runoff.initial].map(x => x.receipt);
      const deliveries: Delivery[] = [];
      let closing = files();
      if (sales.length) {
        const kept = structuredClone(file()), cell = cellOf(grid, material, kept), principal = sales.reduce((n, f) => n + f.principal, 0);
        const source = { ...lot, cell, bucket: cell - lot.cell, principal, partial: principal, remaining: 60 - month };
        deliveries.push({ match: { listing: { ...listing, lot: source, month }, fills: sales, unfilled: 0 }, retained: kept, stock: kept.balance, remaining: 60 - month });
        closing = closing.map(f => ({ ...f, balance: f.balance - principal }));
      }
      if (trade) deliveries.push(t.sale(t.lot(ALDER, office), [[ELM, 1000000, 1.05], [BIRCH, 300001, 0.96]]));
      const result = t.settle(deliveries, loan => receipts.find(x => x.id === loan.id) ?? paid(0.2)(loan), closing, runoff).finish();
      for (const sale of result.sales ?? []) {
        const at = cellOf(grid, material, file());
        file().balance -= sale.sold;
        grid.balance[at] = Number(grid.balance[at]) - sale.sold;
      }
      next();
      return result;
    }
    const held = () => [p.local(CEDAR, 1, m), p.away(ELM, m), p.away(BIRCH, m)];
    // Cedar has an office in Larch. Elm buys again, remotely. Elm's slice and Birch's come from Alder's Fir offices.
    step(0, [fill(CEDAR, 4000, 0.95), fill(ELM, 6000, 1.05)], true);
    close(held(), [38, 400 + 63 + 10500, 0], 5);
    expect(p.local(BIRCH, 0, m)).toBeCloseTo(2880.01, 5);
    expect(p.links()).toHaveLength(1);
    expect(p.position(ELM, 'creOffice')).toMatchObject({ face: 1046000, basis: 50300 });
    for (let i = 0; i < 3; i++) step(0.3);
    const title = need(p.rights().find(x => x.primary));
    expect(title.placements).toHaveLength(1);
    expect(p.local(CEDAR, 1, m)).toBeCloseTo((need(p.position(CEDAR, 'creOffice')).face + need(p.position(CEDAR, 'creOffice')).basis) / 100, 6);
    step(1);
    expect(p.rights().some(x => x.primary)).toBe(false);
    expect(p.links()).toEqual([]);
    expect(p.local(CEDAR, 1, m)).toBe(0);
    p.open().settle([], paid(1), []).finish();
    expect(p.banks.matched).toBeUndefined();
    expect(p.away(ELM, m)).toBe(0);
  });
});
