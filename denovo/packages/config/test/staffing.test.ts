import { describe, expect, it } from 'vitest';
import { LOAN_FAMILIES, STAFFED_FUNCTIONS, staffingConfig, staffingConfigSchema } from '../src/index';

describe('staffing config', () => {
  it('pays every role named, staffs every function and keeps lenders for every kind of loan', () => {
    for (const id of STAFFED_FUNCTIONS) {
      const shares = Object.values(staffingConfig.functions[id].roles);
      expect(shares.reduce((sum, share) => sum + share, 0), id).toBeCloseTo(1, 12);
      for (const role of Object.keys(staffingConfig.functions[id].roles)) expect(staffingConfig.roles[role], role).toBeDefined();
    }
    for (const family of LOAN_FAMILIES) {
      expect(staffingConfig.roles[staffingConfig.lenders.roles[family]], family).toBeDefined();
      expect(staffingConfig.lenders.closesPerMonth[family], family).toBeGreaterThan(0);
    }
    expect(staffingConfig.postures.lean).toBeLessThan(staffingConfig.postures.standard);
    expect(staffingConfig.postures.standard).toBeLessThan(staffingConfig.postures.generous);
  });

  it('refuses a role that is not in the library, shares that do not sum to one, and postures out of order', () => {
    const ok = (change: (config: typeof staffingConfig) => unknown) => staffingConfigSchema.safeParse(change(structuredClone(staffingConfig))).success;
    expect(ok((config) => config)).toBe(true);
    expect(ok((config) => ({ ...config, lenders: { ...config.lenders, roles: { ...config.lenders.roles, ag: 'farmer' } } }))).toBe(false);
    expect(ok((config) => ({ ...config, functions: { ...config.functions, finance: { ...config.functions.finance, roles: { financeOfficer: 0.9 } } } }))).toBe(false);
    expect(ok((config) => ({ ...config, postures: { lean: 1.1, standard: 1, generous: 0.9 } }))).toBe(false);
  });
});
