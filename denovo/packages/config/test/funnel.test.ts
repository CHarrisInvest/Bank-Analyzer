import { describe, expect, it } from 'vitest';
import { LOAN_FAMILIES, funnelConfig, funnelConfigSchema, guidanceConfig } from '../src/index';

describe('funnel config', () => {
  it('gives every kind of loan a closing time, a capacity and a servicing cost, and every term a sentence', () => {
    for (const family of LOAN_FAMILIES) {
      expect(funnelConfig.closingMonths[family], family).toBeGreaterThanOrEqual(0);
      expect(funnelConfig.capacity.branch[family], family).toBeGreaterThan(0);
      expect(funnelConfig.capacity.lpo[family], family).toBeGreaterThan(0);
      expect(funnelConfig.returns.servicingCost[family], family).toBeGreaterThan(0);
    }
    for (const term of funnelConfig.terms) expect(term.what.endsWith('.'), term.id).toBe(true);
  });

  it('refuses a term whose default is not an option, or does something', () => {
    const [first, ...rest] = funnelConfig.terms;
    if (!first) throw new Error('no terms');
    const withTerm = (term: unknown) => funnelConfigSchema.safeParse({ ...funnelConfig, terms: [term, ...rest] }).success;
    expect(withTerm(first)).toBe(true);
    expect(withTerm({ ...first, default: 'missing' })).toBe(false);
    expect(withTerm({ ...first, options: first.options.map((option) => (option.id === first.default ? { ...option, pd: 1.1 } : option)) })).toBe(false);
    expect(funnelConfigSchema.safeParse({ ...funnelConfig, terms: [first, first] }).success).toBe(false);
  });

  it('refuses a shift of applicants that does not move all of them', () => {
    const shifted = (from: number[]) => funnelConfigSchema.safeParse({ ...funnelConfig, applicantShift: { ...funnelConfig.applicantShift, from } }).success;
    expect(shifted([0.5, 0.5, 0, 0, 0])).toBe(true);
    expect(shifted([0.5, 0.4, 0, 0, 0])).toBe(false);
    expect(shifted([1, 0, 0, 0])).toBe(false);
  });

  it('has the guidance its screens show', () => {
    for (const topic of ['loanTerms', 'loanStructure', 'loanTierLimits']) expect(guidanceConfig.controls[topic], topic).toBeDefined();
  });
});
