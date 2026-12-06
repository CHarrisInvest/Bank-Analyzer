import { describe, expect, it } from 'vitest';
import { coaConfig, loanProducts, newGameConfig } from '../src/index';

describe('the loan catalog', () => {
  const byMarket = new Map<string, number>();
  // The loan markets of the county data, as the pipeline lists each market's products (tools/data-pipeline/config/loan-fee-tam.json),
  // with the products added since that data was built, which name their market themselves.
  const MARKETS: Readonly<Record<string, readonly string[]>> = {
    mortgage: ['res_1st_fixed30', 'res_1st_fixed15', 'res_1st_arm', 'res_jumbo', 'res_fha_va'],
    homeEquity: ['heloc', 'home_equity_closed'],
    auto: ['auto_direct', 'auto_indirect'],
    personal: ['personal_installment', 'student_private'],
    ci: ['ci_line', 'ci_term', 'sba_7a', 'abl', 'credit_card_business', 'usda_bi'],
    creOwnerOccupied: ['cre_owner_occ', 'sba_504_first'],
    farmland: ['farmland', 'fsa_farm'],
  };

  it('gives the products of each loan market shares that add to one', () => {
    for (const [market, ids] of Object.entries(MARKETS)) {
      const total = ids.reduce((sum, id) => sum + (loanProducts.find((p) => p.id === id)?.marketShare ?? Number.NaN), 0);
      byMarket.set(market, total);
      expect(total, market).toBeCloseTo(1, 12);
    }
    expect(byMarket.size).toBe(7);
  });

  it('gives every product an account of its own in the chart, and a business model only products a bank may add', () => {
    const leaves = new Set(coaConfig.accounts.filter((account) => account.callReport !== undefined).map((account) => account.code));
    expect(new Set(loanProducts.map((p) => p.ledger.balance)).size).toBe(loanProducts.length);
    for (const p of loanProducts) {
      expect(leaves.has(p.ledger.balance), p.id).toBe(true);
      expect(leaves.has(p.ledger.interestIncome), p.id).toBe(true);
    }
    for (const model of Object.values(newGameConfig.businessModels)) {
      for (const id of model.loans) expect(loanProducts.find((p) => p.id === id), id).toMatchObject({ offered: { through: 'lending' } });
    }
  });
});
