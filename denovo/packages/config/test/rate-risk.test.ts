import { describe, expect, it } from 'vitest';
import { funnelConfig, funnelConfigSchema, prepaymentConfig, rateRiskConfig, rateRiskConfigSchema, RATE_RISK_MEASURES } from '../src/index';

describe('interest-rate risk config (09 §4, §5)', () => {
  it('has the buckets of 09 §4, shortest first', () => {
    expect(rateRiskConfig.buckets.map((bucket) => bucket.toMonths)).toEqual([0, 3, 6, 12, 24, 36, 60, 120, 180, null]);
    expect(new Set(rateRiskConfig.buckets.map((bucket) => bucket.id)).size).toBe(rateRiskConfig.buckets.length);
  });

  it('has the shocks of 09 §5: parallel moves of one to four points, ramps of one and two over a year, and the two twists', () => {
    const { scenarios } = rateRiskConfig;
    const shifts = (kind: string) => scenarios.flatMap((entry) => (entry.kind === kind && 'shift' in entry ? [Math.round(entry.shift * 10_000)] : []));
    expect(shifts('parallel')).toEqual([-400, -300, -200, -100, 100, 200, 300, 400]);
    expect(shifts('ramp')).toEqual([-200, -100, 100, 200]);
    for (const entry of scenarios) if (entry.kind === 'ramp') expect(entry.months, entry.id).toBe(12);
    const twists = scenarios.filter((entry) => entry.kind === 'twist');
    expect(twists.map((entry) => entry.id)).toEqual(['steepener', 'flattener']);
    // A steepener takes short rates down and long rates up; a flattener the other way.
    expect(twists[0]).toMatchObject({ short: -0.01, long: 0.01 });
    expect(twists[1]).toMatchObject({ short: 0.01, long: -0.01 });
    expect(rateRiskConfig.horizonsMonths).toEqual([12, 24]);
  });

  it('opens a board with the limits of 09 §5', () => {
    const { limits } = rateRiskConfig;
    expect(limits.shocks).toEqual([0.01, 0.02, 0.03]);
    expect(limits.netInterestIncome.map((entry) => entry.house)).toEqual([0.1, 0.15, 0.2]);
    expect(limits.economicValue.map((entry) => entry.house)).toEqual([0.15, 0.25, 0.35]);
    expect(limits.horizonMonths).toBe(12);
    expect(RATE_RISK_MEASURES).toEqual(['netInterestIncome', 'economicValue']);
    expect(rateRiskConfig.scenarios.find((entry) => entry.id === rateRiskConfig.indicator)).toMatchObject({ kind: 'parallel', shift: 0.01 });
  });

  it('refuses a limit with no scenario to judge it by, buckets out of order, and a span that is not simulated', () => {
    const parsed = (change: object) => rateRiskConfigSchema.safeParse({ ...rateRiskConfig, ...change }).success;
    expect(parsed({})).toBe(true);
    expect(parsed({ limits: { ...rateRiskConfig.limits, shocks: [0.01, 0.02, 0.025] } })).toBe(false);
    expect(parsed({ limits: { ...rateRiskConfig.limits, shocks: [0.02, 0.01, 0.03] } })).toBe(false);
    expect(parsed({ limits: { ...rateRiskConfig.limits, netInterestIncome: rateRiskConfig.limits.netInterestIncome.slice(1) } })).toBe(false);
    expect(parsed({ limits: { ...rateRiskConfig.limits, horizonMonths: 18 } })).toBe(false);
    expect(parsed({ buckets: [...rateRiskConfig.buckets].reverse() })).toBe(false);
    expect(parsed({ indicator: 'nothing' })).toBe(false);
    expect(parsed({ scenarios: [...rateRiskConfig.scenarios, rateRiskConfig.scenarios[0]] })).toBe(false);
  });

  it('keeps what a bank may assume of a deposit without a term within bounds', () => {
    const { lifeYears, longestMonths, divergence } = rateRiskConfig.nonMaturity;
    expect(lifeYears.lowest).toBeLessThanOrEqual(lifeYears.other);
    expect(lifeYears.houseMost).toBeLessThanOrEqual(lifeYears.highest);
    expect(longestMonths).toBeGreaterThanOrEqual(lifeYears.houseMost * 12);
    expect(divergence.beta).toBeGreaterThan(0);
    expect(divergence.policyMove).toBeGreaterThan(0);
  });
});

describe('the terms of a loan that interest-rate risk turns on (07 §3.3)', () => {
  const term = (id: string) => {
    const found = funnelConfig.terms.find((entry) => entry.id === id);
    if (!found) throw new Error(`no term ${id}`);
    return found;
  };

  it('has a repayment period, a rate type, a rate floor and a prepayment penalty, each of whose defaults leaves the loan as its product has it', () => {
    for (const id of ['repayment', 'rateType', 'rateFloor', 'prepaymentPenalty']) {
      const standard = term(id).options.find((option) => option.id === term(id).default);
      expect(standard, id).toMatchObject({ demand: 1, approval: 1, pd: 1, lgd: 1 });
      expect(standard?.termScale ?? 1, id).toBe(1);
      expect(standard?.floatingShare ?? 0, id).toBe(0);
      expect(standard?.floorUnderStart, id).toBeUndefined();
      expect(standard?.penalty ?? 0, id).toBe(0);
      expect(term(id).appliesTo.own, id).toBe(true);
    }
    expect(term('repayment').options.map((option) => option.termScale ?? 1)).toEqual([0.8, 1, 1.2]);
    expect(term('rateType').options.map((option) => option.floatingShare ?? 0)).toEqual([0, 0.5, 1]);
    expect(term('rateFloor').options.map((option) => option.floorUnderStart ?? null)).toEqual([null, 0.01, 0]);
    expect(term('prepaymentPenalty').options.map((option) => option.penalty ?? 0)).toEqual([0, 1]);
    expect(funnelConfig.floatingIndex).toBe('sofr');
  });

  it('makes a choice that helps the bank cost it borrowers', () => {
    // A floor, a floating rate and a penalty are the bank's protection, and borrowers like none of them; a longer loan they like.
    for (const id of ['rateType', 'rateFloor', 'prepaymentPenalty']) for (const option of term(id).options) if (option.id !== term(id).default) expect(option.demand, `${id}.${option.id}`).toBeLessThan(1);
    const [shorter, , longer] = term('repayment').options;
    expect(shorter?.demand).toBeLessThan(1);
    expect(longer?.demand).toBeGreaterThan(1);
    expect(longer?.pd).toBeGreaterThan(1);
  });

  it('refuses a default that changes the loan', () => {
    const repayment = term('repayment');
    const changed = { ...repayment, options: repayment.options.map((option) => (option.id === repayment.default ? { ...option, termScale: 1.1 } : option)) };
    expect(funnelConfigSchema.safeParse({ ...funnelConfig, terms: funnelConfig.terms.map((entry) => (entry.id === 'repayment' ? changed : entry)) }).success).toBe(false);
  });

  it('has a penalty that steps down to nothing', () => {
    const { penalty } = prepaymentConfig;
    expect(penalty).toMatchObject({ years: 5, firstYear: 0.05 });
    expect(penalty.refinancingKept).toBeGreaterThan(0);
    expect(penalty.refinancingKept).toBeLessThan(1);
  });
});
