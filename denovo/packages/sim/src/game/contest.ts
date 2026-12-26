/**
 * What the month's markets tell the other banks' own businesses (`industry/businesses.ts`; 14 §4.1;
 * Phase 9 Stage 34): how the counties' households and homes grow, how brisk home lending is, and
 * what the player's desks and lenders took this month.
 */
import type { IndustryContest } from '../industry/businesses';
import { homeLendingOf } from '../industry/businesses';
import { demandMultiple, nonbankMultiple } from '../markets/loan-demand';
import { MONTHS_PER_YEAR } from '../core/time';
import { GROWTH_AT } from '../regional/state';
import { demandInputs } from './credit';
import type { EngineParts, MonthWork } from './month/parts';
import type { GameState } from './state';

/** Null in a game without the county markets: the banks' clients then stay where they are. */
export function industryContest({ config, catalog, regional, industry, markets }: EngineParts, work: MonthWork, state: GameState): IndustryContest | null {
  const banks = state.industry;
  if (!banks || !industry || !markets || !state.markets) return null;
  const C = markets.counties;
  const counties = state.regional && regional && regional.count === C ? state.regional : null;
  const growth = (series: number, c: number) => counties?.growth[series * C + c] as number;
  const homes = counties ? Float64Array.from({ length: C }, (_, c) => growth(GROWTH_AT.housePrices, c) + growth(GROWTH_AT.population, c)) : null;
  const incomes = counties ? counties.growth.slice(GROWTH_AT.income * C, (GROWTH_AT.income + 1) * C) : null;

  // Home lending: its pace in this economy, and how much of it the banks make where other lenders press harder.
  const at = markets.loanMarkets.findIndex((market) => industry.sheet.columns[industry.books[market.book]?.line ?? -1] === config.industryBusinesses.columns.homeLoans);
  const market = markets.loanMarkets[at];
  const inputs = state.macro && market ? demandInputs(catalog, state.macro) : null;
  const lending = inputs && market ? demandMultiple(config.marketDynamics, market.id, inputs) : 1;
  const bankPart = inputs && market ? 1 / (1 - market.otherShare + market.otherShare * nonbankMultiple(config.marketDynamics, market.id, inputs)) : 1;

  // The player's part of it, against all that was lent in the county this month: a twelfth of its year, at today's homes, pace and season.
  const homeShare = new Map<number, number>();
  let homeShareNation = 0;
  const guest = state.franchise;
  const yearly = market ? homeLendingOf(markets, market.id) : null;
  if (guest && market && yearly) {
    const M = markets.loanMarkets.length;
    const month = ((lending / (banks.businesses?.opened[0] ?? lending)) * (work.loanDemand?.season[at] ?? 1)) / MONTHS_PER_YEAR;
    const people = regional?.start.population;
    const today = (c: number) => (counties && people && (people[c] as number) > 0 ? ((counties.housePriceIndex[c] as number) / 100) * ((counties.population[c] as number) / (people[c] as number)) : 1);
    let whole = 0;
    let own = 0;
    if (guest.counties.some((_, k) => (guest.lending[k * M + at] as number) > 0)) {
      for (let c = 0; c < C; c++) whole += (yearly[c] as number) * today(c) * month;
      guest.counties.forEach((c, k) => {
        const lent = guest.lending[k * M + at] as number;
        const all = (yearly[c] as number) * today(c) * month;
        if (!(lent > 0)) return;
        own += lent;
        homeShare.set(c, all > 0 ? Math.min(1, lent / all) : 1);
      });
      homeShareNation = whole > 0 ? Math.min(1, own / whole) : 0;
    }
  }
  return { owner: state.markets.owner, incomes, homes, lending, bankPart, clients: work.taken?.clients ?? 0, commissions: work.taken?.commissions ?? new Map(), homeShare, homeShareNation };
}
