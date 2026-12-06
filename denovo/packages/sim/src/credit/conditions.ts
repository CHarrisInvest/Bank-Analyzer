/**
 * What the credit model reads of the economy each month (07_lending_and_credit.md §7.1): the
 * drivers of default for the nation and for a county, the factors lenders share beyond them,
 * and both brought together as the conditions one bank's loans meet.
 *
 * The drivers are read through a `SeriesSource`, so the same code serves the game's economy, a
 * path of it (a forecast scenario) and the published history the calibration replays.
 */
import { DRIVERS, DRIVER_AT, COLLATERAL_AT, type CreditModel } from './model';
import { expm1 } from '../core/dmath';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import type { MacroPath } from '../macro/path';
import { past, type MacroModel, type MacroState } from '../macro/state';
import { TERM_AT, type RegionalModel } from '../regional/model';
import { GROWTH_AT, YEARLY_AT, type RegionalState } from '../regional/state';

/** The series the drivers are made from. Commercial real estate has one for each property type after `PROPERTY`, which is their average. */
export const SERIES = { unemployment: 0, naturalUnemployment: 1, housePrices: 2, prime: 3, vehiclePrices: 4, farmPrices: 5, property: 6 } as const;

export interface SeriesSource {
  /** A series' value `monthsAgo` months before the month in hand. Property type `t` is `SERIES.property + 1 + t`. */
  value(series: number, monthsAgo: number): number;
}

/** The drivers of default in one place, and the month's growth in the value of each kind of collateral there. */
export interface Drivers {
  /** In `CREDIT_DRIVERS` order, but for commercial real estate, which is by property type. */
  readonly values: Float64Array;
  /** Growth of commercial property prices over twelve months: each property type, then their average. */
  readonly property: Float64Array;
  /** The month's growth of each index of `COLLATERAL_INDEXES`, but for commercial real estate. */
  readonly growth: Float64Array;
  /** The month's growth of commercial property prices: each property type, then their average. */
  readonly propertyGrowth: Float64Array;
}

export function createDrivers(model: CreditModel): Drivers {
  const types = model.propertyTypes.length + 1;
  return { values: new Float64Array(DRIVERS), property: new Float64Array(types), growth: new Float64Array(Object.keys(COLLATERAL_AT).length), propertyGrowth: new Float64Array(types) };
}

const change = (source: SeriesSource, series: number, months: number) => {
  const before = source.value(series, months);
  return before > 0 ? source.value(series, 0) / before - 1 : 0;
};

/** The nation's drivers for the month in hand. */
export function nationalDrivers(model: CreditModel, source: SeriesSource, out: Drivers): Drivers {
  const { drivers } = model.config;
  const unemployment = source.value(SERIES.unemployment, 0);
  out.values[DRIVER_AT.unemploymentChange] = unemployment - source.value(SERIES.unemployment, MONTHS_PER_YEAR);
  out.values[DRIVER_AT.unemploymentGap] = unemployment - source.value(SERIES.naturalUnemployment, 0);
  out.values[DRIVER_AT.housePrices] = change(source, SERIES.housePrices, MONTHS_PER_YEAR);
  out.values[DRIVER_AT.commercialRealEstate] = 0;
  out.values[DRIVER_AT.rateRise] = Math.max(0, source.value(SERIES.prime, 0) - source.value(SERIES.prime, drivers.rateRiseMonths));
  out.values[DRIVER_AT.vehiclePrices] = change(source, SERIES.vehiclePrices, MONTHS_PER_YEAR);
  out.values[DRIVER_AT.farmPrices] = change(source, SERIES.farmPrices, drivers.farmMonths);
  const types = model.propertyTypes.length;
  for (let t = 0; t <= types; t++) {
    const series = t === types ? SERIES.property : SERIES.property + 1 + t;
    out.property[t] = change(source, series, MONTHS_PER_YEAR);
    out.propertyGrowth[t] = change(source, series, 1);
  }
  out.growth[COLLATERAL_AT.housePrices] = change(source, SERIES.housePrices, 1);
  out.growth[COLLATERAL_AT.commercialRealEstate] = 0;
  out.growth[COLLATERAL_AT.vehiclePrices] = change(source, SERIES.vehiclePrices, 1);
  out.growth[COLLATERAL_AT.farmPrices] = change(source, SERIES.farmPrices, 1);
  return out;
}

/** Where the national economy keeps each series the drivers read. */
function macroPositions(model: CreditModel, macro: MacroModel): number[] {
  const { layout } = macro;
  const named = (name: string) => {
    const at = layout.index[name];
    if (at === undefined) throw new RangeError(`the national economy has no series "${name}", which the credit model reads`);
    return at;
  };
  const positions: number[] = [];
  positions[SERIES.unemployment] = layout.at.unemploymentRate;
  positions[SERIES.naturalUnemployment] = layout.at.nairu;
  positions[SERIES.housePrices] = layout.at.housePriceIndex;
  positions[SERIES.prime] = layout.at.primeRate;
  positions[SERIES.vehiclePrices] = named('usedVehiclePriceIndex');
  positions[SERIES.farmPrices] = named('farmPriceIndex');
  positions[SERIES.property] = layout.at.crePriceIndex;
  model.propertyTypes.forEach((_, t) => (positions[SERIES.property + 1 + t] = layout.crePriceAt[t] as number));
  return positions;
}

/** The game's own economy as it stands. */
export function macroSource(model: CreditModel, macro: MacroModel, state: MacroState): SeriesSource {
  const positions = macroPositions(model, macro);
  return { value: (series, monthsAgo) => past(macro.layout, state, positions[series] as number, monthsAgo) };
}

/**
 * A path of the economy `ahead` months after the game's own month (0 is the month after it),
 * with the game's economy before that. `next` is the row of the path that is the month after
 * the game's: 0 for a path made this month. Past its end the path stays where it ended.
 */
export function pathSource(model: CreditModel, macro: MacroModel, state: MacroState, path: MacroPath, ahead: number, next = 0): SeriesSource {
  return pathSources(model, macro, state, path, next)(ahead);
}

/** `pathSource` for one month ahead after another of the same path. */
export function pathSources(model: CreditModel, macro: MacroModel, state: MacroState, path: MacroPath, next = 0): (ahead: number) => SeriesSource {
  const positions = macroPositions(model, macro);
  const { count } = macro.layout;
  const last = path.months - 1;
  return (ahead) => ({
    value: (series, monthsAgo) => {
      const back = monthsAgo - ahead;
      return back > 0 ? past(macro.layout, state, positions[series] as number, back - 1) : (path.values[Math.min(last, next - back) * count + (positions[series] as number)] as number);
    },
  });
}

/** The drivers in one county, from the nation's and the county's own economy. */
export function countyDrivers(model: CreditModel, regional: RegionalModel, state: RegionalState, national: Drivers, naturalUnemployment: number, county: number, out: Drivers): Drivers {
  const { count } = regional;
  const unemployment = regional.variables[TERM_AT.unemployment];
  if (!unemployment) throw new RangeError('the regional data does not describe unemployment');
  out.values.set(national.values);
  out.growth.set(national.growth);
  out.values[DRIVER_AT.unemploymentChange] = state.change12m[YEARLY_AT.unemployment * count + county] as number;
  // The county's own gap: its rate against what it runs at when the nation is at its natural rate. Held near the nation's, so that a county whose rate the data explains badly is not taken for one in a slump.
  const natural = (unemployment.alpha[county] as number) + (unemployment.beta[county] as number) * naturalUnemployment;
  const gap = (state.unemployment[county] as number) - natural;
  const nationalGap = national.values[DRIVER_AT.unemploymentGap] as number;
  const limit = model.config.drivers.localLimit;
  out.values[DRIVER_AT.unemploymentGap] = Math.max(nationalGap - limit, Math.min(nationalGap + limit, gap));
  out.values[DRIVER_AT.housePrices] = state.change12m[YEARLY_AT.housePrices * count + county] as number;
  out.growth[COLLATERAL_AT.housePrices] = expm1((state.growth[GROWTH_AT.housePrices * count + county] as number) / MONTHS_PER_YEAR);
  // Commercial property: each type's national change, moved by how the county's property stands against the nation's.
  const types = model.propertyTypes.length;
  const beyond = (state.change12m[YEARLY_AT.commercialRealEstate * count + county] as number) - (national.property[types] as number);
  const beyondMonth = expm1((state.growth[GROWTH_AT.commercialRealEstate * count + county] as number) / MONTHS_PER_YEAR) - (national.propertyGrowth[types] as number);
  for (let t = 0; t <= types; t++) {
    out.property[t] = (national.property[t] as number) + beyond;
    out.propertyGrowth[t] = (national.propertyGrowth[t] as number) + beyondMonth;
  }
  return out;
}

/** `limit` × tanh(`sum` / `limit`): the sum itself near nothing, and never past the limit. */
export function limited(sum: number, limit: number): number {
  const twice = expm1((2 * sum) / limit);
  return twice === Number.POSITIVE_INFINITY ? limit : (limit * twice) / (twice + 2);
}

/**
 * What a product's default model makes of a place's drivers: each driver times its coefficient,
 * summed, and held smoothly inside the model's limit. The product's own sharpness then
 * multiplies it.
 */
export function cycleOf(model: CreditModel, product: number, drivers: Drivers): number {
  const m = model.modelOf[product] as number;
  const base = m * DRIVERS;
  let sum = 0;
  for (let d = 0; d < DRIVERS; d++) {
    const value = d === DRIVER_AT.commercialRealEstate ? (drivers.property[model.propertyType[product] as number] as number) : (drivers.values[d] as number);
    sum += (model.coefficients[base + d] as number) * value;
  }
  return limited(sum, model.limit[m] as number);
}

/** The month's growth in the value of a product's collateral in a place; the product's ordinary growth where no index is followed. */
export function collateralGrowth(model: CreditModel, product: number, drivers: Drivers): number {
  const index = model.collateral[product] as number;
  if (index < 0) return 0;
  return index === COLLATERAL_AT.commercialRealEstate ? (drivers.propertyGrowth[model.propertyType[product] as number] as number) : (drivers.growth[index] as number);
}

/** The factors lenders share beyond the drivers (07 §7.1), and where the bank's own counties stood against the nation when they were last seen. */
export interface CreditState {
  /** By default model: the nation's factor, in the logit. */
  factor: number[];
  /** By area of the regional economy: the area's factor; null in a game without counties. */
  area: Float32Array | null;
  /** By loan product: what the bank's counties added to the nation's drivers when last seen. A projection, which carries no counties, lets it fade. */
  local: number[];
}

export function createCreditState(model: CreditModel, areas: number | null): CreditState {
  return { factor: model.pdModels.map(() => 0), area: areas === null ? null : new Float32Array(areas), local: new Array<number>(model.products).fill(0) };
}

export function creditStateProblem(model: CreditModel, state: CreditState, areas: number | null): string | null {
  if (state.factor.length !== model.pdModels.length) return `the credit factors are for ${state.factor.length} default models and the engine has ${model.pdModels.length}`;
  if (state.local.length !== model.products) return `the bank's local credit conditions are for ${state.local.length} loan products and the engine has ${model.products}`;
  if ((state.area?.length ?? null) !== areas) return 'the area credit factors do not match the regional economy';
  return null;
}

/**
 * A month of the factors: each keeps part of itself and takes a new shock. The nation's and the
 * areas' draw from generators of their own, so that a game with counties and one without share
 * the nation's. Without them (a projection, or an economy made to follow a path) the factors
 * only fade; `projection` also fades what the bank's counties last added to the nation's drivers.
 */
export function stepCredit(model: CreditModel, state: CreditState, rng: { readonly nation: Rng; readonly areas: Rng } | null, projection: boolean): void {
  for (let m = 0; m < state.factor.length; m++) {
    const keep = model.factorCarryOver[m] as number;
    const shock = rng ? (model.factorSd[m] as number) * Math.sqrt(1 - keep * keep) * rng.nation.normal() : 0;
    state.factor[m] = keep * (state.factor[m] as number) + shock;
  }
  const { area } = state;
  const { sd, carryOver } = model.config.areaFactor;
  if (area) {
    const size = sd * Math.sqrt(1 - carryOver * carryOver);
    for (let a = 0; a < area.length; a++) area[a] = carryOver * (area[a] as number) + (rng ? size * rng.areas.normal() : 0);
  }
  if (projection) {
    const fade = model.config.drivers.localCarryOver;
    for (let p = 0; p < state.local.length; p++) state.local[p] = fade * (state.local[p] as number);
  }
}

/** The conditions one bank's loans meet this month, by loan product. */
export interface BookConditions {
  /** What the product's default model makes of the economy where the bank lends, with the factors. */
  readonly cycle: Float64Array;
  /** How much more sharply the bank's loans of the product answer, for its concentration. */
  readonly amplify: Float64Array;
  /** The month's growth in the value of the product's collateral. */
  readonly growth: Float64Array;
  /** 0 in ordinary times to 1 in a severe recession: how hard lines are drawn on before default. */
  stress: number;
}

export function createBookConditions(model: CreditModel): BookConditions {
  return { cycle: new Float64Array(model.products), amplify: new Float64Array(model.products).fill(1), growth: Float64Array.from(model.trend), stress: 0 };
}

/** Ordinary times: no drivers, no factors, collateral growing at its ordinary pace. What a game with a frozen economy runs on. */
export function ordinaryConditions(model: CreditModel, out: BookConditions): BookConditions {
  out.cycle.fill(0);
  out.amplify.fill(1);
  out.growth.set(model.trend);
  out.stress = 0;
  return out;
}

/** How hard lines are drawn on, from the unemployment gap. */
export function stressOf(model: CreditModel, drivers: Drivers): number {
  return Math.max(0, Math.min(1, (drivers.values[DRIVER_AT.unemploymentGap] as number) / model.config.exposure.stressAtGap));
}

/** A bank that meets the nation's conditions everywhere: the drivers as given, and each model's national factor. */
export function nationalConditions(model: CreditModel, drivers: Drivers, factor: readonly number[] | null, out: BookConditions): BookConditions {
  for (let p = 0; p < model.products; p++) {
    out.cycle[p] = cycleOf(model, p, drivers) + (factor ? (factor[model.modelOf[p] as number] as number) : 0);
    out.growth[p] = collateralGrowth(model, p, drivers);
  }
  out.stress = stressOf(model, drivers);
  return out;
}

/** How much more sharply a bank answers to the cycle for its commercial real estate, as multiples of total capital (07 §7.4). */
export function concentrationMultiple(model: CreditModel, commercialRealEstateOfCapital: number, constructionOfCapital: number): number {
  const c = model.config.concentration;
  const past = Math.max(commercialRealEstateOfCapital / c.commercialRealEstate.ofCapital, constructionOfCapital / c.construction.ofCapital) - 1;
  return Math.min(c.highest, 1 + c.perMultiple * Math.max(0, past));
}
