import { bankConfig as q } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { saleMarket } from '../src/bank/sales';
import { instId } from '../src/core/ids';
import { clearLoanBids, type LoanFill, type LoanMatch } from '../src/industry/loan-bids';
import { industryLots, quarterlyLoanMarket } from '../src/industry/loan-market';
import { assumeMatchedLoan, issueMatchedLoans, matchedBalances, serviceMatchedLoan,
  type MatchedLoan, type MatchedMonth } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState } from '../src/industry/state';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { engine, need } from './syndication-fixture';

const c = engine.catalog, month = 3;
const product = c.loans.findIndex((p) => p.id === 'ci_term');
function fill(buyer: LoanFill['buyer'], principal: number, price = 1): LoanFill {
  return { buyer, principal, price, consideration: Math.round(principal * price) };
}
function delivery(stock: number, fills: LoanFill[], part = true, unfilled = 0) {
  const principal = fills.reduce((a, f) => a + f.principal, unfilled);
  const match: LoanMatch = { listing: { month, borrower: 'Oak', right: part ? 'part' : 'whole',
    outside: !part, monthlyLoss: 0, lot: { owner: instId(0), product, cell: 7, bucket: 1,
      tier: 2, coupon: 0.08, remaining: 5, principal, whole: true, partial: part ? principal : 0 } },
    fills, unfilled };
  return { stock, match, remaining: 4 };
}
const issue = (d: ReturnType<typeof delivery>) => need(issueMatchedLoans(month, [d])[0]);
const one = (d: ReturnType<typeof delivery>) => need(issue(d).loans[0]);
function close(loan: MatchedLoan, changes: Partial<MatchedMonth> = {}) {
  return serviceMatchedLoan(c.credit, loan, { id: loan.id, month: loan.month + 1, paying: false,
    interest: 0, skim: 0, movements: [], ...changes });
}

describe('settled rights at 11a', () => {
  it('takes actual competitive fills from a $300M AI book and releases outside stock exactly once', () => {
    const banks = ['Alder', 'Elm', 'Willow'].map((name) => ({ ...need(FIXTURE_BANKS[0]), name }));
    const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
      industryFixture({ banks }), industryCreditParts(q), true);
    const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
      curveMonths: [3, 360], curveYields: [0.04, 0.04] };
    const s = createIndustryState(model, rates);
    const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
    for (const [book, factor] of [['ci', 1.5], ['mortgage', 2 / 3]] as const) {
      const k = model.books.findIndex((b) => b.id === book), line = need(model.books[k]).line;
      s.sheet[line] = Number(s.sheet[line]) * factor;
      for (let i = k * model.buckets; i < (k + 1) * model.buckets; i++)
        s.loans.balance[i] = Number(s.loans.balance[i]) * factor;
    }
    const plans = quarterlyLoanMarket(c, model, s, runs, month, 'game', 1)
      .map((p) => ({ ...p, principal: p.bank * 1000 }));
    const lot = need(industryLots(c, model, s, need(plans[0]), model.books.findIndex((b) => b.id === 'ci'), month, new Map())[0]);
    const match = need(clearLoanBids(c, model, s, runs, { month, rates, market: saleMarket(c, 0, 0), claims: new Map(),
      room: { plans }, listings: [{ lot, month, borrower: 'Oak', right: 'whole', monthlyLoss: 0, outside: true }] }).matches[0]);
    expect(match.fills.map((f) => f.buyer)).toEqual([1, 2, 'outside']);
    const d = { match, stock: lot.principal + 77, remaining: lot.remaining };
    const result = issue(d);
    expect(result.loans.map((l) => l.balance)).toEqual([1000, 2000]);
    expect(result.retained).toBe(77);
    expect(result.cash).toBe(match.fills.reduce((v, x) => v + Math.round(x.principal * x.price), 0));
    expect(result.gain).toBe(result.cash - lot.principal);
    for (const loan of result.loans) {
      const entry = need(loan.shares[0]);
      expect(loan.shares).toHaveLength(1);
      expect(entry.cost).toBe(loan.balance + entry.basis);
      expect(close(loan, { interest: 4 }).rows[0]?.cash).toBe(4);
      expect(() => close(loan, { interest: 4, skim: 1 })).toThrow();
    }
  });

  it('keeps the actual service right after exhausting the cap and pays only the lead opening accrual', () => {
    const d = delivery(10000, [fill(instId(2), 3000, 0.95), fill('player', 2000, 1.05)]);
    const before = structuredClone(d);
    const sale = issue(d);
    expect(sale).toMatchObject({ sold: 5000, retained: 5000, cash: 4950, gain: -50, accrued: [] });
    const loan = need(sale.loans[0]);
    expect(loan.shares.map((s) => [s.original, s.face, s.cost, s.basis])).toEqual([
      [0, 5000, 5000, 0], ['player', 2000, 2100, 100], [2, 3000, 2850, -150],
    ]);
    const opening = need(issueMatchedLoans(month, [{ ...d, opening: { interest: 60, skim: 5 } }])[0]);
    expect(opening.accrued.map((r) => r.cash)).toEqual([35, 10, 15]);
    expect(opening.loans).toEqual(sale.loans);
    const first = close(loan, { paying: true, interest: 120, skim: 10,
      movements: [{ before: 10000, kind: 'scheduled', face: 1000 }] });
    expect(first.rows.map((r) => [r.principal, r.cash, r.accretion, r.basis])).toEqual([
      [4500, 570, 0, 0], [1800, 220, -25, 75], [2700, 330, 38, -112],
    ]);
    const missed = close(first.loan);
    expect(missed.rows.map((r) => r.basis)).toEqual([0, 75, -112]);
    const end = close(missed.loan, { interest: 240, skim: 20, paying: true,
      movements: [{ before: 9000, kind: 'prepaid', face: 9000 }] });
    expect(end.rows.map((r) => [r.cash, r.accretion, r.basis])).toEqual([
      [4640, 0, 0], [1840, -75, 0], [2760, 112, 0],
    ]);
    expect(end.closed).toBe(true);
    expect(d).toEqual(before);
    expect(issue(d)).toEqual(sale);
    expect(issue({ ...d, match: { ...d.match, fills: [...d.match.fills].reverse() } })).toEqual(sale);
  });

  it('uses carrying cost for loss, proceeds and property and accelerates prepaid basis before default', () => {
    for (const [price, basis] of [[0.9, -1000], [1, 0], [1.1, 1000]] as const) {
      const loan = one(delivery(10000, [fill('player', 10000, price)], false));
      const partial = close(loan, { movements: [{ kind: 'prepaid', before: 10000, face: 2000 }] });
      expect(partial.rows[0]).toMatchObject({ basis: basis * 0.8, cash: 2000, accretion: 0 - basis / 5 });
      const charge = close(partial.loan, { movements: [{ kind: 'charged', before: 8000, face: 8000, back: 0 }] });
      expect(charge.rows[0]).toMatchObject({ loss: 8000 + basis * 0.8, basis: 0, charged: 8000, accretion: 0 });
      for (const kind of ['sold', 'taken'] as const) {
        const sold = close(partial.loan, { movements: [{ kind, before: 8000, face: 8000, value: 8100 }] });
        expect(sold.rows[0]).toMatchObject({ gain: 100 - basis * 0.8, loss: 0, basis: 0,
          cash: kind === 'sold' ? 8100 : 0, inKind: kind === 'taken' ? 8100 : 0 });
        expect(() => close(sold.loan)).toThrow();
      }
    }
  });

  it('pays two concurrent notes from one dated calendar after principal, transfer and servicer assumption', () => {
    const loan = one(delivery(10000, [fill(instId(1), 5000)]));
    const event = close(loan, { movements: [
      { kind: 'charged', before: 10000, face: 4000, back: 1918 },
      { kind: 'charged', before: 6000, face: 4000, back: 1918 },
      { kind: 'sold', before: 2000, face: 2000, value: 1800 },
    ] });
    expect(event.loan.balance).toBe(0);
    expect(event.closed).toBe(false);
    for (const r of event.rows) expect(r).toMatchObject({ charged: 4000, loss: 4000, noted: 1918,
      claims: 1918, recovered: 0, cash: 900, gain: -100 });
    let current = event.loan;
    let paid = 0;
    for (let age = 1; age <= 24; age++) {
      if (age === 7) current = assumeMatchedLoan(current, instId(0), instId(2));
      if (age === 9) current = assumeMatchedLoan(current, instId(1), instId(2));
      const receipt = close(current);
      // Two notes of 1,918 each. Pooling would wrongly remit 201 for 18 months, then 218.
      const due = age < 6 ? 0 : age === 24 ? 118 : 100;
      paid += due;
      expect(receipt.collections).toEqual([{ month: 4, event: 0, due }, { month: 4, event: 1, due }]);
      expect(receipt.rows.map((r) => [r.owner, r.cash, r.claims])).toEqual([
        [age >= 7 ? 2 : 0, due, 1918 - paid], [age >= 9 ? 2 : 1, due, 1918 - paid],
      ]);
      expect(receipt.closed).toBe(age === 24);
      current = receipt.loan;
    }
    expect(paid).toBe(1918);
    expect(() => close(current)).toThrow();
    expect(event.loan.claims).toHaveLength(2);
    expect(event.loan.shares.map((s) => s.owner)).toEqual([0, 1]);
  });

  it('rejects reused title, corrupted cash, stale or overdrawn movements, and altered claim cursors', () => {
    const d = delivery(100, [fill('player', 50)]);
    const { match } = d;
    const paid = issue(d);
    const loan = need(paid.loans[0]);
    expect(() => issueMatchedLoans(month, [d, d])).toThrow();
    expect(() => issueMatchedLoans(month, [d], new Set([paid.ticket]))).toThrow();
    expect(() => issueMatchedLoans(month + 1, [d])).toThrow();
    expect(() => issue({ ...d, stock: 50 })).toThrow();
    expect(() => issue({ ...d, stock: Number.MAX_SAFE_INTEGER + 1 })).toThrow();
    for (const fills of [[fill('player', 20), fill('player', 30)], [fill(instId(0), 50)], [fill('outside', 50)],
      [fill('player', 49)], [fill('player', 50.1)], [{ ...fill('player', 50), consideration: 48 }], []])
      expect(() => issue({ ...d, match: { ...match, fills } })).toThrow();
    const move = { kind: 'charged', before: 100, face: 50, back: 25 } as const;
    const result = close(loan, { movements: [move] });
    expect(() => close(loan, { id: 'another' })).toThrow();
    expect(() => close(result.loan, { month: month + 1 })).toThrow();
    expect(() => close(result.loan, { month: month + 4 })).toThrow();
    expect(() => close(loan, { movements: [move, move] })).toThrow();
    expect(() => close(loan, { movements: [{ ...move, back: 51 }] })).toThrow();
    expect(() => close(loan, { movements: [{ ...move, face: 101 }] })).toThrow();
    expect(() => close(loan, { movements: [{ ...move, back: -1 }] })).toThrow();
    expect(() => close(loan, { interest: 1, skim: 1 })).toThrow();
    const note = need(result.loan.claims[0]);
    for (const claims of [[note, note], [{ ...note, collected: 1 }], [{ ...note, parts: [] }],
      [{ ...note, parts: [{ face: 26 }, { face: 1 }] }]])
      expect(() => close({ ...result.loan, claims })).toThrow();
  });

  it('never overdraws small shares at maximum skim, even with four equal slots and two cents gross', () => {
    const loan = one(delivery(4, [fill('player', 1), fill(instId(1), 1), fill(instId(2), 1)]));
    const receipt = close(loan, { interest: 2, skim: 1 });
    expect(receipt.rows.map((r) => r.cash)).toEqual([2, 0, 0, 0]);
    expect(() => close(loan, { interest: 2, skim: 2 })).toThrow();
  });

  it('conserves face, basis, receipts and claims per owner across odd cents and large exact products', () => {
    const size = fc.integer({ min: 1, max: 1_000_000_000 });
    fc.assert(fc.property(size, fc.array(size, { minLength: 1, maxLength: 7 }), size, size, size,
      (held, parts, payment, charge, interest) => {
        const stock = parts.reduce((v, n) => v + n, held);
        const d = delivery(stock, parts.map((n, i) => fill(instId(i + 1), n, i % 2 ? 0.91 : 1.08)));
        const loan = one(d);
        const skim = Number((BigInt(stock - held) * BigInt(interest)) / BigInt(stock));
        const paid = 1 + payment % (stock - 1);
        const lost = 1 + charge % (stock - paid);
        const back = Math.floor(lost / 2);
        const first = close(loan, { interest, skim, paying: true,
          movements: [{ kind: 'prepaid', before: stock, face: paid }] });
        const result = close(first.loan, { movements: [{ kind: 'charged', before: stock - paid, face: lost, back }] });
        const end = stock - paid - lost;
        expect(matchedBalances(result.loan).reduce((v, n) => v + n, 0)).toBe(end);
        expect(first.rows.reduce((v, r) => v + r.cash, 0)).toBe(paid + interest);
        expect(result.rows.reduce((v, r) => v + r.claims, 0)).toBe(back);
        result.rows.forEach((r, i) => {
          const start = need(loan.shares[i]), pay = need(first.rows[i]);
          expect(r.principal + r.charged + pay.repaid).toBe(start.face);
          expect(r.principal + r.basis + r.loss + pay.repaid).toBe(start.cost + pay.accretion);
          expect(r.claims).toBeLessThanOrEqual(r.charged);
          expect(pay.cash).toBeGreaterThanOrEqual(0);
          expect(r.principal).toBeGreaterThanOrEqual(0);
        });
      }));
  });
});
