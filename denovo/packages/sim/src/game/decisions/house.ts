/**
 * What the house does: settings a department head runs an area on, which are also what a bank
 * opens with. Kept apart from the sets so that the rules of `agents/` can read them.
 */
import type { Catalog, SecurityDesignation } from '../../bank/catalog';

export interface SecuritiesPolicy {
  /** Cash above this share of assets is invested. */
  targetCashShareOfAssets: number;
  classIndex: number;
  maturityMonths: number;
  designation: SecurityDesignation;
}

export function defaultSecuritiesPolicy(catalog: Catalog): SecuritiesPolicy {
  const p = catalog.config.player.securitiesPolicy;
  return { targetCashShareOfAssets: p.targetCashShareOfAssets, classIndex: catalog.securities.findIndex((c) => c.id === p.classId), maturityMonths: p.maturityMonths, designation: p.designation };
}

/** Every term at its default, for `products` loan products. */
export function defaultLoanTerms(catalog: Catalog, products: number): number[] {
  return Array.from({ length: products * catalog.terms.length }, (_, i) => catalog.terms[i % catalog.terms.length]?.standard ?? 0);
}
