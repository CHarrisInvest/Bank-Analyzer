import { describe, expect, it } from 'vitest';
import type { GameState } from '../src/index';
import { leafOf } from '../src/accounting/coa';
import { periodRecord } from '../src/accounting/ledger';
import { exposure } from '../src/businesses/powers';
import { leastCapital } from '../src/businesses/proposed-terms';
import { companyBench, LINES, lineOf, need } from '../bin/company-lines';

/** What a company of the group owes as it winds down, what it still holds once it is over, and what its people are paid after (Stage 35, corrections of part E: findings R3-1, R3-18, R2-B8). */
const b = companyBench(), { engine } = b;
const standing = (s: GameState, id: number) => b.view(s, id).standing;
/** Closed after a few months, formed on the least a company may be or on all its line proposes. */
function closed(line: string, rich: boolean, months = 2) {
  const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]), { terms } = b.caseOf(s, id);
  b.form(s, id, rich ? lineOf(line).capital : Math.min(lineOf(line).capital, Math.max(1, exposure(terms.route) + leastCapital(b.c, terms))));
  b.open(s, id);
  b.play(s, months);
  b.sign(s, b.act(s, 'runoff', id));
  b.play(s, 2);
  return { s, id };
}
/** Those that keep money enough for their closing, or have nobody to pay off. */
const ENDED = ['mortgageOffice', 'brokerDealer', 'investmentBank', 'insurer'];

describe('a company that winds down and owes', () => {
  it.each(LINES.map((line) => line.id).filter((line) => !ENDED.includes(line)))('is told, paid what it owes, and over in the month told; and without it never is: %s', (line) => {
    const { s, id } = closed(line, false), before = engine.hash(s), pay = need(engine.payIn(s, id)), { entity } = b.view(s, id);
    expect(engine.hash(s)).toBe(before);
    expect(pay).toMatchObject({ winding: true, restarts: false, owes: need(entity?.support).lacks, busy: false, held: null });
    expect([pay.amount, pay.proposed]).toEqual([pay.owes - pay.holds, pay.amount]);
    // Left alone it stays as it is.
    const alone = engine.load(engine.save(s));
    b.play(alone, 6);
    expect(standing(alone, id).finished, line).toBe(false);
    // Not a cent over is taken.
    const order = (amount: number) => b.batch(s, [id, 'capitalize', amount]);
    expect(engine.submitDecisions({ ...s }, order(pay.owes + 1)).ok).toBe(false);
    b.sign(s, order(pay.proposed));
    expect(engine.payIn(s, id)).toMatchObject({ winding: true, signed: pay.proposed, amount: 0, payments: 0, ends: pay.ends });
    while (s.meta.monthIndex < need(pay.ends)) {
      expect(standing(s, id).finished, line).toBe(false);
      b.play(s);
    }
    expect(standing(s, id).finished, line).toBe(true);
    expect(engine.payIn(s, id)).toBeNull();
  }, 60_000);
});

describe('a company that is over and still holds money', () => {
  it.each(LINES.map((line) => line.id).filter((line) => line !== 'mortgageOffice'))('sends all of it home on an order the game takes: %s', (line) => {
    const { s, id } = closed(line, true, 1);
    for (let k = 0; !standing(s, id).finished; k++) {
      expect(k, line).toBeLessThan(40);
      b.play(s);
    }
    const entity = need(b.view(s, id).entity);
    expect(entity.cash, line).toBeGreaterThan(0);
    expect([entity.distributionCeiling, entity.distributionBar], line).toEqual([entity.cash, '']);
    b.sign(s, b.batch(s, [id, 'distribute', entity.distributionCeiling]));
    b.play(s);
    expect(b.view(s, id).entity?.cash, line).toBe(0);
    expect(standing(s, id).finished, line).toBe(true);
  }, 60_000);
});

describe('what its people are paid once their work is over', () => {
  it.each(LINES.map((line) => line.id).filter((line) => line !== 'mortgageOffice'))('is as many months as is told: %s', (line) => {
    const s = b.opening(), id = need(b.authorize(s, lineOf(line))[0]), { config } = b.c;
    b.form(s, id);
    b.open(s, id);
    b.play(s, 9);
    const account = leafOf(b.c.chart, need(config.opex.lines.find((one) => one.id === config.staffing.line)).account), month = s.meta.monthIndex;
    const paid = (at: number) => Number(periodRecord(b.child(s, id).ledger, at).activity[account]);
    const usual = paid(month - 1);
    b.sign(s, b.act(s, 'runoff', id));
    b.play(s, 4);
    const months = [0, 1, 2, 3].reduce((sum, k) => sum + paid(month + k), 0) / usual - standing(s, id).severance;
    // Beside those they are paid for the months they still work: none, one, or for closers two.
    expect(Math.abs(months - Math.round(months)), line).toBeLessThan(0.15);
    expect(Math.round(months), line).toBeGreaterThanOrEqual(0);
    expect(Math.round(months), line).toBeLessThanOrEqual(line === 'settlement' || line === 'title' ? 2 : 1);
  }, 60_000);
});
