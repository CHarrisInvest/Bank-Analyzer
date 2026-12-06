/**
 * The loan products a bank offers and adds (21_new_game_and_onboarding.md §4: a bank opens with
 * the products of its business model and can add any other later). Adding one takes the lead
 * time of `player/defaults.json`; lending in a family of loans the bank did not open with costs
 * the fixed fee of a loan platform for the family (`costs/opex.json`), from the month it is
 * decided.
 */
import type { LoanFamily } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { AddedCosts } from '../bank/opex';
import type { PlayerSettings } from './decisions';
import type { GameState } from './state';

/** The families of loans the bank opened with; null for a game started without a business model, which opened with every product. */
function openingFamilies(catalog: Catalog, state: Pick<GameState, 'setup'>): ReadonlySet<LoanFamily> | null {
  const model = state.setup.businessModel;
  if (!model) return null;
  return new Set(catalog.loans.filter((_, i) => catalog.models[model].loans[i]).map((p) => p.family));
}

/** Families the bank lends in, or is setting up to, beyond those it opened with: in catalog order. */
export function loanFamiliesAdded(catalog: Catalog, state: Pick<GameState, 'setup'>, settings: Pick<PlayerSettings, 'loanOffered' | 'loanOpens'>): LoanFamily[] {
  const opening = openingFamilies(catalog, state);
  if (!opening) return [];
  const added: LoanFamily[] = [];
  catalog.loans.forEach((p, i) => {
    const active = settings.loanOffered[i] === true || (settings.loanOpens[i] as number) >= 0;
    if (active && !opening.has(p.family) && !added.includes(p.family)) added.push(p.family);
  });
  return added;
}

/** What those families cost a year on top of the fixed expense lines; nothing where the bank has added none. */
export function loanPlatformCosts(catalog: Catalog, state: Pick<GameState, 'setup' | 'settings'>): AddedCosts | undefined {
  const families = loanFamiliesAdded(catalog, state, state.settings).length;
  if (families === 0) return undefined;
  const { line, annualPerFamily } = catalog.config.opex.loanPlatform;
  return { annual: { [line]: families * annualPerFamily }, oneTime: {} };
}

/** A year's cost of adding this product now: the family's platform fee where the bank does not yet lend in the family, else nothing. */
export function costOfAdding(catalog: Catalog, state: Pick<GameState, 'setup' | 'settings'>, product: number): number {
  const opening = openingFamilies(catalog, state);
  const family = catalog.loans[product]?.family;
  if (!opening || !family || opening.has(family) || loanFamiliesAdded(catalog, state, state.settings).includes(family)) return 0;
  return catalog.config.opex.loanPlatform.annualPerFamily;
}
