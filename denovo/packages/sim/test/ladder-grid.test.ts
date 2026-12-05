import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, withdrawFromLadder } from '../src/index';

describe('maturity ladders', () => {
  it('pays a balance out exactly its term after it was placed', () => {
    const grid = createLadderGrid(2, [3, 12], true);
    const due = new Float64Array(4);
    const dueW = new Float64Array(4);
    matureLadders(grid, due, dueW);
    placeOnLadder(grid, 1, 1, 12, 500_00, 0.045);
    placeOnLadder(grid, 0, 0, 1, 70_00, 0.03);
    const seen: number[][] = [];
    for (let month = 1; month <= 13; month++) {
      matureLadders(grid, due, dueW);
      seen.push([...due]);
    }
    expect(seen[0]).toEqual([70_00, 0, 0, 0]);
    for (let month = 2; month <= 11; month++) expect(seen[month - 1]).toEqual([0, 0, 0, 0]);
    expect(seen[11]).toEqual([0, 0, 0, 500_00]);
    expect(seen[12]).toEqual([0, 0, 0, 0]);
    expect(grid.balance.every((x) => x === 0)).toBe(true);
  });

  it('agrees with a plain list of deposits through any sequence of placements', () => {
    const placement = fc.record({
      month: fc.integer({ min: 0, max: 30 }),
      bank: fc.integer({ min: 0, max: 3 }),
      product: fc.integer({ min: 0, max: 2 }),
      termShare: fc.double({ min: 0, max: 1, noNaN: true }),
      amount: fc.integer({ min: 1, max: 1e9 }),
      rate: fc.double({ min: 0, max: 0.1, noNaN: true }),
    });
    fc.assert(
      fc.property(fc.array(placement, { maxLength: 60 }), (placements) => {
        const lengths = [3, 12, 60];
        const grid = createLadderGrid(4, lengths, true);
        const due = new Float64Array(12);
        const dueW = new Float64Array(12);
        const balance = new Float64Array(12);
        const w = new Float64Array(12);
        const model: { dueMonth: number; key: number; amount: number; rate: number }[] = [];
        for (let month = 0; month <= 95; month++) {
          matureLadders(grid, due, dueW);
          for (let key = 0; key < 12; key++) {
            const expected = model.filter((d) => d.dueMonth === month && d.key === key);
            expect(due[key]).toBe(expected.reduce((a, d) => a + d.amount, 0));
            expect(dueW[key]).toBeCloseTo(expected.reduce((a, d) => a + d.amount * d.rate, 0), -1);
          }
          for (const p of placements.filter((q) => q.month === month)) {
            const term = 1 + Math.floor(p.termShare * ((lengths[p.product] as number) - 1e-9));
            placeOnLadder(grid, p.bank, p.product, term, p.amount, p.rate);
            model.push({ dueMonth: month + term, key: p.bank * 3 + p.product, amount: p.amount, rate: p.rate });
          }
          ladderTotals(grid, balance, w);
          for (let key = 0; key < 12; key++) {
            expect(balance[key]).toBe(model.filter((d) => d.dueMonth > month && d.key === key).reduce((a, d) => a + d.amount, 0));
          }
        }
        expect(grid.balance.every((x) => x === 0)).toBe(true);
      }),
      { numRuns: 40 },
    );
  });

  it('blends the rate of balances due the same month', () => {
    const grid = createLadderGrid(1, [12], false);
    placeOnLadder(grid, 0, 0, 6, 100, 0.04);
    placeOnLadder(grid, 0, 0, 6, 300, 0.05);
    const balance = new Float64Array(1);
    const w = new Float64Array(1);
    ladderTotals(grid, balance, w);
    expect(balance[0]).toBe(400);
    expect(w[0]).toBeCloseTo(100 * 0.04 + 300 * 0.05, 5);
  });

  it('withdraws a share of every bucket early', () => {
    const grid = createLadderGrid(2, [6], true);
    placeOnLadder(grid, 0, 0, 2, 1001, 0.04);
    placeOnLadder(grid, 0, 0, 5, 3000, 0.05);
    placeOnLadder(grid, 1, 0, 5, 777, 0.05);
    expect(withdrawFromLadder(grid, 0, 0, 0.1)).toBe(100 + 300);
    const balance = new Float64Array(2);
    ladderTotals(grid, balance, new Float64Array(2));
    expect([...balance]).toEqual([3601, 777]);
  });

  it('rejects terms outside the ladder and bad shapes', () => {
    const grid = createLadderGrid(1, [12], false);
    expect(() => placeOnLadder(grid, 0, 0, 13, 1, 0.01)).toThrow(RangeError);
    expect(() => placeOnLadder(grid, 0, 0, 0, 1, 0.01)).toThrow(RangeError);
    expect(() => createLadderGrid(0, [12], false)).toThrow(RangeError);
    expect(() => createLadderGrid(1, [], false)).toThrow(RangeError);
    expect(() => createLadderGrid(1, [0], false)).toThrow(RangeError);
  });
});
