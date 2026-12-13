import { describe, expect, it } from 'vitest';
import { capitalConfig, playerDefaults, resolutionConfig, resolutionConfigSchema, runsConfig } from '../src/index';

describe('failure and resolution', () => {
  it('closes the other banks on the player’s own rule, and opens the exception at the alarm the facility opens at', () => {
    expect(resolutionConfig.closure.criticallyUndercapitalizedMonths).toBe(playerDefaults.failure.criticallyUndercapitalizedMonths);
    expect(resolutionConfig.systemic.alarmAtLeast).toBe(runsConfig.facility.opensAtPanic);
  });

  it('asks a bidder to be well capitalized after the deal, and a crisis to pay less for deposits and ask more of loans', () => {
    const well = capitalConfig.pca.find((row) => row.category === 'wellCapitalized');
    expect(resolutionConfig.bidders.proFormaLeverage).toBeGreaterThanOrEqual(well?.leverage ?? 0);
    expect(resolutionConfig.bids.premium.crisis).toBeLessThan(resolutionConfig.bids.premium.calm);
    expect(resolutionConfig.bids.margin.crisis).toBeGreaterThan(resolutionConfig.bids.margin.calm);
  });

  it('refuses a premium floor above the premium and a small deal held to a better composite than any', () => {
    const raw = structuredClone(resolutionConfig) as Record<string, unknown>;
    expect(resolutionConfigSchema.safeParse({ ...raw, bids: { ...resolutionConfig.bids, premium: { ...resolutionConfig.bids.premium, least: 0.05 } } }).success).toBe(false);
    expect(resolutionConfigSchema.safeParse({ ...raw, bidders: { ...resolutionConfig.bidders, smallDeal: { assets: 1, mostComposite: 1 } } }).success).toBe(false);
    expect(resolutionConfigSchema.safeParse(raw).success).toBe(true);
  });
});
