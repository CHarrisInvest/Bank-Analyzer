import { describe, expect, it } from 'vitest';
import { MARKETING_CHANNELS, MARKETING_EMPHASES, marketingConfig, marketingConfigSchema } from '../src/index';

describe('marketing config', () => {
  const ok = (change: (config: typeof marketingConfig) => unknown) => marketingConfigSchema.safeParse(change(structuredClone(marketingConfig))).success;

  it('carries appendix B §8’s prices and carryovers, 11 §4.3’s decay and the slider of 11 §4.4', () => {
    const { channels } = marketingConfig;
    expect([channels.search.unitCost, channels.social.unitCost, channels.display.unitCost, channels.mail.unitCost]).toEqual([10, 12, 4, 0.65]);
    expect([channels.search.carryover, channels.social.carryover, channels.display.carryover, channels.mail.carryover, channels.email.carryover, channels.events.carryover]).toEqual([0, 0.2, 0.3, 0.1, 0.1, 0.4]);
    expect(channels.search.congestion).toBe(0.6);
    expect(channels.tv.carryover).toBeGreaterThanOrEqual(0.6);
    expect(marketingConfig.brand.decay).toBeGreaterThanOrEqual(0.012);
    expect(marketingConfig.brand.decay).toBeLessThanOrEqual(0.016);
    expect([marketingConfig.budget.lowest, marketingConfig.budget.highest]).toEqual([0, 0.015]);
    expect(marketingConfig.otherBanks.adjustment).toBeLessThanOrEqual(0.15);
  });

  it('fits commercial and real estate lending to mass media at nothing, and sells to customers only through retention', () => {
    expect(marketingConfig.channels.tv.fit.commercial).toBe(0);
    expect(marketingConfig.channels.display.fit.commercial).toBe(0);
    for (const id of MARKETING_CHANNELS) {
      const channel = marketingConfig.channels[id];
      expect(Object.values(channel.fit).some((value) => value > 0)).toBe(channel.role !== 'retention');
    }
  });

  it('spreads every emphasis over channels that reach what it aims at', () => {
    for (const id of MARKETING_EMPHASES) expect(Object.values(marketingConfig.emphases[id].channels).reduce((sum, value) => sum + (value ?? 0), 0)).toBeCloseTo(1, 12);
    expect(ok((config) => config)).toBe(true);
    // A loan emphasis that pays for rate tables aimed at nothing they fit is refused.
    expect(ok((config) => ({ ...config, emphases: { ...config.emphases, loanGrowth: { channels: { rateTables: 1 }, targets: { commercial: 1 } } } }))).toBe(false);
    expect(ok((config) => ({ ...config, emphases: { ...config.emphases, balanced: { ...config.emphases.balanced, channels: { search: 0.5 } } } }))).toBe(false);
  });

  it('refuses the other banks’ budgets spread over channels in part, a retention channel that wins customers, and a business target reaching households', () => {
    expect(ok((config) => ({ ...config, channels: { ...config.channels, tv: { ...config.channels.tv, otherBanks: 0.1 } } }))).toBe(false);
    expect(ok((config) => ({ ...config, channels: { ...config.channels, email: { ...config.channels.email, fit: { ...config.channels.email.fit, checking: 0.5 } } } }))).toBe(false);
    expect(ok((config) => ({ ...config, targets: { ...config.targets, smallBusiness: { ...config.targets.smallBusiness, reach: 'households' } } }))).toBe(false);
    expect(ok((config) => ({ ...config, budget: { ...config.budget, opening: { ...config.budget.opening, consumer: 0.02 } } }))).toBe(false);
  });

  it('holds the default bank’s cost to win a customer to appendix B §8’s anchors, each from its lowest to its highest', () => {
    expect(marketingConfig.check.anchors).toEqual({ checking: [250, 500], savings: [150, 300], mortgage: [1500, 3000], smallBusiness: [400, 900] });
    expect(ok((config) => ({ ...config, check: { anchors: { ...config.check.anchors, checking: [500, 250] } } }))).toBe(false);
    expect(ok((config) => ({ ...config, check: { anchors: { wealth: [1000, 2000] } } }))).toBe(true);
  });
});
