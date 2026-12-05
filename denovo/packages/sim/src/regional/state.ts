/**
 * The regional economy's state (04_macro_economy.md §4): for every county, where its seven
 * figures stand, the fading terms behind them, and a year of history for twelve-month changes.
 * Set up so that the first months of play continue the data.
 */
import { exp, log } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { past, type MacroModel, type MacroState } from '../macro/state';
import { GROWTH_SERIES, TERM_AT, TERM_VARIABLES, YEARLY_SERIES, type RegionalModel, type SectorModel } from './model';

const TERMS = TERM_VARIABLES.length;
const GROWTHS = GROWTH_SERIES.length;
const YEARLY = YEARLY_SERIES.length;
export const GROWTH_AT = Object.fromEntries(GROWTH_SERIES.map((id, i) => [id, i])) as Readonly<Record<(typeof GROWTH_SERIES)[number], number>>;
export const YEARLY_AT = Object.fromEntries(YEARLY_SERIES.map((id, i) => [id, i])) as Readonly<Record<(typeof YEARLY_SERIES)[number], number>>;

export interface RegionalState {
  /** Fading terms of unemployment, income growth and house price growth: one run of areas, then of counties, per variable. */
  areaTerm: Float64Array;
  countyTerm: Float64Array;
  /** How far each area's house prices have run ahead of the path the nation sets, in logs. */
  housingLevel: Float64Array;
  /** Passing departures of commercial property prices and deposits from their paths, in logs. */
  creDeviation: Float64Array;
  depositDeviation: Float64Array;
  /** Each county's trend of population growth, a year. */
  populationTrend: Float64Array;
  unemployment: Float64Array;
  /** Dollars a year. */
  personalIncome: Float64Array;
  population: Float64Array;
  /** 100 at the start of play. */
  housePriceIndex: Float64Array;
  crePriceIndex: Float64Array;
  depositIndex: Float64Array;
  /** This month's growth at a yearly rate, one run of counties per series of `GROWTH_SERIES`. */
  growth: Float64Array;
  /** The last twelve month ends of each series of `YEARLY_SERIES`; `ringAt` is the oldest. For display only. */
  ring: Float32Array;
  ringAt: number;
  /** Change over twelve months: in points for unemployment, as a share for the rest. For display only. */
  change12m: Float32Array;
  /** This month's driver of each sector in standard deviations; 0 for a sector without one. */
  drivers: number[];
  /** Growth of the nation's population this month, a year: the counties' own, weighted. */
  nationalPopulationGrowth: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** A sector's driver this month, in standard deviations and held inside the configured limit. */
export function driverOf(model: RegionalModel, macro: MacroModel, state: MacroState, sector: SectorModel): number {
  const { driver } = sector;
  if (!driver) return 0;
  let value: number;
  if (driver.kind === 'rate') {
    value = state.values[driver.at] as number;
  } else {
    let recent = 0;
    let before = 0;
    for (let m = 0; m < MONTHS_PER_YEAR; m++) {
      recent += past(macro.layout, state, driver.at, m);
      before += past(macro.layout, state, driver.at, m + MONTHS_PER_YEAR);
    }
    value = recent > 0 && before > 0 ? log(recent / before) : driver.mean;
  }
  const limit = model.config.driverLimit;
  return clamp((value - driver.mean) / driver.sd, -limit, limit);
}

/** What the sectors' drivers add to variable `term` in county `c`. */
export function sectorEffect(model: RegionalModel, drivers: readonly number[], term: number, c: number): number {
  let effect = 0;
  for (let k = 0; k < model.sectors.length; k++) {
    const sector = model.sectors[k] as SectorModel;
    const z = drivers[k] as number;
    if (z !== 0) effect += (sector.sensitivity[term] as number) * ((sector.share[c] as number) - sector.nationalShare) * z;
  }
  return effect;
}

/** Growth of a national series over the last twelve months, as a share. */
function nationalChange12m(macro: MacroModel, state: MacroState, series: number): number {
  const before = past(macro.layout, state, series, MONTHS_PER_YEAR);
  const now = state.values[series] as number;
  return before > 0 ? now / before - 1 : 0;
}

/** Employment of a county: its labor force grows with its population, and the unemployed are taken out. */
export function employmentOf(model: RegionalModel, population: number, unemployment: number, c: number): number {
  const people = model.start.population[c] as number;
  const laborForce = (model.start.laborForce[c] as number) * (people > 0 ? population / people : 1);
  return laborForce * (1 - unemployment);
}

export function createRegionalState(model: RegionalModel, macro: MacroModel, national: MacroState): RegionalState {
  const { count, areaCount, areaOf, start, config } = model;
  const drivers = model.sectors.map((sector) => driverOf(model, macro, national, sector));
  const areaTerm = new Float64Array(TERMS * areaCount);
  const countyTerm = new Float64Array(TERMS * count);

  // Unemployment: what the nation and the sectors do not explain of today's rate is split between
  // the area (the average of its counties, by labor force) and the county's own.
  const u = model.variables[TERM_AT.unemployment];
  const hp = model.variables[TERM_AT.housePrices];
  if (!u || !hp) throw new RangeError('the regional data does not describe unemployment and house prices');
  const nationalRate = national.values[model.at.unemployment] as number;
  const unexplained = new Float64Array(count);
  const areaWeight = new Float64Array(areaCount);
  const areaSum = new Float64Array(areaCount);
  for (let c = 0; c < count; c++) {
    unexplained[c] = (start.unemployment[c] as number) - (u.alpha[c] as number) - (u.beta[c] as number) * nationalRate - sectorEffect(model, drivers, TERM_AT.unemployment, c);
    const weight = Math.max(start.laborForce[c] as number, 1);
    const area = areaOf[c] as number;
    areaWeight[area] = (areaWeight[area] as number) + weight;
    areaSum[area] = (areaSum[area] as number) + weight * (unexplained[c] as number);
  }
  for (let a = 0; a < areaCount; a++) areaTerm[TERM_AT.unemployment * areaCount + a] = (areaWeight[a] as number) > 0 ? (areaSum[a] as number) / (areaWeight[a] as number) : 0;
  for (let c = 0; c < count; c++) countyTerm[TERM_AT.unemployment * count + c] = (unexplained[c] as number) - (areaTerm[TERM_AT.unemployment * areaCount + (areaOf[c] as number)] as number);

  // House prices: an area keeps part of last year's growth beyond what the nation explains.
  const nationalHouse = nationalChange12m(macro, national, model.at.housePrices);
  areaWeight.fill(0);
  areaSum.fill(0);
  for (let c = 0; c < count; c++) {
    const beyond = (start.housePriceChange1y[c] as number) - (hp.alpha[c] as number) - (hp.beta[c] as number) * nationalHouse;
    const weight = Math.max(start.population[c] as number, 1);
    const area = areaOf[c] as number;
    areaWeight[area] = (areaWeight[area] as number) + weight;
    areaSum[area] = (areaSum[area] as number) + weight * beyond;
  }
  const { startMomentum, startLimit } = config.housePrices;
  for (let a = 0; a < areaCount; a++) {
    const beyond = (areaWeight[a] as number) > 0 ? (areaSum[a] as number) / (areaWeight[a] as number) : 0;
    areaTerm[TERM_AT.housePrices * areaCount + a] = clamp(startMomentum * beyond, -startLimit, startLimit);
  }

  // The year before play, for twelve-month changes: each series drawn back from today at the pace the data gives.
  const nationalCre = nationalChange12m(macro, national, model.at.commercialRealEstate);
  const nationalDeposits = nationalChange12m(macro, national, model.at.deposits);
  const growth = new Float64Array(GROWTHS * count);
  const change12m = new Float32Array(YEARLY * count);
  const ring = new Float32Array(YEARLY * MONTHS_PER_YEAR * count);
  const population = start.population.slice();
  const personalIncome = start.personalIncome.slice();
  const index = () => new Float64Array(count).fill(100);
  for (let c = 0; c < count; c++) {
    const rate = start.unemployment[c] as number;
    const rateChange = start.unemploymentChange1y[c] as number;
    const people = start.populationGrowth[c] as number;
    const before = clamp(rate - rateChange, config.unemploymentRange[0], config.unemploymentRange[1]);
    // Employment a year ago, against today's: fewer people then, and a different share of them at work.
    const employment = (1 + people) * ((1 - rate) / (1 - before)) - 1;
    const changes: Record<(typeof YEARLY_SERIES)[number], number> = {
      unemployment: rate - before,
      income: start.incomeGrowth[c] as number,
      housePrices: start.housePriceChange1y[c] as number,
      commercialRealEstate: (model.creBeta[c] as number) * nationalCre,
      population: people,
      employment,
      deposits: nationalDeposits,
    };
    const levels: Record<(typeof YEARLY_SERIES)[number], number> = {
      unemployment: rate,
      income: personalIncome[c] as number,
      housePrices: 100,
      commercialRealEstate: 100,
      population: population[c] as number,
      employment: employmentOf(model, population[c] as number, rate, c),
      deposits: 100,
    };
    YEARLY_SERIES.forEach((series, s) => {
      const change = changes[series];
      change12m[s * count + c] = change;
      for (let slot = 0; slot < MONTHS_PER_YEAR; slot++) {
        // The twelve month ends up to the start: slot 0 is eleven months before it, the last slot the start itself.
        const back = (MONTHS_PER_YEAR - 1 - slot) / MONTHS_PER_YEAR;
        const level = levels[series];
        ring[(s * MONTHS_PER_YEAR + slot) * count + c] = series === 'unemployment' ? level - change * back : change > -1 ? level * exp(-back * log(1 + change)) : level;
      }
    });
    growth[GROWTH_AT.income * count + c] = changes.income;
    growth[GROWTH_AT.housePrices * count + c] = changes.housePrices;
    growth[GROWTH_AT.commercialRealEstate * count + c] = changes.commercialRealEstate;
    growth[GROWTH_AT.population * count + c] = people;
    growth[GROWTH_AT.employment * count + c] = employment;
    growth[GROWTH_AT.deposits * count + c] = nationalDeposits;
  }

  return {
    areaTerm,
    countyTerm,
    housingLevel: new Float64Array(areaCount),
    creDeviation: new Float64Array(count),
    depositDeviation: new Float64Array(count),
    populationTrend: start.populationGrowth.slice(),
    unemployment: start.unemployment.slice(),
    personalIncome,
    population,
    housePriceIndex: index(),
    crePriceIndex: index(),
    depositIndex: index(),
    growth,
    ring,
    ringAt: 0,
    change12m,
    drivers,
    nationalPopulationGrowth: model.nationalPopulationGrowth,
  };
}

/** What is wrong with a saved regional state for this model, or null: every list must be as long as the data makes it. */
export function regionalStateProblem(model: RegionalModel, state: RegionalState): string | null {
  const { count, areaCount } = model;
  const lengths: readonly (readonly [ArrayLike<number> | undefined, number])[] = [
    [state.areaTerm, TERMS * areaCount],
    [state.countyTerm, TERMS * count],
    [state.housingLevel, areaCount],
    [state.creDeviation, count],
    [state.depositDeviation, count],
    [state.populationTrend, count],
    [state.unemployment, count],
    [state.personalIncome, count],
    [state.population, count],
    [state.housePriceIndex, count],
    [state.crePriceIndex, count],
    [state.depositIndex, count],
    [state.growth, GROWTHS * count],
    [state.ring, YEARLY * MONTHS_PER_YEAR * count],
    [state.change12m, YEARLY * count],
    [state.drivers, model.sectors.length],
  ];
  if (lengths.some(([list, length]) => !list || list.length !== length)) return 'this save was made with a different set of counties';
  if (!Number.isInteger(state.ringAt) || state.ringAt < 0 || state.ringAt >= MONTHS_PER_YEAR) return 'the regional history of the save is not valid';
  return null;
}
