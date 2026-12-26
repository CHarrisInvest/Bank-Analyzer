/** Loans one payment behind are reserved like loans that pay (07 §9; the owner, 25 December 2026): worked out here by hand for a home, a
 * business and a card cohort, for the piece kept of a credit the bank leads, for a title, and in the month of a storm. */
import { bankConfig as q } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import { ordinaryBasis, requiredAllowance, type LoanBook } from '../src/bank/loan-book';
import { createPlayerBank } from '../src/bank/bank';
import { createBookConditions, ordinaryConditions } from '../src/credit/conditions';
import { createLossRates, lossRates } from '../src/credit/losses';
import { instId } from '../src/core/ids';
import { buildIndustryModel, industryCreditParts } from '../src/industry/model';
import { createIndustryState } from '../src/industry/state';
import { createMatchedCredit } from '../src/industry/matched-credit';
import { issueMatchedLoans, serviceMatchedLoan } from '../src/industry/matched-loans';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { industryFixture } from './industry-fixture';
import { landlord } from './loan-live-fixture';
import { engine } from './syndication-fixture';

const c = engine.catalog, m = c.credit;
const at = (id: string) => {
  const p = c.loans.findIndex((x) => x.id === id);
  if (p < 0) throw Error('No product ' + id);
  return p;
};
const OWED = 1_000_000_00, TIER = 2, AGE = 3, RATE = 0.0625, MONTHS = 48;

/** One cohort of a product, `late` cents of it in a stage, and what it should carry with no overlay. */
function carried(p: number, late = 0, stage: number = LATE.missed, payment?: number) {
  const book: LoanBook = createPlayerBank(c, 'By hand').loans, { grid } = book;
  const cell = (p * grid.tiers + TIER) * grid.buckets + AGE;
  grid.balance[cell] = OWED;
  grid.coupon[cell] = RATE;
  grid.remTerm[cell] = MONTHS;
  need(grid.amort)[cell] = MONTHS;
  need(grid.severity)[cell] = 1;
  need(grid.value)[cell] = 1;
  need(grid.late)[cell * LATE_SLOTS + stage] = late;
  if (payment !== undefined) grid.issuing = { [p]: { payment, unused: 0, interest: 0, grace: [], d120: [], d150: [] } };
  const rates = createLossRates(grid), out = new Float64Array(c.loans.length), unused = new Float64Array(c.loans.length);
  lossRates(m, grid, 0, ordinaryConditions(m, createBookConditions(m)), rates);
  requiredAllowance(c, book, out, unused, rates, { ...ordinaryBasis(c), overlay: 0 });
  return { acl: need(out[p]), unused: need(unused[p]), rates, cell };
}

/** A paying dollar's losses to the end of its life, quarter by quarter: the odds of its age, what a default loses, and what is repaid and prepaid. */
function byHand(p: number, { rates, cell }: ReturnType<typeof carried>) {
  const { forecastQuarters: ahead, reversionQuarters: back } = q.credit.allowance;
  const i = RATE / 12, smm = need(c.loanSmm[p]), last = m.buckets - 1;
  let owed = 1, lost = 0;
  for (let j = 0; j < MONTHS / 3; j++) {
    const economy = Math.exp(need(m.scale[p]) * need(m.longRun[p]) * Math.min(1, Math.max(0, j - ahead + 1) / (back + 1)));
    const odds = Math.exp(need(rates.standing[cell])) * economy * need(m.seasoningOdds[p * m.buckets + Math.min(AGE + j, last)]);
    const year = odds / (1 + odds), quarter = year * 0.25 * (1 + 0.375 * year);
    const ordinary = need(m.collateral[p]) >= 0 ? need(m.ordinaryLoss[p * m.buckets + Math.min(AGE + j, last)]) : need(m.lgd[p]);
    const now = need(rates.loss[cell]), loss = now + (Math.min(1, ordinary) - now) * Math.min(1, Math.max(0, j - ahead + 1) / (back + 1));
    lost += owed * quarter * loss;
    const left = MONTHS - 3 * j, paid = left <= 3 ? 1 : ((1 + i) ** 3 - 1) / ((1 + i) ** left - 1);
    owed *= (1 - quarter) * (1 - paid) * (1 - smm) ** 3;
  }
  return OWED * lost;
}

describe('the reserve on loans one payment behind', () => {
  it.each(['auto_direct', 'ci_term', 'res_1st_fixed30', 'home_equity_closed'])('is a paying loan’s, by hand: %s, none, some and all of it late', (id) => {
    const p = at(id);
    const paying = carried(p);
    expect(paying.acl).toBeGreaterThan(0);
    expect(Math.abs(paying.acl - byHand(p, paying))).toBeLessThanOrEqual(1);
    for (const late of [1, OWED / 4, OWED]) {
      const some = carried(p, late);
      expect(some.acl).toBe(paying.acl);
      expect(some.unused).toBe(paying.unused);
    }
  });

  it('is a paying card’s, by hand, and every product’s alike; the other stages keep their own odds', () => {
    const card = at('credit_card_consumer'), pay = 0.05, paying = carried(card, 0, LATE.missed, pay);
    // The statement in hand alone: each month some default and lose what a default of the card does, and the rest pay down a twentieth.
    const { forecastQuarters: ahead, reversionQuarters: back } = q.credit.allowance, { rates, cell } = paying;
    let owed = 1, lost = 0;
    for (let j = 0; j < MONTHS / 3; j++) {
      const way = Math.min(1, Math.max(0, j - ahead + 1) / (back + 1));
      const odds = Math.exp(need(rates.standing[cell])) * Math.exp(need(m.scale[card]) * need(m.longRun[card]) * way) * need(m.seasoningOdds[card * m.buckets + Math.min(AGE + j, m.buckets - 1)]);
      const year = odds / (1 + odds), month = 1 - (1 - year * 0.25 * (1 + 0.375 * year)) ** (1 / 3), now = need(rates.lossGivenDefault[cell]), loss = now + (need(m.lgd[card]) - now) * way;
      for (let k = 0; k < 3; k++) { lost += owed * month * loss; owed *= (1 - month) * (1 - pay); }
    }
    expect(paying.acl).toBeGreaterThan(0);
    expect(Math.abs(paying.acl - OWED * lost)).toBeLessThanOrEqual(1);
    for (const late of [OWED / 4, OWED]) expect(carried(card, late, LATE.missed, pay).acl).toBe(paying.acl);
    c.loans.forEach((product, p) => {
      if (product.id === 'equipment_lease') return;
      const none = carried(p), all = carried(p, OWED);
      expect([all.acl, all.unused], product.id).toEqual([none.acl, none.unused]);
      const trouble = carried(p, OWED, LATE.days60), share = need(m.reaches[p]) * need(trouble.rates.loss[trouble.cell]);
      expect(Math.abs(trouble.acl + trouble.unused - OWED * share), product.id).toBeLessThanOrEqual(1);
    });
  });

  it('of the piece kept of a credit the bank leads is a paying piece’s', () => {
    const { s, led, c: own } = landlord(), book = s.bank.loans, { grid } = book, products = own.loans.length;
    const id = need(led()[0]?.loan.primary).loan, piece = need(book.material.loans.find((l) => l.id === id));
    const required = () => {
      const out = new Float64Array(products), unused = new Float64Array(products);
      requiredAllowance(own, book, out, unused);
      return out[piece.product];
    };
    const paying = required();
    const cell = (piece.product * grid.tiers + piece.tier) * grid.buckets + Math.min(grid.buckets - 1, book.material.quarter - piece.cohort);
    piece.stage = LATE.missed;
    need(grid.late)[cell * LATE_SLOTS + LATE.missed] = need(grid.late?.[cell * LATE_SLOTS + LATE.missed]) + piece.balance;
    expect(paying).toBeGreaterThan(0);
    expect(required()).toBe(paying);
  });

  it('of a title the player holds is what the same title carries with every loan of it paying', () => {
    const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(q), true);
    const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06, curveMonths: [3, 360], curveYields: [0.04, 0.04] }, past = { months: 240, at: () => rates };
    const s = createIndustryState(model, rates), product = at('ci_term'), face = 4e8, book = model.books.findIndex((b) => b.id === 'ci');
    const local = { conditions: createBookConditions(m), basis: ordinaryBasis(c) };
    // None of the seller's loans is in trouble: all that is behind has missed a payment.
    (model.credit.intercept as Float64Array).fill(-30);
    s.startCycle.fill(0);
    const [issued] = issueMatchedLoans(0, [{ stock: face, remaining: 47, match: { unfilled: 0, fills: [{ buyer: 'player' as const, principal: face, price: 1, consideration: face }],
      listing: { month: 0, borrower: 'pool:0:ci', right: 'whole' as const, monthlyLoss: 0, outside: true,
        lot: { owner: instId(0), product, tier: TIER, bucket: 1, cell: 1, coupon: RATE, remaining: MONTHS, principal: face, whole: true, partial: 0 } } } }]);
    const after = (share: number) => {
      (model.credit.late as Float64Array)[book] = share;
      const pass = createMatchedCredit(c, model, null);
      let loan = need(need(issued).loans[0]), row: ReturnType<ReturnType<typeof pass.open>['assess']>[number] | undefined, behind = 0;
      for (let month = 1; month <= 3; month++) {
        s.creditMonths = month;
        const open = pass.open({ ...s, matched: { rights: [{ book, loan }], positions: [] } } as never, { month, daysInMonth: 30, past, player: local.conditions });
        const [receipt] = open.receipts;
        behind = need(receipt).late?.early ?? 0;
        loan = serviceMatchedLoan(c.credit, loan, need(receipt)).loan;
        row = open.assess({ issued: [], serviced: [{ loan }] }, local)[0];
      }
      return { acl: need(row).acl, balance: loan.balance, behind };
    };
    const [paying, missing] = [after(0), after(0.3)];
    expect(paying.behind).toBe(0);
    expect(missing.behind).toBeGreaterThan(missing.balance * 0.3);
    expect(missing.balance).toBe(paying.balance);
    expect(paying.acl).toBeGreaterThan(0);
    expect(missing.acl).toBe(paying.acl);
  });

  it('closes the shortfall of a storm’s month, and the allowance rolls forward', () => {
    const b = shockBench(), s = b.play(b.open(), 18);
    b.strike(s, [0, 0.1]);
    b.play(s);
    const { loans } = s.bank, { late } = loans.grid, sum = (x: ArrayLike<number>) => Array.from(x).reduce((a, v) => a + v, 0);
    const missed = need(late).reduce((n, v, i) => n + (i % LATE_SLOTS === LATE.missed ? v : 0), 0);
    expect(missed).toBeGreaterThan(sum(loans.grid.balance) * 0.05);
    const required = (book: LoanBook) => {
      const out = new Float64Array(book.allowance.length);
      requiredAllowance(b.engine.catalog, book, out, new Float64Array(out.length));
      return out;
    };
    // The same book, every one of them paying: not a cent more or less.
    const paying = structuredClone(loans);
    need(paying.grid.late).forEach((_, i, all) => { if (i % LATE_SLOTS === LATE.missed) all[i] = 0; });
    expect(required(loans)).toEqual(required(paying));
    loans.allowance.forEach((acl, p) => expect(acl).toBe(need(loans.allowanceBegin[p]) + need(loans.provision[p]) - need(loans.provisionUnfunded[p]) - need(loans.chargedOff[p]) + need(loans.recovered[p])));
  });
});
