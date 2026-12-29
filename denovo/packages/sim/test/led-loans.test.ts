import { bankConfig as q } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { saleMarket } from '../src/bank/sales';
import { claims, held, service, type AgentEvent } from '../src/businesses/syndication-book';
import { instId } from '../src/core/ids';
import { serviceLedLoan, type LeadMonth } from '../src/industry/led-loans';
import type { LoanMatch } from '../src/industry/loan-bids';
import { quarterlyLoanMarket } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import { prepareSettlement } from '../src/industry/matched-book';
import { assumeMatchedLoan, issueMatchedLoans, matchedBalances, serviceMatchedLoan, type MatchedLoan } from '../src/industry/matched-loans';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState } from '../src/industry/state';
import { engine, need } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, month = 3;
const product = c.loans.findIndex((p) => p.id === 'ci_term');
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
function read(balance: number, paying = balance > 0, rate = 0.12, loan = 7) {
  return { loan, balance, paying, rate };
}
function delivery(retained = 40000, faces = [20000, 40000], loan = 7) {
  const partial = sum(faces), stock = retained + partial;
  const match: LoanMatch = {
    listing: { month, borrower: 'Timber', monthlyLoss: 0, right: 'part', outside: false,
      lot: { owner: 'player', product, material: loan, agent: 1, cell: 2, bucket: 0, tier: 2,
        coupon: 0.12, remaining: 60, principal: stock, whole: false, partial } },
    fills: faces.map((principal, i) => ({ buyer: instId(i), price: 1, principal, consideration: principal })).reverse(),
    unfilled: 0,
  };
  return { match, stock, remaining: 60, primary: { close: read(retained, true, 0.12, loan), servicingFee: 0.0024, agentFee: 0.005 } };
}
const issue = (d = delivery()) => need(issueMatchedLoans(month, [d])[0]);
const open = (d = delivery()) => need(issue(d).loans[0]);
function run(loan: MatchedLoan, close: LeadMonth['close'], events: AgentEvent[] = [], changes: Partial<LeadMonth> = {}) {
  return serviceLedLoan(c.credit, loan, { id: loan.id, month: loan.month + 1, begin: need(loan.primary), close,
    events, servicingFee: 0.0024, ...changes });
}

describe('funded primary servicing on one matched right', () => {
  it('delivers C6 fills directly to the AI journal at face with half a month of net interest', () => {
    const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
      participantIndustry(), industryCreditParts(q), true);
    const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
      curveMonths: [3, 360], curveYields: [0.04, 0.04] };
    const s = createIndustryState(model, rates);
    const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
    const plans = quarterlyLoanMarket(c, model, s, runs, month, 'game', 1);
    const player = { cash: 1e9, principal: 1e9, perBorrower: 1e9 };
    const funded = subscribeLoan(c, model, s, runs, { month, rates, market: saleMarket(c, 0, 0), mode: 'game', fee: 0.005,
      desk: { id: 1, month, slots: 4, room: 6e9, legal: 1e9, house: 1e9, hold: 0.5, expires: 12, reason: '' },
      loan: { id: 7, made: month, borrower: 'Timber', asked: 1e9, product, tier: 2, health: 0,
        coupon: 0.12, remaining: 60, monthlyLoss: 0 }, book: { nextId: 7 }, room: { plans, player } });
    if (!funded.funded) throw Error(funded.reason);
    const primary = { close: read(500e6), servicingFee: 0.0024, agentFee: 0.005 };
    const result = prepareSettlement(model, { ...s, creditMonths: month + 1 }, {
      catalog: c, month, receipts: [], claims: new Map(), deliveries: [{ ...funded.delivery, primary }],
    }, new Float64Array(0), () => 5e6);
    expect(result.issued[0]?.primary).toMatchObject({ fee: 2500000, row: { interest: 2550000, skim: 50000 } });
    // Half a month at 12% is the banks'; the 24 bp the borrower pays the agent comes on top.
    expect(sum(result.journal.map((x) => x.interest))).toBe(2500000);
    expect(sum(result.journal.map((x) => x.cash))).toBe(-497500000);
    expect(sum(Object.values(result.matched.positions).map((x) => x.face))).toBe(500e6);
    expect(result.reductions).toEqual([]);
  });

  it('uses the two paying endpoints, repricing, cure and actual maturity cash exactly once', () => {
    const issued = issue(), loan = need(issued.loans[0]);
    expect(issued.primary).toMatchObject({ fee: 300, accrual: 306, catchUp: 0,
      row: { outstanding: 60000, interest: 306, skim: 6, remitted: [100, 200] } });
    expect(issued.accrued.map((r) => [r.owner, r.interest, r.cash])).toEqual([
      ['player', 200, 6], [0, 100, 100], [1, 200, 200],
    ]);
    const miss = run(loan, read(40000, false));
    expect(miss.desk).toMatchObject({ fee: 0, row: { interest: 306, skim: 6 } });
    expect(miss.rows[0]).toMatchObject({ interest: 200, cash: 6 });
    const late = run(miss.loan, read(40000, false));
    expect(late.rows.map((r) => r.cash)).toEqual([0, 0, 0]);
    const cure = run(late.loan, read(40000, true, 0.18),
      [{ loan: 7, kind: 'cured', before: 40000, amount: 0, interest: 800, months: 2 }]);
    expect(cure.desk).toMatchObject({ accrual: 456, catchUp: 1224,
      row: { interest: 1680, skim: 30, remitted: [550, 1100] } });
    expect(cure.rows[0]).toMatchObject({ interest: 1100, cash: 830 });
    // A balloon retires half before weightedBegin. Of 30,000 left
    // outside at 12%, 15,000 remain at 8%. (3,600 + 1,200) / 24,
    // and 25 bp on the 45,000 for the agent.
    const amortized = run(cure.loan, read(10000, true, 0.08), [], { begin: read(20000), servicingFee: 0.0025 });
    expect(amortized.desk.row).toMatchObject({ principal: 45000, interest: 205, skim: 5 });
    expect(amortized.movements.map((x) => x.kind)).toEqual(['matured', 'repaid']);
    expect(amortized.movements.map((x) => x.removed)).toEqual([[20000, 10000, 20000], [10000, 5000, 10000]]);
    expect(run(amortized.loan, read(0), [], { begin: read(0) }).desk.row).toMatchObject({ principal: 15000, interest: 0 });
    const prepaid = run(amortized.loan, read(0), [], { servicingFee: 0.2 });
    // 15,000 / 24 at 8% is the banks', and at 20% the agent's: a fee over the rate takes nothing from them.
    expect(prepaid.desk.row).toMatchObject({ principal: 15000, interest: 175, skim: 125, remitted: [5016, 10034] });
    expect(prepaid.closed).toBe(true);
  });

  it('keeps the aggregate floor at 58 and every real slot monotone down to zero', () => {
    const first = run(open(delivery(40, [1, 2, 57])), read(39));
    expect(first.desk.row.outstanding).toBe(58);
    expect(first.loan.balance).toBe(97);
    fc.assert(fc.property(fc.integer({ min: 1, max: 400 }), fc.array(fc.integer({ min: 1, max: 300 }),
      { minLength: 1, maxLength: 12 }), fc.integer({ min: 0, max: 400 }), (retained, faces, at) => {
      const opening = open(delivery(retained, faces));
      const before = Math.max(1, Math.min(at, retained));
      const prior = run(opening, read(before)).loan;
      const after = run(prior, read(before - 1));
      const balances = matchedBalances(after.loan);
      expect(balances[0]).toBe(before - 1);
      expect(sum(balances.slice(1))).toBe(Math.floor(sum(faces) * (before - 1) / retained));
      expect(balances.slice(1)).toEqual(held(after.desk.credit, before - 1));
      expect(after.rows.every((r) => r.cash >= 0 && r.repaid >= 0 && r.principal === r.opening - r.repaid)).toBe(true);
      expect(after.desk.row.remitted).toEqual(after.rows.slice(1).map((x) => x.cash));
    }));
    const large = run(open(delivery(3000000001, [4500000000, 4500000001])), read(2999999999));
    expect(large.desk.row.outstanding).toBe(Number(9000000001n * 2999999999n / 3000000001n));
  });

  it.each(['sold', 'taken'] as const)('charges the shortfall then transfers collateral once (%s)', (kind) => {
    const late = run(open(), read(40000, false));
    const result = run(late.loan, read(0), [
      { loan: 7, kind: 'charged', before: 40000, amount: 12000 }, { loan: 7, kind, before: 28000, amount: 28000 },
    ]);
    expect(result.closed).toBe(true);
    expect(result.desk.row).toMatchObject({ loss: 18000, proceeds: kind === 'sold' ? 42000 : 0,
      inKind: kind === 'taken' ? 42000 : 0, principal: 0, interest: 0 });
    for (const r of result.rows) {
      expect(r.opening).toBe(r.loss + r.disposed);
      expect(r.cash + r.inKind).toBe(r.disposed);
    }
  });

  it('collects two same-product notes separately through month 24 after payoff and assumption', () => {
    // Each retained note of 1,918 pays 100 in 6–23 and 118 in 24.
    // The pooled 3,836 would pay 201 then 218. Buyers take 150% of
    // cumulative retained receipts, including 177 on each final date.
    let loans = [7, 8].map((id) => {
      const late = run(open(delivery(40000, [20000, 40000], id)), read(40000, false, 0.12, id));
      const workout = run(late.loan, read(30000, true, 0.12, id), [
        { loan: id, kind: 'forgiven', before: 40000, amount: 10000, back: 1918 },
      ]);
      expect(workout.desk.row).toMatchObject({ noted: 2877, claims: 2877, forgiven: 12123, loss: 0 });
      expect(workout.rows.map((r) => r.noted)).toEqual([1918, 959, 1918]);
      expect(workout.rows.map((r) => r.loss)).toEqual([10000, 5000, 10000]);
      return workout.loan;
    });
    let total = 0;
    for (let age = 1; age <= 24; age++) {
      const due = age < 6 ? 0 : age < 24 ? 100 : 118;
      let bank = 0;
      loans = loans.map((prior) => {
        const current = age === 10 ? assumeMatchedLoan(prior, instId(0), instId(1)) : prior;
        const end = read(0, false, 0.12, need(current.primary).loan);
        const before = structuredClone(current);
        const result = run(current, end);
        expect(current).toEqual(before);
        expect(run(JSON.parse(JSON.stringify(before)), end)).toEqual(result);
        expect(result.collections).toEqual([{ month: month + 2, event: 0, due: 2.5 * due, retained: due, participants: 1.5 * due }]);
        expect(result.closed).toBe(age === 24);
        expect(result.loan.balance).toBe(0);
        expect(result.desk.row.claims).toBe(claims(result.desk.credit));
        expect(result.desk.row.recovered).toBe(due * 1.5);
        expect(result.rows.map((r) => r.recovered)).toEqual([due, due / 2, due]);
        if (age > 1) expect(result.rows.map((r) => r.cash)).toEqual([due, due / 2, due]);
        if (age >= 10) expect(result.rows.map((r) => r.owner)).toEqual(['player', 1, 1]);
        bank += need(result.rows[0]).recovered;
        total += result.desk.row.recovered;
        return result.loan;
      });
      expect(bank).toBe(due * 2);
    }
    expect(total).toBe(5754);
  });

  it('freezes note rights only on slots actually charged and lets the last cent follow a successor', () => {
    const late = run(open(delivery(40, [1, 2, 57])), read(40, false));
    const write = run(late.loan, read(39), [{ loan: 7, kind: 'forgiven', before: 40, amount: 1, back: 1 }]);
    expect(write.desk.row).toMatchObject({ noted: 1, forgiven: 1, claims: 1 });
    expect(write.rows.every((r) => r.noted <= r.charged)).toBe(true);
    const owner = need(write.rows.slice(1).find((r) => r.noted)).owner;
    let loan = assumeMatchedLoan(write.loan, owner, 'outside');
    for (let age = 1; age <= 24; age++) {
      const result = run(loan, read(0));
      expect(result.rows.find((r) => r.owner === 'outside')?.recovered).toBe(Number(age === 24));
      loan = result.loan;
    }
    expect(loan.claims).toEqual([]);
  });

  it('carries fractional participant receipts across all nineteen one-cent installments', () => {
    const late = run(open(delivery(40, [1, 2, 57])), read(40, false));
    const write = run(late.loan, read(20), [{ loan: 7, kind: 'forgiven', before: 40, amount: 20, back: 19 }]);
    expect(write.desk.row).toMatchObject({ noted: 28, forgiven: 2 });
    let loan = write.loan;
    const paid = write.rows.map(() => 0);
    for (let age = 1; age <= 24; age++) {
      const step = run(loan, read(0));
      // 19 retained cents at 150% yield nine pairs of (1,2) then one.
      expect(step.desk.row.recovered).toBe(age < 6 ? 0 : age % 2 === 0 ? 1 : 2);
      for (const r of step.rows) paid[r.slot] = Number(paid[r.slot]) + r.recovered;
      loan = step.loan;
    }
    expect(paid).toEqual(write.rows.map((r) => r.noted));
  });

  it('rejects nonpar, uncovered, duplicate, stale, growing or misdirected service without repricing ordinary trades', () => {
    const d = delivery();
    const { match, primary, ...terms } = d;
    const [a, b] = match.fills;
    const off = { ...need(a), price: 1.000001 };
    expect(() => issue({ ...d, match: { ...match, fills: [off, need(b)] } })).toThrow();
    expect(() => issue({ ...d, match: { ...match, fills: [need(a)], unfilled: 20000 } })).toThrow();
    expect(() => issue({ ...d, primary: { ...primary, close: read(39999) } })).toThrow();
    expect(() => issueMatchedLoans(month, [d, d])).toThrow();
    expect(() => issueMatchedLoans(month, [{ ...d, opening: { interest: 500, skim: 6 } }])).toThrow();
    const issued = issue(d), loan = need(issued.loans[0]);
    expect(() => serviceMatchedLoan(c.credit, loan, { month: 4, id: loan.id, movements: [], paying: true,
      interest: 10, skim: 1 })).toThrow();
    expect(() => service(need(issued.primary).credit, [], read(40000), 0)).toThrow();
    const ordinary = need(issueMatchedLoans(month, [{ ...terms, match }])[0]?.loans[0]);
    expect(ordinary.primary).toBeUndefined();
    expect(() => run(ordinary, read(40000), [], { begin: read(40000) })).toThrow();
    for (const changes of [{ month }, { id: 'other' }, { servicingFee: -1 }, { begin: read(40001) }, { begin: read(40000, false) },
      { close: read(40001) }, { close: read(40000, true, 0.12, 8) }]) {
      expect(() => run(loan, read(40000), [], changes)).toThrow();
    }
    expect(() => run(loan, read(0), [{ loan: 8, kind: 'charged', before: 40000, amount: 40000 }])).toThrow();
    expect(() => run(loan, read(0), [{ loan: 7, kind: 'forgiven', before: 40000, amount: 10, back: 11 }])).toThrow();
    const noted = run(loan, read(0), [{ loan: 7, kind: 'forgiven', before: 40000, amount: 40000, back: 1000 }]);
    expect(() => run({ ...noted.loan, claims: [{ ...need(noted.loan.claims[0]), collected: 1 }] }, read(0))).toThrow();
    expect(() => matchedBalances({ ...loan, balance: loan.balance - 1 })).toThrow();
    expect(issue(d)).toEqual(issued);
  });
});
