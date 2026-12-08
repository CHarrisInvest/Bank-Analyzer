import { describe, expect, it } from 'vitest';
import { bankConfig, borrowingConfig, borrowingConfigSchema, coaConfig, depositProducts, FUNDING_STEPS, LIQUIDITY_LIMITS, liquidityConfig, liquidityConfigSchema, loanProducts, PCA_CATEGORIES, RUN_STEADYING, RUN_TERMS, runsConfig, runsConfigSchema, securitiesConfig, SPARE_CASH_USES, wholesaleDepositsConfig } from '../src/index';

describe('wholesale borrowing', () => {
  const classes = securitiesConfig.classes.map((c) => c.id);

  it('names classes of security and loan products that exist, and lends less than a dollar against a dollar', () => {
    for (const [lender, table] of Object.entries(borrowingConfig.collateral.securities)) {
      for (const id of Object.keys(table.byClass)) expect(classes, `${lender} takes ${id}`).toContain(id);
      // Every class has its own haircut at every lender: none is left to the standard figure.
      for (const id of classes) expect(Object.keys(table.byClass), `${lender} has no haircut for ${id}`).toContain(id);
      for (const haircut of [table.standard, ...Object.values(table.byClass)]) {
        expect(haircut).toBeGreaterThan(0);
        // A lender that does not take a class lends nothing against it; otherwise the haircut is a small part of its worth.
        if (haircut !== 1) expect(haircut).toBeLessThan(0.5);
      }
    }
    // The Home Loan Bank takes no corporate or asset-backed securities; the Federal Reserve takes every class.
    expect(borrowingConfig.collateral.securities.homeLoanBank.byClass.corp_ig).toBe(1);
    expect(Object.values(borrowingConfig.collateral.securities.discountWindow.byClass).every((haircut) => haircut < 0.5)).toBe(true);
    const products = loanProducts.map((p) => p.id);
    for (const id of Object.keys(borrowingConfig.collateral.loans.byProduct)) expect(products).toContain(id);
    for (const pledge of [...Object.values(borrowingConfig.collateral.loans.byFamily), ...Object.values(borrowingConfig.collateral.loans.byProduct)]) {
      expect(pledge.lendable).toBeGreaterThan(0);
      expect(pledge.lendable).toBeLessThan(1);
    }
    // Loans on real estate go to the Home Loan Bank, the rest to the Federal Reserve.
    expect(borrowingConfig.collateral.loans.byFamily.residential.lender).toBe('homeLoanBank');
    expect(borrowingConfig.collateral.loans.byFamily.commercial.lender).toBe('discountWindow');
  });

  it('carries 08 §6’s figures: stock of 4 to 4.5% of advances, and primary credit at the top of the target range', () => {
    const { homeLoanBank, discountWindow, fedFunds } = borrowingConfig;
    expect(homeLoanBank.activityStockShareOfAdvances).toBeGreaterThanOrEqual(0.04);
    expect(homeLoanBank.activityStockShareOfAdvances).toBeLessThanOrEqual(0.045);
    // The rate on reserves is ten basis points under the top of the range (04 §3).
    expect(discountWindow.rate).toEqual({ benchmark: 'iorb', spread: 0.001 });
    expect(homeLoanBank.longestMonths).toBe(120);
    expect(fedFunds.byCategory.wellCapitalized).toBe(1);
    expect(fedFunds.byCategory.criticallyUndercapitalized).toBe(0);
  });

  it('refuses a line that grows as capital weakens, and terms that cross', () => {
    const stronger = { ...borrowingConfig, fedFunds: { ...borrowingConfig.fedFunds, byCategory: { ...borrowingConfig.fedFunds.byCategory, undercapitalized: 0.8 } } };
    expect(borrowingConfigSchema.safeParse(stronger).success).toBe(false);
    expect(borrowingConfigSchema.safeParse({ ...borrowingConfig, homeLoanBank: { ...borrowingConfig.homeLoanBank, shortestMonths: 200 } }).success).toBe(false);
    expect(Object.keys(borrowingConfig.fedFunds.byCategory).sort()).toEqual([...PCA_CATEGORIES].sort());
  });

  it('keeps the bank’s own borrowing in accounts no product posts to, each in its part of the statements', () => {
    const { roles, accounts } = coaConfig;
    const classOf = (code: string) => accounts.find((account) => account.code === code.slice(0, 1))?.class;
    expect([roles.fedFundsSold, roles.homeLoanBankStock].map(classOf)).toEqual(['asset', 'asset']);
    expect([roles.repurchaseAgreements, roles.homeLoanBankAdvances, roles.discountWindow].map(classOf)).toEqual(['liability', 'liability', 'liability']);
    expect([roles.fedFundsSoldInterest, roles.homeLoanBankDividends].map(classOf)).toEqual(['interestIncome', 'interestIncome']);
    expect([roles.repurchaseInterestExpense, roles.homeLoanBankInterestExpense, roles.discountWindowInterestExpense].map(classOf)).toEqual(['interestExpense', 'interestExpense', 'interestExpense']);
    const kept = new Set([roles.fedFundsPurchased, roles.fedFundsSold, roles.homeLoanBankStock, roles.repurchaseAgreements, roles.homeLoanBankAdvances, roles.discountWindow]);
    expect(kept.size).toBe(6);
    for (const product of [...depositProducts, ...loanProducts]) expect(kept.has(product.ledger.balance), product.id).toBe(false);
  });
});

describe('liquidity', () => {
  it('lists every step of the waterfall once, in 08 §7.3’s order, with repurchase agreements not used unless the bank says so', () => {
    const { steps, advanceMonths, brokeredMonths, lot } = liquidityConfig.waterfall;
    expect(steps.map((step) => step.id).sort()).toEqual([...FUNDING_STEPS].sort());
    expect(steps.filter((step) => step.use).map((step) => step.id)).toEqual(['fedFunds', 'homeLoanBankOvernight', 'sellSecurities', 'homeLoanBankTerm', 'brokered', 'discountWindow']);
    // Brokered certificates and the discount window are for a shortfall, not for lending; in stress, lines and brokers are gone.
    expect(steps.filter((step) => !step.fundsLending).map((step) => step.id)).toEqual(['brokered', 'discountWindow']);
    expect(steps.filter((step) => !step.heldInStress).map((step) => step.id)).toEqual(['fedFunds', 'brokered']);
    expect([advanceMonths, brokeredMonths]).toEqual([3, 3]);
    expect(lot).toBe(1000);
    const duplicated = { ...liquidityConfig, waterfall: { ...liquidityConfig.waterfall, steps: steps.map((step) => ({ ...step, id: 'fedFunds' as const })) } };
    expect(liquidityConfigSchema.safeParse(duplicated).success).toBe(false);
    // The waterfall's certificates are ones the brokers' market sells at that term.
    const brokered = wholesaleDepositsConfig.certificates.find((entry) => depositProducts.find((p) => p.id === entry.product)?.source === 'brokered');
    expect(brokered?.shortestMonths).toBeLessThanOrEqual(brokeredMonths);
  });

  it('has a house figure inside its range for every limit, and bills that are sold at the term it buys', () => {
    for (const limit of LIQUIDITY_LIMITS) {
      const { house, lowest, highest } = liquidityConfig.limits[limit];
      expect(house, limit).toBeGreaterThanOrEqual(lowest);
      expect(house, limit).toBeLessThanOrEqual(highest);
    }
    expect(liquidityConfigSchema.safeParse({ ...liquidityConfig, limits: { ...liquidityConfig.limits, brokered: { house: 2, lowest: 0, highest: 1 } } }).success).toBe(false);
    expect(SPARE_CASH_USES).toContain(liquidityConfig.spareCash.house);
    const bills = securitiesConfig.classes.find((c) => c.id === liquidityConfig.spareCash.bills.classId);
    expect(bills).toBeDefined();
    expect(liquidityConfig.spareCash.bills.months).toBeGreaterThanOrEqual(bills?.minMaturityMonths ?? Infinity);
    expect(liquidityConfig.spareCash.bills.months).toBeLessThanOrEqual(bills?.maxMaturityMonths ?? 0);
    // Uninsured money leaves faster than insured, in the scenario and in the thirty-day estimate.
    expect(liquidityConfig.stress.runoffPerMonth.uninsured).toBeGreaterThan(liquidityConfig.stress.runoffPerMonth.insured);
    expect(liquidityConfig.coverage.outflow30Days.uninsured).toBeGreaterThan(liquidityConfig.coverage.outflow30Days.insured);
  });
});

describe('deposit runs', () => {
  it('weighs every term of the score and orders its levels', () => {
    expect(bankConfig.runs).toBe(runsConfig);
    expect(Object.keys(runsConfig.score.weights).sort()).toEqual([...RUN_TERMS].sort());
    for (const id of RUN_STEADYING) expect(RUN_TERMS).toContain(id);
    const { watch, threshold, certain } = runsConfig.score;
    expect(watch).toBeLessThan(threshold);
    expect(threshold).toBeLessThan(certain);
    expect(runsConfigSchema.safeParse({ ...runsConfig, score: { ...runsConfig.score, threshold: certain } }).success).toBe(false);
    expect(runsConfigSchema.safeParse({ ...runsConfig, score: { ...runsConfig.score, backed: { from: 2, to: 1 } } }).success).toBe(false);
    const { weights, ...unweighted } = runsConfig.score;
    expect(runsConfigSchema.safeParse({ ...runsConfig, score: { ...unweighted, weights: { ...weights, uninsured: undefined } } }).success).toBe(false);
  });

  it('carries 08 §8’s figures: a run takes 10% to 25% of uninsured balances in days, and contagion lasts one to three months', () => {
    expect(runsConfig.run.severity).toEqual({ lowest: 0.1, highest: 0.25 });
    // Halving each month, the alarm is under a fifth of itself after three.
    expect(runsConfig.contagion.persistence ** 3).toBeLessThan(0.2);
    expect(runsConfig.contagion.persistence).toBeGreaterThan(0);
    expect(runsConfig.run.insuredShare).toBeLessThan(0.5);
    expect(runsConfig.run.windowInTimeShare).toBeLessThan(1);
    // The stress scenario of the survival horizon opens with such a run, and holds neither other banks' lines nor brokers.
    expect(runsConfig.run.severity.highest * runsConfig.run.digitalSpeed).toBeGreaterThan(liquidityConfig.stress.runoffPerMonth.uninsured);
    expect(liquidityConfig.stress.rateMove).toBeGreaterThan(0);
    expect(liquidityConfig.waterfall.steps.filter((step) => !step.heldInStress).map((step) => step.id).sort()).toEqual(['brokered', 'fedFunds']);
  });
});
