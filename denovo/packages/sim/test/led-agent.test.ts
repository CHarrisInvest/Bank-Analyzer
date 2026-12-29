import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { accrueLoanInterest, beginLoanMonth, capitalize, cashBalance, closePeriod, createPlayerBank,
  loanParams, NO_CYCLE, originateLoans, provideForLoans } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { cellOf, PAYING } from '../src/bank/material';
import { saleMarket } from '../src/bank/sales';
import { prepareLedSettlement, readLedOpening, type LedSources } from '../src/businesses/led-settlement';
import { clearSyndications, costSyndications, invalidSyndications, lockSyndications, retainedPieces,
  settleSyndications } from '../src/businesses/syndications';
import { monthIndex } from '../src/core/ids';
import { cents } from '../src/core/money';
import { quarterlyLoanMarket } from '../src/industry/loan-market';
import { subscribeLoan } from '../src/industry/loan-subscriptions';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryMonth } from '../src/industry/month';
import { createIndustryRuns } from '../src/industry/runs';
import { createIndustryState } from '../src/industry/state';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { desk, engine, last, mandate, need, openDesk, play } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

const c = engine.catalog, product = c.loans.findIndex(x => x.id === 'ci_term');
const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06,
  curveMonths: [3, 360], curveYields: [0.04, 0.04] };
const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths,
  participantIndustry(), industryCreditParts(q), true);
const runs = createIndustryRuns(model, { runs: q.runs, capital: q.capital, borrowing: q.borrowing, loans: q.loanProducts });
const env = { rates, cycle: NO_CYCLE, daysInMonth: 30, quarterEnd: false,
  loanOriginations: new Float64Array(model.count * model.books.length) };
const initial = openDesk({ line: 'syndications', syndication: mandate,
  route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500000 } });
while (initial.meta.monthIndex % 3) play(initial);

// Hold the retained book apart from unrelated applications. Both ledgers
// advance to the same open month. Never fabricate participant fills.
function example() {
  const s = structuredClone(initial), d = desk(s);
  const bank = createPlayerBank(c, 'Agent');
  bank.capital = s.bank.capital;
  s.bank = bank;
  const industry = createIndustryState(model, rates), runner = createIndustryMonth(model);
  const { loans, ledger } = bank, { material, grid } = loans;
  capitalize(c, bank, { commonStock: cents(100000000), surplus: cents(0), preOpeningCosts: cents(0) });
  const first = s.meta.monthIndex;
  for (let m = 0; m < first; m++) {
    closePeriod(c.chart, ledger);
    runner.resolve(industry, env);
  }
  d.policy = { mode: 'manual', hold: 0.5, fee: 0.005, lead: true };
  const amounts = (name: string) => ledger.journal.filter(e => e.period === s.meta.monthIndex &&
    e.source === 'syndications.' + name).flatMap(e => e.lines.map(x => x.amount));

  function month(step: 'open' | 'miss' | 'cure' | 'modify') {
    const m = s.meta.monthIndex;
    lockSyndications(c, s);
    clearSyndications(c, s);
    const p = need(d.plan);
    beginLoanMonth(c, loans, ledger, m, m % 3 === 0, loanParams(c, rates));
    const opening = readLedOpening(s, industry.matched?.rights ?? []);
    const funded: LedSources['funded'][number][] = [];
    const workouts: number[] = [];
    if (step === 'open') {
      p.legal = p.house = 80000;
      const plans = quarterlyLoanMarket(c, model, industry, runs, m, 'game', 1);
      const id = material.nextId;
      const sub = subscribeLoan(c, model, industry, runs, {
        month: m, rates, market: saleMarket(c, 0, 0), mode: 'game', fee: p.policy.fee,
        desk: { id: d.id, month: m, reason: p.reason, slots: p.slots, room: p.room,
          legal: p.legal, house: p.house, expires: p.expires, hold: p.policy.hold },
        loan: { id, made: m, borrower: 'Oak', asked: 100000, product, tier: 2,
          health: 0, coupon: 0.13, remaining: 60, monthlyLoss: 0 },
        book: material, room: { plans, player: { cash: 1e9, principal: 1e9, perBorrower: 1e9 } },
      });
      if (!sub.funded) throw Error(sub.reason);
      funded.push(sub);
      p.led.push({ loan: id, asked: 100000, retained: 40000, placed: 60000 });
      const volume = new Float64Array(c.loans.length * c.tiers);
      volume[product * c.tiers + 2] = 40000;
      originateLoans(c, loans, ledger, m, volume, new Float64Array(volume.length).fill(0.12), new Float64Array(volume.length));
      material.loans.push({ id: material.nextId++, borrower: 'Oak', industry: 0, county: 0, agent: d.id,
        product, tier: 2, made: m, cohort: material.quarter, lent: 40000, participated: 60000, balance: 40000,
        stage: PAYING, health: 0, cover: 1, rating: 2, reviewed: m, watch: false, secured: false, modified: false,
        exit: false, loanToValue: 0, debtService: 0, share: 0.4, lead: '' });
    } else {
      const file = need(material.loans[0]);
      const cell = cellOf(grid, material, file);
      file.stage = step === 'miss' ? LATE.missed : PAYING;
      need(grid.late)[cell * LATE_SLOTS + LATE.missed] = step === 'miss' ? 40000 : 0;
      if (step === 'cure') need(material.agentEvents).push({ kind: 'cured', loan: file.id,
        before: 40000, amount: 0, months: 1, interest: 40000 * Number(grid.coupon[cell]) / 12 });
      if (step === 'modify') {
        workouts.push(file.id);
        file.modified = true;
      }
    }
    provideForLoans(c, loans, ledger, m);
    accrueLoanInterest(c, loans, ledger, m);
    costSyndications(c, s);
    const source = { opening, funded, workouts };
    const { deliveries, receipts, evidence } = prepareLedSettlement(c, s, source);
    runner.runOff(industry, env);
    const tick = runner.open(industry, env);
    tick.accrue(industry);
    const result = tick.settle(industry, { catalog: c, month: m, deliveries, receipts, claims: new Map() });
    const post = () => settleSyndications(c, s, { source, evidence, result });
    function finish() {
      expect(ledger.balances[leafOf(c.chart, '2377')]).toBe(0);
      tick.close(industry);
      closePeriod(c.chart, ledger);
      s.meta.monthIndex = monthIndex(m + 1);
      expect(invalidSyndications(c, s, false, false)).toBe(false);
    }
    return { result, source, post, finish, receipts };
  }
  return { s, bank, d, month, amounts };
}

describe('the agent consumes the settled participant rows', () => {
  it('pays the opening, missed and cured endpoints and earns one split fee', () => {
    const { s, bank, month, amounts } = example();
    const a = month('open'), before = cashBalance(c, bank);
    a.post();
    // 60,000 x 12% / 24 = 300, and on top of it 6.25 rounded to 6 for the agent.
    // 50 bp on placement = 300, partner takes 120.
    expect(amounts('funded')).toEqual([60000, -60000]);
    expect(amounts('advanced')).toEqual([60000, -60000]);
    expect(amounts('agentFee')).toEqual([180, -300, 120]);
    expect(amounts('collected')).toEqual([306, -306]);
    expect(amounts('remitted')).toEqual([300, -300]);
    expect(amounts('servicing')).toEqual([6, -6]);
    expect(cashBalance(c, bank) - before).toBe(186);
    expect(a.result.journal.map(x => x.cash)).toEqual([-59700]);
    expect(last(s).book.credits[0]?.parts).toEqual([{ member: a.result.journal[0]?.bank, original: 60000 }]);
    expect(bank.loans.interest[product]).toBe(200);
    expect(retainedPieces(c, s, 1)[0]?.acl).toBe(bank.loans.allowance[product]);
    const mix = structuredClone(s);
    const ordinary = Number(bank.loans.allowance[product]);
    mix.bank.loans.allowance[product] = ordinary + 123;
    mix.bank.loans.matched = { month: s.meta.monthIndex, rights: 1, products: c.loans.map((_, i) => ({
      face: i === product ? 10000 : 0, premium: 0, discount: 0, pastDue: 0, lateBasis: 0,
      acl: i === product ? 123 : 0, loss: 0,
    })) };
    expect(retainedPieces(c, mix, 1)[0]?.acl).toBe(ordinary);
    a.finish();
    // Same two mutations as syndication-held.test.ts. They change
    // the player's material file without a corresponding participant
    // receipt or a close for the desk. The next month below settles
    // that miss on both sides instead.
    const changed = structuredClone(s);
    const { grid, material } = changed.bank.loans;
    const moved = need(material.loans.find(x => x.agent === 1));
    const slot = cellOf(grid, material, moved) * LATE_SLOTS + LATE.missed;
    moved.stage = LATE.missed;
    need(grid.late)[slot] = Number(need(grid.late)[slot]) + moved.balance;
    expect(invalidSyndications(c, changed, false, false)).toBe(true);
    const dealer = desk(s);
    dealer.exit = s.meta.monthIndex;
    need(s.businesses.cases.find(x => x.id === dealer.id)).status = 'runoff';
    const b = month('miss');
    b.post();
    expect(last(s).cost).toBe(q.syndications.staff + q.syndications.platform + q.syndications.administer);
    expect(last(s)).toMatchObject({ interest: 306, skim: 6, remitted: 300, fee: 0 });
    expect(b.result.journal.map(x => x.cash)).toEqual([300]);
    b.finish();
    const recovery = month('cure');
    recovery.post();
    // The additional 600 catch-up earns a separate 12.5-cent fee.
    expect(last(s)).toMatchObject({ interest: 919, skim: 19, remitted: 900, fee: 0 });
    expect(recovery.result.journal.map(x => x.cash)).toEqual([900]);
    recovery.finish();
    const h = need(desk(s).history.find(x => x.placed));
    need(h.rows[0]?.remitted as number[])[0] = 301;
    expect(invalidSyndications(c, s, false, false)).toBe(true);
  });

  it('rejects a withdrawn ticket, duplicate delivery, changed fee and false remittance before posting', () => {
    const { s, bank, d, month } = example();
    const a = month('open'), sale = need(a.result.issued[0]);
    const before = structuredClone({ ledger: bank.ledger, d, material: bank.loans.material });
    const reject = () => {
      expect(a.post).toThrow();
      expect({ ledger: bank.ledger, d, material: bank.loans.material }).toStrictEqual(before);
    };
    const desks = need(s.entityBooks?.syndications);
    desks.push({ ...structuredClone(d), id: 2 });
    reject();
    desks.pop();
    const funded = need(a.source.funded.pop());
    reject();
    a.source.funded.push(funded);
    a.result.issued.push(sale);
    reject();
    a.result.issued.pop();
    const primary = need(sale.primary);
    primary.fee++;
    reject();
    primary.fee--;
    need(sale.accrued[1]).cash++;
    reject();
    need(sale.accrued[1]).cash--;
    need(a.result.journal[0]).cash++;
    reject();
    need(a.result.journal[0]).cash--;
    a.post();
    a.finish();
    const b = month('miss');
    b.post();
    b.finish();
    const change = month('modify');
    expect(change.receipts[0]?.restructured).toBe(true);
    change.source.workouts.pop();
    expect(change.post).toThrow();
    change.source.workouts.push(need(bank.loans.material.loans[0]).id);
    change.post();
    expect(last(s).interest).toBe(306);
    change.finish();
  });
});
