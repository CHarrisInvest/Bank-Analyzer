import { describe, expect, it } from 'vitest';
import { CUSTOMER_KINDS, SATISFACTION_DRIVERS, satisfactionConfig, satisfactionConfigSchema } from '../src/index';

describe('satisfaction config', () => {
  const at = (curve: readonly (readonly [number, number])[], score: number) => {
    for (let i = 1; i < curve.length; i++) {
      const [x0, y0] = curve[i - 1] as [number, number];
      const [x1, y1] = curve[i] as [number, number];
      if (score <= x1) return y0 + ((y1 - y0) * (score - x0)) / (x1 - x0);
    }
    return curve[curve.length - 1]?.[1] ?? 1;
  };

  it('carries 11 §2’s neutral score, pace, ranges and thresholds', () => {
    expect(satisfactionConfig.neutral).toBe(65);
    expect(satisfactionConfig.pace).toEqual({ rising: 0.044, falling: 0.072 });
    const { drivers } = satisfactionConfig;
    const ranges = Object.fromEntries(SATISFACTION_DRIVERS.map((id) => [id, [drivers[id].least, drivers[id].most]]));
    expect(ranges).toEqual({ rate: [-10, 10], fees: [-12, 2], features: [-6, 8], service: [-8, 5], convenience: [-5, 6], relationship: [0, 5], incidents: [-20, 0], community: [0, 3], combination: [-7, 0] });
    expect(satisfactionConfig.thresholds).toEqual({ low: 50, flight: 35, recovered: 60 });
    expect([satisfactionConfig.effects.crossSell, satisfactionConfig.effects.sensitivity]).toEqual([0.4, 0.3]);
  });

  it('puts every kind of customer in one score, and keeps customers as they are at the neutral score', () => {
    const all = [...satisfactionConfig.scores.retail, ...satisfactionConfig.scores.commercial].sort();
    expect(all).toEqual([...CUSTOMER_KINDS].sort());
    expect(at(satisfactionConfig.effects.retention, 65)).toBeCloseTo(1, 12);
    expect(at(satisfactionConfig.effects.run, 65)).toBeCloseTo(1, 12);
    // Less satisfied customers leave faster, and run harder.
    for (const curve of [satisfactionConfig.effects.retention, satisfactionConfig.effects.run]) curve.forEach((point, i) => expect(point[1]).toBeLessThanOrEqual(curve[i - 1]?.[1] ?? Infinity));
  });

  it('refuses a kind of customer in two scores, a retention curve that moves customers at the neutral score, and thresholds out of order', () => {
    const ok = (change: (config: typeof satisfactionConfig) => unknown) => satisfactionConfigSchema.safeParse(change(structuredClone(satisfactionConfig))).success;
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, scores: { ...config.scores, commercial: [...config.scores.commercial, 'households'] } }))).toBe(false);
    expect(ok((config) => ({ ...config, effects: { ...config.effects, retention: [[0, 1.8], [65, 1.1], [100, 0.85]] } }))).toBe(false);
    expect(ok((config) => ({ ...config, thresholds: { low: 30, flight: 35, recovered: 60 } }))).toBe(false);
    expect(ok((config) => ({ ...config, drivers: { ...config.drivers, rate: { least: 2, most: 10, fullBelow: 1.5, fullAbove: 3 } } }))).toBe(false);
  });
});
