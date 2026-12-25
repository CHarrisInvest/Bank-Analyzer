/**
 * Read models of the regional economy and of disaster probabilities for the Economy screens.
 * Tables come back as columns, one value a county in the order of `geo/geo-index.json`, so the
 * whole country crosses to the screen in a few arrays.
 */
import type { ImputationLevel, RegionalHazard, RegionalSector, RegionalVariable } from '@denovo/data-schema';
import { exp, expm1, log } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import type { MacroModel, MacroState } from '../macro/state';
import type { HazardModel, RegionalModel, VariableModel, YearlySeries } from './model';
import { employmentOf, GROWTH_AT, sectorEffect, YEARLY_AT, type RegionalState } from './state';

/** Chance of at least one damaging event of a hazard in a county in a month of the year (1 = January). */
export function hazardProbability(hazard: HazardModel, county: number, monthOfYear: number): number {
  const season = hazard.seasons[hazard.season[county] as number];
  const share = season?.months[monthOfYear - 1] ?? 0;
  return -expm1(-(hazard.damagingPerYear[county] as number) * share);
}

/** Chance of at least one damaging event of a hazard in a county in a year. */
export function hazardYearlyProbability(hazard: HazardModel, county: number): number {
  return -expm1(-(hazard.damagingPerYear[county] as number));
}

export interface RegionalTable {
  readonly count: number;
  /** The rate, and its change over twelve months in points. */
  readonly unemployment: Float32Array;
  readonly unemploymentChange: Float32Array;
  /** Change over twelve months, as a share. */
  readonly change: Readonly<Record<Exclude<YearlySeries, 'unemployment'>, Float32Array>>;
  readonly population: Float32Array;
  /** Dollars a head, a year. */
  readonly incomePerHead: Float32Array;
  /** The same figures for the nation: the counties' own, weighted. */
  readonly nation: { readonly unemployment: number; readonly population: number; readonly populationGrowth: number };
}

/** Every county's figures as they stand, for the Regional table. */
export function regionalTable(model: RegionalModel, state: RegionalState): RegionalTable {
  const { count } = model;
  const slice = (series: YearlySeries) => state.change12m.slice(YEARLY_AT[series] * count, (YEARLY_AT[series] + 1) * count);
  let people = 0;
  let laborForce = 0;
  let unemployed = 0;
  for (let c = 0; c < count; c++) {
    const population = state.population[c] as number;
    const start = model.start.population[c] as number;
    const force = (model.start.laborForce[c] as number) * (start > 0 ? population / start : 1);
    people += population;
    laborForce += force;
    unemployed += force * (state.unemployment[c] as number);
  }
  return {
    count,
    unemployment: Float32Array.from(state.unemployment),
    unemploymentChange: slice('unemployment'),
    change: {
      income: slice('income'),
      housePrices: slice('housePrices'),
      commercialRealEstate: slice('commercialRealEstate'),
      population: slice('population'),
      employment: slice('employment'),
      deposits: slice('deposits'),
    },
    population: Float32Array.from(state.population),
    incomePerHead: Float32Array.from(state.personalIncome, (income, c) => ((state.population[c] as number) > 0 ? income / (state.population[c] as number) : 0)),
    nation: { unemployment: laborForce > 0 ? unemployed / laborForce : 0, population: people, populationGrowth: state.nationalPopulationGrowth },
  };
}

/** One part of what makes up a county's figure this month. */
export interface Driver {
  readonly kind: 'national' | 'sector' | 'area' | 'own';
  /** The sector, when `kind` is `sector`. */
  readonly sector?: RegionalSector;
  /** Points of rate for unemployment, growth a year for the rest. */
  readonly amount: number;
}

export interface CountyVariable {
  readonly id: RegionalVariable;
  /** The rate for unemployment; this month's growth at a yearly rate for the rest. */
  readonly value: number;
  readonly change12m: number;
  /** The national figure the county responds to, and how strongly. */
  readonly national: number;
  readonly response: number;
  /** How much of the response is the county's own history (0 to 1), and where it comes from. */
  readonly ownWeight: number;
  readonly source: ImputationLevel;
  /** What the figure is made of, largest first: the nation, each sector's driver, the area's term and the county's own. */
  readonly drivers: readonly Driver[];
}

export interface CountyEconomy {
  readonly county: number;
  readonly area: { readonly kind: 'cbsa' | 'restOfState'; readonly ref: number };
  readonly population: number;
  readonly employment: number;
  readonly personalIncome: number;
  readonly housePriceIndex: number;
  readonly crePriceIndex: number;
  readonly depositIndex: number;
  readonly variables: readonly CountyVariable[];
  /** This month's growth at a yearly rate and the change over twelve months of the figures that follow from the three above. */
  readonly derived: readonly { readonly id: 'commercialRealEstate' | 'population' | 'employment' | 'deposits'; readonly value: number; readonly change12m: number }[];
  readonly sectors: readonly { readonly id: RegionalSector; readonly label: string; readonly share: number; readonly nationalShare: number; readonly driver: number | null; readonly driverSeries: string | null }[];
}

/** One county in full, with what is driving each of its figures. */
export function countyEconomy(model: RegionalModel, macro: MacroModel, state: RegionalState, national: MacroState, county: number): CountyEconomy {
  const { count, areaCount } = model;
  if (!Number.isInteger(county) || county < 0 || county >= count) throw new RangeError(`no county ${county}`);
  const area = model.areaOf[county] as number;
  const nationalRate = national.values[model.at.unemployment] as number;
  const monthly = (series: number) => {
    const rows = national.historyRows;
    const now = national.values[series] as number;
    const before = rows >= 2 ? (national.history[(rows - 2) * macro.layout.count + series] as number) : now;
    return now > 0 && before > 0 ? MONTHS_PER_YEAR * log(now / before) : 0;
  };
  const variables = model.variables.map((variable: VariableModel, v): CountyVariable => {
    const nationalValue = variable.id === 'unemployment' ? nationalRate : monthly(variable.nationalAt);
    const value = variable.id === 'unemployment' ? (state.unemployment[county] as number) : (state.growth[GROWTH_AT[variable.id] * count + county] as number);
    const base = (variable.alpha[county] as number) + (variable.beta[county] as number) * nationalValue;
    const sectors: Driver[] = model.sectors
      .map((sector, k) => ({ kind: 'sector' as const, sector: sector.id, amount: (sector.sensitivity[v] as number) * ((sector.share[county] as number) - sector.nationalShare) * (state.drivers[k] as number) }))
      .filter((driver) => driver.amount !== 0);
    const shared = state.areaTerm[v * areaCount + area] as number;
    const explained = base + sectorEffect(model, state.drivers, v, county) + shared;
    const parts: Driver[] = [{ kind: 'national', amount: base }, ...sectors, { kind: 'area', amount: shared }, { kind: 'own', amount: value - explained }];
    return {
      id: variable.id,
      value,
      change12m: state.change12m[YEARLY_AT[variable.id] * count + county] as number,
      national: nationalValue,
      response: variable.beta[county] as number,
      ownWeight: variable.weight[county] as number,
      source: model.meta.levels[variable.level[county] as number] ?? 'national',
      drivers: parts.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)),
    };
  });
  const derived = (['commercialRealEstate', 'population', 'employment', 'deposits'] as const).map((id) => ({
    id,
    value: state.growth[GROWTH_AT[id] * count + county] as number,
    change12m: state.change12m[YEARLY_AT[id] * count + county] as number,
  }));
  return {
    county,
    area: { kind: model.meta.areas.kind[area] ?? 'restOfState', ref: model.meta.areas.ref[area] ?? 0 },
    population: state.population[county] as number,
    employment: employmentOf(model, state.population[county] as number, state.unemployment[county] as number, county),
    personalIncome: state.personalIncome[county] as number,
    housePriceIndex: state.housePriceIndex[county] as number,
    crePriceIndex: state.crePriceIndex[county] as number,
    depositIndex: state.depositIndex[county] as number,
    variables,
    derived,
    sectors: model.sectors.map((sector, k) => ({
      id: sector.id,
      label: sector.label,
      share: sector.share[county] as number,
      nationalShare: sector.nationalShare,
      driver: sector.driver ? (state.drivers[k] as number) : null,
      driverSeries: sector.driver?.series ?? null,
    })),
  };
}

export interface DisasterTable {
  readonly count: number;
  /** 1 = January: the month the monthly chances are for. */
  readonly monthOfYear: number;
  readonly hazards: readonly {
    readonly id: RegionalHazard;
    readonly label: string;
    /** Chance of a damaging event in the month, and within a year. */
    readonly month: Float32Array;
    readonly year: Float32Array;
    /** Counties with any chance at all in the month, and the expected number of damaging events in it across the country. */
    readonly countiesInSeason: number;
    readonly expectedEvents: number;
  }[];
  /** Chance of a damaging event of any kind in the month and within a year, by county. */
  readonly anyMonth: Float32Array;
  readonly anyYear: Float32Array;
  /** Where each county's figures come from. */
  readonly source: readonly ImputationLevel[];
  readonly levels: Uint8Array;
  /** What counts as damaging: a loss of at least this share of the value of the county's buildings. */
  readonly damagingLossShare: number;
}

/** The chance of a damaging event of each hazard in every county, for a month of the year: the odds alone. What has struck is read with `engine.shocks`. */
export function disasterTable(model: RegionalModel, monthOfYear: number): DisasterTable {
  if (!Number.isInteger(monthOfYear) || monthOfYear < 1 || monthOfYear > MONTHS_PER_YEAR) throw new RangeError(`month of the year must be 1 to 12, got ${monthOfYear}`);
  const { count } = model;
  const monthRate = new Float64Array(count);
  const yearRate = new Float64Array(count);
  const hazards = model.hazards.map((hazard) => {
    const month = new Float32Array(count);
    const year = new Float32Array(count);
    let countiesInSeason = 0;
    let expectedEvents = 0;
    for (let c = 0; c < count; c++) {
      const perYear = hazard.damagingPerYear[c] as number;
      const share = hazard.seasons[hazard.season[c] as number]?.months[monthOfYear - 1] ?? 0;
      monthRate[c] = (monthRate[c] as number) + perYear * share;
      yearRate[c] = (yearRate[c] as number) + perYear;
      month[c] = -expm1(-perYear * share);
      year[c] = -expm1(-perYear);
      if (perYear * share > 0) countiesInSeason += 1;
      expectedEvents += perYear * share;
    }
    return { id: hazard.id, label: hazard.label, month, year, countiesInSeason, expectedEvents };
  });
  return {
    count,
    monthOfYear,
    hazards,
    anyMonth: Float32Array.from(monthRate, (rate) => 1 - exp(-rate)),
    anyYear: Float32Array.from(yearRate, (rate) => 1 - exp(-rate)),
    source: model.meta.levels,
    levels: model.hazardLevel.slice(),
    damagingLossShare: model.config.hazards.damagingLossShare,
  };
}

export interface CountyHazards {
  readonly county: number;
  readonly source: ImputationLevel;
  readonly hazards: readonly {
    readonly id: RegionalHazard;
    readonly label: string;
    /** Events a year of any size, and those that are damaging. */
    readonly eventsPerYear: number;
    readonly damagingPerYear: number;
    /** Expected yearly loss as a share of building value. */
    readonly lossRate: number;
    readonly season: string;
    /** Chance of a damaging event in each month of the year, January first. */
    readonly byMonth: readonly number[];
    readonly year: number;
  }[];
}

/** One county's hazards through the year. */
export function countyHazards(model: RegionalModel, county: number): CountyHazards {
  if (!Number.isInteger(county) || county < 0 || county >= model.count) throw new RangeError(`no county ${county}`);
  return {
    county,
    source: model.meta.levels[model.hazardLevel[county] as number] ?? 'national',
    hazards: model.hazards.map((hazard) => ({
      id: hazard.id,
      label: hazard.label,
      eventsPerYear: hazard.frequency[county] as number,
      damagingPerYear: hazard.damagingPerYear[county] as number,
      lossRate: hazard.lossRate[county] as number,
      season: hazard.seasons[hazard.season[county] as number]?.label ?? '',
      byMonth: Array.from({ length: MONTHS_PER_YEAR }, (_, m) => hazardProbability(hazard, county, m + 1)),
      year: hazardYearlyProbability(hazard, county),
    })),
  };
}
