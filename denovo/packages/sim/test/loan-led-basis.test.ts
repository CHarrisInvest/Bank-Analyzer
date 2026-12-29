/** A credit the bank leads, a part of it sold on at more or less than its face, while no other loan is held by title anywhere:
 * what the buyers paid over or under face ties in every month to the end of the loan. Invented figures. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as settlement from '../src/businesses/led-settlement';
import { consensusPath } from '../src/index';
import { landlord } from './loan-live-fixture';
import { need } from './syndication-fixture';

/** The line of a bank's journal put out by a cent before the month's settlement is checked. */
const wrong = vi.hoisted(() => ({ line: null as 'fees' | 'interest' | null }));
vi.mock('../src/businesses/led-settlement', async original => {
  const real = await original<typeof settlement>();
  return { ...real, validateLedSettlement: ((c, s, actual) => {
    const { line } = wrong, { result } = actual, [first, ...rest] = result.journal;
    return real.validateLedSettlement(c, s, line && first ? { ...actual, result: { ...result, journal: [{ ...first, [line]: first[line] + 1 }, ...rest] } } : actual);
  }) as typeof real.validateLedSettlement };
});
afterEach(() => { wrong.line = null; });

/** What the other banks still carry over or under face on the credits the player leads. */
const basis = (x: ReturnType<typeof landlord>) => x.led().reduce((n, r) => n + r.loan.shares.reduce((a, h) => a + (typeof h.owner === 'number' ? Math.abs(h.basis) : 0), 0), 0);

function sold() {
  const x = landlord();
  x.selldown();
  expect(x.rights().every(r => r.loan.primary)).toBe(true);
  expect(basis(x)).toBeGreaterThan(0);
  x.submit({ loanActions: [] });
  return x;
}

describe('a part of a led loan sold off its face, with no other title outstanding', () => {
  it('is written off month by month while the borrower pays, in a game and on a given economy', () => {
    const x = sold(), first = basis(x);
    const driven = x.engine.load(x.engine.save(x.s));
    x.engine.playAlong(driven, consensusPath(need(driven.macro).outlook), 1);
    for (let m = 0, was = first; m < 6; m++, was = basis(x)) {
      x.go();
      expect(basis(x)).toBeLessThan(was);
    }
    expect(x.engine.hash(x.engine.load(x.engine.save(x.s)))).toBe(x.engine.hash(x.s));
  });

  it('is a gain or a loss when the collateral goes, and nothing is left of it', () => {
    const x = sold(), id = Number(need(x.led()[0]).loan.primary?.loan);
    for (let m = 0; m < 40 && x.led().length; m++) {
      const file = x.s.bank.loans.material.loans.find(f => f.id === id);
      if (file) file.health = 90;
      x.go();
    }
    // Property or a sale released what was left, booked with the fees.
    expect(x.journals.flat().some(j => j.fees !== 0)).toBe(true);
    expect(x.led()).toHaveLength(0);
    expect(basis(x)).toBe(0);
  });

  for (const line of ['fees', 'interest'] as const) it('is refused where a bank’s ' + line + ' are a cent out', () => {
    const x = sold();
    wrong.line = line;
    expect(() => x.go()).toThrow('Invalid syndicated settlement');
  });
});
