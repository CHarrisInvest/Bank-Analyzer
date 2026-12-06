/**
 * The regional economy's fixed parts (04_macro_economy.md §4-§5): how each county responds to
 * the nation, as the data pipeline estimated it (`markets/regional.json`), joined to the engine's
 * own config. Built once per engine; never part of a save.
 */
import type { RegionalModelConfig } from '@denovo/config';
import { REGIONAL_HAZARDS, REGIONAL_VARIABLES, type ColumnTable, type RegionalHazard, type RegionalMeta, type RegionalSector, type RegionalVariable } from '@denovo/data-schema';
import { exp, log } from '../core/dmath';
import type { MacroModel } from '../macro/state';

/** The regional data a game starts from: `markets/regional.json` and the decoded `markets/regional.bin`. */
export interface RegionalAssets {
  readonly meta: RegionalMeta;
  readonly table: ColumnTable;
}

/** The variables with a county response of their own, in the order the state keeps their terms. */
export const TERM_VARIABLES = REGIONAL_VARIABLES;
export const TERM_AT: Readonly<Record<RegionalVariable, number>> = { unemployment: 0, income: 1, housePrices: 2 };

/** Growth figures the state carries for the month, in order. */
export const GROWTH_SERIES = ['income', 'housePrices', 'commercialRealEstate', 'population', 'employment', 'deposits'] as const;
export type GrowthSeries = (typeof GROWTH_SERIES)[number];

/** Figures kept for a year back, so a change over twelve months can be shown, in order. */
export const YEARLY_SERIES = ['unemployment', 'income', 'housePrices', 'commercialRealEstate', 'population', 'employment', 'deposits'] as const;
export type YearlySeries = (typeof YEARLY_SERIES)[number];

export interface VariableModel {
  readonly id: RegionalVariable;
  readonly label: string;
  readonly alpha: Float64Array;
  readonly beta: Float64Array;
  /** How much of the estimate is the county's own history, and where it comes from (position in `levels`). */
  readonly weight: Float64Array;
  readonly level: Uint8Array;
  /** Monthly carry-over of the area's term and of a county's own. */
  readonly areaPersistence: number;
  readonly countyPersistence: number;
  /** Standard deviation of each term's monthly shock, by area and by county. */
  readonly areaShock: Float64Array;
  readonly countyShock: Float64Array;
  /** Standing standard deviation of each term. */
  readonly areaSd: Float64Array;
  readonly countySd: Float64Array;
  /** `deviation`: the county's own term is a passing departure of the level, and growth takes its change. */
  readonly countyKind: 'term' | 'deviation';
  /** Position in the national economy of the series the county responds to. */
  readonly nationalAt: number;
}

export interface SectorModel {
  readonly id: RegionalSector;
  readonly label: string;
  readonly share: Float64Array;
  readonly nationalShare: number;
  /** Null for a sector with no driver: it acts only through the county's response to the nation. */
  readonly driver: { readonly at: number; readonly kind: 'yearlyChange' | 'rate'; readonly mean: number; readonly sd: number; readonly series: string } | null;
  /** Effect of one standard deviation of the driver on each variable, for a county wholly in the sector. */
  readonly sensitivity: readonly [number, number, number];
}

export interface HazardModel {
  readonly id: RegionalHazard;
  readonly label: string;
  /** Events a year of any size, and expected yearly loss as a share of building value. */
  readonly frequency: Float64Array;
  readonly lossRate: Float64Array;
  /** Damaging events a year: those that cost at least the configured share of building value. */
  readonly damagingPerYear: Float64Array;
  readonly season: Uint8Array;
  readonly seasons: readonly { readonly id: string; readonly label: string; readonly months: readonly number[] }[];
}

export interface RegionalModel {
  readonly config: RegionalModelConfig;
  readonly meta: RegionalMeta;
  readonly count: number;
  readonly areaCount: number;
  readonly areaOf: Int32Array;
  readonly variables: readonly VariableModel[];
  readonly sectors: readonly SectorModel[];
  readonly hazards: readonly HazardModel[];
  /** Where each county's hazard figures come from (position in `meta.levels`). */
  readonly hazardLevel: Uint8Array;
  /** A county's response to the national commercial property index. */
  readonly creBeta: Float64Array;
  readonly start: {
    readonly unemployment: Float64Array;
    readonly unemploymentChange1y: Float64Array;
    readonly housePriceChange1y: Float64Array;
    readonly incomeGrowth: Float64Array;
    readonly laborForce: Float64Array;
    readonly population: Float64Array;
    readonly populationGrowth: Float64Array;
    readonly personalIncome: Float64Array;
  };
  /** Growth of the nation's population at the start: the counties' own, weighted. */
  readonly nationalPopulationGrowth: number;
  /** Positions in the national economy of the series the regional economy reads. */
  readonly at: { readonly unemployment: number; readonly income: number; readonly housePrices: number; readonly commercialRealEstate: number; readonly deposits: number };
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Joins the regional data to the config. Throws, naming what is wrong, when the data lacks a
 * column its description names, or the config names a sector, hazard or national series that
 * does not exist.
 */
export function buildRegionalModel(config: RegionalModelConfig, assets: RegionalAssets, macro: MacroModel): RegionalModel {
  const { meta, table } = assets;
  const count = meta.count;
  if (table.count !== count) throw new RangeError(`markets/regional.bin has ${table.count} rows; its description says ${count}`);
  const column = (name: string): Float64Array => {
    const values = table.columns[name];
    if (!values || values.length !== count) throw new RangeError(`markets/regional.bin has no column "${name}"`);
    return Float64Array.from(values);
  };
  const seriesAt = (name: string, where: string): number => {
    const at = macro.layout.index[name];
    if (at === undefined) throw new RangeError(`${where}: no series "${name}" in the national economy`);
    return at;
  };

  const areaOf = Int32Array.from(column('area'));
  const areaCount = meta.areas.count;
  for (const area of areaOf) if (!(area >= 0 && area < areaCount)) throw new RangeError('markets/regional.bin names an area its description does not have');

  const variables = REGIONAL_VARIABLES.map((id): VariableModel => {
    const variable = meta.variables.find((entry) => entry.id === id);
    const areaYearly = meta.areas.sd[id];
    if (!variable || !areaYearly || areaYearly.length !== areaCount) throw new RangeError(`markets/regional.json does not describe ${id}`);
    const yearly = column(variable.columns.sd);
    const areaSd = Float64Array.from(areaYearly, (sd) => sd * variable.area.sdFactor);
    const countySd = yearly.map((sd) => sd * variable.county.sdFactor);
    const shock = (persistence: number) => Math.sqrt(1 - persistence * persistence);
    return {
      id,
      label: variable.label,
      alpha: column(variable.columns.alpha),
      beta: column(variable.columns.beta),
      weight: column(variable.columns.weight),
      level: Uint8Array.from(column(variable.columns.level)),
      areaPersistence: variable.area.persistence,
      countyPersistence: variable.county.persistence,
      areaShock: areaSd.map((sd) => sd * shock(variable.area.persistence)),
      countyShock: countySd.map((sd) => sd * shock(variable.county.persistence)),
      areaSd,
      countySd,
      countyKind: variable.county.kind,
      nationalAt: seriesAt(variable.national, 'markets/regional.json'),
    };
  });
  const variable = (id: RegionalVariable) => variables[TERM_AT[id]] as VariableModel;

  for (const sector of config.sectors) {
    if (!meta.sectors.some((entry) => entry.id === sector.id)) throw new RangeError(`macro/regional.json: no sector "${sector.id}" in the regional data`);
  }
  const sectors = meta.sectors.map((sector): SectorModel => {
    const driven = config.sectors.find((entry) => entry.id === sector.id);
    return {
      id: sector.id,
      label: sector.label,
      share: column(sector.column),
      nationalShare: sector.nationalShare,
      driver: driven ? { at: seriesAt(driven.driver.series, 'macro/regional.json'), kind: driven.driver.kind, mean: driven.driver.mean, sd: driven.driver.sd, series: driven.driver.series } : null,
      sensitivity: driven ? [driven.sensitivity.unemployment, driven.sensitivity.income, driven.sensitivity.housePrices] : [0, 0, 0],
    };
  });

  for (const hazard of Object.keys(config.hazards.tailShape)) {
    if (!(REGIONAL_HAZARDS as readonly string[]).includes(hazard)) throw new RangeError(`macro/regional.json: unknown hazard "${hazard}"`);
  }
  const threshold = config.hazards.damagingLossShare;
  const hazards = meta.hazards.map((hazard): HazardModel => {
    const shape = config.hazards.tailShape[hazard.id];
    if (shape === undefined) throw new RangeError(`macro/regional.json: no tail shape for the hazard "${hazard.id}"`);
    const frequency = column(hazard.columns.frequency);
    const lossRate = column(hazard.columns.lossRate);
    const season = Uint8Array.from(column(hazard.columns.season));
    for (const s of season) if (s >= hazard.seasons.length) throw new RangeError(`markets/regional.bin names a season of ${hazard.id} its description does not have`);
    // Losses per event follow a Pareto law whose mean is the county's loss per event: the share
    // of events at or above the threshold is (smallest loss / threshold) ^ shape, at most all of them.
    const damagingPerYear = frequency.map((perYear, c) => {
      const loss = lossRate[c] as number;
      if (!(perYear > 0) || !(loss > 0)) return 0;
      const smallest = ((loss / perYear) * (shape - 1)) / shape;
      return smallest >= threshold ? perYear : perYear * exp(shape * log(smallest / threshold));
    });
    return { id: hazard.id, label: hazard.label, frequency, lossRate, damagingPerYear, season, seasons: hazard.seasons };
  });

  const [low, high] = config.population.trendRange;
  const population = column(meta.start.population);
  const populationGrowth = column(meta.start.populationGrowth).map((growth) => clamp(growth, low, high));
  let people = 0;
  let growing = 0;
  for (let c = 0; c < count; c++) {
    people += population[c] as number;
    growing += (population[c] as number) * (populationGrowth[c] as number);
  }
  const [growthLow, growthHigh] = config.startGrowthRange;
  const housing = variable('housePrices');
  return {
    config,
    meta,
    count,
    areaCount,
    areaOf,
    variables,
    sectors,
    hazards,
    hazardLevel: Uint8Array.from(column(meta.hazardLevel)),
    creBeta: housing.beta.map((beta) => 1 + config.commercialRealEstate.housingResponseShare * (beta - 1)),
    start: {
      unemployment: column(meta.start.unemploymentRate).map((rate) => clamp(rate, config.unemploymentRange[0], config.unemploymentRange[1])),
      unemploymentChange1y: column(meta.start.unemploymentChange1y),
      housePriceChange1y: column(meta.start.housePriceChange1y).map((growth) => clamp(growth, growthLow, growthHigh)),
      incomeGrowth: column(meta.start.personalIncomeGrowth).map((growth) => clamp(growth, growthLow, growthHigh)),
      laborForce: column(meta.start.laborForce),
      population,
      populationGrowth,
      personalIncome: column(meta.start.personalIncome),
    },
    nationalPopulationGrowth: people > 0 ? growing / people : 0,
    at: {
      unemployment: variable('unemployment').nationalAt,
      income: variable('income').nationalAt,
      housePrices: variable('housePrices').nationalAt,
      commercialRealEstate: macro.layout.at.crePriceIndex,
      deposits: seriesAt('bankDeposits', 'the regional economy'),
    },
  };
}
