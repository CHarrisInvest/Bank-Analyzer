import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PAYING } from '../src/bank/material';
import { held } from '../src/businesses/syndication-book';
import { instId } from '../src/core/ids';
import { serviceLedLoan } from '../src/industry/led-loans';
import type { LoanFill, LoanMatch } from '../src/industry/loan-bids';
import { assumeMatchedLoan, issueMatchedLoans, matchedBalances, type MatchedLoan } from '../src/industry/matched-loans';
import { placeRetainedPart, retainedBalances } from '../src/industry/retained-parts';
import { LATE } from '../src/kernels/loan-grid';
import { engine, need } from './syndication-fixture';

const c = engine.catalog;
const product = c.loans.findIndex(p => p.id === 'ci_term'), tier = 2, made = 3;
const cell = (product * c.tiers + tier) * c.credit.buckets;
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
function fill(id: number, principal: number, price = 1): LoanFill {
  return { buyer: instId(id), principal, price, consideration: Math.round(principal * price) };
}
function open(retained = 40, faces = [20, 40]) {
  const partial = sum(faces), stock = partial + retained;
  const match: LoanMatch = {
    listing: { month: made, right: 'part', outside: false, borrower: 'Mill', grade: tier, monthlyLoss: 0,
      lot: { owner: 'player', agent: 1, material: 7, product, tier, bucket: 0, cell, coupon: 0.12, remaining: 60,
        whole: false, principal: stock, partial } },
    fills: faces.map((n, i) => fill(i, n)), unfilled: 0,
  };
  const close = { loan: 7, balance: retained, paying: true, rate: 0.12 };
  const primary = { close, servicingFee: 0.0025, agentFee: 0.005 };
  return need(issueMatchedLoans(made, [{ match, stock, primary, remaining: 60 }])[0]?.loans[0]);
}
function service(loan: MatchedLoan, balance: number, paying = balance > 0) {
  const begin = need(loan.primary);
  return serviceLedLoan(c.credit, loan, { id: loan.id, month: loan.month + 1, begin,
    close: { ...begin, balance, paying }, events: [], servicingFee: 0.0025 }).loan;
}
function file(loan: MatchedLoan) {
  const { lot } = loan.listing, lent = lot.principal - lot.partial;
  return { id: 7, made, agent: 1, product, tier, borrower: 'Mill', stage: PAYING, modified: false, lead: '',
    balance: need(loan.primary).balance, participated: lot.partial, lent, share: lent / lot.principal };
}
function sale(loan: MatchedLoan, fills: LoanFill[], unfilled = 0): LoanMatch {
  const partial = sum(fills.map(f => f.principal)) + unfilled;
  return { listing: { ...loan.listing, month: loan.month,
    lot: { ...loan.listing.lot, bucket: 1, cell: cell + 1, principal: partial, partial } }, fills, unfilled };
}
const place = (loan: MatchedLoan, fills: LoanFill[], unfilled = 0) =>
  placeRetainedPart(c, loan, file(loan), sale(loan, fills, unfilled));

describe('later participation in the retained piece', () => {
  it('transfers only slot zero after runoff, with the original floors at every subsequent reading', () => {
    const before = service(open(), 39);
    const copy = structuredClone(before);
    expect(matchedBalances(before)).toEqual([39, 19, 39]);
    const result = place(before, [fill(2, 9)], 3);
    const { loan } = result;
    expect(before).toEqual(copy);
    expect(loan.listing).toEqual(copy.listing);
    expect(loan.shares.slice(0, 3)).toEqual(copy.shares);
    expect(loan).toMatchObject({ id: before.id, balance: 97, remaining: 59, month: 4,
      primary: { ...need(before.primary), balance: 30 } });
    expect(result).toMatchObject({ sold: 9, cash: 9, gain: 0,
      placement: { first: 3, count: 1, retained: 30, placed: 9, whole: 97 } });
    expect(retainedBalances(c, loan)).toEqual([30, 19, 39, 9]);
    // 29 + floor(9 × 29 / 30) = 37. The old participants get
    // floor(60 × 37 / 40) = 55, split 18 + 37. Total debt is 92.
    expect(retainedBalances(c, loan, 29)).toEqual([29, 18, 37, 8]);
    expect(retainedBalances(c, loan, 1)).toEqual([1, 0, 1, 0]);
    expect(retainedBalances(c, loan, 0)).toEqual([0, 0, 0, 0]);
    expect(() => retainedBalances(c, loan, 31)).toThrow();
    expect(() => place(loan, [fill(3, 1)])).toThrow();
    expect(() => matchedBalances(loan)).toThrow();
    expect(() => service(loan, 29)).toThrow();
  });

  it('keeps the earlier rights when another part is sold after another payment', () => {
    const first = place(service(open(), 39), [fill(1, 9)]).loan;
    // Inject the next serviced close, before delivery. All prices par.
    const next = { ...first, month: 5, remaining: 58, balance: 92, primary: { ...need(first.primary), balance: 29 } };
    const second = place(next, [fill(2, 4), fill(1, 6)]).loan;
    expect(second.shares.slice(0, 4)).toEqual(first.shares);
    expect(retainedBalances(c, second)).toEqual([19, 18, 37, 8, 6, 4]);
    // 18 + 9 = 27, 27 + 8 = 35, 35 + 52 = 87.
    expect(retainedBalances(c, second, 18)).toEqual([18, 17, 35, 8, 5, 4]);
    expect(retainedBalances(c, JSON.parse(JSON.stringify(second)))).toEqual(retainedBalances(c, second));
    const assumed = assumeMatchedLoan(second, instId(1), instId(2));
    expect(assumed.shares.map(x => x.owner)).toEqual(['player', 0, 2, 2, 2, 2]);
    expect(retainedBalances(c, assumed, 18)).toEqual(retainedBalances(c, second, 18));
  });

  it('accounts for premium and discount separately across coincident and assumed owners', () => {
    const prior = assumeMatchedLoan(service(open(4000, [2000, 4000]), 3999), instId(0), instId(1));
    const bids = [fill(4, 510, 1.05), fill(1, 701, 0.99)];
    const result = place(prior, bids);
    expect(result).toEqual(place(prior, [...bids].reverse()));
    expect(result).toMatchObject({ sold: 1211, cash: 1230, gain: 19 });
    expect(result.purchases).toEqual([
      { slot: 3, ticket: '4:lot:player:loan:7', id: prior.id, owner: 1, original: 1,
        face: 701, cost: 694, basis: -7, price: 0.99 },
      { slot: 4, ticket: '4:lot:player:loan:7', id: prior.id, owner: 4, original: 4,
        face: 510, cost: 536, basis: 26, price: 1.05 },
    ]);
    const successor = assumeMatchedLoan(result.loan, instId(4), instId(1));
    expect(successor.shares.map(s => s.owner)).toEqual(['player', 1, 1, 1, 1]);
    expect(successor.shares.map(s => s.basis)).toEqual([0, 0, 0, -7, 26]);
    expect(retainedBalances(c, successor)).toEqual([2788, 1999, 3999, 701, 510]);
    const aged = { ...successor, month: 5, remaining: 58,
      shares: successor.shares.map((s, i) => i === 4 ? { ...s, basis: 25 } : s) };
    const resold = place(aged, [fill(1, 101, 0.99)]);
    expect(resold.loan.shares.map(s => s.basis)).toEqual([0, 0, 0, -7, 25, -1]);
    expect(resold.gain).toBe(-1);
  });

  it('keeps the rounded-up tenth of outstanding whole debt, even at the last cent', () => {
    const prior = service(open(), 39);
    expect(place(prior, [fill(2, 29)]).placement.retained).toBe(10);
    expect(() => place(prior, [fill(2, 30)])).toThrow();
    expect(() => place(prior, [fill(2, 29)], 1)).toThrow();
    expect(() => place(service(open(), 1), [fill(2, 1)])).toThrow();
    expect(place(service(open(), 4), [fill(2, 3)]).placement.retained).toBe(1);
  });

  it('keeps odd cents when both placement numerators exceed safe integer range', () => {
    const prior = service(open(300000001, [450000001, 450000002]), 300000000);
    const { loan } = place(prior, [fill(2, 120000000)]);
    const at = retainedBalances(c, loan, 179999999);
    // Later part is two thirds of retained. The original participants
    // are owed three times the reconstituted 299,999,998.
    expect(at).toEqual([179999999, 449999996, 449999998, 119999999]);
    expect(sum(at)).toBe(1199999992);
  });

  it('never transfers a missed, modified, liquidating, exhausted or fresh piece or a workout claim', () => {
    const late = service(open(), 40, false);
    const worked = serviceLedLoan(c.credit, late, { id: late.id, month: 5, begin: need(late.primary),
      close: { ...need(late.primary), balance: 30, paying: true }, servicingFee: 0.0025,
      events: [{ loan: 7, kind: 'forgiven', before: 40, amount: 10, back: 6 }] }).loan;
    const saved = structuredClone(worked);
    const bid = [fill(2, 1)];
    for (const loan of [open(), late, worked, service(open(), 0)]) expect(() => place(loan, bid)).toThrow();
    expect(worked).toEqual(saved);
    const assumed = assumeMatchedLoan(worked, instId(0), instId(1));
    expect(assumed.claims).toEqual(saved.claims);
    expect(assumed.claims[0]?.parts.map(s => s.face)).toEqual([6, 3, 6]);
    const good = service(open(), 39);
    for (const change of [{ modified: true }, { stage: LATE.missed }, { stage: LATE.liquidation }, { agent: 2 },
      { id: 8 }, { sbaSold: 1 }, { lead: 'Other' }, { lent: 41 }, { balance: 40 }, { share: 1 }]) {
      expect(() => placeRetainedPart(c, good, { ...file(good), ...change }, sale(good, bid))).toThrow();
    }
    expect(() => placeRetainedPart(c, { ...good, liquidating: true }, file(good), sale(good, bid))).toThrow();
  });

  it('rejects duplicate, self, stale, mispriced and corrupt slot evidence', () => {
    const prior = service(open(), 39), valid = fill(1, 9);
    for (const fills of [[], [valid, valid], [{ ...valid, buyer: 'player' as const }], [{ ...valid, buyer: 'outside' as const }],
      [{ ...valid, consideration: 8 }], [{ ...valid, principal: 9.1 }], [fill(1, 9, 1.06)], [fill(1, 0)]]) {
      expect(() => place(prior, fills)).toThrow();
    }
    const match = sale(prior, [valid]);
    for (const change of [{ month: 3 }, { borrower: 'Other' }, { outside: true }, { right: 'whole' as const },
      { lot: { ...match.listing.lot, material: 8 } }, { lot: { ...match.listing.lot, agent: 3 } }]) {
      expect(() => placeRetainedPart(c, prior, file(prior), { ...match, listing: { ...match.listing, ...change } })).toThrow();
    }
    const { loan, placement } = place(prior, [valid]);
    for (const change of [{ month: 3 }, { first: 2 }, { count: 2 }, { ticket: 'other' }, { retained: 31 },
      { placed: 8 }, { whole: 98 }]) {
      expect(() => retainedBalances(c, { ...loan, placements: [{ ...placement, ...change }] })).toThrow();
    }
    expect(() => retainedBalances(c, { ...loan, balance: 98 })).toThrow();
    expect(() => retainedBalances(c, { ...loan, shares: loan.shares.map((s, i) => i === 3 ? { ...s, basis: 1 } : s) })).toThrow();
    expect(() => place(assumeMatchedLoan(prior, 'player', instId(3)), [valid])).toThrow();
    expect(() => placeRetainedPart(c, prior, file(prior), { ...match, unfilled: 1 })).toThrow();
  });

  it('conserves every cent and never increases any slot on successive one-cent reductions', () => {
    const group = fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 6 });
    fc.assert(fc.property(group, group, group, (primary, a, b) => {
      const prior = service(open(200, primary), 180);
      const one = place(prior, a.map((n, i) => fill(i, n))).loan;
      const two = place({ ...one, month: 5, remaining: 58 }, b.map((n, i) => fill(i, n))).loan;
      expect(retainedBalances(c, two).slice(1)).toEqual([...matchedBalances(prior).slice(1), ...a, ...b]);
      const keep = 180 - sum(a) - sum(b);
      let last = retainedBalances(c, two);
      for (let n = keep - 1; n >= 0; n--) {
        const now = retainedBalances(c, two, n);
        const earlier = n + Math.floor(n * sum(b) / keep);
        const gross = earlier + Math.floor(earlier * sum(a) / (180 - sum(a)));
        if (now[0] !== n || sum(now) !== gross + Math.floor(gross * sum(primary) / 200) ||
          !now.every((face, i) => face >= 0 && face <= Number(last[i]))) return false;
        last = now;
      }
      return true;
    }));
  });

  it('leaves the historical panel on its original cumulative floors', () => {
    const parts = [1, 2, 57].map((original, member) => ({ member, original }));
    const panel = { retained: 40, parts };
    expect(held(panel, 39)).toEqual([0, 2, 56]);
    expect(held({ ...panel, primary: true }, 39)).toEqual([0, 1, 57]);
    expect(held(panel, 39)).toEqual([0, 2, 56]);
  });
});
