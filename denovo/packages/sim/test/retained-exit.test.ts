import { describe, expect, it, vi } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { cashBalance } from '../src/bank/bank';
import { loanParams, originateLoans } from '../src/bank/loan-book';
import { PAYING, type LoanAction, type MaterialLoan } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import type { LedTitle } from '../src/businesses/led-settlement';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { serviceLedLoan } from '../src/industry/led-loans';
import type { LoanMatch } from '../src/industry/loan-bids';
import { assumeMatchedLoan, issueMatchedLoans } from '../src/industry/matched-loans';
import { placeRetainedPart, serviceRetainedParts } from '../src/industry/retained-parts';
import { LATE } from '../src/kernels/loan-grid';
import { engine, need, OFFICE } from './syndication-fixture';

const c = engine.catalog, base = engine.newGame(setup);
const product = c.loans.findIndex(p => p.id === OFFICE), tier = 2;
const row = product * c.tiers + tier, cell = row * c.credit.buckets;
const rate = 0.125, servicingFee = 0.0025;
const settings = { program: 0, houseLimitShare: 1, participate: true };
const secure = (loan = 1): LoanAction => ({ action: 'secure', loan });
const modify = (loan = 1, program = 'abNote'): LoanAction => ({ action: 'restructure', loan, program });

// The second office is twice the first. Original participant 60%,
// later buyers 4% at a discount and 6% at a premium, agent 30%.
function fixture(count = 1) {
  const s = structuredClone(base), { loans, ledger } = s.bank;
  const { grid, material } = loans;
  const volume = new Float64Array(grid.rows), titles: LedTitle[] = [];
  material.agentEvents = [];
  for (let id = 1; id <= count; id++) {
    const borrower = 'Office ' + id, principal = 100000 * id, partial = 60000 * id;
    const lot = { owner: 'player' as const, agent: 1, material: id, product, tier, bucket: 0, cell,
      coupon: rate, remaining: 60, whole: false, principal, partial };
    const match: LoanMatch = {
      listing: { lot, month: 0, right: 'part', borrower, grade: tier, monthlyLoss: 0, outside: false },
      fills: [{ buyer: instId(0), principal: partial, price: 1, consideration: partial }], unfilled: 0,
    };
    const close = { loan: id, balance: principal - partial, paying: true, rate };
    const primary = { close, servicingFee, agentFee: 0.005 };
    const issued = need(issueMatchedLoans(0, [{ match, stock: principal, primary, remaining: 60 }])[0]?.loans[0]);
    const held = serviceLedLoan(c.credit, issued, { id: issued.id, month: 1, begin: close, close, events: [], servicingFee });
    const file: MaterialLoan = { id, borrower, agent: 1, made: 0, product, tier, stage: PAYING,
      modified: false, lead: '', balance: close.balance, lent: close.balance, participated: partial, share: 0.4,
      industry: -1, county: 0, cohort: 0, health: 0, cover: 1, rating: tier, reviewed: 0, watch: false,
      secured: false, exit: false, loanToValue: 0, debtService: 0 };
    const sale = placeRetainedPart(c, held.loan, file, {
      listing: { ...match.listing, month: 1, lot: { ...lot, principal: 10000 * id, partial: 10000 * id } },
      fills: [{ buyer: instId(1), principal: 4000 * id, price: 0.95, consideration: 3800 * id },
        { buyer: instId(2), principal: 6000 * id, price: 1.05, consideration: 6300 * id }], unfilled: 0 });
    file.balance -= sale.sold;
    material.loans.push(file);
    titles.push({ loan: sale.loan, stage: PAYING });
    volume[row] = Number(volume[row]) + file.balance;
  }
  material.nextId = count + 1;
  originateLoans(c, loans, ledger, 0, volume, new Float64Array(grid.rows).fill(rate), new Float64Array(grid.rows));
  closePeriod(c.chart, ledger);
  closePeriod(c.chart, ledger);
  s.meta.monthIndex = monthIndex(2);
  const params = loanParams(c, s.rates);
  params.floating[product] = 0;
  params.interestOnlyBuckets[product] = 3;
  params.smm[product] = 0;
  return { s, params, titles };
}
type Fixture = ReturnType<typeof fixture>;

function month(f: Fixture, actions: LoanAction[] = [], leaves = true, credit = false) {
  const { s, titles, params } = f, { loans, ledger } = s.bank, m = s.meta.monthIndex;
  const rng = derivedRng(42n, 'credit', 1, m);
  const chance = vi.spyOn(rng, 'chance').mockReturnValue(leaves);
  vi.spyOn(rng, 'uniform').mockReturnValue(0);
  vi.spyOn(rng, 'normal').mockReturnValue(0);
  const start = cashBalance(c, s.bank);
  const work = openRetainedRunoff(c, s, titles, m % 3 === 0, params).act(settings, actions, rng);
  work.pay();
  const rates = createLossRates(loans.grid);
  rates.hazard.fill(1);
  rates.loss.fill(1);
  const close = work.credit(rates, credit ? rng : null);
  const entries = (source: string) => ledger.journal.filter(x => x.period === m && x.source === source)
    .flatMap(x => x.lines.map(line => line.amount));
  const results = close.evidence.map(({ title, receipt }) => close.service(title, receipt));
  function advance() {
    closePeriod(c.chart, ledger);
    s.meta.monthIndex = monthIndex(m + 1);
    loans.material.agentEvents = [];
    f.titles = results.map(({ loan }, i) => ({ loan, stage: need(close.evidence[i]).stage }));
  }
  return { work, chance, close, entries, results, advance, cash: cashBalance(c, s.bank) - start };
}

function troubled(count = 1, speed = 0) {
  const f = fixture(count);
  f.params.smm[product] = speed;
  const miss = month(f, [], false, true);
  expect(miss.close.evidence.map(x => x.stage)).toEqual(Array(count).fill(LATE.troubled));
  miss.advance();
  f.params.smm[product] = 0;
  return f;
}

describe('collateral call after an effective workout on a split title', () => {
  it('pays off an extension once before runoff without interest, catch-up or skim', () => {
    const f = troubled(), { loans } = f.s.bank;
    const { close, work, results, chance, cash, entries } = month(f, [modify(1, 'extension'), secure(), secure()]);
    const { title, receipt } = need(close.evidence[0]), before = structuredClone(close.evidence);
    expect(chance).toHaveBeenCalledTimes(1);
    expect(work.applied).toMatchObject([{ program: 'extension', before: 30000, written: 0 }]);
    expect(receipt).toMatchObject({ restructured: true, events: [], begin: { rate, paying: false },
      runoff: { exited: true, before: 0, afterScheduled: 0, after: 0 } });
    expect(loans.material.month.left).toBe(30000);
    expect(cash).toBe(30000);
    expect(entries('loans.sold')).toEqual([-30000, 30000]);
    expect(entries('loans.forgiven')).toEqual([]);
    const result = need(results[0]);
    expect(result.closed).toBe(true);
    expect(result.movements).toEqual([{ kind: 'prepaid', before: 30000, after: 0, removed: [30000, 60000, 4000, 6000] }]);
    expect(result.rows.map(r => r.accretion)).toEqual([0, 0, 200, -300]);
    expect(result.rows.every(r => !r.interest && !r.charged && !r.recovered && !r.loss && !r.basis)).toBe(true);
    expect(result.desk).toMatchObject({ fee: 0, catchUp: 0, accrual: 0,
      row: { principal: 70000, skim: 0, remitted: [60000, 4000, 6000] } });
    expect(() => serviceRetainedParts(c, title.loan, receipt)).toThrow('Invalid primary loan');
    const repeated = close.service(title, receipt);
    expect(repeated).toEqual(result);
    Object.assign(repeated.loan.listing, { borrower: 'Altered' });
    expect(close.service(title, receipt)).toEqual(result);
    expect(close.evidence).toStrictEqual(before);
    expect(entries('loans.sold')).toEqual([-30000, 30000]);
  });

  it('writes down before payoff, keeping both old sets of claims until the final collection', () => {
    const f = troubled(2), { loans } = f.s.bank;
    const cut = month(f, [modify(2), modify(), secure(), secure(2)]);
    expect(cut.chance).toHaveBeenCalledTimes(2);
    expect(cut.cash).toBe(67500);
    expect(cut.entries('loans.sold')).toEqual([-67500, 67500]);
    expect(cut.entries('loans.forgiven')).toEqual([-22500, 22500]);
    expect(loans.chargedOff[product]).toBe(22500);
    expect(loans.flows.prepaid[product]).toBe(0);
    expect(loans.flows.scheduled[product]).toBe(0);
    expect(loans.material.loans).toEqual([]);
    expect(loans.recoveries.reduce((a, b) => a + b, 0)).toBe(6750);
    const tape = need(loans.material.agentEvents), first = need(cut.close.evidence[0]);
    expect(tape.map(e => e.loan)).toEqual([2, 1]);
    tape.reverse();
    expect(() => cut.close.service(first.title, first.receipt)).toThrow();
    tape.reverse();
    const rights = [2250, 4500, 300, 450];
    for (const [i, result] of cut.results.entries()) {
      const scale = (n: number) => n * (i + 1);
      const { title, receipt } = need(cut.close.evidence[i]);
      expect(() => serviceRetainedParts(c, title.loan, receipt)).toThrow('Invalid primary loan');
      expect(receipt.runoff).toEqual({ loan: i + 1, month: 3, exited: true, before: 0, afterScheduled: 0, after: 0 });
      expect(result.movements.map(x => x.kind)).toEqual(['forgiven', 'prepaid']);
      expect(result.rows.map(r => r.charged)).toEqual([7500, 15000, 1000, 1500].map(scale));
      expect(result.rows.map(r => r.cash)).toEqual([22500, 45000, 3000, 4500].map(scale));
      expect(result.rows.map(r => r.loss)).toEqual([7500, 15000, 950, 1575].map(scale));
      expect(result.rows.map(r => r.accretion)).toEqual([0, 0, 150, -225].map(scale));
      expect(result.rows.map(r => r.noted)).toEqual(rights.map(scale));
      expect(result.rows.every(r => !r.principal && !r.interest && !r.fee && !r.recovered && !r.basis)).toBe(true);
      expect(result.desk.row).toMatchObject({ principal: scale(52500), claims: scale(5250), loss: 0,
        forgiven: scale(12250), outstanding: 0, skim: 0, interest: 0 });
      expect(result.closed).toBe(false);
    }
    cut.advance();
    // 2250 = 18 × 118 + 126. 4500 = 18 × 236 + 252.
    // Pooling both would pay 355 each month, one cent too much.
    const totals = [[0, 0, 0, 0], [0, 0, 0, 0]];
    for (let age = 1; age <= 24; age++) {
      if (age === 12) {
        for (const t of f.titles) t.loan = assumeMatchedLoan(t.loan, instId(2), instId(1));
      }
      const due = age < 6 ? 0 : age < 24 ? 118 : 126;
      const step = month(f);
      expect(step.cash).toBe(3 * due);
      expect(step.entries('loans.recovered')).toEqual(due ? [3 * due, -3 * due] : []);
      expect(loans.recovered[product]).toBe(3 * due);
      for (const [i, result] of step.results.entries()) {
        expect(result.rows.map(r => r.owner)).toEqual(['player', 0, 1, age < 12 ? 2 : 1]);
        expect(result.movements).toEqual([]);
        expect(result.closed).toBe(age === 24);
        expect(result.rows[0]?.cash).toBe(due * (i + 1));
        const paid = need(totals[i]);
        for (const r of result.rows) {
          expect(r.cash).toBe(r.recovered);
          paid[r.slot] = Number(paid[r.slot]) + r.recovered;
          expect(r.claims).toBe(Number(rights[r.slot]) * (i + 1) - Number(paid[r.slot]));
        }
        const bank = Number(paid[0]), later = Math.floor(bank / 3), discount = Math.floor(later * 0.4);
        expect(paid).toEqual([bank, Math.floor((bank + later) * 1.5), discount, later - discount]);
      }
      step.advance();
    }
    expect(totals).toEqual([rights, rights.map(n => n * 2)]);
    expect(f.titles.every(t => !t.loan.claims.length)).toBe(true);
    expect(loans.recoveries.every(x => !x)).toBe(true);
  });

  it('distinguishes reversed or ineffective actions and a borrower staying', () => {
    for (const actions of [[secure(), modify()], [modify(), secure()], [modify(1, 'none'), secure()]]) {
      const f = troubled();
      const { close, chance, results, entries } = month(f, actions, false);
      expect(chance).toHaveBeenCalledTimes(actions[0]?.program === 'abNote' ? 1 : 0);
      const { title, receipt } = need(close.evidence[0]);
      expect(receipt.runoff.exited).toBeUndefined();
      expect(entries('loans.sold')).toEqual([]);
      expect(results[0]?.rows[0]?.principal).toBe(actions[0]?.program === 'none' ? 30000 : 22500);
      expect(() => close.service(title, { ...receipt, runoff: { ...receipt.runoff, exited: true } })).toThrow();
    }
  });

  it('keeps the last cent on an A/B cut and distinguishes a full credit charge from a departure', () => {
    // No shipped program can forgive even a whole one-cent piece.
    expect(Math.max(...c.config.workouts.programs.map(p => p.forgiven))).toBe(0.25);
    const small = month(troubled(1, 29999 / 30000), [modify(), secure()]);
    expect(small.work.applied).toMatchObject([{ before: 1, written: 0, back: 0 }]);
    expect(small.results[0]?.movements.map(x => x.removed)).toEqual([[1, 1, 0, 0]]);
    const f = troubled();
    month(f).advance();
    month(f, [], false, true).advance();
    const charge = month(f, [], false, true);
    expect(charge.close.evidence[0]?.receipt.runoff.exited).toBeUndefined();
    expect(charge.results[0]?.movements.map(x => x.kind)).toEqual(['charged']);
    expect(charge.results[0]?.closed).toBe(true);
    expect(charge.results[0]?.rows.map(r => r.loss)).toEqual([30000, 60000, 3800, 6300]);
    expect(charge.cash).toBe(0);
  });

  it('refuses mismatched, altered, missing or stale evidence even after observing the departure', () => {
    const f = troubled(2);
    const { close, advance } = month(f, [modify(), secure(), modify(2, 'extension'), secure(2)]);
    const { title, receipt } = need(close.evidence[0]), other = need(close.evidence[1]);
    const event = need(receipt.events[0]);
    expect(() => close.service(title, other.receipt)).toThrow();
    expect(() => close.service(other.title, receipt)).toThrow();
    expect(() => close.service(title, { ...receipt, events: [], restructured: true })).toThrow();
    expect(() => close.service(title, { ...receipt, events: [{ ...event, amount: 7501 }] })).toThrow();
    expect(() => close.service(title, { ...receipt, events: [{ ...event, back: 2249 }] })).toThrow();
    expect(() => close.service(title, { ...receipt, runoff: {
      loan: 1, month: 3, before: 22500, afterScheduled: 22500, after: 0 } })).toThrow();
    expect(() => close.service(title, { ...receipt, runoff: { ...receipt.runoff, after: 1 } })).toThrow();
    const tape = need(f.s.bank.loans.material.agentEvents);
    const removed = need(tape.pop());
    expect(() => close.service(title, receipt)).toThrow();
    tape.push(removed);
    advance();
    expect(() => close.service(title, receipt)).toThrow();
  });
});
