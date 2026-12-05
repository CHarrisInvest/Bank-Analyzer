import { newGameConfig } from '@denovo/config';

/** Shares are sold at the offering price: par value goes to common stock and the rest to surplus. */
export function splitCapital(capital: number): { shares: number; commonStock: number; surplus: number } {
  const { price, par } = newGameConfig.share;
  const shares = Math.round(capital / price);
  const commonStock = shares * par;
  return { shares, commonStock, surplus: capital - commonStock };
}
