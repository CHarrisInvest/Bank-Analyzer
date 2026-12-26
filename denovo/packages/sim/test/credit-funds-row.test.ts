import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { ask, balance, bench, need, takes } from '../bin/community';
import type { CreditQualityView, GameState } from '../src/index';

/** Lending > Credit quality: the rows by loan type and the row of loans to community development funds add up to the view's own totals (STATUS item 56). */
const q = bankConfig.community;
const hard: BankConfig = { ...bankConfig, community: { ...q, loan: { ...q.loan, failure: 0.9 } } };
const { engine, play, sign, order, working } = bench(hard);
const KEYS = ['days30', 'days60', 'days90', 'nonaccrual', 'chargedOff', 'recovered'] as const;
function addsUp(s: GameState): CreditQualityView {
  const view = engine.creditQuality(s), rows = [...view.products, ...(view.community ? [view.community] : [])];
  const sum = (read: (row: (typeof rows)[number]) => number) => rows.reduce((total, row) => total + read(row), 0);
  const month = `month ${String(s.meta.monthIndex)}`;
  expect(sum((row) => row.balance), month).toBeCloseTo(view.loans, 4);
  for (const key of KEYS) expect(sum((row) => row[key]), `${key}, ${month}`).toBeCloseTo(view[key], 4);
  expect(sum((row) => row.allowance), month).toBeCloseTo(view.allowance.end, 4);
  expect(sum((row) => row.unfunded), month).toBeCloseTo(view.unfunded.reserve, 4);
  expect(sum((row) => row.undrawn), month).toBeCloseTo(view.unfunded.commitments, 4);
  expect(sum((row) => row.drawn), month).toBeCloseTo(view.unfunded.drawn, 4);
  // What a year is expected to lose, weighed by what is owed, is the view's.
  if (view.expectedRate !== null) expect(sum((row) => row.balance * (row.expectedRate ?? 0)) / view.loans, month).toBeCloseTo(view.expectedRate, 8);
  expect(sum((row) => row.balance * row.overCycle) / view.loans, month).toBeCloseTo(view.overCycle, 8);
  return view;
}

describe('the credit table of a bank that lends to community development funds', () => {
  it('adds up to its total in every month, from the first loan to its losses, with a row for the funds only while there is something to tell', () => {
    const s = working();
    expect(addsUp(s).community).toBeNull();
    const seen = { lent: 0, late: 0, lost: 0, promised: 0 };
    for (let month = 0; month < 26; month++) {
      // As many loans as the law's limit on such holdings leaves room for.
      if (month < 4) for (const amount of [50_000_000, 25_000_000]) if (engine.submitDecisions(s, order(s, takes(...ask(s, [{ amount }, { amount, draws: 4 }])))).ok) break;
      play(s);
      const row = need(addsUp(s).community);
      expect(row.balance * 100).toBeCloseTo(balance(engine, s.bank.ledger, q.accounts.loans), 4);
      expect([row.id, row.severe, row.exposure, row.age, row.terms]).toEqual(['community', null, null, null, null]);
      seen.lent += Number(row.balance > 0);
      seen.late += Number(row.days30 + row.days60 + row.nonaccrual > 0);
      seen.lost += Number(row.chargedOff > 0);
      seen.promised += Number(row.undrawn > 0);
    }
    for (const [what, months] of Object.entries(seen)) expect(months, what).toBeGreaterThan(0);
  });

  it('leaves the level set beside what is on the books, for the reinvestment act', () => {
    const s = working();
    const before = engine.cra(s).programs;
    expect([before.developmentBooked, before.bookedLevel, before.developmentLevel]).toEqual([0, 0, before.development]);
    sign(s, order(s, takes(...ask(s, [{ amount: 50_000_000 }]))));
    play(s);
    const { bookedLevel, developmentBooked, developmentExpected, standard, developmentLevel, development, developmentCost } = engine.cra(s).programs;
    expect(developmentBooked).toBe(500_000);
    expect(bookedLevel).toBeCloseTo((standard * developmentBooked) / developmentExpected, 9);
    expect(developmentLevel).toBe(Math.max(development, bookedLevel));
    expect(developmentCost).toBeLessThan(before.developmentCost);
  });
});
