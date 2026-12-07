/**
 * Securities pledged for deposits that must be secured (08_deposits_funding_liquidity.md §6,
 * public funds; 09_securities_alm_irr.md §2, pledging). Nothing is tagged bond by bond: the bank
 * must keep securities worth what its secured deposits require, and may sell only what is over
 * that. Held-to-maturity securities, which are not for sale anyway, are counted as pledged
 * first. Advances, the discount window and repo take their collateral in the next stage.
 */
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import type { DepositBook } from './deposit-book';
import type { MarketRates } from './market-rates';
import { marketValue } from './securities-book';

/** The worth of securities the bank must keep pledged for its secured deposits, cents. */
export function collateralRequired(catalog: Catalog, deposits: DepositBook): number {
  let required = 0;
  for (let i = 0; i < catalog.deposits.length; i++) {
    const multiple = catalog.depositCollateral[i] as number;
    if (multiple > 0) required += Math.ceil((deposits.balance[i] as number) * multiple);
  }
  return required;
}

/** Where the bank's collateral stands, cents at today's market value. */
export interface CollateralPosition {
  /** What its secured deposits require. */
  readonly required: number;
  /** What its securities are worth: those for sale, and those held to maturity. */
  readonly availableForSale: number;
  readonly heldToMaturity: number;
  /** Securities for sale that no pledge holds: what the bank could sell today. */
  readonly freeToSell: number;
  /** What its securities are worth beyond what is required; below zero where they fall short. */
  readonly spare: number;
}

export function collateralPosition(catalog: Catalog, bank: PlayerBank, rates: MarketRates): CollateralPosition {
  const required = collateralRequired(catalog, bank.deposits);
  const availableForSale = marketValue(catalog, bank.securities, rates, 'afs');
  const heldToMaturity = marketValue(catalog, bank.securities, rates, 'htm');
  const fromForSale = Math.max(0, required - heldToMaturity);
  return { required, availableForSale, heldToMaturity, freeToSell: Math.max(0, availableForSale - fromForSale), spare: availableForSale + heldToMaturity - required };
}
