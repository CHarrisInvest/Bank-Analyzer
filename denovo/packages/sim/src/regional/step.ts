/**
 * A month of the regional economy (04_macro_economy.md §4), run after the national one:
 *
 *   county figure = intercept + response × national figure + sector drivers + area term + own term
 *
 * for unemployment (the rate), personal income and house prices (their growth). Commercial
 * property, population, employment and deposits have no county history to estimate from and
 * follow from those three by the rules in `macro/regional.json`.
 *
 * Random draws come from one generator in a fixed order: for each of the three variables its
 * areas then its counties, then commercial property, deposits and population by county. Without
 * a generator nothing is drawn and every term only fades. What a storm does to a county's jobs and
 * income is added to its own terms, and fades as they do.
 */
import { exp, log } from '../core/dmath';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { past, type MacroModel, type MacroState } from '../macro/state';
import type { Jolt } from '../shocks/effects';
import { TERM_AT, TERM_VARIABLES, YEARLY_SERIES, type RegionalModel, type VariableModel } from './model';
import { driverOf, employmentOf, GROWTH_AT, sectorEffect, YEARLY_AT, type RegionalState } from './state';

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const ROOT_12 = Math.sqrt(MONTHS_PER_YEAR);

/** This month's growth of a national series, at a yearly rate. */
function nationalGrowth(macro: MacroModel, national: MacroState, series: number): number {
  const now = national.values[series] as number;
  const before = past(macro.layout, national, series, 1);
  return now > 0 && before > 0 ? MONTHS_PER_YEAR * log(now / before) : 0;
}

export function stepRegional(model: RegionalModel, macro: MacroModel, state: RegionalState, national: MacroState, rng: Rng | null, jolt: Jolt | null = null): void {
  const { count, areaCount, areaOf, config } = model;
  const draw = rng ? () => rng.normal() : () => 0;
  model.sectors.forEach((sector, k) => {
    state.drivers[k] = driverOf(model, macro, national, sector);
  });
  const drivers = state.drivers;

  const nationalRate = national.values[model.at.unemployment] as number;
  const nationalIncome = nationalGrowth(macro, national, model.at.income);
  const nationalHouse = nationalGrowth(macro, national, model.at.housePrices);
  const nationalCre = nationalGrowth(macro, national, model.at.commercialRealEstate);
  const nationalDeposits = nationalGrowth(macro, national, model.at.deposits);
  const nationalOf = [nationalRate, nationalIncome, nationalHouse];

  // ---- The three fitted variables ----
  // What a county's own term adds this month: the term itself, or the change in a departure of the level.
  const own = new Float64Array(TERM_VARIABLES.length * count);
  for (let v = 0; v < TERM_VARIABLES.length; v++) {
    const variable = model.variables[v] as VariableModel;
    for (let a = 0; a < areaCount; a++) {
      const i = v * areaCount + a;
      state.areaTerm[i] = variable.areaPersistence * (state.areaTerm[i] as number) + (variable.areaShock[a] as number) * draw();
      if (v === TERM_AT.housePrices) {
        // House prices that have run ahead of the nation's path are pulled back toward it, and the level they have reached is kept.
        state.areaTerm[i] = (state.areaTerm[i] as number) - (config.housePrices.levelReversionPerYear / MONTHS_PER_YEAR) * (state.housingLevel[a] as number);
        state.housingLevel[a] = (state.housingLevel[a] as number) + (state.areaTerm[i] as number) / MONTHS_PER_YEAR;
      }
    }
    const struck = jolt?.[v];
    for (let c = 0; c < count; c++) {
      const i = v * count + c;
      const before = state.countyTerm[i] as number;
      let now = variable.countyPersistence * before + (variable.countyShock[c] as number) * draw();
      if (struck && struck[c]) now += struck[c] as number;
      state.countyTerm[i] = now;
      own[i] = variable.countyKind === 'deviation' ? MONTHS_PER_YEAR * (now - before) : now;
    }
  }
  const fitted = (v: number, c: number) => {
    const variable = model.variables[v] as VariableModel;
    return (variable.alpha[c] as number) + (variable.beta[c] as number) * (nationalOf[v] as number) + sectorEffect(model, drivers, v, c);
  };

  const [lowRate, highRate] = config.unemploymentRange;
  const U = TERM_AT.unemployment;
  const I = TERM_AT.income;
  const H = TERM_AT.housePrices;
  const cre = config.commercialRealEstate;
  const people = config.population;
  const creShock = cre.deviation.sd * Math.sqrt(1 - cre.deviation.persistence * cre.deviation.persistence);
  const depositShock = config.deposits.deviation.sd * Math.sqrt(1 - config.deposits.deviation.persistence * config.deposits.deviation.persistence);
  const reversion = people.trendReversionPerYear / MONTHS_PER_YEAR;
  const employmentBefore = new Float64Array(count);
  const systematicIncome = new Float64Array(count);
  const growth = state.growth;

  for (let c = 0; c < count; c++) {
    const area = areaOf[c] as number;
    employmentBefore[c] = employmentOf(model, state.population[c] as number, state.unemployment[c] as number, c);

    const normal = fitted(U, c);
    state.unemployment[c] = clamp(normal + (state.areaTerm[U * areaCount + area] as number) + (own[U * count + c] as number), lowRate, highRate);

    const shared = fitted(I, c) + (state.areaTerm[I * areaCount + area] as number);
    systematicIncome[c] = shared;
    const income = shared + (own[I * count + c] as number);
    growth[GROWTH_AT.income * count + c] = income;
    state.personalIncome[c] = (state.personalIncome[c] as number) * exp(income / MONTHS_PER_YEAR);

    const housingTerm = state.areaTerm[H * areaCount + area] as number;
    const house = fitted(H, c) + housingTerm + (own[H * count + c] as number);
    growth[GROWTH_AT.housePrices * count + c] = house;
    state.housePriceIndex[c] = (state.housePriceIndex[c] as number) * exp(house / MONTHS_PER_YEAR);
  }

  // ---- Commercial property: the national index by the county's response, the area's housing term in part, and a departure of its own ----
  for (let c = 0; c < count; c++) {
    const before = state.creDeviation[c] as number;
    const now = cre.deviation.persistence * before + creShock * draw();
    state.creDeviation[c] = now;
    const housingTerm = state.areaTerm[H * areaCount + (areaOf[c] as number)] as number;
    const property = (model.creBeta[c] as number) * nationalCre + cre.housingTermShare * housingTerm + MONTHS_PER_YEAR * (now - before);
    growth[GROWTH_AT.commercialRealEstate * count + c] = property;
    state.crePriceIndex[c] = (state.crePriceIndex[c] as number) * exp(property / MONTHS_PER_YEAR);
  }

  // ---- Deposits' own departure, drawn here so the order of draws does not depend on population ----
  const depositChange = new Float64Array(count);
  for (let c = 0; c < count; c++) {
    const before = state.depositDeviation[c] as number;
    const now = config.deposits.deviation.persistence * before + depositShock * draw();
    state.depositDeviation[c] = now;
    depositChange[c] = MONTHS_PER_YEAR * (now - before);
  }

  // ---- Population: a trend that drifts to the nation's, people leaving where jobs are scarce and arriving where housing is in demand ----
  let total = 0;
  let grown = 0;
  for (let c = 0; c < count; c++) {
    const trend = (state.populationTrend[c] as number) + reversion * (people.longRunGrowth - (state.populationTrend[c] as number));
    state.populationTrend[c] = clamp(trend, people.trendRange[0], people.trendRange[1]);
    const excess = (state.unemployment[c] as number) - ((model.variables[U] as VariableModel).alpha[c] as number) - ((model.variables[U] as VariableModel).beta[c] as number) * nationalRate;
    const housingTerm = state.areaTerm[H * areaCount + (areaOf[c] as number)] as number;
    const moving = (state.populationTrend[c] as number) - people.perPointOfExcessUnemployment * excess + people.perPointOfHousingTerm * housingTerm + people.noiseSd * ROOT_12 * draw();
    growth[GROWTH_AT.population * count + c] = moving;
    const before = state.population[c] as number;
    total += before;
    grown += before * moving;
    state.population[c] = before * exp(moving / MONTHS_PER_YEAR);
  }
  state.nationalPopulationGrowth = total > 0 ? grown / total : 0;

  // ---- Employment follows from population and unemployment; deposits from the nation's, income and population ----
  const { incomeElasticity, populationElasticity } = config.deposits;
  const ringAt = state.ringAt;
  for (let c = 0; c < count; c++) {
    const employment = employmentOf(model, state.population[c] as number, state.unemployment[c] as number, c);
    const before = employmentBefore[c] as number;
    growth[GROWTH_AT.employment * count + c] = employment > 0 && before > 0 ? MONTHS_PER_YEAR * log(employment / before) : 0;

    const deposits =
      nationalDeposits +
      incomeElasticity * ((systematicIncome[c] as number) - nationalIncome) +
      populationElasticity * ((growth[GROWTH_AT.population * count + c] as number) - state.nationalPopulationGrowth) +
      (depositChange[c] as number);
    growth[GROWTH_AT.deposits * count + c] = deposits;
    state.depositIndex[c] = (state.depositIndex[c] as number) * exp(deposits / MONTHS_PER_YEAR);

    // The change over twelve months, then this month end takes the oldest place in the year kept.
    const levels: readonly number[] = [state.unemployment[c] as number, state.personalIncome[c] as number, state.housePriceIndex[c] as number, state.crePriceIndex[c] as number, state.population[c] as number, employment, state.depositIndex[c] as number];
    for (let s = 0; s < YEARLY_SERIES.length; s++) {
      const slot = (s * MONTHS_PER_YEAR + ringAt) * count + c;
      const yearAgo = state.ring[slot] as number;
      const level = levels[s] as number;
      state.change12m[s * count + c] = s === YEARLY_AT.unemployment ? level - yearAgo : yearAgo > 0 ? level / yearAgo - 1 : 0;
      state.ring[slot] = level;
    }
  }
  state.ringAt = (ringAt + 1) % MONTHS_PER_YEAR;
}
