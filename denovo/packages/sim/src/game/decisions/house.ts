/**
 * What the house does: settings a department head runs an area on, which are also what a bank
 * opens with. Kept apart from the sets so that the rules of `agents/` can read them.
 */
import type { InvestMethod } from '@denovo/config';
import type { Catalog } from '../../bank/catalog';

/** The rule spare cash is invested by (`bank/investing.ts`), with the cash it leaves alone. */
export interface SecuritiesPolicy {
  /** Cash above this share of assets is invested. */
  targetCashShareOfAssets: number;
  /** By class: the share of what is invested that buys it. */
  mix: number[];
  method: InvestMethod;
  maturityMonths: number;
  ladderStepMonths: number;
  durationYears: number;
  /** The most of the bank's assets the rule holds in securities, at market value: beyond it spare cash is left where it is. */
  targetShareOfAssets: number;
  /** The share of the portfolio the rule holds to maturity; the rest is for sale. */
  heldToMaturityShare: number;
}

export function defaultSecuritiesPolicy(catalog: Catalog): SecuritiesPolicy {
  const p = catalog.config.player.securitiesPolicy;
  return { targetCashShareOfAssets: p.targetCashShareOfAssets, mix: catalog.securities.map((c) => (c.id === p.classId ? 1 : 0)), method: p.method, maturityMonths: p.maturityMonths, ladderStepMonths: p.ladderStepMonths, durationYears: p.durationYears, targetShareOfAssets: p.targetShareOfAssets, heldToMaturityShare: p.heldToMaturityShare };
}

/** Every term at its default, for `products` loan products. */
export function defaultLoanTerms(catalog: Catalog, products: number): number[] {
  return Array.from({ length: products * catalog.terms.length }, (_, i) => catalog.terms[i % catalog.terms.length]?.standard ?? 0);
}
