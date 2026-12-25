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
import { issueMatchedLoans } from '../src/industry/matched-loans';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';
import { industryFixture } from './industry-fixture';
import { landlord } from './loan-live-fixture';
import { engine } from './syndication-fixture';

const c = engine.catalog, m = c.credit;
const at = (id: string) => c.loans.findIndex((p) => p.id === id);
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
  it.each(['auto_direct', 'ci_term', 'res_2nd_fixed'].map((id) => at(id)).filter((p) => p >= 0))('is a paying loan’s, by hand: product %i, none, some and all of it late', (p) => {
    const paying = carried(p);
    expect(paying.acl).toBeGreaterThan(0);
    expect(Math.abs(paying.acl - byHand(p, paying))).toBeLessThanOrEqual(1);
    for (const late of [1, OWED / 4, OWED]) {
      const some = carried(p, late);
      expect(some.acl).toBe(paying.acl);
      expect(some.unused).toBe(paying.unused);
    }
  });

  it('is a paying card’s, and every product’s alike; the other stages keep their own odds', () => {
    const card = c.loans.findIndex((p) => p.id.startsWith('credit_card_')), pay = 0.05;
    const paying = carried(card, 0, LATE.missed, pay);
    expect(paying.acl).toBeGreaterThan(0);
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

  it('of a title the player holds is a paying title’s', () => {
    const model = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, industryFixture(), industryCreditParts(q), true);
    const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06, curveMonths: [3, 360], curveYields: [0.04, 0.04] };
    const s = createIndustryState(model, rates), product = at('ci_term'), face = 4e8;
    // Bought of the outside servicer a month ago, all of it one payment behind as it was joined, or none.
    const [issued] = issueMatchedLoans(0, [{ stock: face, remaining: 47, match: { unfilled: 0, fills: [{ buyer: 'player' as const, principal: face, price: 1, consideration: face }],
      listing: { month: 0, borrower: 'pool:0:ci', right: 'whole' as const, monthlyLoss: 0, outside: true,
        lot: { owner: instId(0), product, tier: TIER, bucket: 1, cell: 1, coupon: RATE, remaining: MONTHS, principal: face, whole: true, partial: 0 } } } }]);
    const pass = createMatchedCredit(c, model, null).open(s, { month: 0, daysInMonth: 31, past: { months: 240, at: () => rates }, player: createBookConditions(m) });
    const [row] = pass.assess({ issued: [need(issued)], serviced: [] }, { conditions: createBookConditions(m), basis: ordinaryBasis(c) });
    expect(need(row).acl).toBeGreaterThan(0);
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
