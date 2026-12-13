/**
 * The market the bank sells loans into, as the game reads it from the economy
 * (07_lending_and_credit.md §11): how far the mortgage rate has moved over a year, and how wide
 * credit spreads stand.
 */
import type { PlayerBank } from '../bank/bank';
import { fundingStanding, type FundingStanding } from '../bank/borrowing';
import type { Catalog } from '../bank/catalog';
import { RATING_SLOTS } from '../bank/camels';
import { ordinarySaleMarket, saleMarket, type SaleMarket } from '../bank/sales';
import { MONTHS_PER_YEAR } from '../core/time';
import { past, type MacroState } from '../macro/state';
import type { RunsState } from './runs';

/** The month's market for loans; rates that have not moved and spreads at rest in a game whose economy is frozen. */
export function saleMarketOf(catalog: Catalog, macro: MacroState | null): SaleMarket {
  if (!macro) return ordinarySaleMarket(catalog);
  const { layout } = catalog.macro;
  const fall = past(layout, macro, layout.at.mortgage30y, MONTHS_PER_YEAR) - (macro.values[layout.at.mortgage30y] as number);
  const spread = (macro.values[layout.at.bbbSpread] as number) - catalog.config.marketDynamics.loans.nonbank.normalSpread;
  return saleMarket(catalog, fall, spread);
}

/**
 * Where the bank stands with those who lend to it: its capital as last measured, how stressed the
 * credit markets are (08 §6), whether its depositors are running or the emergency facility is open
 * (08 §8), its last report's composite (the discount window's primary credit, 10 §6.3) and whether it
 * holds the FDIC's waiver to take brokered deposits.
 */
export function fundingStandingOf(catalog: Catalog, state: { readonly bank: PlayerBank; readonly macro: MacroState | null; readonly runs: RunsState; readonly supervision?: { readonly ratings: Uint8Array }; readonly applications?: { readonly waiverUntil: number }; readonly meta?: { readonly monthIndex: number } }): FundingStanding {
  const composite = state.supervision ? (state.supervision.ratings[RATING_SLOTS - 1] as number) : 0;
  const waiver = state.applications !== undefined && state.meta !== undefined && state.applications.waiverUntil > state.meta.monthIndex;
  return fundingStanding(catalog, state.bank, saleMarketOf(catalog, state.macro).stress, { run: state.runs.player.months > 0, facility: state.runs.facilityMonths > 0, windowInTime: state.runs.player.months === 1 ? catalog.config.runs.run.windowInTimeShare : 1, composite, waiver });
}
