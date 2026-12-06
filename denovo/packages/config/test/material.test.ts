import { describe, expect, it } from 'vitest';
import { funnelConfig, guidanceConfig, loanProducts, materialConfig, materialConfigSchema } from '../src/index';

describe('material loans config', () => {
  it('sizes only loan products the catalog has, none of them a consumer loan lent as a pool', () => {
    for (const id of Object.keys(materialConfig.sizes)) {
      const product = loanProducts.find((p) => p.id === id);
      expect(product, id).toBeDefined();
      expect(product?.family, id).not.toBe('consumer');
    }
  });

  it('has the industry of a farm among its industries, and names for every kind of borrower', () => {
    expect(materialConfig.industries.some((industry) => industry.id === materialConfig.farmIndustry)).toBe(true);
    expect(new Set(materialConfig.industries.map((industry) => industry.id)).size).toBe(materialConfig.industries.length);
    expect(new Set(materialConfig.names.first).size).toBe(materialConfig.names.first.length);
    for (const industry of materialConfig.industries) expect(industry.kinds.length, industry.id).toBeGreaterThan(1);
  });

  it('takes more off a weaker loan when it is sold, and reviews a loan on watch at least as often as any program does', () => {
    const { discount } = materialConfig.actions.sale;
    for (let grade = 1; grade < discount.length; grade++) expect(discount[grade]).toBeGreaterThanOrEqual(discount[grade - 1] as number);
    expect(materialConfig.review.programs.some((program) => program.everyMonths === 0)).toBe(true);
    expect(materialConfigSchema.safeParse({ ...materialConfig, review: { ...materialConfig.review, defaultProgram: 'weekly' } }).success).toBe(false);
  });

  it('reads the loan to value of the term sheet’s own choices, and has the guidance its screen shows', () => {
    const term = funnelConfig.terms.find((entry) => entry.id === 'loanToValue');
    expect(term?.options.map((option) => option.id).sort()).toEqual(['high', 'low', 'standard']);
    const { low, standard, high } = materialConfig.terms.loanToValue;
    expect(low).toBeLessThan(standard);
    expect(standard).toBeLessThan(high);
    for (const topic of ['materialLoans', 'loanReviewProgram', 'lendingLimit']) expect(guidanceConfig.controls[topic], topic).toBeDefined();
  });
});
