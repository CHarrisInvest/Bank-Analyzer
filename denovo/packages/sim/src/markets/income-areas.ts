/**
 * Low- and moderate-income geographies on county figures (10_capital_and_regulation.md §13;
 * OWNER_DECISIONS 6.P6). Under the Community Reinvestment Act a geography is low- or
 * moderate-income where its median income is under 80% of its area's: the metropolitan area's,
 * or outside one the state's counties outside any (the statewide nonmetropolitan median). The
 * game knows counties, not tracts: each county's median household income is set against its
 * area's (its counties' medians weighted by their households), and the share of its households
 * in such geographies read from that ratio (`lowModerateShare`). Built once per engine from the
 * market files; never part of a save.
 */
import type { CraConfig } from '@denovo/config';
import { lowModerateShare } from '../bank/cra';
import type { MarketAssets } from './model';

export interface IncomeAreas {
  /** By county: its median household income over its area's; 1 where the data has none. */
  readonly relative: Float64Array;
  /** By county: the share of its households in low- and moderate-income geographies. */
  readonly lowModerate: Float64Array;
  /** By county: households, which weigh the counties of an assessment area. */
  readonly households: Float64Array;
}

/** The counties' incomes against their areas'; null where the market files carry no incomes. */
export function buildIncomeAreas(config: CraConfig['areas'], assets: MarketAssets): IncomeAreas | null {
  const incomes = assets.incomes;
  if (!incomes) return null;
  const counties = assets.geo.counties;
  const C = counties.length;
  if (incomes.median.length !== C || incomes.households.length !== C) throw new RangeError(`the county incomes hold ${incomes.median.length} counties and the map ${C}`);
  const metros = assets.metros?.cbsas ?? [];
  // A county's area: its metropolitan area, or its state's counties outside one (micropolitan areas among them).
  let states = 0;
  for (const county of counties) states = Math.max(states, county.state + 1);
  const areaOf = new Int32Array(C);
  for (let c = 0; c < C; c++) {
    const county = counties[c];
    const cbsa = county?.cbsa ?? null;
    areaOf[c] = cbsa !== null && metros[cbsa]?.type === 'metro' ? cbsa : metros.length + (county?.state ?? 0);
  }
  const weighted = new Float64Array(metros.length + states);
  const weights = new Float64Array(metros.length + states);
  const households = new Float64Array(C);
  for (let c = 0; c < C; c++) {
    const median = incomes.median[c] as number;
    const count = incomes.households[c] as number;
    households[c] = Number.isFinite(count) && count > 0 ? count : 0;
    if (!(median > 0) || !(households[c] as number > 0)) continue;
    const area = areaOf[c] as number;
    weighted[area] = (weighted[area] as number) + median * (households[c] as number);
    weights[area] = (weights[area] as number) + (households[c] as number);
  }
  const relative = new Float64Array(C);
  const lowModerate = new Float64Array(C);
  for (let c = 0; c < C; c++) {
    const area = areaOf[c] as number;
    const median = incomes.median[c] as number;
    const areaMedian = (weights[area] as number) > 0 ? (weighted[area] as number) / (weights[area] as number) : 0;
    relative[c] = median > 0 && areaMedian > 0 ? median / areaMedian : 1;
    lowModerate[c] = lowModerateShare(config, relative[c] as number);
  }
  return { relative, lowModerate, households };
}

/** The share of households in low- and moderate-income geographies of a county, or of a county at its area's median where there are no incomes. */
export function countyLowModerate(config: CraConfig['areas'], areas: IncomeAreas | null, county: number): number {
  return areas && county >= 0 && county < areas.lowModerate.length ? (areas.lowModerate[county] as number) : lowModerateShare(config, 1);
}

/** Households of a county, or one where there are no incomes: the counties of an area then weigh alike. */
export function countyHouseholds(areas: IncomeAreas | null, county: number): number {
  return areas && county >= 0 && county < areas.households.length ? (areas.households[county] as number) : 1;
}
