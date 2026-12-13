/**
 * The loan products a bank offers and adds (21_new_game_and_onboarding.md §4: a bank opens with
 * the products of its business model and can add any other later). Adding one takes the lead
 * time of `player/defaults.json`; lending in a kind of loan the bank does not make costs a loan
 * origination platform for it (`costs/operations.json`), from the month it is decided.
 */
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import { familiesLentIn } from './staffing';
import { tierOf } from './technology';
import type { GameState } from './state';

/** A year of the loan origination platform for this product's kind of loan, dollars at opening prices, where the bank does not yet make, or is not adding, a loan of that kind with its own lenders; else nothing (`operations.ts`). */
export function costOfAdding(catalog: Catalog, state: Pick<GameState, 'setup' | 'settings' | 'technology'>, product: number): number {
  const p = catalog.loans[product];
  if (!p || (p.offered.through !== 'lending' && p.offered.through !== 'business')) return 0;
  const family = catalog.loanFamily[product] as number;
  if (familiesLentIn(catalog, state.settings)[family]) return 0;
  return catalog.config.operations.platforms.origination[tierOf(state.technology, 'origination')].monthly * MONTHS_PER_YEAR;
}
