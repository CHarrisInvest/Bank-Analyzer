/** Closing county holdings are dollars. The two controls are the bank's ledger in cents.
 * Only a positive, identified holding can move dollars away from the home state. */
import { taxRate } from '../bank/tax';
import type { Catalog } from '../bank/catalog';
import { grossLoans, totalDeposits } from '../bank/measures';
import type { EngineParts } from './month/parts';
import type { GameState } from './state';

interface CountyHolding {
  readonly state: string | undefined;
  readonly deposits: number;
  readonly loans: number;
}

/** State shares of one book. Empty means no denominator. Unknown places, partner business
 * and wholesale balances without county customers stay at headquarters. */
export function bookShares(catalog: Catalog, home: string, dollars: number, counties: readonly CountyHolding[], book: 'deposits' | 'loans'): Record<string, number> {
  const shares: Record<string, number> = {};
  if (dollars <= 0) return shares;
  let elsewhere = 0;
  for (const county of counties) {
    const state = county.state;
    const amount = county[book];
    if (!state || state === home || !Object.hasOwn(catalog.config.tax.stateRates, state) || !(amount > 0)) continue;
    shares[state] = (shares[state] ?? 0) + amount;
    elsewhere += amount;
  }
  // A reconciled county total can exceed the control by a fraction of a cent.
  if (elsewhere - dollars > 0.005) throw new RangeError(`county ${book} exceed the ledger`);
  for (const state of Object.keys(shares).sort()) shares[state] = (shares[state] as number) / Math.max(dollars, elsewhere);
  if (elsewhere < dollars) shares[home] = (dollars - elsewhere) / dollars;
  return shares;
}

export function taxGeography({ catalog, markets, franchise }: Pick<EngineParts, 'catalog' | 'markets' | 'franchise'>, state: GameState) {
  const guest = state.franchise;
  const home = state.setup.homeState;
  const balances = state.bank.ledger.balances;
  const counties: CountyHolding[] = [];
  if (guest && franchise && markets) {
    const { geo, states } = markets.assets;
    guest.counties.forEach((county, k) => {
      const index = geo.counties[county]?.state;
      const sum = (values: ArrayLike<number>, width: number) => {
        let amount = 0;
        for (let i = 0; i < width; i++) amount += values[k * width + i] ?? 0;
        return amount;
      };
      counties.push({
        state: index === undefined ? undefined : states?.states[index]?.abbr,
        deposits: sum(guest.deposits, franchise.segments.length),
        loans: sum(guest.loans, franchise.loanMarkets),
      });
    });
  }
  return {
    deposits: bookShares(catalog, home, totalDeposits(catalog, balances) / 100, counties, 'deposits'),
    loans: bookShares(catalog, home, grossLoans(catalog, balances) / 100, counties, 'loans'),
  };
}

/** Equal weights for populated books, independent of their relative size. */
export function apportionedRate(catalog: Catalog, home: string, { deposits, loans }: ReturnType<typeof taxGeography>): number {
  const hasDeposits = Object.keys(deposits).length > 0;
  const hasLoans = Object.keys(loans).length > 0;
  if (!hasLoans) return taxRate(catalog, hasDeposits ? deposits : { [home]: 1 });
  if (!hasDeposits) return taxRate(catalog, loans);
  return (taxRate(catalog, deposits) + taxRate(catalog, loans)) / 2;
}
