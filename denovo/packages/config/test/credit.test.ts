import { describe, expect, it } from 'vitest';
import { creditCalibrationConfig, creditCalibrationConfigSchema, creditConfig, creditConfigSchema, loanProducts, macroModelConfig } from '../src/index';

describe('credit model config', () => {
  it('has the models every loan product names', () => {
    for (const p of loanProducts) {
      expect(creditConfig.pd[p.credit.pdModel], `${p.id}: default model`).toBeDefined();
      const lgd = creditConfig.lgd[p.credit.lgdModel];
      expect(lgd, `${p.id}: loss model`).toBeDefined();
      // A loss model's floor cannot be over what the product loses in ordinary times.
      expect(lgd?.floor ?? 1, p.id).toBeLessThanOrEqual(p.credit.lgd);
      expect(p.credit.severeNco, p.id).toBeGreaterThan(p.credit.ttcNco);
    }
  });

  it('names only property types the national economy has', () => {
    const types = macroModelConfig.commercialRealEstate.types.map((type) => type.id);
    for (const [id, model] of Object.entries(creditConfig.lgd)) if (model.propertyType) expect(types, id).toContain(model.propertyType);
  });

  it('gives a line of credit its kind and leaves other loans without one', () => {
    const lines = loanProducts.filter((p) => p.credit.line).map((p) => p.id);
    expect(lines).toEqual(['heloc', 'ci_line', 'credit_card_business', 'credit_card_consumer']);
  });

  it('refuses a seasoning curve that does not start at a loan’s first month, and a default model without its curve', () => {
    const curve = (months: number[], multiple: number[]) => creditConfigSchema.safeParse({ ...creditConfig, seasoning: { ...creditConfig.seasoning, flat: { months, multiple } } }).success;
    expect(curve([0, 12], [1, 2])).toBe(true);
    expect(curve([6, 12], [1, 2])).toBe(false);
    expect(curve([0, 12, 12], [1, 2, 3])).toBe(false);
    expect(curve([0, 12], [1])).toBe(false);
    const business = creditConfig.pd['business'];
    expect(creditConfigSchema.safeParse({ ...creditConfig, pd: { ...creditConfig.pd, business: { ...business, seasoning: 'nowhere' } } }).success).toBe(false);
    // A driver that should raise defaults cannot be given a coefficient that lowers them.
    expect(creditConfigSchema.safeParse({ ...creditConfig, pd: { ...creditConfig.pd, business: { ...business, unemploymentGap: -1 } } }).success).toBe(false);
    expect(creditConfigSchema.safeParse({ ...creditConfig, pd: { ...creditConfig.pd, business: { ...business, housePrices: 1 } } }).success).toBe(false);
  });
});

describe('credit calibration config', () => {
  it('puts every product of a county loan market in one kind of loan the release reports, and no product in two', () => {
    const named = creditCalibrationConfig.categories.flatMap((category) => category.products);
    expect(new Set(named).size).toBe(named.length);
    for (const id of named) expect(loanProducts.some((p) => p.id === id), id).toBe(true);
    for (const id of Object.keys(creditCalibrationConfig.peakInEpisode)) expect(loanProducts.some((p) => p.id === id), id).toBe(true);
  });

  it('holds the severe recession inside the months it replays', () => {
    const { replay, episode } = creditCalibrationConfig;
    expect(episode.from >= replay.from).toBe(true);
    expect(episode.to > episode.from).toBe(true);
    expect(creditCalibrationConfigSchema.safeParse({ ...creditCalibrationConfig, bands: { ...creditCalibrationConfig.bands, severePeak: { low: 2, high: 1 } } }).success).toBe(false);
  });
});
