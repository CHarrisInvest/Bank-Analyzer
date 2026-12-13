import { describe, expect, it } from 'vitest';
import { industryCostsConfig, industryCostsConfigSchema, staffingConfig } from '../src/index';

describe('the other banks’ costs config', () => {
  const ok = (change: (config: typeof industryCostsConfig) => unknown) => industryCostsConfigSchema.safeParse(change(structuredClone(industryCostsConfig))).success;

  it('grows every part more slowly than the bank, the rest nearly as fast, and pays its people with size as the player’s are paid', () => {
    const { scale } = industryCostsConfig;
    for (const power of [scale.staff + scale.pay, scale.premises, scale.other]) expect(power).toBeLessThan(1);
    expect(scale.other).toBeGreaterThan(scale.premises);
    expect(Math.abs(scale.pay - staffingConfig.pay.elasticity)).toBeLessThan(0.01);
  });

  it('closes the gap to a bank’s own efficiency over 14 §4.5’s four to eight quarters, and holds the sizes from $100 million to $10 billion within 5 points', () => {
    expect(industryCostsConfig.posture.monthsToClose).toBeGreaterThanOrEqual(12);
    expect(industryCostsConfig.posture.monthsToClose).toBeLessThanOrEqual(24);
    expect(industryCostsConfig.posture.lowest).toBeLessThan(1);
    expect(industryCostsConfig.posture.highest).toBeGreaterThan(1);
    expect(industryCostsConfig.check).toEqual({ points: 0.05, fromAssets: 1e8, belowAssets: 1e10, held: true });
  });

  it('refuses a target whose bounds cross, and sizes held that run backward', () => {
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, efficiency: { ...config.efficiency, lowest: 0.9, highest: 0.5 } }))).toBe(false);
    expect(ok((config) => ({ ...config, check: { ...config.check, fromAssets: 1e10, belowAssets: 1e8 } }))).toBe(false);
    expect(ok((config) => ({ ...config, posture: { ...config.posture, lowest: 1.2 } }))).toBe(false);
  });
});
