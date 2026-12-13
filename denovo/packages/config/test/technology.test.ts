import { describe, expect, it } from 'vitest';
import { examsConfig, funnelConfig, INCIDENT_KINDS, incidentsConfig, incidentsConfigSchema, technologyConfig, technologyConfigSchema } from '../src/index';

describe('technology config', () => {
  const ok = (change: (config: typeof technologyConfig) => unknown) => technologyConfigSchema.safeParse(change(structuredClone(technologyConfig))).success;

  it('opens every bank on the basic tier, converts the core over 13 §3’s six to twelve months, and lets no tier do worse than basic', () => {
    expect(Object.values(technologyConfig.opening)).toEqual(['basic', 'basic', 'basic']);
    expect(technologyConfig.conversion.core.months).toBeGreaterThanOrEqual(6);
    expect(technologyConfig.conversion.core.months).toBeLessThanOrEqual(12);
    for (const table of [technologyConfig.lenders, technologyConfig.pullThrough, technologyConfig.crossSell]) {
      expect(table.basic).toBeLessThanOrEqual(table.standard);
      expect(table.standard).toBeLessThanOrEqual(table.premium);
    }
    for (const table of [technologyConfig.outage, technologyConfig.cyber]) expect(table.premium).toBeLessThanOrEqual(table.basic);
    expect(funnelConfig.mostPullThrough).toBeGreaterThan(funnelConfig.pullThrough);
  });

  it('refuses two upgrades of one id, and age that makes a platform safer', () => {
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, upgrades: [...config.upgrades, config.upgrades[0]] }))).toBe(false);
    expect(ok((config) => ({ ...config, aging: { ...config.aging, hazardMost: 0.5 } }))).toBe(false);
  });
});

describe('incidents config', () => {
  const ok = (change: (config: typeof incidentsConfig) => unknown) => incidentsConfigSchema.safeParse(change(structuredClone(incidentsConfig))).success;

  it('carries appendix B §13’s base odds a year', () => {
    const { kinds } = incidentsConfig;
    expect([kinds.cyber.annual, kinds.cyber.largest, kinds.outage.annual, kinds.fraud.annual, kinds.wireFraud.annual, kinds.lawsuit.annual, kinds.keyPerson.annual]).toEqual([0.02, 0.06, 0.04, 0.03, 0.02, 0.02, 0.05]);
    expect(Object.keys(kinds)).toEqual([...INCIDENT_KINDS]);
  });

  it('weighs the back office to one, runs the cyber odds from a smaller bank to a larger, and gives examiners bands for what they read', () => {
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, controls: { ...config.controls, weights: { internalAudit: 0.5 } } }))).toBe(false);
    expect(ok((config) => ({ ...config, kinds: { ...config.kinds, cyber: { ...config.kinds.cyber, to: config.kinds.cyber.from } } }))).toBe(false);
    expect(examsConfig.metrics.staffing?.component).toBe('management');
    expect(examsConfig.metrics.controls?.better).toBe('higher');
  });
});
