import { describe, expect, it } from 'vitest';
import { MODELED_STATES, coaConfig, funnelConfig, guidanceConfig, loanProducts, statesConfig, statesConfigSchema, workoutsConfig, workoutsConfigSchema } from '../src/index';

describe('workouts config', () => {
  it('names a foreclosure process for every state the game can be played in', () => {
    for (const state of MODELED_STATES) expect(statesConfig.foreclosure[state], state).toMatch(/^(judicial|nonJudicial)$/);
    expect(Object.keys(statesConfig.foreclosure).sort()).toEqual(MODELED_STATES);
    expect(MODELED_STATES).toHaveLength(54);
    expect(statesConfigSchema.safeParse({ ...statesConfig, foreclosure: { ...statesConfig.foreclosure, NY: 'slow' } }).success).toBe(false);
    // Through the courts takes longer.
    expect(workoutsConfig.foreclosure.months.judicial).toBeGreaterThan(workoutsConfig.foreclosure.months.nonJudicial);
  });

  it('holds only the kinds of collateral the credit model follows, and lets none of them at a loss', () => {
    const followed = new Set(loanProducts.map((product) => product.credit.lgdModel));
    for (const [kind, property] of Object.entries(workoutsConfig.property)) {
      expect(followed.has(kind as never), kind).toBe(true);
      if (property.rentPerYear > 0) expect(property.rentPerYear, kind).toBeGreaterThan(property.holdingCostPerYear);
    }
    // A junior lien is not foreclosed on: the first lien takes the house.
    expect(Object.keys(workoutsConfig.property)).not.toContain('homeJunior');
  });

  it('sells for less the faster it sells, and has one way that lets instead', () => {
    const sales = workoutsConfig.dispositions.filter((way) => !way.lease);
    const byMonths = [...sales].sort((a, b) => b.months - a.months);
    for (let i = 1; i < byMonths.length; i++) expect(byMonths[i]?.discount, byMonths[i]?.id).toBeGreaterThan(byMonths[i - 1]?.discount as number);
    expect(workoutsConfig.dispositions.filter((way) => way.lease).map((way) => way.id)).toEqual(['lease']);
    expect(workoutsConfigSchema.safeParse({ ...workoutsConfig, defaultDisposition: 'lease' }).success).toBe(false);
    expect(workoutsConfigSchema.safeParse({ ...workoutsConfig, defaultDisposition: 'auction' }).success).toBe(false);
  });

  it('has a program that does nothing, and programs that fail again less the more they give up', () => {
    const none = workoutsConfig.programs.find((program) => program.id === workoutsConfig.defaultProgram);
    expect(none).toMatchObject({ takeUp: 0, forgiven: 0, rateCut: 0, extendMonths: 0 });
    const real = workoutsConfig.programs.filter((program) => program.takeUp > 0);
    expect(real.length).toBeGreaterThanOrEqual(4);
    for (const program of real) {
      expect(program.redefault, program.id).toBeGreaterThan(0.1);
      expect(program.redefault, program.id).toBeLessThan(0.7);
      expect(program.what.endsWith('.'), program.id).toBe(true);
    }
    const of = (id: string) => workoutsConfig.programs.find((program) => program.id === id)?.redefault as number;
    expect(of('forbearance')).toBeGreaterThan(of('extension'));
    expect(of('extension')).toBeGreaterThan(of('rateReduction'));
    expect(of('rateReduction')).toBeGreaterThan(of('forgiveness'));
    // The program a single loan is restructured on unless another is asked for is a real one.
    expect(real.some((program) => program.id === workoutsConfig.singleLoanProgram)).toBe(true);
    expect(workoutsConfigSchema.safeParse({ ...workoutsConfig, defaultProgram: 'prayer' }).success).toBe(false);
    expect(workoutsConfigSchema.safeParse({ ...workoutsConfig, singleLoanProgram: 'prayer' }).success).toBe(false);
  });

  it('has accounts for the property, what it earns and what it costs, an appraisal term, and the guidance its screen shows', () => {
    const { roles, accounts } = coaConfig;
    const codes = new Set(accounts.map((account) => account.code));
    for (const role of ['otherRealEstateOwned', 'otherRealEstateGains', 'otherRealEstateRent', 'otherRealEstateExpense'] as const) expect(codes.has(roles[role]), role).toBe(true);
    const term = funnelConfig.terms.find((entry) => entry.id === 'appraisal');
    expect(term?.options.map((option) => option.id)).toEqual(['thresholds', 'every']);
    expect(term?.default).toBe('thresholds');
    for (const topic of ['workouts', 'modificationProgram', 'propertyDisposition']) expect(guidanceConfig.controls[topic], topic).toBeDefined();
  });
});
