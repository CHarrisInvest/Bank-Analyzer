import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PAYING } from '../src/bank/material';
import { claims, held, others, type AgentEvent } from '../src/businesses/syndication-book';
import { instId } from '../src/core/ids';
import { serviceLedLoan } from '../src/industry/led-loans';
import type { LoanFill, LoanMatch } from '../src/industry/loan-bids';
import type { LedRight } from '../src/industry/matched-book';
import { assumeMatchedLoan, issueMatchedLoans, matchedBalances } from '../src/industry/matched-loans';
import { placeRetainedPart, retainedBalances, serviceRetainedParts, type RetainedReceipt } from '../src/industry/retained-parts';
import { engine, need } from './syndication-fixture';

const c = engine.catalog, made = 3, tier = 2, servicingFee = 0.0025;
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
function bid(id: number, principal: number, price = 1): LoanFill {
  return { buyer: instId(id), principal, price, consideration: Math.round(principal * price) };
}
function issued(property = false, scale = 1000, material = 7) {
  const product = c.loans.findIndex(p => p.id === (property ? 'cre_nonowner_office' : 'ci_term'));
  const cell = (product * c.tiers + tier) * c.credit.buckets, stock = 100 * scale;
  const match: LoanMatch = {
    listing: { month: made, right: 'part', outside: false, borrower: 'Carriage', grade: tier, monthlyLoss: 0,
      lot: { owner: 'player', agent: 1, material, product, tier, bucket: 0, cell, coupon: 0.12,
        remaining: 5, whole: false, principal: stock, partial: 60 * scale } },
    fills: [bid(0, 20 * scale), bid(1, 40 * scale)], unfilled: 0,
  };
  const close = { loan: material, balance: 40 * scale, paying: true, rate: 0.12 };
  const primary = { close, servicingFee, agentFee: 0.005 };
  const loan = need(issueMatchedLoans(made, [{ match, stock, primary, remaining: 5 }])[0]?.loans[0]);
  return serviceLedLoan(c.credit, loan, { id: loan.id, month: 4, begin: close, close, events: [], servicingFee });
}
const priced = [bid(1, 4000, 0.95), bid(2, 6000, 1.05)];
function sell(loan: LedRight, fills = priced) {
  const { lot, borrower } = loan.listing, lent = lot.principal - lot.partial;
  const partial = sum(fills.map(f => f.principal)), { balance, loan: id } = need(loan.primary);
  const listing = { ...loan.listing, month: loan.month,
    lot: { ...lot, bucket: 1, cell: lot.cell + 1, principal: partial, partial } };
  const file = { id, made, agent: 1, product: lot.product, tier, borrower, stage: PAYING, modified: false,
    lead: '', balance, participated: lot.partial, lent, share: lent / lot.principal };
  return placeRetainedPart(c, loan, file, { listing, fills, unfilled: 0 });
}
function receipt(l: LedRight, balance: number, paying: boolean, events: AgentEvent[] = []): RetainedReceipt {
  const begin = need(l.primary), month = l.month + 1;
  const after = begin.balance - (events[0]?.kind === 'forgiven' ? events[0].amount : 0);
  return { id: l.id, month, begin, close: { ...begin, balance, paying }, servicingFee, events,
    runoff: { month, loan: begin.loan, before: after, afterScheduled: after, after } };
}
const step = (l: LedRight, n: number, paying: boolean, events: AgentEvent[] = []) =>
  serviceRetainedParts(c, l, receipt(l, n, paying, events));
function payoff(l: LedRight) {
  const r = receipt(l, 0, false);
  return serviceRetainedParts(c, l, { ...r, runoff: { ...r.runoff, after: 0 } });
}
function twice(scale: number, id = 7) {
  const first = sell(issued(true, scale, id).loan, [bid(1, 4 * scale), bid(2, 6 * scale)]);
  const next = step(first.loan, 30 * scale, true);
  return sell(next.loan, [bid(1, 4 * scale), bid(3, 6 * scale)]).loan;
}
function note(scale: number, id = 7) {
  const late = step(twice(scale, id), 20 * scale, false);
  return step(late.loan, 15 * scale, true, [{ loan: id, kind: 'forgiven', before: 20 * scale,
    amount: 5 * scale, back: Math.round(5 * scale * 0.3) }]);
}

describe('one material servicing pass through later sales', () => {
  it('changes the stock at delivery, accrues next month, and keeps the skim through miss and cure', () => {
    const before = issued(), sale = sell(before.loan);
    expect(before.desk.row).toMatchObject({ interest: 613, outstanding: 60000 });
    expect(sale).toMatchObject({ cash: 10100, gain: 100, outstanding: 70000,
      credit: { placed: 60000, retained: 40000, balance: 30000 } });
    expect(sale.holding).toEqual([20000, 40000, 4000, 6000]);
    expect(held(sale.credit, 30000)).toEqual(sale.holding);
    expect(others(sale.credit, 30000)).toBe(70000);
    const month = step(sale.loan, 30000, true);
    expect(month.desk).toMatchObject({ fee: 0, accrual: 713, row: { skim: 15, holding: sale.holding } });
    // On the first 60,000 the agent's 13 comes on top of 600. On the 10,000 sold later its 2 comes out of 100.
    expect(sum(month.desk.row.remitted)).toBe(698);
    expect(month.rows.map(r => r.accretion)).toEqual([0, 0, 0, 50, -75]);
    expect(month.rows[0]).toMatchObject({ interest: 300, fee: 15, cash: 15 });
    const miss = step(month.loan, 30000, false);
    expect(miss.desk.row).toMatchObject({ interest: 356, skim: 7 });
    expect(miss.rows.map(r => r.basis)).toEqual([0, 0, 0, -150, 225]);
    const cure = step(miss.loan, 30000, true, [
      { loan: 7, kind: 'cured', before: 30000, amount: 0, months: 2, interest: 600 },
    ]);
    expect(cure.desk).toMatchObject({ fee: 0, catchUp: 1425, accrual: 356, row: { skim: 36 } });
    expect(sum(cure.desk.row.remitted)).toBe(1745);
    expect(cure.rows.map(r => r.basis)).toEqual([0, 0, 0, -75, 112]);
    expect(cure.rows[0]).toMatchObject({ cash: 636, interest: 750 });
  });

  it('splits scheduled and prepaid reductions and distinguishes a maturity from an exit', () => {
    const { loan } = sell(issued().loan), r = receipt(loan, 18000, true);
    const result = serviceRetainedParts(c, loan, { ...r, runoff: { ...r.runoff, afterScheduled: 27000, after: 18000 } });
    expect(result.movements.map(m => m.kind)).toEqual(['scheduled', 'prepaid']);
    expect(result.movements.map(m => m.removed)).toEqual([[3000, 2000, 4000, 400, 600], [9000, 6000, 12000, 1200, 1800]]);
    // Accelerate a third of the residual basis, then one quarter of the rest.
    expect(result.rows.map(x => x.accretion)).toEqual([0, 0, 0, 100, -150]);
    expect(result.desk.row).toMatchObject({ interest: 570, skim: 12, outstanding: 42000, principal: 28000 });
    expect(sum(result.desk.row.remitted)).toBe(28558);
    const end = receipt(result.loan, 0, false);
    const runoff = { ...end.runoff, before: 0, afterScheduled: 0, after: 0 };
    const matured = serviceRetainedParts(c, result.loan, { ...end, begin: end.close, runoff });
    expect(matured.movements[0]?.kind).toBe('matured');
    expect(matured.rows.map(x => x.cash)).toEqual([18000, 12000, 24000, 2400, 3600]);
    expect(matured.rows.map(x => x.accretion)).toEqual([0, 0, 0, 100, -150]);
    const left = serviceRetainedParts(c, result.loan, { ...end, runoff: { ...runoff, exited: true } });
    expect(left.movements[0]?.kind).toBe('prepaid');
    expect(left.desk.row.interest).toBe(214);
    expect(left.closed && matured.closed).toBe(true);
  });

  it.each([false, true])('uses carrying loss, then transfers collateral once (property %s)', property => {
    const late = step(sell(issued(property).loan).loan, 30000, false);
    const write = step(late.loan, 15000, false, [{ loan: 7, kind: 'charged', before: 30000, amount: 15000 }]);
    expect(write.loan.liquidating).toBe(true);
    expect(write.desk.row).toMatchObject({ loss: 35000, outstanding: 35000 });
    expect(write.rows.map(x => x.loss)).toEqual([15000, 10000, 20000, 1900, 3150]);
    const wait = step(write.loan, 15000, false);
    const end = step(wait.loan, 0, false, [{ loan: 7, kind: property ? 'taken' : 'sold', before: 15000, amount: 15000 }]);
    expect(end.closed).toBe(true);
    expect(end.desk.row).toMatchObject({ proceeds: property ? 0 : 35000, inKind: property ? 35000 : 0 });
    expect(end.rows.map(x => x.gain)).toEqual([0, 0, 0, 100, -150]);
    expect(end.rows.map(x => x.basis)).toEqual([0, 0, 0, 0, 0]);
    expect(sum(end.desk.row.remitted)).toBe(property ? 0 : 35000);
  });

  it('resumes payments on an evidenced modification without inventing cure cash', () => {
    const late = step(sell(issued().loan).loan, 30000, false).loan;
    const r = receipt(late, 29000, true);
    const modified = serviceRetainedParts(c, late, { ...r, restructured: true,
      runoff: { ...r.runoff, afterScheduled: 29000, after: 29000 } });
    expect(modified.desk.catchUp).toBe(0);
    expect(modified.movements.map(x => x.kind)).toEqual(['scheduled']);
    expect(modified.rows[0]?.repaid).toBe(1000);
    expect(() => step(late, 30000, true)).toThrow();
  });

  it('keeps two workout schedules and their cents after repayment and holder succession', () => {
    let retained = 0;
    for (const id of [7, 8]) {
      const write = note(1000, id);
      // At 1,500 retained, the last group has 750, the preceding group
      // has 750 on 2,250, and initial participants have 4,500 on 3,000.
      const rights = [1500, 1500, 3000, 300, 450, 300, 450];
      expect(write.rows.map(r => r.noted)).toEqual(rights);
      expect(write.desk.row).toMatchObject({ claims: 6000, forgiven: 14000, outstanding: 60000 });
      const before = structuredClone(write.loan);
      expect(() => sell(write.loan, [bid(4, 1)])).toThrow();
      expect(write.loan).toEqual(before);
      let loan = write.loan;
      const totals = rights.map(() => 0);
      for (let age = 1; age <= 24; age++) {
        if (age === 10) loan = assumeMatchedLoan(loan, instId(2), instId(1));
        const result = age === 1 ? payoff(loan) : step(loan, 0, false);
        const due = age < 6 ? 0 : age < 24 ? 78 : 96;
        expect(result.collections).toEqual([{ month: write.loan.month, event: 0, due: due * 5,
          retained: due, participants: due * 4 }]);
        expect(result.desk.row.recovered).toBe(due * 4);
        expect(result.desk.row.claims).toBe(claims(result.desk.credit));
        expect(result.closed).toBe(age === 24);
        if (age >= 10) expect(result.rows.map(x => x.owner)).toEqual(['player', 0, 1, 1, 1, 1, 3]);
        for (const x of result.rows) {
          totals[x.slot] = Number(totals[x.slot]) + x.recovered;
          expect(x.claims).toBe(Number(rights[x.slot]) - Number(totals[x.slot]));
          if (age > 1) expect(x.cash).toBe(x.recovered);
        }
        retained += need(result.rows[0]).recovered;
        loan = JSON.parse(JSON.stringify(result.loan));
      }
      expect(totals).toEqual(rights);
      expect(loan.claims).toEqual([]);
      expect(() => step(loan, 0, false)).toThrow();
    }
    expect(retained).toBe(3000);
  });

  it('pays tiny recoveries only in the final month and only to the slots charged', () => {
    const one = sell(issued(true, 1).loan, [bid(1, 9), bid(2, 1)]);
    const two = sell(step(one.loan, 30, true).loan, [bid(1, 9), bid(3, 1)]);
    const late = step(two.loan, 20, false);
    const write = step(late.loan, 15, true, [{ loan: 7, kind: 'forgiven', before: 20, amount: 5, back: 2 }]);
    // Back 2 gives 1 on 2, 1 on 3 and 6 on 4. Both later pairs
    // fell from 9 + 1 to 6 + 1, so only the first slots have a claim.
    expect(write.rows.map(x => x.charged)).toEqual([5, 6, 11, 3, 0, 3, 0]);
    expect(write.rows.map(x => x.noted)).toEqual([2, 2, 4, 1, 0, 1, 0]);
    expect(write.rows.every(r => r.noted <= r.charged)).toBe(true);
    let loan = payoff(write.loan).loan;
    for (let age = 2; age <= 24; age++) {
      const result = step(loan, 0, false);
      expect(result.rows.map(r => r.recovered)).toEqual(write.rows.map(r => age === 24 ? r.noted : 0));
      loan = result.loan;
    }
  });

  it('carries the layered fractional rights through consecutive small installments', () => {
    const write = note(13);
    expect(write.desk.row.claims).toBe(80);
    let loan = payoff(write.loan).loan;
    for (let age = 2; age <= 24; age++) {
      const result = step(loan, 0, false);
      // On 1 cent the new groups get 0, the originals 1. On 2
      // cumulative cents the groups get 1 each and the originals 6.
      const due = age < 6 ? 0 : age === 24 ? 8 : age % 2 === 0 ? 1 : 7;
      expect(result.desk.row.recovered).toBe(due);
      loan = result.loan;
    }
    expect(loan.claims).toEqual([]);
  });

  it('rejects stale or inconsistent tape, loan, basis and claim evidence before delivery', () => {
    const { loan } = sell(issued().loan);
    const r = receipt(loan, 29000, true);
    expect(() => serviceLedLoan(c.credit, loan, r)).toThrow();
    expect(() => matchedBalances(loan)).toThrow();
    expect(() => assumeMatchedLoan(loan, instId(1), 'player')).toThrow();
    expect(() => serviceRetainedParts(c, loan, r)).toThrow();
    expect(() => serviceRetainedParts(c, loan, { ...receipt(loan, 30000, true), servicingFee: 0 })).toThrow();
    for (const change of [{ before: 29000 }, { afterScheduled: 28000 }, { after: 28999 },
      { after: 29000.1 }, { month: 4 }, { loan: 8 }, { exited: true as const }]) {
      expect(() => serviceRetainedParts(c, loan, { ...r, runoff: { ...r.runoff, after: 29000, ...change } })).toThrow();
    }
    expect(() => step({ ...loan, balance: loan.balance - 1 }, 30000, true)).toThrow();
    expect(() => step({ ...loan, shares: loan.shares.map((s, i) => i === 4 ? { ...s, basis: 299 } : s) }, 30000, true)).toThrow();
    const worked = note(1000).loan, n = need(worked.claims[0]);
    const parts = n.parts.map((p, i) => ({ face: p.face + (i === 3 ? 1 : i === 4 ? -1 : 0) }));
    for (const bad of [{ month: 5 }, { collected: 1 }, { parts }, { parts: parts.slice(1) },
      { reduction: { before: 16000, after: 15000 } }]) {
      expect(() => payoff({ ...worked, claims: [{ ...n, ...bad }] })).toThrow();
    }
    expect(() => step(worked, 0, false, [{ loan: 7, kind: 'taken', before: 15000, amount: 15000 }])).toThrow();
  });

  it('reconciles each buyer cost through odd scheduled payments, prepayments and a second sale', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 0, max: 20000 }),
      (first, scheduled) => {
        const sale = sell(issued().loan, [bid(0, first, 0.95), bid(1, 10000 - first, 1.05)]);
        const one = step(sale.loan, 30000, true);
        const two = sell(one.loan, [bid(1, 3333, 0.91), bid(2, 6667, 1.04)]);
        const r = receipt(two.loan, 0, false);
        const end = serviceRetainedParts(c, two.loan, { ...r, runoff: { ...r.runoff, afterScheduled: scheduled, after: 0 } });
        const balances = retainedBalances(c, two.loan, scheduled);
        const count = scheduled > 0 && scheduled < 20000 ? 2 : 1;
        if (end.movements.length !== count || !end.closed || end.desk.fee) return false;
        const opening = retainedBalances(c, two.loan);
        return end.rows.every((x, i) => {
          const s = need(two.loan.shares[i]);
          const firstMove = scheduled === 20000 ? Number(opening[i]) : Number(opening[i]) - Number(balances[i]);
          // The first buyers already earned one installment. Slot zero
          // retained 20,000 after the two sales, at par.
          const carrying = i ? s.cost + (one.rows[i]?.accretion ?? 0) : 20000;
          return x.basis === 0 && x.repaid === opening[i] && x.accretion === -s.basis &&
            x.repaid + s.basis === carrying && end.movements[0]?.removed[i] === firstMove;
        });
      }));
  });
});
