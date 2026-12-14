import { describe, expect, it } from 'vitest';
import { coaConfig, INVEST_METHODS, investmentConfig, investmentConfigSchema, liquidityConfig, loanProducts, playerDefaults, prepaymentConfig, securitiesConfig, securitiesConfigSchema, SECURITY_SECTORS, taxConfig } from '../src/index';

describe('the securities a bank can hold (09 §1)', () => {
  const { classes, ledger } = securitiesConfig;
  const byId = Object.fromEntries(classes.map((c) => [c.id, c]));
  const leaves = new Set(coaConfig.accounts.map((a) => a.code));

  it('has the classes of 09 §1 a bank buys in the market, the first three where they have always been', () => {
    expect(classes.map((c) => c.id)).toEqual(['ust_bill', 'ust_note', 'agency_debt', 'agency_mbs_30', 'agency_mbs_15', 'agency_cmo', 'agency_cmbs', 'muni_go_bq', 'muni_go', 'muni_revenue', 'corp_ig', 'abs_auto', 'abs_card']);
    for (const sector of SECURITY_SECTORS) expect(classes.some((c) => c.sector === sector), sector).toBe(true);
  });

  it('posts every class and every entry of the book to an account of the chart', () => {
    for (const code of Object.values(ledger)) expect(leaves, `account ${code}`).toContain(code);
    for (const c of classes) expect(leaves, `${c.id} earns into ${c.interestIncome}`).toContain(c.interestIncome);
    // Interest exempt from federal tax has an account of its own.
    const exempt = new Set(classes.filter((c) => c.tax !== 'taxable').map((c) => c.interestIncome));
    for (const c of classes) if (c.tax === 'taxable') expect(exempt.has(c.interestIncome), c.id).toBe(false);
  });

  it('isolates exempt interest from taxable credits on the same report lines', () => {
    for (const c of classes) expect(c.interestIncome === coaConfig.roles.treasuryInterest).toBe(c.sector === 'treasury');
    for (const p of loanProducts) expect(p.ledger.interestIncome === coaConfig.roles.municipalLoanInterest).toBe(p.id === 'municipal_loans');
    expect(taxConfig.federalRate).toBe(0.21);
    expect(taxConfig.valuationAllowance).toEqual({ lookbackMonths: 36, forecastMonths: 12 });
  });

  it('carries the risk weights of 10 §3 and spreads inside appendix B §5', () => {
    expect(byId.ust_note?.riskWeight).toBe(0);
    for (const id of ['agency_debt', 'agency_mbs_30', 'agency_mbs_15', 'agency_cmo', 'agency_cmbs', 'muni_go_bq', 'muni_go']) expect(byId[id]?.riskWeight, id).toBe(0.2);
    expect(byId.muni_revenue?.riskWeight).toBe(0.5);
    expect(byId.corp_ig?.riskWeight).toBe(1);
    const spread = (id: string) => byId[id]?.yield.spread ?? NaN;
    expect(spread('agency_debt')).toBeGreaterThanOrEqual(0.0015);
    expect(spread('agency_debt')).toBeLessThanOrEqual(0.004);
    expect(spread('agency_cmo')).toBeGreaterThanOrEqual(0.006);
    expect(spread('agency_cmo')).toBeLessThanOrEqual(0.012);
    expect(spread('agency_cmbs')).toBeGreaterThanOrEqual(0.005);
    expect(spread('agency_cmbs')).toBeLessThanOrEqual(0.009);
    expect(spread('corp_ig')).toBeGreaterThanOrEqual(0.009);
    expect(spread('corp_ig')).toBeLessThanOrEqual(0.013);
    for (const id of ['abs_auto', 'abs_card']) {
      expect(spread(id)).toBeGreaterThanOrEqual(0.005);
      expect(spread(id)).toBeLessThanOrEqual(0.01);
    }
    // Municipal bonds yield 65% to 80% of Treasuries, and the bank-qualified ones least.
    for (const id of ['muni_go_bq', 'muni_go', 'muni_revenue']) {
      expect(byId[id]?.yield.ofBenchmark).toBeGreaterThanOrEqual(0.65);
      expect(byId[id]?.yield.ofBenchmark).toBeLessThanOrEqual(0.8);
    }
    expect(byId.muni_go_bq?.yield.ofBenchmark).toBeLessThan(byId.muni_go?.yield.ofBenchmark ?? 0);
    expect(byId.muni_go_bq?.tax).toBe('exemptQualified');
  });

  it('gives every pool one term and a pace of prepayment, with a response the prepayment file has', () => {
    const pools = classes.filter((c) => c.pool);
    expect(pools.map((c) => c.id)).toEqual(['agency_mbs_30', 'agency_mbs_15', 'agency_cmo', 'abs_auto']);
    for (const c of pools) {
      expect(c.minMaturityMonths, c.id).toBe(c.maxMaturityMonths);
      if (c.pool?.response !== undefined) expect(Object.keys(prepaymentConfig.responses), c.id).toContain(c.pool.response);
    }
    // A pass-through prepays as the bank's own mortgages do; a planned tranche answers much less.
    expect(byId.agency_mbs_30?.pool?.response).toBe('mortgage');
    expect(prepaymentConfig.responses.plannedTranche?.refinance.mostCpr).toBeLessThan((prepaymentConfig.responses.mortgage?.refinance.mostCpr ?? 0) / 2);
  });

  it('refuses a pool with a range of maturities, a spread under its benchmark that widens, and two classes of one id', () => {
    const pool = classes.find((c) => c.id === 'agency_mbs_30');
    const others = classes.filter((c) => c.id !== 'agency_mbs_30');
    if (!pool) throw new Error('the catalog has no 30-year pass-through');
    expect(securitiesConfigSchema.safeParse({ ...securitiesConfig, classes: [...others, { ...pool, minMaturityMonths: 120 }] }).success).toBe(false);
    expect(securitiesConfigSchema.safeParse({ ...securitiesConfig, classes: [...others, { ...pool, yield: { ...pool.yield, widening: 0.5 } }] }).success).toBe(false);
    expect(securitiesConfigSchema.safeParse({ ...securitiesConfig, classes: [...classes, pool] }).success).toBe(false);
    expect(securitiesConfigSchema.safeParse(securitiesConfig).success).toBe(true);
  });

  it('counts every class as a liquid asset and for stable funding by a figure of its own', () => {
    for (const table of [liquidityConfig.coverage.liquidAssets, liquidityConfig.coverage.requiredFunding.securities]) {
      for (const c of classes) expect(Object.keys(table.byClass), c.id).toContain(c.id);
    }
    expect(liquidityConfig.coverage.liquidAssets.byClass.ust_note).toBe(0);
    expect(liquidityConfig.coverage.liquidAssets.byClass.abs_auto).toBe(1);
  });
});

describe('the investment policy and the rules of holding to maturity (09 §2)', () => {
  it('closes held to maturity for two years after a sale out of it, but for a security about to come due', () => {
    expect(investmentConfig.heldToMaturity.taintMonths).toBe(24);
    expect(investmentConfig.heldToMaturity.nearMaturityMonths).toBeGreaterThan(0);
    expect(investmentConfig.heldToMaturity.nearMaturityMonths).toBeLessThanOrEqual(3);
  });

  it('allows classes that exist, and Treasuries without limit', () => {
    const ids = securitiesConfig.classes.map((c) => c.id);
    for (const id of investmentConfig.limits.allowed) expect(ids).toContain(id);
    expect(investmentConfig.limits.allowed).toEqual(expect.arrayContaining(['ust_bill', 'ust_note']));
    expect(investmentConfig.limits.sectors.treasury.house).toBe(1);
    expect(investmentConfig.limits.sectors.corporate.house).toBeLessThan(investmentConfig.limits.sectors.mortgage.house);
  });

  it('refuses a house figure outside what the bank may set', () => {
    const { limits } = investmentConfig;
    expect(investmentConfigSchema.safeParse({ ...investmentConfig, limits: { ...limits, durationYears: { ...limits.durationYears, house: limits.durationYears.highest + 1 } } }).success).toBe(false);
    expect(investmentConfigSchema.safeParse(investmentConfig).success).toBe(true);
  });

  it('opens a bank investing as it always has: Treasury notes at one maturity', () => {
    const house = playerDefaults.securitiesPolicy;
    expect(INVEST_METHODS).toContain(house.method);
    expect(house).toMatchObject({ classId: 'ust_note', method: 'bullet', maturityMonths: 36, targetShareOfAssets: 1, heldToMaturityShare: 0 });
  });

  it('disallows a fifth of the carry of a bank-qualified municipal bond and all of any other’s (17 §2)', () => {
    expect(taxConfig.exemptInterest.disallowedCarry).toEqual({ exemptQualified: 0.2, exempt: 1 });
  });
});
