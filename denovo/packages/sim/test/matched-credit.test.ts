import { appendFileSync } from 'node:fs';
import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { ordinaryBasis } from '../src/bank/loan-book';
import { titleMonth, titlePays } from '../src/bank/title-rates';
import { instId } from '../src/core/ids';
import { createBookConditions, createDrivers, nationalConditions, nationalDrivers, SERIES, type SeriesSource } from '../src/credit/conditions';
import { NO_CYCLE } from '../src/index';
import type { LoanLot } from '../src/industry/loan-market';
import { createMatchedCredit, removeSoldTiers } from '../src/industry/matched-credit';
import { issueMatchedLoans, serviceMatchedLoan, type MatchedLoan, type MatchedMonth } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth, type IndustryAccrual } from '../src/industry/month';
import { createIndustryState, type IndustryState, type PastRates } from '../src/industry/state';
import { LATE_SLOTS } from '../src/kernels/loan-grid';
import { industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog;
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const past = { months: 240, at: () => rates };
const seller = instId(0);
type Fill = readonly [buyer: LoanLot['owner'], principal: number, price: number];
type Right = NonNullable<IndustryState['matched']>['rights'][number];

function bench(book = 'ci') {
  const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(q), true);
  const s = createIndustryState(model, rates);
  const observed: IndustryAccrual[] = [];
  const panel = createIndustryMonth(model, undefined, row => { observed.push({ ...row }); });
  const pass = createMatchedCredit(c, model, null);
  const at = model.books.findIndex(b => b.id === book), B = model.books.length, K = model.buckets;
  const product = c.loans.findIndex(p => p.id === model.config.books[book]?.product);
  const line = need(model.books[at]).line;

  /** Every loan of the seller's book of one tier and age, and none behind. */
  function single(bucket: number, tier: number) {
    const { balance, coupon, remTerm } = s.loans;
    let total = 0;
    for (let k = 0; k < K; k++) total += Number(balance[at * K + k]);
    balance.fill(0, at * K, (at + 1) * K);
    balance[at * K + bucket] = total;
    s.tierMix.fill(0, at * model.tiers, (at + 1) * model.tiers);
    s.tierMix[at * model.tiers + tier] = 1;
    s.late.fill(0, at * LATE_SLOTS, (at + 1) * LATE_SLOTS);
    return lot(bucket, tier, Math.round(total * 100), Number(coupon[at * K + bucket]), Number(remTerm[at * K + bucket]));
  }
  function lot(bucket: number, tier: number, principal: number, coupon = Number(s.loans.coupon[at * K + bucket]),
    remaining = Number(s.loans.remTerm[at * K + bucket])): LoanLot {
    return { owner: seller, product, tier, bucket, cell: at * K + bucket, coupon, remaining, principal, whole: true, partial: 0 };
  }
  /** Rights beside the panel, which goes on untraded. */
  const beside = (loans: readonly MatchedLoan[]): IndustryState => ({ ...s,
    matched: { rights: loans.map((loan): Right => ({ book: at, loan })), positions: [] } as unknown as NonNullable<IndustryState['matched']> });
  const env = (month: number, stress = 0, now: typeof rates = rates, source?: SeriesSource) => {
    const conditions = createBookConditions(model.credit);
    conditions.cycle.fill(stress);
    conditions.stress = stress ? 1 : 0;
    if (source) nationalConditions(model.credit, nationalDrivers(model.credit, source, createDrivers(model.credit)), null, conditions);
    return { rates: now, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: month % 3 === 2,
      loanOriginations: new Float64Array(model.count * B), credit: { conditions, ...(source ? { source, historyMonths: 239 } : {}) } };
  };
  function play(month: number, stress = 0, now = rates, source?: SeriesSource) {
    const e = env(month, stress, now, source);
    panel.decide(s, now);
    const off = panel.runOff(s, e);
    const row = { repaid: Number(off.repaid[at]) * 100, lost: Number(off.chargedOff[at]) * 100 };
    const tick = panel.open(s, e);
    tick.accrue(s);
    return { tick, row };
  }
  const service = (loans: readonly MatchedLoan[], month: number, stress = 0, history: PastRates = past, source?: SeriesSource) => pass.open(beside(loans),
    { month, daysInMonth: 30, past: history, credit: env(month, stress, rates, source).credit, player: createBookConditions(c.credit) });
  return { model, s, panel, pass, at, K, line, product, single, lot, beside, env, play, service, observed };
}

function sell(lot: LoanLot, month: number, fills: readonly Fill[], right: 'whole' | 'part' = 'whole', stock = lot.principal) {
  const sold = fills.reduce((n, f) => n + f[1], 0);
  const listing = { month, lot: { ...lot, principal: sold, partial: right === 'part' ? sold : 0 }, borrower: 'pool:0:ci', right,
    monthlyLoss: 0, outside: right === 'whole' };
  return { stock, remaining: Math.max(1, lot.remaining - 1), match: { listing, unfilled: 0,
    fills: fills.map(([buyer, principal, price]) => ({ buyer, principal, price, consideration: Math.round(principal * price) })) } };
}
const issue = (month: number, delivery: ReturnType<typeof sell>) => need(issueMatchedLoans(month, [delivery])[0]).loans;
const out = process.env['DENOVO_PROBE'];
const note = (row: readonly unknown[]) => { if (out) appendFileSync(out, row.join('\t') + '\n'); };
const faces = (r: MatchedMonth, kind: string) => r.movements.reduce((n, m) => n + (m.kind === kind ? m.face : 0), 0);
const backs = (r: MatchedMonth) => r.movements.reduce((n, m) => n + (m.kind === 'charged' ? m.back : 0), 0);

/** Services to the end, holding every month to `serviceMatchedLoan`. */
function run(x: ReturnType<typeof bench>, opening: MatchedLoan, stress = 0) {
  let loan = opening, repaid = 0, charged = 0, back = 0, months = 0, claimsOnly = 0;
  for (let month = opening.month + 1; months < 600; month++, months++) {
    x.s.creditMonths = month;
    const { receipts } = x.service([loan], month, stress), r = need(receipts[0]);
    expect(receipts).toHaveLength(1);
    if (!loan.balance) {
      claimsOnly++;
      expect(r).toEqual({ id: loan.id, month, paying: false, interest: 0, skim: 0, movements: [] });
    }
    const out = serviceMatchedLoan(c.credit, loan, r);
    repaid += faces(r, 'scheduled') + faces(r, 'prepaid');
    charged += faces(r, 'charged');
    back += backs(r);
    loan = out.loan;
    const collected = back - loan.claims.reduce((n, y) => n + y.parts.reduce((a, b) => a + b.face, 0) - y.collected, 0);
    if (out.closed) return { loan, repaid, charged, back, collected, months, claimsOnly };
  }
  throw Error('Never discharged: ' + loan.balance);
}

describe('credit on matched rights', () => {
  it('pays down, earns and prepays a first month as worked by hand', () => {
    const x = bench(), lot = x.lot(1, 0, 1e9, 0.06, 61);
    const loan = need(issue(0, sell(lot, 0, [[instId(1), 1e9, 1]]))[0]);
    x.s.creditMonths = 1;
    const r = need(x.service([loan], 1).receipts[0]);
    // 60 payments left at 0.5% a month: 10M × 0.005 / (1.005^60 − 1) = 143,328.02.
    expect(r.movements[0]).toEqual({ kind: 'scheduled', before: 1e9, face: 14332802 });
    const book = need(x.model.books[x.at]);
    const smm = Math.max(0, 1 - Math.pow(1 - book.runoff, 1 / 12) - 1 / book.termMonths);
    expect(faces(r, 'prepaid')).toBe(Math.round((1e9 - 14332802) * smm));
    expect(faces(r, 'charged')).toBe(0);
    const closing = 1e9 - r.movements.reduce((n, m) => n + m.face, 0);
    expect(r).toMatchObject({ paying: true, skim: 0, interest: Math.round((1e9 + closing) / 2 * 0.06 * 30 / 365) });
  });

  it('takes a quarter of a point on the participants alone, and never on a whole loan', () => {
    const x = bench(), lot = x.lot(1, 1, 6e8, 0.08, 60);
    const fills: Fill[] = [[instId(1), 3e8, 0.95], [instId(2), 2e8, 1.04], ['player', 1e8, 1]];
    const part = need(issue(0, sell(lot, 0, fills, 'part', 1e9))[0]);
    const whole = issue(0, sell(lot, 0, fills));
    expect(whole).toHaveLength(3);
    x.s.creditMonths = 1;
    const r = need(x.service([part], 1).receipts[0]);
    const closing = 1e9 - r.movements.reduce((n, m) => n + m.face, 0);
    expect(r.skim).toBe(Math.round((1e9 + closing) / 2 * 0.6 * 0.0025 * 30 / 365));
    const { receipts } = x.service(whole, 1);
    expect(receipts.map(y => y.id)).toEqual(whole.map(y => y.id));
    expect(receipts.every(y => y.skim === 0)).toBe(true);
    for (const [i, loan] of whole.entries()) serviceMatchedLoan(c.credit, loan, need(receipts[i]));
  });

  it.each(['part', 'whole'] as const)('discharges every cent of a %s right held by several, at a discount and a premium', right => {
    for (const stress of [0, 2]) {
      const x = bench(), lot = x.lot(1, 3, 123456789, undefined, 60);
      const fills: Fill[] = [[instId(1), 100000001, 0.93], [instId(2), 20000000, 1.05], ['player', 3456788, 0.99]];
      for (const loan of issue(0, sell(lot, 0, fills, right, right === 'part' ? 150000000 : lot.principal))) {
        const end = run(x, loan, stress);
        expect(end.repaid + end.charged).toBe(loan.balance);
        expect(end.loan).toMatchObject({ balance: 0, claims: [] });
        expect(end.loan.shares.every(y => y.basis === 0)).toBe(true);
        expect(end.charged).toBeGreaterThan(0);
        expect(end.back).toBe(0);
      }
    }
  });

  it('finishes the smallest balances', () => {
    for (const principal of [1, 2, 7, 99]) {
      const x = bench(), loan = need(issue(0, sell(x.lot(0, 0, principal), 0, [[instId(1), principal, 1]]))[0]);
      expect(run(x, loan).repaid).toBe(principal);
    }
  });

  it("writes the player's installment loans off whole and collects later, to a right with claims alone", () => {
    const x = bench();
    const product = c.loans.findIndex(p => p.id === 'personal_installment');
    const lot: LoanLot = { owner: 'player', product, tier: c.tiers - 1, bucket: 2, cell: 0, coupon: 0.14, remaining: 20, principal: 5e8, whole: true, partial: 0 };
    const loan = need(issue(0, sell(lot, 0, [[instId(1), 5e8, 1.01]]))[0]);
    const end = run(x, loan);
    expect(end.repaid + end.charged).toBe(5e8);
    expect(end.back).toBeGreaterThan(0);
    expect(end.collected).toBe(end.back);
    expect(end.claimsOnly).toBeGreaterThan(0);
  });

  /** A slice sold in month 0 and its twin left in the seller's book. The
   * economy turns in month `from`, and rates move by `rise` a month. */
  function twins(book: string, bucket: number, tier: number, months: number, stress = 0, from = 0, rise = 0) {
    // Unemployment climbs four points over a year, and property falls a quarter.
    const turn = (month: number) => Math.min(1, Math.max(0, (month - from + 1) / 12));
    const source = (month: number): SeriesSource | undefined => from === 0 ? undefined : { value: (series, ago) =>
      series === SERIES.unemployment ? 0.042 + 0.04 * turn(month - ago) : series === SERIES.naturalUnemployment ? 0.042 : series === SERIES.prime ? 0.07 : 100 - 25 * turn(month - ago) };
    const x = bench(book), lot = x.single(bucket, tier);
    const at = (month: number) => month <= 0 ? rates : { ...rates, sofr: 0.04 + rise * month, prime: 0.07 + rise * month,
      curveYields: rates.curveYields.map(y => y + rise * month) };
    x.play(0, 0, rates, source(0)).tick.close(x.s);
    // Delivery is of paying loans, so the twin starts with none behind either.
    x.s.late.fill(0, x.at * LATE_SLOTS, (x.at + 1) * LATE_SLOTS);
    const held = () => Number(x.s.sheet[x.line]) * 100;
    const stock = Math.floor(held());
    let loan = need(issue(0, sell({ ...lot, principal: stock }, 0, [[instId(1), stock, 1]]))[0]);
    const grid = { repaid: 0, lost: 0, interest: 0 }, own = { repaid: 0, lost: 0, interest: 0 };
    const yearly = () => {
      let n = 0;
      for (let k = 0; k < x.K; k++) n += Number(x.s.loans.balance[x.at * x.K + k]) * Number(x.s.loans.coupon[x.at * x.K + k]) * 100;
      return n;
    };
    for (let month = 1; month <= months; month++) {
      const row = need(x.service([loan], month, stress, { months: 240, at: ago => at(month - ago) }, source(month)).receipts[0]);
      const opening = held();
      const played = x.play(month, stress, at(month), source(month));
      grid.repaid += played.row.repaid;
      grid.lost += played.row.lost;
      // The coupon is set as the month opens.
      grid.interest += (opening / held() + 1) / 2 * yearly() * 30 / 365;
      played.tick.close(x.s);
      own.repaid += faces(row, 'scheduled') + faces(row, 'prepaid');
      own.lost += faces(row, 'charged') - backs(row);
      own.interest += row.interest;
      loan = serviceMatchedLoan(c.credit, loan, row).loan;
    }
    const gap = (k: keyof typeof grid) => own[k] / grid[k] - 1;
    return { lost: gap('lost'), interest: gap('interest'), repaid: gap('repaid'), ofSlice: (own.lost - grid.lost) / stock, balance: loan.balance / held() - 1, start: stock, grid, own };
  }

  const slices = [['ci', 1, 1], ['ci', 1, 3], ['auto', 0, 2], ['mortgage', 1, 2], ['creOffice', 3, 2]] as const;
  it.each(slices)('loses, repays and earns over 24 months what its twin in the grid does (%s, bucket %i, tier %i)', (book, bucket, tier) => {
    for (const stress of [0, 1.5]) {
      const x = twins(book, bucket, tier, 24, stress);
      note([book, bucket, tier, stress, 1, x.lost, x.interest, x.repaid, x.balance, x.ofSlice]);
      expect(Math.abs(x.lost)).toBeLessThan(0.005);
      expect(Math.abs(x.interest)).toBeLessThan(0.001);
      expect(Math.abs(x.repaid)).toBeLessThan(0.005);
    }
  });

  it.each(slices)('meets a recession that comes a year after the sale as its twin does (%s, bucket %i, tier %i)', (book, bucket, tier) => {
    const x = twins(book, bucket, tier, 48, 0, 13), y = twins(book, bucket, tier, 24, 0, 13);
    note([book, bucket, tier, 'onset 24 months', '', y.lost, y.interest, y.repaid, y.balance, y.ofSlice]);
    note([book, bucket, tier, 'onset 48 months', '', x.lost, x.interest, x.repaid, x.balance, x.ofSlice, x.grid.lost / x.start]);
    for (const z of [x, y]) expect(Math.abs(z.lost)).toBeLessThan(0.03);
  });

  it.each([['ci', 1, 1], ['mortgage', 3, 1], ['creOffice', 3, 2], ['creOffice', 5, 2]] as const)('follows rates as its twin does, resets and all (%s, bucket %i)', (book, bucket, tier) => {
    const x = twins(book, bucket, tier, 36, 0, 0, 0.0005);
    note([book, bucket, tier, 'rates +5 bp a month', '', x.lost, x.interest, x.repaid, x.balance, x.ofSlice]);
    expect(Math.abs(x.interest)).toBeLessThan(0.004);
  });

  it('keeps the industry whole in loss, principal and interest through settlement', () => {
    const play = (mode: 'left' | 'sold' | 'sold, mix kept') => {
      const x = bench(), totals = { lost: 0, interest: 0 };
      let own = 0;
      for (let month = 0; month < 24; month++) {
        const e = x.env(month, 1);
        x.panel.decide(x.s, rates);
        const { receipts } = x.pass.open(x.s, { month, daysInMonth: 30, past, credit: e.credit });
        x.panel.runOff(x.s, e);
        const tick = x.panel.open(x.s, e);
        tick.accrue(x.s);
        // As the pool stands once the month's loans have run off and aged.
        const lot = x.lot(1, 3, 2e8);
        const deliveries = month === 0 && mode !== 'left' ? [{ ...sell(lot, 0, [[instId(1), 1.2e8, 1], [instId(2), 0.8e8, 1]], 'part', 3e8), remaining: lot.remaining }] : [];
        tick.settle(x.s, { catalog: c, month, deliveries, receipts, claims: new Map() });
        if (mode === 'sold') removeSoldTiers(c, x.model, x.s, deliveries);
        own += receipts.reduce((n, y) => n + faces(y, 'charged'), 0) / 100;
        totals.lost += Number(x.s.bookChargeOffs[x.at]);
        x.observed.length = 0;
        tick.close(x.s);
        totals.interest += x.observed.reduce((n, y) => n + y.loanIncome, 0);
      }
      return { ...totals, own };
    };
    const left = play('left'), sold = play('sold'), kept = play('sold, mix kept');
    note(['industry', 'lost', left.lost, sold.lost, kept.lost, 'slice', sold.own]);
    note(['industry', 'interest', left.interest, sold.interest, kept.interest]);
    expect(sold.own).toBeGreaterThan(0);
    expect(Math.abs(sold.lost - left.lost)).toBeLessThan(sold.own * 0.1);
    expect(Math.abs(kept.lost - left.lost)).toBeGreaterThan(Math.abs(sold.lost - left.lost));
    expect(sold.interest / left.interest).toBeCloseTo(1, 4);
  });

  it("covers the player's share alone, at its own lifetime loss, from the month it is bought", () => {
    const x = bench(), lot = x.lot(1, 3, 6e8, undefined, 48);
    const local = { conditions: createBookConditions(c.credit), basis: ordinaryBasis(c) };
    const part = need(issue(0, sell(lot, 0, [[instId(1), 4e8, 1], ['player', 2e8, 1.02]], 'part', 8e8))[0]);
    const twice = need(issue(0, sell(lot, 0, [[instId(1), 2e8, 1], ['player', 4e8, 1.02]], 'part', 8e8))[0]);
    const other = need(issue(0, sell(lot, 0, [[instId(1), 6e8, 1]], 'part', 8e8))[0]);
    const pass = x.pass.open(x.beside([]), { month: 0, daysInMonth: 31, past });
    const one = (loan: MatchedLoan) => need(pass.assess({ issued: [{ loans: [loan, other] }], serviced: [] }, local)[0]);
    const first = one(part);
    expect(pass.assess({ issued: [{ loans: [other] }], serviced: [] }, local)).toEqual([]);
    expect(first).toMatchObject({ id: part.id, pastDue: false });
    expect(first.acl).toBeGreaterThan(0);
    expect(first.acl).toBeLessThan(2e8 * 0.2);
    expect(Math.abs(one({ ...twice, id: 'other' }).acl - 2 * first.acl)).toBeLessThanOrEqual(1);
    note(['player ACL of face', first.acl / 2e8]);
    x.s.creditMonths = 1;
    const next = x.service([part], 1), closed = serviceMatchedLoan(c.credit, part, need(next.receipts[0]));
    const after = next.assess({ issued: [], serviced: [closed] }, local);
    expect(after).toHaveLength(1);
    expect(after[0]?.sale).toBeUndefined();
    expect(() => next.assess({ issued: [], serviced: [closed, closed] }, local)).toThrow();
    // Read off the opening alone, never the panel once it has moved on. The month assesses what the player holds after the
    // other banks' credit: a title read as it opened comes to the same, and one that was not is refused.
    const live = x.beside([part]), late = x.pass.open(live, { month: 1, daysInMonth: 30, past });
    const fresh = need(issue(1, sell(lot, 1, [[instId(1), 4e8, 1], ['player', 2e8, 1.02]], 'part', 8e8))[0]);
    expect(late.assess({ issued: [{ loans: [{ ...fresh, id: 'read' }] }], serviced: [] }, local)).toHaveLength(1);
    const early = late.assess({ issued: [], serviced: [closed] }, local);
    expect(early).toHaveLength(1);
    live.creditMonths = 2;
    expect(late.assess({ issued: [], serviced: [closed] }, local)).toEqual(early);
    expect(() => late.assess({ issued: [{ loans: [{ ...fresh, id: 'unread' }] }], serviced: [] }, local)).toThrow();
  });

  it('goes on losing after its seller has failed, draws nothing and writes nothing', () => {
    const x = bench(), loan = need(issue(0, sell(x.lot(1, 3, 5e8), 0, [[instId(1), 5e8, 1]]))[0]);
    for (let month = 0; month < 8; month++) x.play(month).tick.close(x.s);
    const now = { ...loan, month: 7, remaining: loan.remaining - 7 };
    const open = need(x.service([now], 8).receipts[0]);
    x.s.closed[0] = 7;
    const before = structuredClone(x.s);
    const failed = need(x.service([now], 8).receipts[0]);
    expect(faces(failed, 'charged')).toBeGreaterThan(faces(open, 'charged') / 2);
    expect(x.service([now], 8).receipts[0]).toEqual(failed);
    expect(x.s).toEqual(before);
  });

  it('refuses a right out of its month, and leaves primaries to the file', () => {
    const x = bench(), loan = need(issue(0, sell(x.lot(1, 0, 1e8), 0, [[instId(1), 1e8, 1]]))[0]);
    x.s.creditMonths = 2;
    expect(() => x.service([loan], 2)).toThrow();
    x.s.creditMonths = 1;
    expect(() => x.service([loan, loan], 1)).toThrow();
    expect(x.service([{ ...loan, primary: {} } as unknown as MatchedLoan], 1).receipts).toEqual([]);
  });
});

describe('what a title goes on to pay', () => {
  it.each(['ci', 'creOffice', 'mortgage'])('is what the month after reads of it, whatever rates do: %s', book => {
    const x = bench(book), basis = ordinaryBasis(c), conditions = createBookConditions(c.credit), { servicingFee } = q.sales.participations;
    const at = (m: number) => ({ ...rates, sofr: 0.04 + 0.015 * Math.sin(m / 9), prime: 0.07 + 0.015 * Math.sin(m / 9),
      mortgage30y: 0.06 + 0.01 * Math.sin(m / 14), curveYields: [0.04 + 0.015 * Math.sin(m / 9), 0.045 + 0.01 * Math.sin(m / 14)] });
    let set = 0;
    for (let bucket = 0; bucket < x.K; bucket++) {
      const lot = x.lot(bucket, 1, 100_000_000), loan = need(issue(0, sell({ ...lot, principal: 200_000_000 }, 0, [['player', 100_000_000, 1]], 'part', 200_000_000))[0]);
      let was: ReturnType<ReturnType<typeof x.pass.open>['assess']>[number] | undefined;
      for (let month = 1; month < 100; month += 1) {
        x.s.creditMonths = month;
        const now = { ...loan, month }, pass = x.service([{ ...loan, month: month - 1 }], month, 0, { months: 240, at: ago => at(month - ago) });
        const [row] = pass.assess({ issued: [], serviced: [{ loan: now }] }, { conditions, basis });
        const title = { floats: need(row?.floats), over: need(row?.over), ...(row?.resets && { resets: row.resets }) };
        if (was) {
          const before = { floats: need(was.floats), over: need(was.over), ...(was.resets && { resets: was.resets }) };
          expect(titlePays(c, x.product, before, at(month))).toBeCloseTo(need(row?.rate), 12);
          expect(titleMonth(c, x.product, before, at(month)).over).toBeCloseTo(title.over, 12);
          if (Math.abs(title.over - before.over) > 1e-6) set++;
        } else if (!x.model.books[x.at]?.resetShare) expect(row?.rate).toBeCloseTo(lot.coupon - servicingFee, 2);
        was = row;
      }
    }
    // Loans on property are set again once they are five years old. The others keep what they have over their index.
    expect(set > 0).toBe(book === 'creOffice');
  });
});
