import { describe, expect, it } from 'vitest';
import { LEVEL, imputeAmount, imputeAverage, worstFlags, type Scope } from '../src/features/impute';

// Six counties: 0-1 share a metro area in state 0; 2 is rural state 0; 3-4 are state 1 (3 in a metro of its own); 5 is state 2 alone.
const scope: Scope = { count: 6, cbsa: [0, 0, -1, 1, -1, -1], state: [0, 0, 0, 1, 1, 2] };
const options = { name: 'test', metroMinDonors: 1 };
const NA = Number.NaN;

describe('imputeAmount', () => {
  it('uses the metro area, then the state, then the nation', () => {
    const values = Float64Array.from([NA, 30, 10, 8, NA, NA]);
    const basis = [5, 10, 10, 2, 4, 1];
    const flags = new Uint8Array(6);
    imputeAmount(values, basis, flags, scope, options);
    expect(values[0]).toBeCloseTo(5 * (30 / 10)); // metro donor: county 1
    expect(values[4]).toBeCloseTo(4 * (8 / 2)); // state donor: county 3
    expect(values[5]).toBeCloseTo(1 * (48 / 22)); // nation: all published values over their basis
    expect([...flags]).toEqual([LEVEL.metro, 0, 0, 0, LEVEL.state, LEVEL.national]);
  });

  it('never uses an estimate as a donor', () => {
    // County 0 is filled from county 1; county 2 must see only the published state values (1), not the estimate for 0.
    const values = Float64Array.from([NA, 20, NA, 1, 1, 1]);
    const basis = [100, 10, 10, 1, 1, 1];
    imputeAmount(values, basis, new Uint8Array(6), scope, options);
    expect(values[2]).toBeCloseTo(10 * (20 / 10));
  });

  it('gives a county with no basis nothing, and keeps published values', () => {
    const values = Float64Array.from([NA, 30, 10, 8, 2, 1]);
    imputeAmount(values, [0, 10, 10, 2, 4, 1], new Uint8Array(6), scope, options);
    expect([...values]).toEqual([0, 30, 10, 8, 2, 1]);
  });

  it('skips a metro area with too few donors', () => {
    const values = Float64Array.from([NA, 30, 10, 8, 2, 1]);
    const flags = new Uint8Array(6);
    imputeAmount(values, [5, 10, 10, 2, 4, 1], flags, scope, { name: 'test', metroMinDonors: 2 });
    expect(values[0]).toBeCloseTo(5 * (40 / 20));
    expect(flags[0]).toBe(LEVEL.state);
  });

  it('fails when nothing is published anywhere', () => {
    expect(() => imputeAmount(new Float64Array(6).fill(NA), [1, 1, 1, 1, 1, 1], new Uint8Array(6), scope, options)).toThrow(/no donor for test/);
  });
});

describe('imputeAverage', () => {
  it('fills with the weighted average of the donors', () => {
    const values = Float64Array.from([0.1, 0.3, NA, NA, 0.5, NA]);
    const weights = [1, 3, 7, 7, 2, 7];
    const flags = new Uint8Array(6);
    imputeAverage(values, weights, flags, scope, options);
    expect(values[2]).toBeCloseTo((0.1 * 1 + 0.3 * 3) / 4); // state 0
    expect(values[3]).toBeCloseTo(0.5); // metro 1 has no donor; state 1 has county 4
    expect(values[5]).toBeCloseTo((0.1 * 1 + 0.3 * 3 + 0.5 * 2) / 6);
    expect([...flags]).toEqual([0, 0, LEVEL.state, LEVEL.state, 0, LEVEL.national]);
  });

  it('keeps the weakest level when a flag array is shared', () => {
    const flags = Uint8Array.from([0, 0, LEVEL.national, 0, 0, 0]);
    imputeAverage(Float64Array.from([1, 1, NA, 1, 1, 1]), [1, 1, 1, 1, 1, 1], flags, scope, options);
    expect(flags[2]).toBe(LEVEL.national);
  });
});

describe('worstFlags', () => {
  it('takes the highest level per county', () => {
    expect([...worstFlags(3, [0, 2, 1], [3, 0, 1])]).toEqual([3, 2, 1]);
  });
});
