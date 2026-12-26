import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { owedBefore } from '../src/businesses/companies';
import { exposure } from '../src/businesses/powers';
import { leastCapital } from '../src/businesses/proposed-terms';
import { companyBench, LINES, lineOf, need } from '../bin/company-lines';
import { DESKS } from '../bin/every-line';

/** What a company short of money lacks: the sum told, paid once, does what is told of it, in every kind of company the group may own (Stage 35, corrections of parts A to D, round 2). */
const b = companyBench(), { engine } = b;
/** Formed on the least a company may be and set up, then played until it is stopped, or for half a year. */
function starved(line: string): { readonly s: GameState; readonly id: number } {
  const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]), { terms } = b.caseOf(s, id);
  b.form(s, id, Math.min(lineOf(line).capital, Math.max(1, exposure(terms.route) + leastCapital(b.c, terms))));
  b.open(s, id);
  for (let k = 0; k < 6 && b.caseOf(s, id).status === 'effective'; k++) b.play(s);
  return { s, id };
}
/** The same bank under a board that lets less out at a time. */
const strict = (times = 8) => companyBench({ ...bankConfig, governance: { ...bankConfig.governance, costLimit: bankConfig.governance.costLimit / times } });
const owed = (s: GameState, id: number) => owedBefore(s, id, s.meta.monthIndex);
const restart = (s: GameState, id: number) => b.view(s, id).standing.restart;
/** Pays a sum in once, plays to a month, and says whether it is short no longer: started again where it was stopped, and at work as that month closes. */
function after(s: GameState, id: number, amount: number, until: number) {
  const copy = engine.load(engine.save(s));
  if (amount) b.sign(copy, b.batch(copy, [id, 'capitalize', amount]));
  const early: boolean[] = [];
  while (copy.meta.monthIndex < until) {
    b.play(copy);
    early.push(b.caseOf(copy, id).status === 'suspended' ? !!restart(copy, id)?.open : owed(copy, id) === 0);
  }
  const open = early.pop();
  if (open && b.caseOf(copy, id).status === 'suspended') {
    b.sign(copy, b.act(copy, 'restart', id));
    b.play(copy);
    return { copy, done: b.caseOf(copy, id).status === 'effective', early };
  }
  return { copy, done: open, early };
}

describe('what a company lacks, paid in once', () => {
  it.each(LINES.filter((line) => line.id !== 'mortgageOffice').map((line) => line.id))('does it in the month told, and no sooner; and less does not: %s', (line) => {
    const { s, id } = starved(line), before = engine.hash(s), now = s.meta.monthIndex, pay = need(engine.payIn(s, id));
    expect(engine.hash(s)).toBe(before);
    expect(pay).toMatchObject({ owes: owed(s, id), signed: 0, busy: false, payments: 1, held: null, works: now + 1 });
    expect(pay.proposed).toBeGreaterThanOrEqual(pay.amount);
    expect(pay.proposed - pay.amount).toBeLessThanOrEqual(0.05 * pay.burns + 10_000);
    const until = need(pay.clears), stopped = b.caseOf(s, id).status === 'suspended';
    expect(until).toBeGreaterThan(now);
    expect(pay.restarts).toBe(stopped);
    const paid = after(s, id, pay.proposed, until);
    expect(paid.done, line).toBe(true);
    expect(paid.early, line).not.toContain(true);
    // The months of this bench are the projection's to the cent, but where clients move a month’s cost a little.
    const moved = ['processing', 'brokerDealer'].includes(line), least = moved ? Math.ceil(0.01 * pay.burns) : 1;
    if (!moved) expect(after(s, id, pay.amount, until).done, line).toBe(true);
    expect(after(s, id, pay.amount - least, until).done, line).toBe(false);
  }, 60_000);

  it('is nothing more once it is paid: what it holds and what is signed are counted', () => {
    const { s, id } = starved('settlement'), pay = need(engine.payIn(s, id));
    b.sign(s, b.batch(s, [id, 'capitalize', pay.proposed]));
    // What a month costs it is the same whether it can pay for it or not.
    const costs = () => expect(Math.abs(need(engine.payIn(s, id)).burns / pay.burns - 1)).toBeLessThan(0.05);
    costs();
    expect(engine.payIn(s, id)).toMatchObject({ signed: pay.proposed, busy: true, amount: 0, payments: 0, clears: pay.clears, restarts: true });
    b.play(s);
    // Its bills are not paid yet, and it is asked for no more.
    costs();
    expect(owed(s, id)).toBeGreaterThan(pay.owes);
    expect(engine.payIn(s, id)).toMatchObject({ holds: pay.proposed, signed: 0, busy: false, amount: 0, payments: 0, clears: pay.clears, restarts: true });
    expect(need(restart(s, id)).stands).toMatchObject([{ what: 'unpaid', owed: owed(s, id), holds: pay.proposed }]);
  });
  it('is told short where less is signed, and waits for next month where another company’s order is', () => {
    const { s, id } = starved('settlement');
    const less = engine.load(engine.save(s));
    b.sign(less, b.batch(less, [id, 'capitalize', 100_000]));
    expect(engine.payIn(less, id)).toMatchObject({ signed: 100_000, busy: true, amount: 0, payments: null, clears: null });
  });
  it('is paid over several months where the board lets no such sum in at once, for as many as are told', () => {
    const { s, id } = starved('settlement'), whole = need(engine.payIn(s, id));
    // The same bank under a board that lets very little out at a time.
    const board = strict(400), pay = need(board.engine.payIn(s, id));
    expect(pay).toMatchObject({ held: 'board', restarts: true });
    expect(pay.amount).toBeLessThan(whole.amount);
    expect(need(pay.payments)).toBeGreaterThan(1);
    const copy = structuredClone(s);
    for (let k = 0; copy.meta.monthIndex < need(pay.clears); k++) {
      expect(need(board.engine.businesses(copy).cases.find((one) => one.id === id)).standing.restart?.open).toBe(false);
      const next = board.engine.payIn(copy, id);
      if (next?.amount) board.sign(copy, board.batch(copy, [id, 'capitalize', next.proposed]));
      board.play(copy);
      expect(k).toBeLessThan(30);
    }
    expect(need(board.engine.businesses(copy).cases.find((one) => one.id === id)).standing.restart?.open).toBe(true);
  }, 60_000);
  it('is not asked of a business that lacks nothing, of the bank’s own desks, nor once the bank is closed', async () => {
    const { s, id } = starved('mortgageOffice');
    expect(engine.payIn(s, id)).toBeNull();
    expect(engine.payIn(s, 999)).toBeNull();
    const desk = await need(DESKS['syndications'])();
    expect(desk.engine.payIn(desk.s, need(desk.s.businesses.cases[0]).id)).toBeNull();
    const short = starved('settlement');
    expect(engine.payIn({ ...short.s, status: 'failed' }, short.id)).toBeNull();
  });
});

describe('the first capital a company is formed on (finding L3)', () => {
  it.each(LINES.map((line) => line.id))('is proposed at a sum the game takes, or the least there is with the reason it is refused: %s', (line) => {
    const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]);
    b.play(s);
    for (const bench of [b, strict()]) {
      const copy = structuredClone(s), { least, proposed, held, next } = need(bench.engine.openingMoney(copy, id));
      expect(proposed, line).toBeGreaterThanOrEqual(least);
      expect(next.amount, line).toBe(proposed);
      const taken = bench.engine.submitDecisions(copy, bench.batch(copy, [id, 'capitalize', proposed]));
      // Refused only where the least itself is, and then the page has said why.
      expect(taken.ok, line).toBe(next.why === null);
      if (next.why !== null) expect([held !== null, proposed], line).toEqual([true, least]);
      // Held to what is taken now, a dollar more is not.
      else if (held === 'board') expect(bench.engine.submitDecisions(structuredClone(s), bench.batch(s, [id, 'capitalize', proposed + 200])).ok, line).toBe(false);
    }
  }, 60_000);
});
