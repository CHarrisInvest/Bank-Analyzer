import { describe, expect, it } from 'vitest';
import { coaConfig, HEDGE_INSTRUMENTS, HEDGED_ITEMS, hedgesConfig, hedgesConfigSchema, rateRiskConfig } from '../src/index';

describe('hedging config (09 §6)', () => {
  it('has the four hedges of a bank’s own book, each with the terms it is written for', () => {
    expect(HEDGE_INSTRUMENTS).toEqual(['payFixedSwap', 'receiveFixedSwap', 'cap', 'floor']);
    expect(HEDGED_ITEMS).toEqual(['fixedAssets', 'floatingAssets', 'funding']);
    expect(Object.keys(hedgesConfig.instruments)).toEqual([...HEDGE_INSTRUMENTS]);
    for (const id of HEDGE_INSTRUMENTS) {
      const terms = hedgesConfig.instruments[id];
      expect(terms.shortestMonths, id).toBeLessThanOrEqual(terms.longestMonths);
      // No hedge runs beyond what interest-rate risk is measured over.
      expect(terms.longestMonths, id).toBeLessThanOrEqual(rateRiskConfig.nonMaturity.longestMonths);
    }
    expect(hedgesConfig.index).toBe('sofr');
  });

  it('charges a small bank two to five basis points a year, and less at scale', () => {
    const spreads = hedgesConfig.dealerSpread.map((row) => row.spread);
    expect(spreads[0]).toBeLessThanOrEqual(0.0005);
    expect(spreads.at(-1)).toBeGreaterThanOrEqual(0.0002);
    for (let i = 1; i < spreads.length; i++) expect(spreads[i]).toBeLessThan(spreads[i - 1] as number);
    expect(hedgesConfig.dealerSpread.at(-1)?.assetsBelow).toBeNull();
  });

  it('opens a bank selling no mortgage forward, and has an account for every part of a hedge', () => {
    expect(hedgesConfig.forwardSales.house).toBe(0);
    expect(hedgesConfig.forwardSales.cost).toBeGreaterThan(0);
    const codes = new Set(coaConfig.accounts.map((account) => account.code));
    for (const role of ['hedgeCollateral', 'hedgeCollateralInterest', 'hedgeGains', 'hedgeLosses', 'hedgeAdjustment', 'hedgeAssetInterest', 'hedgeFundingInterest', 'hedgeOci'] as const) expect(codes.has(coaConfig.roles[role]), role).toBe(true);
  });

  it('refuses a dealer’s table out of order, a strike range upside down and a term that ends before it begins', () => {
    const parsed = (change: object) => hedgesConfigSchema.safeParse({ ...hedgesConfig, ...change }).success;
    expect(parsed({})).toBe(true);
    expect(parsed({ dealerSpread: [...hedgesConfig.dealerSpread].reverse() })).toBe(false);
    expect(parsed({ dealerSpread: hedgesConfig.dealerSpread.slice(0, -1) })).toBe(false);
    expect(parsed({ strike: { lowest: 0.1, highest: 0.05 } })).toBe(false);
    expect(parsed({ instruments: { ...hedgesConfig.instruments, cap: { name: 'Cap', shortestMonths: 24, longestMonths: 12 } } })).toBe(false);
    expect(parsed({ instruments: { payFixedSwap: hedgesConfig.instruments.payFixedSwap } })).toBe(false);
    expect(parsed({ volatility: 0 })).toBe(false);
  });
});
