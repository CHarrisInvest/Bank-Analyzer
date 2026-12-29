import { describe, expect, it, vi } from 'vitest';
import { setup } from '../bin/servicing';
import { closePeriod } from '../src/accounting/ledger';
import { cashBalance } from '../src/bank/bank';
import { actOnRetainedLoans, beginLoanMonth, chargeOffLoans, loanParams, originateLoans, runOffLoans } from '../src/bank/loan-book';
import { PAYING, type LoanAction, type MaterialLoan } from '../src/bank/material';
import { openRetainedRunoff } from '../src/bank/retained-runoff';
import { readLedOpening, type LedTitle } from '../src/businesses/led-settlement';
import { instId, monthIndex } from '../src/core/ids';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { serviceLedLoan } from '../src/industry/led-loans';
import type { LoanMatch } from '../src/industry/loan-bids';
import { issueMatchedLoans } from '../src/industry/matched-loans';
import { placeRetainedPart, serviceRetainedParts } from '../src/industry/retained-parts';
import { LATE } from '../src/kernels/loan-grid';
import { engine, need, OFFICE } from './syndication-fixture';

const c = engine.catalog, base = engine.newGame(setup);
const product = c.loans.findIndex(p => p.id === OFFICE), tier = 2;
const row = product * c.tiers + tier, cell = row * c.credit.buckets;
const settings = { program: 0, houseLimitShare: 1, participate: true };
const secure: LoanAction = { action: 'secure', loan: 1 };
const note: LoanAction = { action: 'restructure', loan: 1, program: 'abNote' };

function contract(id: number) {
  const borrower = 'Office ' + id, servicingFee = 0.0025;
  const lot = { owner: 'player' as const, agent: 1, material: id, product, tier, bucket: 0, cell,
    coupon: 0, remaining: 5, whole: false, principal: 100000, partial: 60000 };
  const match: LoanMatch = {
    listing: { lot, month: 0, right: 'part', borrower, grade: tier, monthlyLoss: 0, outside: false },
    fills: [{ buyer: instId(0), principal: 60000, price: 1, consideration: 60000 }], unfilled: 0,
  };
  const close = { loan: id, balance: 40000, paying: true, rate: 0 };
  const primary = { close, servicingFee, agentFee: 0.005 };
  const loan = need(issueMatchedLoans(0, [{ match, stock: 100000, primary, remaining: 5 }])[0]?.loans[0]);
  const held = serviceLedLoan(c.credit, loan, { id: loan.id, month: 1, begin: close, close, events: [], servicingFee });
  const file: MaterialLoan = { id, borrower, agent: 1, made: 0, product, tier, stage: PAYING,
    modified: false, lead: '', balance: 40000, lent: 40000, participated: 60000, share: 0.4,
    industry: -1, county: 0, cohort: 0, health: 0, cover: 1, rating: tier, reviewed: 0, watch: false,
    secured: false, exit: false, loanToValue: 0, debtService: 0 };
  const sale = placeRetainedPart(c, held.loan, file, {
    listing: { ...match.listing, month: 1, lot: { ...lot, principal: 10000, partial: 10000 } },
    fills: [{ buyer: instId(1), principal: 10000, price: 0.95, consideration: 9500 }], unfilled: 0 });
  file.balance -= sale.sold;
  return { file, title: { loan: sale.loan, stage: PAYING } };
}

function fixture(count = 1, other = 0, anotherTier = 0) {
  const s = structuredClone(base);
  const { loans, ledger } = s.bank, { grid, material } = loans;
  const titles: LedTitle[] = [];
  material.agentEvents = [];
  for (let i = 1; i <= count; i++) {
    const { file, title } = contract(i);
    titles.push(title);
    material.loans.push(file);
  }
  material.nextId = count + 1;
  const volume = new Float64Array(grid.rows), zero = new Float64Array(grid.rows);
  volume[row] = 30000 * count + other;
  volume[row + 1] = anotherTier;
  originateLoans(c, loans, ledger, 0, volume, zero, zero);
  grid.remTerm[cell] = 10;
  closePeriod(c.chart, ledger);
  closePeriod(c.chart, ledger);
  s.meta.monthIndex = monthIndex(2);
  const params = loanParams(c, s.rates);
  params.floating[product] = 0;
  params.interestOnlyBuckets[product] = 0;
  params.smm[product] = 0;
  return { s, params, titles };
}
type Fixture = ReturnType<typeof fixture>;
function open({ s, params, titles }: Fixture, quarter = false) {
  return openRetainedRunoff(c, s, titles, quarter, params);
}
function next(f: Fixture, title: LedTitle) {
  closePeriod(c.chart, f.s.bank.ledger);
  f.s.meta.monthIndex = monthIndex(f.s.meta.monthIndex + 1);
  f.s.bank.loans.material.agentEvents = [];
  f.titles = [title];
}

// A controlled credit draw. The observer cannot draw again or reconstruct
// a second credit outcome for a buyer.
function step(f: Fixture, draw?: 'trouble' | 'zero', actions: LoanAction[] = [], speed = 0) {
  const { s, params } = f, { grid } = s.bank.loans;
  params.interestOnlyBuckets[product] = 3;
  params.smm[product] = speed;
  const work = open(f, s.meta.monthIndex % 3 === 0).act(settings, actions, null);
  work.pay();
  const rates = createLossRates(grid), rng = derivedRng(42n, 'credit', 1, s.meta.monthIndex);
  rates.loss.fill(0.5);
  if (draw === 'trouble') rates.hazard.fill(1);
  vi.spyOn(rng, 'normal').mockReturnValue(0);
  const uniform = vi.spyOn(rng, 'uniform').mockReturnValue(0);
  const close = work.credit(rates, draw ? rng : null);
  expect(uniform).toHaveBeenCalledTimes(draw ? 1 : 0);
  const { title, receipt, stage } = need(close.evidence[0]);
  const result = close.service(title, receipt);
  next(f, { loan: result.loan, stage });
  return { receipt, result, stage };
}

describe('actual retained repayments after a later sale', () => {
  it('takes both floors from the original paying cell, leaving fresh and unrelated balances alone', () => {
    const f = fixture(1, 3), { s, params, titles } = f;
    const { loans, ledger } = s.bank, { grid } = loans;
    const twin = structuredClone(s), other = twin.bank;
    const work = open(f).act(settings, [], null);
    beginLoanMonth(c, other.loans, other.ledger, 2, false, params);
    actOnRetainedLoans(c, other.loans, other.ledger, 2, settings, [], null, readLedOpening(twin, titles));
    for (const bank of [s.bank, other]) {
      const volume = new Float64Array(grid.rows), zero = new Float64Array(grid.rows);
      volume[row] = 4000;
      originateLoans(c, bank.loans, bank.ledger, 2, volume, zero, zero);
      bank.loans.grid.remTerm[cell] = 2;
    }
    const speeds = new Float64Array(grid.cells);
    speeds[cell] = 1 / 3;
    const before = cashBalance(c, s.bank);
    work.pay(speeds);
    runOffLoans(c, other.loans, other.ledger, 2, params, speeds);
    expect(cashBalance(c, s.bank) - before).toBe(20003);
    expect(ledger.journal.at(-1)?.lines.map(x => x.amount)).toEqual([-15002, -5001, 20003]);
    expect(grid.balance[cell]).toBe(14000);
    const close = work.credit();
    chargeOffLoans(c, other.loans, other.ledger, 2);
    expect(loans).toStrictEqual(other.loans);
    expect(ledger).toStrictEqual(other.ledger);
    const { title, receipt } = need(close.evidence[0]);
    // 30,003 over two months pays 15,002 and prepays 5,001.
    // Floor(30,000 × 10,000 / 30,003) = 9,999. Rounding twice gives 9,998.
    expect(receipt.runoff).toEqual({ loan: 1, month: 2, before: 30000, afterScheduled: 14999, after: 9999 });
    const result = close.service(title, receipt);
    expect(result.movements.map(m => m.removed[0])).toEqual([15001, 5000]);
    expect(result.rows[2]?.principal).toBe(3333);
  });

  it('reads regular scheduled and prepaid amounts separately for each actual file', () => {
    const f = fixture(2);
    f.params.smm[product] = 1 / 3;
    const work = open(f).act(settings, [], null);
    work.pay();
    const close = work.credit();
    expect(close.evidence).toHaveLength(2);
    for (const [i, { title, receipt }] of close.evidence.entries()) {
      expect(receipt.runoff).toEqual({ loan: i + 1, month: 2, before: 30000, afterScheduled: 27000, after: 18000 });
      const result = close.service(title, receipt);
      expect(result.movements.map(m => m.removed)).toEqual([[3000, 6000, 1000], [9000, 18000, 3000]]);
      // Accelerate 167 of 500 on 3,000 / 9,000, then 83 over 4 remaining months.
      expect(result.rows[2]).toMatchObject({ principal: 6000, basis: -250, accretion: 250 });
    }
    expect(f.s.bank.loans.flows.prepaid[product]).toBe(18000);
  });

  it('leaves one retained cent when a different tier prepays in full', () => {
    const f = fixture(1, 0, 7000), { grid } = f.s.bank.loans;
    const other = cell + grid.buckets;
    grid.remTerm[other] = 12;
    f.params.interestOnlyBuckets[product] = 1;
    const work = open(f).act(settings, [], null);
    const speeds = new Float64Array(grid.cells);
    speeds[cell] = 29999 / 30000;
    speeds[other] = 1;
    work.pay(speeds);
    const close = work.credit(), { title, receipt } = need(close.evidence[0]);
    expect(f.s.bank.loans.flows.prepaid[product]).toBe(36999);
    expect(receipt.runoff).toMatchObject({ before: 30000, afterScheduled: 30000, after: 1 });
    expect(close.service(title, receipt).rows.map(r => r.principal)).toEqual([1, 1, 0]);
  });

  it('reprices an interest-only quarter and uses the new cohort and actual balance for accrual', () => {
    const f = fixture();
    f.params.floating[product] = 1;
    f.params.indexRate[product] = 0.125;
    f.params.interestOnlyBuckets[product] = 2;
    const work = open(f, true).act(settings, [], null);
    const speeds = new Float64Array(f.s.bank.loans.grid.cells);
    speeds[cell + 1] = 0.5;
    work.pay(speeds);
    const close = work.credit(), { title, receipt } = need(close.evidence[0]);
    expect(receipt.runoff).toMatchObject({ before: 30000, afterScheduled: 30000, after: 15000 });
    expect(receipt.begin.rate).toBe(0.125);
    const result = close.service(title, receipt);
    expect(result.desk.row).toMatchObject({ interest: 556, skim: 11, principal: 35000 });
    // 547 of interest, and on top of it the agent's 9 on the parts taken as the loan was made. Its 2 on the part sold later is in the 547.
    expect(result.rows[0]?.interest).toBe(234);
    expect(result.rows[2]).toMatchObject({ basis: -187, accretion: 313 });
    expect(f.s.bank.loans.grid.remTerm[cell + 1]).toBe(10);
  });

  it('separates a real balloon maturity, full prepayment and a secure exit', () => {
    for (const kind of ['matured', 'prepaid', 'secure']) {
      const f = fixture(), { grid, material } = f.s.bank.loans;
      if (kind === 'matured') {
        const age = Number(c.loanRules.balloonQuarter[product]) - 1;
        expect(age).toBeGreaterThan(0);
        material.quarter = age;
        grid.balance[cell] = 0;
        grid.balance[cell + age] = 30000;
        grid.remTerm[cell + age] = 10;
      }
      f.params.interestOnlyBuckets[product] = 2;
      f.params.smm[product] = 1;
      const rng = derivedRng(42n, 'credit', 1, 2);
      const chance = vi.spyOn(rng, 'chance').mockReturnValue(true);
      const work = open(f, kind === 'matured').act(settings, kind === 'secure' ? [secure] : [], rng);
      work.pay();
      const close = work.credit(), { title, receipt } = need(close.evidence[0]);
      const result = close.service(title, receipt);
      expect(chance).toHaveBeenCalledTimes(kind === 'secure' ? 1 : 0);
      expect(receipt.begin.balance).toBe(kind === 'matured' ? 0 : 30000);
      expect(receipt.runoff.exited).toBe(kind === 'secure' ? true : undefined);
      expect(receipt.runoff.before).toBe(kind === 'prepaid' ? 30000 : 0);
      expect(result.movements.map(x => x.kind)).toEqual([kind === 'matured' ? kind : 'prepaid']);
      expect(result.rows[2]).toMatchObject({ principal: 0, basis: 0, accretion: 500 });
      expect(result.closed).toBe(true);
    }
  });

  it('holds the missed file through runoff and authenticates the cure at credit', () => {
    const f = fixture();
    expect(step(f, 'zero').stage).toBe(LATE.missed);
    const cure = step(f, 'zero', [], 1);
    expect(cure.receipt.runoff.after).toBe(30000);
    expect(cure.receipt.events).toMatchObject([{ kind: 'cured', before: 30000, months: 1 }]);
    expect(cure.stage).toBe(PAYING);
  });

  it('keeps credit losses and liquidation separate from principal collections', () => {
    const f = fixture();
    expect(step(f, 'trouble').stage).toBe(LATE.troubled);
    expect(step(f).stage).toBe(LATE.days60);
    expect(step(f, 'zero').stage).toBe(LATE.days90);
    const charged = step(f, 'zero', [], 1);
    expect(charged.receipt.runoff.after).toBe(30000);
    expect(charged.stage).toBe(LATE.liquidation);
    expect(charged.result.rows[2]).toMatchObject({ loss: 4750, principal: 5000, repaid: 0 });
    expect(step(f, undefined, [], 1).receipt.runoff.after).toBe(15000);
  });

  it('treats a deferral and a forgiven workout as actions before payments and keeps a zero-face claim alive', () => {
    const f = fixture();
    step(f, 'trouble');
    const deferral = step(f, 'trouble', [{ ...note, program: 'forbearance' }]);
    expect(deferral.receipt).toMatchObject({ restructured: true, events: [], runoff: { before: 30000 } });
    const paid = step(f, undefined, [note], 1);
    expect(paid.receipt.runoff).toMatchObject({ before: 22500, afterScheduled: 22500, after: 0 });
    expect(paid.result.rows[0]).toMatchObject({ noted: 2250, repaid: 22500 });
    expect(paid.result.closed).toBe(false);
    const claim = step(f);
    expect(claim.receipt.runoff).toMatchObject({ before: 0, afterScheduled: 0, after: 0 });
    expect(claim.result.rows[0]?.claims).toBe(2250);
  });

  it('records the payment after an A/B cut and refuses an unproved copy at raw service', () => {
    const f = fixture();
    step(f, 'trouble');
    const rng = derivedRng(42n, 'credit', 1, 3);
    vi.spyOn(rng, 'chance').mockReturnValue(true);
    const work = open(f, true).act(settings, [note, secure], rng);
    work.pay();
    const close = work.credit(), { title, receipt } = need(close.evidence[0]);
    expect(receipt).toMatchObject({ events: [{ kind: 'forgiven', before: 30000, amount: 7500, back: 2250 }],
      runoff: { exited: true, before: 0, afterScheduled: 0, after: 0 } });
    expect(f.s.bank.loans.material.month.left).toBe(22500);
    expect(f.s.bank.loans.recoveries.reduce((a, b) => a + b, 0)).toBe(2250);
    expect(() => serviceRetainedParts(c, title.loan, receipt)).toThrow('Invalid primary loan');
  });

  it('refuses stale title, changed borrower, invented intermediate principal and out-of-order reuse', () => {
    const f = fixture();
    const work = open(f).act(settings, [], null);
    expect(() => work.credit()).toThrow();
    work.pay();
    expect(() => work.pay()).toThrow();
    const close = work.credit(), { title, receipt } = need(close.evidence[0]);
    const runoff = { ...receipt.runoff, afterScheduled: 28000 };
    expect(() => close.service(title, { ...receipt, runoff })).toThrow();
    expect(() => close.service({ ...title, stage: LATE.missed }, receipt)).toThrow();
    expect(() => close.service(title, { ...receipt, runoff: { ...receipt.runoff, loan: 2 } })).toThrow();
    expect(() => close.service(title, { ...receipt, events: [{ loan: 1, kind: 'charged', before: 27000, amount: 1 }] })).toThrow();
    const file = need(f.s.bank.loans.material.loans[0]);
    file.balance--;
    expect(() => close.service(title, receipt)).toThrow();
    file.balance++;
    f.s.meta.monthIndex = monthIndex(3);
    expect(() => close.service(title, receipt)).toThrow();
    const bad = fixture();
    need(bad.titles[0]).loan = { ...need(bad.titles[0]).loan, month: 0 };
    expect(() => open(bad)).toThrow();
    const thin = fixture();
    thin.s.bank.loans.grid.balance[cell] = 29999;
    expect(() => open(thin)).toThrow();
    const wrong = fixture();
    wrong.s.bank.loans.material.loans[0] = { ...need(wrong.s.bank.loans.material.loans[0]), borrower: 'Elsewhere' };
    expect(() => open(wrong)).toThrow();
  });
});
