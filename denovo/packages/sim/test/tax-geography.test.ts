import { bankConfig } from '@denovo/config';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCatalog, taxRate } from '../src/index';
import { apportionedRate, bookShares } from '../src/game/tax-geography';

const catalog = buildCatalog(bankConfig);
const ca = { state: 'CA', deposits: 50, loans: 100 };
const wy = { state: 'WY', deposits: 25, loans: 100 };

describe('county holdings controlled to the books', () => {
  it('reproduces the Phase 1 diagnostic without treating it as the policy', () => {
    const legacy = buildCatalog({ ...bankConfig, tax: { ...bankConfig.tax, federalRate: 0.195 } });
    const here = taxRate(legacy, { CA: 1 });
    const mix = taxRate(legacy, { CA: 75, WY: 25 });
    expect(here).toBe(0.255);
    expect(mix).toBe(0.24);
    expect(Math.round(1e6 * (here - mix))).toBe(15_000);
  });

  it('keeps missing places and unassigned wholesale and partner balances at home', () => {
    const rows = [ca, wy, { state: undefined, deposits: 5, loans: 10 }, { state: 'ZZ', deposits: 5, loans: 10 }];
    expect(bookShares(catalog, 'CA', 100, rows, 'deposits')).toEqual({ CA: 0.75, WY: 0.25 });
    expect(bookShares(catalog, 'CA', 400, rows, 'loans')).toEqual({ CA: 0.75, WY: 0.25 });
    expect(bookShares(catalog, 'CA', 400, [], 'loans')).toEqual({ CA: 1 });
    expect(bookShares(catalog, 'CA', 0, [], 'deposits')).toEqual({});
    expect(() => bookShares(catalog, 'CA', 10, rows, 'deposits')).toThrow(/ledger/);
  });

  it('uses the only populated book, both shares equally or home at opening', () => {
    const deposits = { CA: 0.75, WY: 0.25 };
    const loans = { CA: 0.5, WY: 0.5 };
    expect(apportionedRate(catalog, 'CA', { deposits: {}, loans: {} })).toBeCloseTo(0.27, 12);
    expect(apportionedRate(catalog, 'CA', { deposits, loans: {} })).toBeCloseTo(0.255, 12);
    expect(apportionedRate(catalog, 'CA', { deposits: {}, loans })).toBeCloseTo(0.24, 12);
    expect(apportionedRate(catalog, 'CA', { deposits, loans })).toBeCloseTo(0.2475, 12);
  });

  it('counts residual loans after deposit exit and drops the state on runoff', () => {
    const left = [ca, { ...wy, deposits: 0 }];
    expect(bookShares(catalog, 'CA', 50, left, 'deposits')).toEqual({ CA: 1 });
    expect(bookShares(catalog, 'CA', 200, left, 'loans')).toEqual({ CA: 0.5, WY: 0.5 });
    expect(bookShares(catalog, 'CA', 100, [ca], 'loans')).toEqual({ CA: 1 });
  });

  it('combines counties of the same state and conserves every positive book', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 1e8 })), fc.integer({ min: 1, max: 1e8 }), (amounts, residual) => {
      const rows = amounts.map(deposits => ({ ...wy, deposits }));
      const total = amounts.reduce((sum, v) => sum + v, residual);
      const shares = bookShares(catalog, 'CA', total, rows, 'deposits');
      expect(shares.CA).toBeCloseTo(residual / total, 12);
      expect(Object.values(shares).reduce((sum, v) => sum + v, 0)).toBeCloseTo(1, 12);
    }));
  });
});
