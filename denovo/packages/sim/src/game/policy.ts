/**
 * What the bank's policies and department heads read before a month's decisions are made
 * (26_automation_and_delegation.md §10): figures of the bank as the last month left it, which
 * is what the player would have had.
 */
import type { PolicySignals } from '../agents/assemble';
import { returnFloorOf } from '../agents/assemble';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import type { Calendar } from '../core/time';
import { lateIn } from '../kernels/loan-grid';
import type { RegionalModel } from '../regional/model';
import type { FranchiseModel } from './franchise';
import { newLoanReturns } from './lending-views';
import { lendingCapacityOf } from './network';
import type { GameState } from './state';

/** By kind of loan, and for all loans: the share of what is owed that is 30 days late or more. */
export function lateShares(catalog: Catalog, state: GameState): { readonly byFamily: number[]; readonly all: number } {
  const { grid } = state.bank.loans;
  const { tiers, buckets, late, balance } = grid;
  const owed = new Array<number>(catalog.families.length).fill(0);
  const behind = new Array<number>(catalog.families.length).fill(0);
  catalog.loans.forEach((_, i) => {
    const f = catalog.loanFamily[i] as number;
    for (let cell = i * tiers * buckets, end = cell + tiers * buckets; cell < end; cell++) {
      const held = balance[cell] as number;
      if (held === 0) continue;
      owed[f] = (owed[f] as number) + held;
      if (late) behind[f] = (behind[f] as number) + lateIn(late, cell);
    }
  });
  const total = owed.reduce((sum, value) => sum + value, 0);
  return { byFamily: owed.map((value, f) => (value > 0 ? (behind[f] as number) / value : 0)), all: total > 0 ? behind.reduce((sum, value) => sum + value, 0) / total : 0 };
}

/** By kind of loan: approved loans waiting past the month they were due to close, in months of what the bank's offices close. */
export function waitingMonths(catalog: Catalog, state: GameState): number[] {
  const { pipeline } = state.bank.loans;
  const T = catalog.tiers;
  const slots = catalog.pipelineSlots;
  const waiting = new Array<number>(catalog.families.length).fill(0);
  catalog.loans.forEach((_, i) => {
    const f = catalog.loanFamily[i] as number;
    for (let t = 0; t < T; t++) {
      const base = (i * T + t) * slots;
      for (let s = catalog.pipelineDue; s < slots; s++) waiting[f] = (waiting[f] as number) + (pipeline.volume[base + s] as number);
    }
  });
  const capacity = lendingCapacityOf(catalog, state.franchise);
  return waiting.map((value, f) => ((capacity[f] as number) > 0 ? value / (capacity[f] as number) : 0));
}

/** The mortgages the bank holds that it could have made to be sold, as a share of its assets. */
export function saleableMortgageShare(catalog: Catalog, state: GameState): number {
  const { grid } = state.bank.loans;
  const perProduct = grid.tiers * grid.buckets;
  let held = 0;
  catalog.loans.forEach((_, i) => {
    if (!catalog.loanSale[i]) return;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) held += grid.balance[cell] as number;
  });
  const assets = totalAssets(catalog, state.bank.ledger.balances);
  return assets > 0 ? held / assets : 0;
}

/**
 * The month's signals. What a new loan returns is reckoned only where loan pricing is not by
 * hand and has a floor to meet, in the months pricing is reviewed against it: it is the one
 * costly figure here.
 */
export function policySignals(catalog: Catalog, calendar: Calendar, regional: RegionalModel | null, franchise: FranchiseModel | null, state: GameState, month: number): PolicySignals {
  const { settings } = state;
  const late = lateShares(catalog, state);
  const economy = state.macro?.values ?? null;
  const tightening = catalog.families.map((_, f) => {
    const product = catalog.loanFamily.indexOf(f);
    return economy && product >= 0 ? (economy[catalog.loanTighteningAt[product] as number] as number) : 0;
  });
  const floor = returnFloorOf(catalog, settings.modes.loanPricing, settings);
  const none = catalog.loans.map(() => null);
  let returns: (number | null)[] = none;
  let returnsOneCheaper: (number | null)[] = none;
  const reviewed = floor > 0 && state.decisions !== null && month % catalog.config.policies.lending.returnFloor.everyMonths === 0;
  if (reviewed && state.decisions) {
    const inForce = state.decisions.loanPricingLevel;
    const { pricingLevels } = catalog.config.tiers;
    const perLevel = catalog.config.standin.loans.rateDispersion;
    const reckoned = newLoanReturns(catalog, calendar, regional, franchise, state);
    returns = reckoned.map((entry) => entry?.returnOnCapital ?? null);
    // A level cheaper gives up the rate between the two levels and nothing else: who applies at the lower rate is left out of this figure.
    returnsOneCheaper = reckoned.map((entry, i) => {
      const level = inForce[i] as number;
      const here = pricingLevels[level - 1];
      const below = pricingLevels[level - 2];
      if (!entry || !here || !below || !(entry.capital > 0)) return null;
      return entry.returnOnCapital - ((here.dispersions - below.dispersions) * perLevel) / entry.capital;
    });
  }
  return { month, delinquency: late.byFamily, delinquencyAll: late.all, tightening, waitingMonths: waitingMonths(catalog, state), returnsReckoned: reviewed, returns, returnsOneCheaper, mortgagesHeld: saleableMortgageShare(catalog, state), material: state.bank.loans.material.loans };
}
