import { bankConfig as q } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { accrueLoanInterest, beginLoanMonth, capitalize, cashBalance, chargeOffLoans, closePeriod, createPlayerBank,
  loanParams, NO_CYCLE, originateLoans, provideForLoans, runOffLoans } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { actOnMaterialLoans, actOnRetainedLoans } from '../src/bank/loan-book';
import { PAYING, type LoanAction } from '../src/bank/material';
import { saleMarket } from '../src/bank/sales';
import { prepareLedSettlement, readLedOpening, type LedSources } from '../src/businesses/led-settlement';
import { clearSyndications, costSyndications, invalidSyndications, lockSyndications, settleSyndications } from '../src/businesses/syndications';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { derivedRng } from '../src/core/rng';
import { createLossRates } from '../src/credit/losses';
import { quarterlyLoanMarket } from '../src/industry/loan-market';
import { subscribeLoan, type SubscriptionRequest } from '../src/industry/loan-subscriptions';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState, industryFailures } from '../src/industry/state';
import { LATE } from '../src/kernels/loan-grid';
import { desk, engine, last, mandate, need, OFFICE, openDesk, play } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, product = c.loans.findIndex(p => p.id === OFFICE);
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const params = loanParams(c, rates);
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
  loanOriginations: new Float64Array(model.count * model.books.length) };
const settings = { program: 0, houseLimitShare: 1, participate: true };
const initial = openDesk({ line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500000 } });
while (initial.meta.monthIndex % 3) play(initial);
const first = initial.meta.monthIndex;
const restructure = (loan: number, program?: string): LoanAction =>
  ({ loan, action: 'restructure', ...(program && { program }) });
const notes = [2, 3, 4, 1].map(id => restructure(id, 'abNote'));

function fixture() {
  const s = structuredClone(initial);
  const bank = createPlayerBank(c, 'Agent');
  bank.capital = s.bank.capital;
  s.bank = bank;
  capitalize(c, bank, { commonStock: cents(1e9), surplus: cents(0), preOpeningCosts: cents(0) });
  const industry = createIndustryState(model, rates);
  const runner = createIndustryMonth(model);
  for (let i = 0; i < first; i++) {
    runner.resolve(industry, env);
    closePeriod(c.chart, bank.ledger);
  }
  desk(s).policy = { mode: 'manual', hold: 0.5, fee: 0.005, lead: true };
  return { s, industry };
}
type Books = ReturnType<typeof fixture>;

// Two funded office loans and two ordinary ones. Use an invented mandate
// at filing mix. Each subscription spends the preceding one's remaining room.
function issue({ s, industry }: Books) {
  const d = desk(s), p = need(d.plan);
  const { loans, ledger } = s.bank, { material } = loans;
  p.legal = p.house = 80000;
  let limits: SubscriptionRequest['desk'] = { id: d.id, month: first, reason: p.reason, slots: p.slots, room: p.room,
    legal: p.legal, house: p.house, expires: p.expires, hold: p.policy.hold };
  const plans = quarterlyLoanMarket(c, model, createIndustryState(model, rates), runs, first, 'game', 1);
  let room: SubscriptionRequest['room'] = { plans, player: { cash: 1e9, principal: 1e9, perBorrower: 80000 } };
  const funded: LedSources['funded'][number][] = [];
  for (let id = 1; id <= 4; id++) {
    const borrower = 'Office ' + id, led = id <= 2;
    if (led) {
      const sub = subscribeLoan(c, model, industry, runs, { month: first, rates, market: saleMarket(c, 0, 0),
        mode: 'game', fee: 0.005, desk: limits, book: material, room,
        loan: { id, made: first, borrower, asked: 100000, product, tier: 2, health: 0,
          coupon: 0.15, remaining: 60, monthlyLoss: 0 } });
      if (!sub.funded) throw Error(sub.reason);
      limits = sub.desk;
      room = sub.remaining;
      funded.push(sub);
      p.led.push({ loan: id, asked: 100000, retained: 40000, placed: 60000 });
    }
    material.loans.push({ id: material.nextId++, borrower, industry: -1, county: 0, ...(led && { agent: d.id }),
      product, tier: 2, made: first, cohort: material.quarter, lent: 40000, participated: led ? 60000 : 0, balance: 40000,
      stage: PAYING, health: 0, cover: 1, rating: 2, reviewed: first, watch: false, secured: false, modified: false,
      exit: false, loanToValue: 0, debtService: 0, share: led ? 0.4 : 1, lead: '' });
  }
  const volume = new Float64Array(c.loans.length * c.tiers);
  volume[product * c.tiers + 2] = 160000;
  originateLoans(c, loans, ledger, first, volume, new Float64Array(volume.length).fill(0.12), new Float64Array(volume.length));
  return funded;
}

function begin({ s, industry }: Books) {
  const m = s.meta.monthIndex;
  lockSyndications(c, s);
  clearSyndications(c, s);
  beginLoanMonth(c, s.bank.loans, s.bank.ledger, m, m % 3 === 0, params);
  return readLedOpening(s, industry.matched?.rights ?? []);
}

function advance(books: Books, actions: LoanAction[] = [], path: 'trouble' | 'payoff' | 'hold' = 'hold') {
  const { s, industry } = books, { loans, ledger } = s.bank;
  const m = s.meta.monthIndex, opening = begin(books);
  const done = actOnRetainedLoans(c, loans, ledger, m, settings, actions, null, opening);
  const funded = m === first ? issue(books) : [];
  // Projection drops the ordinary files after the action queue. Their
  // remaining principal still runs off in the same grid.
  if (m > first && path !== 'trouble')
    loans.material.loans = loans.material.loans.filter(x => x.agent !== undefined);
  if (path === 'payoff') runOffLoans(c, loans, ledger, m, params, new Float64Array(loans.grid.cells).fill(1));
  const cash = cashBalance(c, s.bank), acl = Number(loans.allowance[product]);
  if (path === 'trouble') {
    // A controlled draw into 30 days, including on a newly modified file.
    const rng = derivedRng(42n, 'credit', 1, m), losses = createLossRates(loans.grid);
    losses.hazard.fill(1);
    vi.spyOn(rng, 'normal').mockReturnValue(0);
    vi.spyOn(rng, 'uniform').mockReturnValue(0);
    chargeOffLoans(c, loans, ledger, m, losses, rng);
  } else chargeOffLoans(c, loans, ledger, m);
  const back = Number(loans.recovered[product]);
  expect(cashBalance(c, s.bank) - cash).toBe(back);
  expect(loans.allowance[product]).toBe(acl + back);
  const entries = (source: string) => ledger.journal.filter(e => e.period === m && e.source === source)
    .flatMap(e => e.lines.map(x => x.amount));
  expect(entries('loans.recovered')).toEqual(back ? [back, -back] : []);
  provideForLoans(c, loans, ledger, m);
  accrueLoanInterest(c, loans, ledger, m);
  costSyndications(c, s);
  const source = { opening, funded, workouts: done.workouts };
  const { deliveries, receipts, evidence } = prepareLedSettlement(c, s, source);
  const runner = createIndustryMonth(model);
  runner.runOff(industry, env);
  const tick = runner.open(industry, env);
  tick.accrue(industry);
  const result = tick.settle(industry, { catalog: c, month: m, deliveries, receipts, claims: new Map() });
  settleSyndications(c, s, { source, evidence, result });
  expect(ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
  tick.close(industry);
  closePeriod(c.chart, ledger);
  s.meta.monthIndex = monthIndex(m + 1);
  expect(industryFailures(model, industry)).toEqual([]);
  expect(invalidSyndications(c, s, false, true)).toBe(false);
  return { done, result, entries, receipts, back };
}

function troubled() {
  const books = fixture();
  advance(books);
  advance(books, [], 'trouble');
  expect(books.s.bank.loans.material.loans.map(x => x.stage)).toEqual(Array(4).fill(LATE.troubled));
  return books;
}

describe('the ordinary retained calendar and matched claims', () => {
  it('separates two notes, pools the other two and pays both books once through discharge', () => {
    let books = troubled();
    const booked = advance(books, [...notes, ...notes], 'payoff');
    expect(booked.done.workouts).toEqual([2, 1]);
    expect(booked.done.applied.map(x => x.event)).toEqual([2, 1].map(loan =>
      ({ loan, kind: 'forgiven', before: 40000, amount: 10000, back: 3000 })));
    expect(booked.entries('loans.forgiven')).toEqual([-40000, 40000]);
    expect(books.s.bank.loans.chargedOff[product]).toBe(40000);
    expect(books.s.bank.loans.material.loans).toEqual([]);
    expect(booked.result.serviced.map(x => x.rows[0]?.noted)).toEqual([3000, 3000]);
    expect(last(books.s)).toMatchObject({ retained: 0, claims: 9000, principal: 90000, recovered: 0 });
    let received = 0, remitted = 0;
    for (let age = 1; age <= 25; age++) {
      // 3,000 = 18 × 157 + 174. The ordinary pool of 6,000 pays
      // 315 then 330. Participants get 150% of cumulative receipts.
      const due = age < 6 || age > 24 ? 0 : age === 24 ? 174 : 157;
      const pool = age < 6 || age > 24 ? 0 : age === 24 ? 330 : 315;
      const paid = !due ? 0 : age === 24 ? 261 : age % 2 ? 236 : 235;
      const twin = age === 12 ? structuredClone(books) : undefined;
      const step = advance(books, notes);
      if (twin) {
        expect(advance(twin, notes).result).toStrictEqual(step.result);
        expect(twin.industry.sheet).toEqual(books.industry.sheet);
        expect(twin.s.bank.ledger.balances).toEqual(books.s.bank.ledger.balances);
        expect(twin.s.bank.loans.recoveries).toEqual(books.s.bank.loans.recoveries);
        expect(last(twin.s)).toStrictEqual(last(books.s));
        books = twin;
      }
      expect(step.done.applied).toEqual([]);
      expect(step.back).toBe(2 * due + pool);
      received += step.back;
      const deskRow = last(books.s);
      expect(deskRow.recovered).toBe(2 * paid);
      remitted += deskRow.remitted;
      expect(step.entries('syndications.remitted')).toEqual(paid ? [2 * paid, -2 * paid] : []);
      expect(step.result.journal.reduce((v, x) => v + x.cash, 0)).toBe(2 * paid);
      expect(step.result.journal.reduce((v, x) => v + x.nco, 0)).toBe(0 - 2 * paid);
      for (const service of step.result.serviced) {
        if (!('desk' in service)) throw Error('Expected a led credit');
        expect(service.collections).toEqual([{ month: first + 2, event: 0, due: due + paid, retained: due, participants: paid }]);
        expect(service.rows.map(x => x.recovered)).toEqual([due, paid]);
        expect(deskRow.rows.find(r => r.loan === service.desk.credit.loan)?.recovered).toBe(paid);
        expect(service.closed).toBe(age === 24);
      }
      expect(deskRow.book.credits).toHaveLength(age < 24 ? 2 : 0);
      expect(books.s.bank.loans.allowance[product]).toBe(0);
      expect(books.s.bank.loans.provision[product]).toBe(0 - step.back);
    }
    expect([received, remitted]).toEqual([12000, 9000]);
    expect(books.s.bank.loans.recoveries.every(x => !x)).toBe(true);
    expect(books.industry.matched).toBeUndefined();
    expect(invalidSyndications(c, books.s, false, false)).toBe(false);
  });

  it('proves a silent modification even when the borrower misses again at credit', () => {
    const books = troubled();
    const step = advance(books, [restructure(95), restructure(1, 'none'), restructure(1, 'unknown'),
      restructure(1), restructure(1, 'abNote'), { loan: 1, action: 'sell' },
      { loan: 1, action: 'participate', share: 0.5 }, restructure(3, 'forbearance')], 'trouble');
    expect(step.done.workouts).toEqual([1]);
    expect(step.done.applied).toEqual([{ month: first + 2, loan: 1, product, program: 'extension',
      before: 40000, stage: LATE.troubled, written: 0, back: 0 }]);
    expect(step.receipts[0]).toMatchObject({ restructured: true, events: [], close: { paying: false } });
    expect(step.entries('loans.sold')).toEqual([]);
    expect(step.entries('loans.forgiven')).toEqual([]);
    expect(books.s.bank.loans.material.loans[0]).toMatchObject({ balance: 40000, modified: true, stage: LATE.troubled });
    const next = advance(books, [restructure(1, 'forbearance'), restructure(3), restructure(4)]);
    expect(next.done.workouts).toEqual([1]);
    expect(next.receipts[0]).toMatchObject({ restructured: true, close: { paying: true } });
    const opening = begin(books), { loans, ledger } = books.s.bank;
    const repeat = actOnRetainedLoans(c, loans, ledger, books.s.meta.monthIndex, settings, [restructure(1)], null, opening);
    expect(repeat.workouts).toEqual([]);
  });

  it('keeps the actual modification if a later collateral call discharges the piece', () => {
    const books = troubled(), opening = begin(books);
    const { loans, ledger } = books.s.bank, m = books.s.meta.monthIndex;
    const rng = derivedRng(17n, 'credit', 1, m);
    const call = vi.spyOn(rng, 'chance').mockReturnValue(true);
    const result = actOnRetainedLoans(c, loans, ledger, m, settings, [
      restructure(1, 'abNote'), { loan: 1, action: 'secure' }, restructure(1),
      { loan: 3, action: 'sell' }, restructure(4), { loan: 4, action: 'participate', share: 0.5 },
    ], rng, opening);
    expect(call).toHaveBeenCalledTimes(1);
    expect(result.workouts).toEqual([1]);
    expect(result.applied).toMatchObject([{ program: 'abNote', written: 10000, back: 3000 }]);
    expect(loans.material.month.left).toBe(30000);
    expect(loans.material.loans.map(x => [x.id, x.balance])).toEqual([[2, 40000], [3, 40000], [4, 40000]]);
    expect(loans.recoveries.reduce((sum, x) => sum + x, 0)).toBe(3000);
    const { receipts } = prepareLedSettlement(c, books.s, { opening, workouts: result.workouts, funded: [] });
    expect(receipts[0]).toMatchObject({ close: { balance: 0 }, events: [result.applied[0]?.event] });
  });

  it('refuses an incomplete or stale opening before acting and leaves the synthetic calendar pooled', () => {
    const books = troubled(), opening = begin(books);
    const { loans, ledger } = books.s.bank, m = books.s.meta.monthIndex;
    const before = structuredClone({ loans, ledger });
    for (const bad of [opening.slice(1), [...opening, need(opening[0])],
      opening.map(x => ({ ...x, loan: { ...x.loan, month: m } }))]) {
      expect(() => actOnRetainedLoans(c, loans, ledger, m, settings, notes, null, bad)).toThrow();
      expect({ loans, ledger }).toStrictEqual(before);
    }
    expect(actOnMaterialLoans(c, loans, ledger, m, settings, notes, null)).toBe(0);
    // The old panel pools all 12,000. No matched authority was passed.
    const ring = loans.recoveries.slice(product * 24, (product + 1) * 24);
    expect([...ring]).toEqual([...Array(5).fill(0), ...Array(18).fill(631), 642]);
  });
});
