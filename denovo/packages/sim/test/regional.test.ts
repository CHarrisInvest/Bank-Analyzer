import { capitalConfig, coaConfig, cohortsConfig, depositProducts, gameConfig, liquidityConfig, loanProducts, macroModelConfig, newGameConfig, officesConfig, opexConfig, outlookConfig, playerDefaults, regionalModelConfig, industryConfig, marketStructureConfig, marketDynamicsConfig, securitiesConfig, standinConfig, taxConfig, creditConfig, funnelConfig, prepaymentConfig, materialConfig, workoutsConfig, statesConfig, salesConfig, programsConfig, policiesConfig, tiersConfig, type RegionalModelConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  buildMacroModel,
  buildRegionalModel,
  countyEconomy,
  countyHazards,
  createEngine,
  createMacroState,
  createRegionalState,
  derivedRng,
  disasterTable,
  employmentOf,
  GROWTH_AT,
  hazardProbability,
  hazardYearlyProbability,
  money,
  packSave,
  parseSeed,
  readSaveHeader, SAVE_VERSION,
  regionalTable,
  SaveError,
  stepNational,
  stepRegional,
  TERM_VARIABLES,
  YEARLY_AT,
  type BankConfig,
  type GameState,
  type MacroState,
  type NewGameSetup,
  type RegionalState,
} from '../src/index';
import { fixtureAssets, macroFixture } from './macro-fixture';
import { AREA_OF, COUNTIES, regionalAssets, regionalFixture, START_UNEMPLOYMENT, UNEMPLOYMENT_ALPHA, UNEMPLOYMENT_BETA } from './regional-fixture';

const macro = buildMacroModel(macroModelConfig, outlookConfig);
const model = buildRegionalModel(regionalModelConfig, regionalFixture(), macro);
const U = 0;
const AREAS = 4;
const nationalRate = 0.042;

/** The nation and its counties played together for some months; without a seed nothing is random. */
function played(months: number, seed: string | null = null, config: RegionalModelConfig = regionalModelConfig): { national: MacroState; counties: RegionalState } {
  const built = config === regionalModelConfig ? model : buildRegionalModel(config, regionalFixture(), macro);
  const national = createMacroState(macro, macroFixture(), 'historical');
  const counties = createRegionalState(built, macro, national);
  const master = seed === null ? null : parseSeed(seed);
  for (let month = 0; month < months; month++) {
    stepNational(macro, national, { month, monthOfYear: ((6 + month) % 12) + 1, rng: master === null ? null : derivedRng(master, 'macro', 0, month) });
    stepRegional(built, macro, counties, national, master === null ? null : derivedRng(master, 'regional', 0, month));
  }
  return { national, counties };
}

describe('the regional model', () => {
  it('joins the data to the config: responses, sectors with their drivers, hazards', () => {
    expect(model.count).toBe(COUNTIES);
    expect(model.areaCount).toBe(AREAS);
    expect(Array.from(model.areaOf)).toEqual(AREA_OF);
    expect(model.variables.map((variable) => variable.id)).toEqual([...TERM_VARIABLES]);
    expect(Array.from(model.variables[U]?.beta ?? [])).toEqual(UNEMPLOYMENT_BETA);
    const energy = model.sectors.find((sector) => sector.id === 'energy');
    expect(energy?.driver?.series).toBe('oilPrice');
    expect(energy?.sensitivity[1]).toBe(regionalModelConfig.sectors[0]?.sensitivity.income);
    // No driver: the sector acts only through the county's response to the nation.
    expect(model.sectors.find((sector) => sector.id === 'government')?.driver).toBeNull();
    // Commercial property responds to the nation part of the way house prices do.
    expect(model.creBeta[1]).toBeCloseTo(1 + regionalModelConfig.commercialRealEstate.housingResponseShare * 0.6, 12);
  });

  it('turns a term\'s yearly figure into a monthly one that keeps its standing size', () => {
    const variable = model.variables[U];
    // Yearly 0.012 × the county factor 0.6, and a monthly shock that keeps that size at a carry-over of 0.959.
    expect(variable?.countySd[0]).toBeCloseTo(0.0072, 12);
    expect(variable?.countyShock[0]).toBeCloseTo(0.0072 * Math.sqrt(1 - 0.959 ** 2), 12);
    expect(variable?.areaSd[1]).toBeCloseTo(0.009 * 0.88, 12);
  });

  it('says what is wrong with data or config it cannot use', () => {
    expect(() => buildRegionalModel(regionalModelConfig, regionalFixture({ without: ['incomeBeta'] }), macro)).toThrow(/no column "incomeBeta"/);
    expect(() => buildRegionalModel(regionalModelConfig, regionalFixture({ columns: { area: [0, 0, 0, 1, 1, 2, 3, 9] } }), macro)).toThrow(/names an area/);
    expect(() => buildRegionalModel(regionalModelConfig, regionalFixture({ columns: { hurricaneSeason: [0, 0, 0, 0, 0, 0, 0, 5] } }), macro)).toThrow(/season of hurricane/);
    const config = (change: (config: RegionalModelConfig) => RegionalModelConfig) => change(structuredClone(regionalModelConfig));
    expect(() => buildRegionalModel(config((c) => ({ ...c, sectors: c.sectors.map((s, i) => (i === 0 ? { ...s, id: 'shipping' } : s)) })), regionalFixture(), macro)).toThrow(/no sector "shipping"/);
    expect(() => buildRegionalModel(config((c) => ({ ...c, sectors: c.sectors.map((s, i) => (i === 0 ? { ...s, driver: { ...s.driver, series: 'coalPrice' } } : s)) })), regionalFixture(), macro)).toThrow(/no series "coalPrice"/);
    expect(() => buildRegionalModel(config((c) => ({ ...c, hazards: { ...c.hazards, tailShape: { ...c.hazards.tailShape, locusts: 1.5 } } })), regionalFixture(), macro)).toThrow(/unknown hazard "locusts"/);
    const { hail: _hail, ...withoutHail } = regionalModelConfig.hazards.tailShape;
    void _hail;
    expect(() => buildRegionalModel(config((c) => ({ ...c, hazards: { ...c.hazards, tailShape: withoutHail } })), regionalFixture(), macro)).toThrow(/no tail shape for the hazard "hail"/);
    expect(() => buildRegionalModel(regionalModelConfig, regionalFixture({ meta: (meta) => ({ ...meta, variables: meta.variables.map((v) => (v.id === 'income' ? { ...v, national: 'householdIncome' } : v)) }) }), macro)).toThrow(/no series "householdIncome"/);
  });
});

describe('the regional economy at the start', () => {
  const national = createMacroState(macro, macroFixture(), 'historical');
  const counties = createRegionalState(model, macro, national);

  it('stands where the data leaves each county', () => {
    expect(Array.from(counties.unemployment)).toEqual(START_UNEMPLOYMENT);
    expect(counties.population[1]).toBe(120_000);
    expect(counties.personalIncome[0]).toBe(6e9);
    expect(Array.from(counties.housePriceIndex)).toEqual(Array.from({ length: COUNTIES }, () => 100));
    expect(counties.drivers).toHaveLength(model.sectors.length);
  });

  it('splits what the nation does not explain of each rate between the area and the county', () => {
    for (let c = 0; c < COUNTIES; c++) {
      const explained = (UNEMPLOYMENT_ALPHA[c] as number) + (UNEMPLOYMENT_BETA[c] as number) * nationalRate;
      const sectors = model.sectors.reduce((sum, sector, k) => sum + (sector.sensitivity[U] as number) * ((sector.share[c] as number) - sector.nationalShare) * (counties.drivers[k] as number), 0);
      const terms = (counties.areaTerm[U * AREAS + (AREA_OF[c] as number)] as number) + (counties.countyTerm[U * COUNTIES + c] as number);
      expect(explained + sectors + terms).toBeCloseTo(START_UNEMPLOYMENT[c] as number, 12);
    }
    // Equal labor forces: an area's term is the plain average of its counties', so their own parts cancel.
    expect((counties.countyTerm[U * COUNTIES + 3] as number) + (counties.countyTerm[U * COUNTIES + 4] as number)).toBeCloseTo(0, 12);
    // A county alone in its area has nothing of its own: all of it is the area's.
    expect(counties.countyTerm[U * COUNTIES + 5]).toBeCloseTo(0, 12);
  });

  it('carries a year of history drawn back from the data, so the first twelve-month changes continue it', () => {
    const table = regionalTable(model, counties);
    expect(table.unemploymentChange[0]).toBeCloseTo(0.004, 6);
    expect(table.change.housePrices[5]).toBeCloseTo(0.06, 6);
    expect(table.change.income[2]).toBeCloseTo(0.04, 6);
    expect(table.change.population[6]).toBeCloseTo(-0.01, 6);
    // Play a month with nothing happening: the change is still over twelve months, not thirteen.
    const { counties: later } = played(1);
    const slot = (YEARLY_AT.population * 12 + 0) * COUNTIES + 1;
    // The oldest month end kept at the start was eleven months before it.
    expect(counties.ring[slot]).toBeCloseTo(120_000 / 1.015 ** (11 / 12), 0);
    expect(later.ringAt).toBe(1);
    expect(later.ring[slot]).toBeCloseTo(later.population[1] as number, 0);
  });

  it('starts an area\'s house prices with part of last year\'s growth beyond what the nation explains, inside a limit', () => {
    const H = 2;
    const limit = regionalModelConfig.housePrices.startLimit;
    for (let a = 0; a < AREAS; a++) expect(Math.abs(counties.areaTerm[H * AREAS + a] as number)).toBeLessThanOrEqual(limit);
    // Area 2 is county 5 alone: 6% last year against the nation's 1.6% at a response of 1.4.
    const beyond = 0.06 - 0 - 1.4 * (332.34 / (332.34 / 1.0162) - 1);
    expect(counties.areaTerm[H * AREAS + 2]).toBeCloseTo(Math.min(limit, regionalModelConfig.housePrices.startMomentum * beyond), 6);
  });
});

describe('a month of the regional economy', () => {
  it('is the same for the same seed and different for another', () => {
    const a = played(24, 'COUNTIES-1').counties;
    const b = played(24, 'COUNTIES-1').counties;
    const c = played(24, 'COUNTIES-2').counties;
    expect(a).toEqual(b);
    expect(Array.from(a.unemployment)).not.toEqual(Array.from(c.unemployment));
  });

  it('only fades its terms when nothing is random, so each county settles at what the nation explains', () => {
    const start = played(0).counties;
    const one = played(1).counties;
    const variable = model.variables[U];
    expect(one.areaTerm[U * AREAS]).toBeCloseTo((start.areaTerm[U * AREAS] as number) * (variable?.areaPersistence ?? 0), 14);
    expect(one.countyTerm[U * COUNTIES]).toBeCloseTo((start.countyTerm[U * COUNTIES] as number) * (variable?.countyPersistence ?? 0), 14);
    const { national, counties } = played(360);
    const rate = national.values[model.at.unemployment] as number;
    for (let c = 0; c < COUNTIES; c++) {
      const sectors = model.sectors.reduce((sum, sector, k) => sum + (sector.sensitivity[U] as number) * ((sector.share[c] as number) - sector.nationalShare) * (counties.drivers[k] as number), 0);
      expect(counties.unemployment[c]).toBeCloseTo((UNEMPLOYMENT_ALPHA[c] as number) + (UNEMPLOYMENT_BETA[c] as number) * rate + sectors, 5);
    }
  });

  it('keeps the counties adding up to the nation once their starting gaps have faded', () => {
    const { national, counties } = played(360);
    const table = regionalTable(model, counties);
    // Responses average 1 and intercepts 0 over equal labor forces; what is left is the sectors' drivers.
    expect(Math.abs(table.nation.unemployment - (national.values[model.at.unemployment] as number))).toBeLessThan(0.001);
  });

  it('moves a county more than the nation where its response is above 1, and less where below', () => {
    // A national rate four points higher, and nothing else changed.
    const national = createMacroState(macro, macroFixture(), 'historical');
    const counties = createRegionalState(model, macro, national);
    stepRegional(model, macro, counties, national, null);
    const before = Array.from(counties.unemployment);
    national.values[model.at.unemployment] = nationalRate + 0.04;
    stepRegional(model, macro, counties, national, null);
    const rise = (c: number) => (counties.unemployment[c] as number) - (before[c] as number);
    const fade = (c: number) => (counties.areaTerm[U * AREAS + (AREA_OF[c] as number)] as number) * (1 - 1 / 0.955) + (counties.countyTerm[U * COUNTIES + c] as number) * (1 - 1 / 0.959);
    expect(rise(0) - fade(0)).toBeCloseTo(1.4 * 0.04, 10);
    expect(rise(5) - fade(5)).toBeCloseTo(0.7 * 0.04, 10);
  });

  it('lets a sector\'s driver reach the counties that live on it', () => {
    // Oil at `multiple` times its level for the last twelve months, after a year where the data left it.
    const incomeWithOil = (multiple: number) => {
      const national = createMacroState(macro, macroFixture(), 'historical');
      const oil = macro.layout.index['oilPrice'] as number;
      for (let back = 0; back < 12; back++) national.history[(national.historyRows - 1 - back) * macro.layout.count + oil] = 84.81 * multiple;
      national.values[oil] = 84.81 * multiple;
      const counties = createRegionalState(model, macro, national);
      stepRegional(model, macro, counties, national, null);
      const income = (c: number) => counties.growth[GROWTH_AT.income * COUNTIES + c] as number;
      return { energy: income(0), other: income(1), driver: counties.drivers[0] as number };
    };
    const flat = incomeWithOil(1);
    const boom = incomeWithOil(1.5);
    const energy = model.sectors[0];
    const { mean = 0, sd = 1 } = energy?.driver ?? {};
    expect(flat.driver).toBeCloseTo((0 - mean) / sd, 9);
    expect(boom.driver).toBeCloseTo((Math.log(1.5) - mean) / sd, 9);
    // County 0 is 60% energy and county 1 has none: the boom separates them by that much of the sensitivity.
    const reach = (energy?.sensitivity[1] ?? 0) * (boom.driver - flat.driver);
    expect(boom.energy - flat.energy - (boom.other - flat.other)).toBeCloseTo(0.6 * reach, 10);
    expect(boom.energy - flat.energy).toBeGreaterThan(0.05);
    // A driver is held inside its limit however far the series moves.
    expect(incomeWithOil(20).driver).toBe(regionalModelConfig.driverLimit);
  });

  it('holds unemployment inside its limits and every level above zero through forty random years', () => {
    const { counties } = played(480, 'COUNTIES-LONG');
    const [low, high] = regionalModelConfig.unemploymentRange;
    for (let c = 0; c < COUNTIES; c++) {
      expect(counties.unemployment[c]).toBeGreaterThanOrEqual(low);
      expect(counties.unemployment[c]).toBeLessThanOrEqual(high);
      for (const level of [counties.population, counties.personalIncome, counties.housePriceIndex, counties.crePriceIndex, counties.depositIndex]) {
        expect(Number.isFinite(level[c])).toBe(true);
        expect(level[c]).toBeGreaterThan(0);
      }
    }
    // Income more than keeps pace with prices over forty years, and no county's runs away.
    for (let c = 0; c < COUNTIES; c++) {
      const multiple = (counties.personalIncome[c] as number) / (model.start.personalIncome[c] as number);
      expect(multiple).toBeGreaterThan(1.5);
      expect(multiple).toBeLessThan(40);
    }
  });

  it('pulls an area\'s house prices back toward the nation\'s path once they have run ahead', () => {
    const H = 2;
    const start = played(0).counties;
    const one = played(1).counties;
    const persistence = model.variables[H]?.areaPersistence ?? 0;
    const pull = regionalModelConfig.housePrices.levelReversionPerYear / 12;
    // Area 2 starts with growth beyond the nation's: the first month only fades it, and its prices move ahead.
    const first = (start.areaTerm[H * AREAS + 2] as number) * persistence;
    expect(first).toBeGreaterThan(0);
    expect(one.areaTerm[H * AREAS + 2]).toBeCloseTo(first, 14);
    expect(one.housingLevel[2]).toBeCloseTo(first / 12, 14);
    // From then on the level it has reached pulls its growth back.
    const two = played(2).counties;
    expect(two.areaTerm[H * AREAS + 2]).toBeCloseTo(first * persistence - pull * (one.housingLevel[2] as number), 14);
    // Left alone, growth turns negative for a while and the level returns to the path.
    const later = Array.from({ length: 12 }, (_, year) => played(60 * (year + 1)).counties);
    expect(Math.min(...later.map((counties) => counties.areaTerm[H * AREAS + 2] as number))).toBeLessThan(0);
    expect(Math.abs(later[11]?.housingLevel[2] ?? 1)).toBeLessThan(0.1 * Math.max(...later.map((counties) => Math.abs(counties.housingLevel[2] as number))));
  });

  it('makes employment follow from population and unemployment, and twelve-month changes from the levels', () => {
    const before = played(11, 'COUNTIES-3').counties;
    const { counties } = played(12, 'COUNTIES-3');
    for (let c = 0; c < COUNTIES; c++) {
      const now = employmentOf(model, counties.population[c] as number, counties.unemployment[c] as number, c);
      const then = employmentOf(model, before.population[c] as number, before.unemployment[c] as number, c);
      expect(counties.growth[GROWTH_AT.employment * COUNTIES + c]).toBeCloseTo(12 * Math.log(now / then), 9);
      // After twelve months the year-ago figure is the starting one.
      expect(counties.change12m[YEARLY_AT.unemployment * COUNTIES + c]).toBeCloseTo((counties.unemployment[c] as number) - (START_UNEMPLOYMENT[c] as number), 6);
      expect(counties.change12m[YEARLY_AT.housePrices * COUNTIES + c]).toBeCloseTo((counties.housePriceIndex[c] as number) / 100 - 1, 5);
    }
  });

  it('gives commercial property, population and deposits their rules', () => {
    const { national, counties } = played(1);
    const config = regionalModelConfig;
    // Nothing random: population grows at its trend, less for unemployment above what the nation explains, more with the area's housing.
    const c = 0;
    const excess = (counties.unemployment[c] as number) - (UNEMPLOYMENT_ALPHA[c] as number) - (UNEMPLOYMENT_BETA[c] as number) * (national.values[model.at.unemployment] as number);
    const housing = counties.areaTerm[2 * AREAS + 0] as number;
    expect(counties.growth[GROWTH_AT.population * COUNTIES + c]).toBeCloseTo((counties.populationTrend[c] as number) - config.population.perPointOfExcessUnemployment * excess + config.population.perPointOfHousingTerm * housing, 12);
    // The trend drifts toward the nation's.
    expect(counties.populationTrend[5]).toBeLessThan(0.02);
    expect(counties.populationTrend[6]).toBeGreaterThan(-0.01);
    // Deposits: every county shares the nation's growth; they differ by income and population.
    const deposits = (k: number) => counties.growth[GROWTH_AT.deposits * COUNTIES + k] as number;
    const people = (k: number) => counties.growth[GROWTH_AT.population * COUNTIES + k] as number;
    const income = (k: number) => counties.growth[GROWTH_AT.income * COUNTIES + k] as number;
    expect(deposits(5) - deposits(6)).toBeCloseTo(config.deposits.incomeElasticity * (income(5) - income(6)) + config.deposits.populationElasticity * (people(5) - people(6)), 12);
    expect(deposits(5)).not.toBe(deposits(6));
    // Commercial property: the national index by the county's response, and half the area's housing term.
    const property = (k: number) => counties.growth[GROWTH_AT.commercialRealEstate * COUNTIES + k] as number;
    const nationalCre = 12 * Math.log((national.values[model.at.commercialRealEstate] as number) / 315.105);
    expect(property(c)).toBeCloseTo((model.creBeta[c] as number) * nationalCre + config.commercialRealEstate.housingTermShare * housing, 9);
  });
});

describe('the chance of a disaster', () => {
  const hurricane = model.hazards.find((hazard) => hazard.id === 'hurricane');
  const hail = model.hazards.find((hazard) => hazard.id === 'hail');
  if (!hurricane || !hail) throw new Error('the fixture has hurricanes and hail');
  const threshold = regionalModelConfig.hazards.damagingLossShare;

  it('counts as damaging the share of events at or above the threshold, by a heavy-tailed law', () => {
    // County 1: two events a year, 0.1% of building value each on average.
    const shape = regionalModelConfig.hazards.tailShape['hurricane'] as number;
    const smallest = (0.001 * (shape - 1)) / shape;
    expect(hurricane.damagingPerYear[1]).toBeCloseTo(2 * Math.min(1, (smallest / threshold) ** shape), 9);
    expect(hurricane.damagingPerYear[1]).toBeLessThan(2);
    // No events, no chance.
    expect(hurricane.damagingPerYear[0]).toBe(0);
    // Hail: ten events a year and almost none of them damaging.
    expect(hail.damagingPerYear[0]).toBeGreaterThan(0);
    expect(hail.damagingPerYear[0]).toBeLessThan(0.05);
  });

  it('never counts more damaging events than events', () => {
    for (const hazard of model.hazards) for (let c = 0; c < COUNTIES; c++) expect(hazard.damagingPerYear[c]).toBeLessThanOrEqual(hazard.frequency[c] as number);
    // Every event of a hazard whose smallest loss is over the threshold is damaging.
    const severe = buildRegionalModel(regionalModelConfig, regionalFixture({ columns: { earthquakeLossRate: [0, 0, 0, 0.05, 0.05, 0, 0, 0.0002] } }), macro).hazards.find((hazard) => hazard.id === 'earthquake');
    expect(severe?.damagingPerYear[3]).toBe(0.05);
  });

  it('spreads a year\'s chance over the months of the county\'s season', () => {
    const rate = hurricane.damagingPerYear[1] as number;
    expect(hazardProbability(hurricane, 1, 9)).toBeCloseTo(1 - Math.exp(-rate * 0.37), 12);
    expect(hazardProbability(hurricane, 1, 2)).toBe(0);
    // The western Pacific has a chance in February.
    expect(hazardProbability(hurricane, 7, 2)).toBeGreaterThan(0);
    expect(hazardYearlyProbability(hurricane, 1)).toBeCloseTo(1 - Math.exp(-rate), 12);
    // The months together are the year: no event in any month is no event in the year.
    const noneAllYear = Array.from({ length: 12 }, (_, m) => 1 - hazardProbability(hurricane, 1, m + 1)).reduce((a, b) => a * b, 1);
    expect(1 - noneAllYear).toBeCloseTo(hazardYearlyProbability(hurricane, 1), 9);
  });

  it('lists every county\'s chances for a month, and one county\'s through the year', () => {
    const september = disasterTable(model, 9);
    expect(september.hazards.map((hazard) => hazard.id)).toEqual(model.hazards.map((hazard) => hazard.id));
    const row = september.hazards.find((hazard) => hazard.id === 'hurricane');
    expect(row?.month[1]).toBeCloseTo(hazardProbability(hurricane, 1, 9), 6);
    expect(row?.countiesInSeason).toBe(3);
    // Any hazard: at least the largest single one, at most their sum.
    expect(september.anyMonth[1]).toBeGreaterThanOrEqual(row?.month[1] ?? 1);
    expect(september.anyYear[1]).toBeGreaterThan(september.anyMonth[1] as number);
    expect(september.source[september.levels[7] as number]).toBe('assumed');
    expect(() => disasterTable(model, 13)).toThrow(/1 to 12/);
    const island = countyHazards(model, 7);
    expect(island.source).toBe('assumed');
    expect(island.hazards.find((hazard) => hazard.id === 'hurricane')?.season).toBe('Western Pacific, all year');
    expect(island.hazards.find((hazard) => hazard.id === 'hurricane')?.byMonth).toHaveLength(12);
    expect(() => countyHazards(model, 8)).toThrow(/no county 8/);
  });
});

describe('what is driving a county', () => {
  it('breaks each figure into the nation, the sectors, the area and the county, and they add up', () => {
    const { national, counties } = played(18, 'COUNTIES-4');
    for (const c of [0, 5, 7]) {
      const view = countyEconomy(model, macro, counties, national, c);
      for (const variable of view.variables) expect(variable.drivers.reduce((sum, driver) => sum + driver.amount, 0)).toBeCloseTo(variable.value, 10);
      const unemployment = view.variables.find((variable) => variable.id === 'unemployment');
      expect(unemployment?.value).toBe(counties.unemployment[c]);
      expect(unemployment?.response).toBe(UNEMPLOYMENT_BETA[c]);
      expect(Math.abs(unemployment?.drivers[0]?.amount ?? 0)).toBeGreaterThanOrEqual(Math.abs(unemployment?.drivers[1]?.amount ?? 0));
      expect(view.derived.map((row) => row.id)).toEqual(['commercialRealEstate', 'population', 'employment', 'deposits']);
    }
    const island = countyEconomy(model, macro, counties, national, 7);
    expect(island.variables[0]?.source).toBe('national');
    expect(island.variables[0]?.ownWeight).toBe(0);
    expect(island.area).toEqual({ kind: 'restOfState', ref: 0 });
    expect(island.sectors.find((sector) => sector.id === 'energy')?.driverSeries).toBe('oilPrice');
    expect(island.sectors.find((sector) => sector.id === 'government')?.driver).toBeNull();
    expect(() => countyEconomy(model, macro, counties, national, -1)).toThrow(/no county -1/);
  });
});

describe('a game with a regional economy', () => {
  const config: BankConfig = { coa: coaConfig, cohorts: cohortsConfig, loanProducts, depositProducts, securities: securitiesConfig, tiers: tiersConfig, credit: creditConfig, funnel: funnelConfig, prepayment: prepaymentConfig, material: materialConfig, workouts: workoutsConfig, states: statesConfig, sales: salesConfig, programs: programsConfig, policies: policiesConfig, standin: standinConfig, opex: opexConfig, tax: taxConfig, capital: capitalConfig, liquidity: liquidityConfig, player: playerDefaults, game: gameConfig, newGame: newGameConfig, macro: macroModelConfig, outlook: outlookConfig, regional: regionalModelConfig, industry: industryConfig, markets: marketStructureConfig, marketDynamics: marketDynamicsConfig, offices: officesConfig };
  const $ = money.fromDollars;
  const setup: NewGameSetup = { seed: 'REGION-1', bankName: 'Tidewater Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000) };
  const engine = createEngine(config, { checkInvariants: true, assets: regionalAssets() });
  const national = createEngine(config, { checkInvariants: true, assets: fixtureAssets() });
  const playedGame = (months: number, on = engine): GameState => {
    const state = on.newGame(setup);
    for (let month = 0; month < months; month++) on.advanceMonth(state);
    return state;
  };

  it('has counties when the engine is given regional data, and none when it is not', () => {
    expect(engine.regional?.count).toBe(COUNTIES);
    expect(engine.newGame(setup).regional?.unemployment).toHaveLength(COUNTIES);
    expect(national.regional).toBeNull();
    expect(national.newGame(setup).regional).toBeNull();
  });

  it('plays ten years with every invariant holding, the same way each time', () => {
    const a = playedGame(120);
    const b = playedGame(120);
    expect(engine.hash(a)).toBe(engine.hash(b));
    expect(a.status).toBe('active');
    expect(Array.from(a.regional?.unemployment ?? [])).not.toEqual(START_UNEMPLOYMENT);
  });

  it('does not change the bank or the nation: the counties draw from their own stream', () => {
    const withCounties = playedGame(36);
    const without = playedGame(36, national);
    expect(withCounties.summaries).toEqual(without.summaries);
    expect(Array.from(withCounties.macro?.values ?? [])).toEqual(Array.from(without.macro?.values ?? []));
    expect(withCounties.meta.rng.regional).not.toEqual(without.meta.rng.regional);
    expect(withCounties.meta.rng.macro).toEqual(without.meta.rng.macro);
  });

  it('projects without the counties and leaves the game\'s own untouched', () => {
    const state = playedGame(6);
    const before = engine.hash(state);
    const forecast = engine.forecast(state, { months: 24 });
    expect(forecast.months).toHaveLength(24);
    expect(engine.fan(state, 12).paths).toBe(outlookConfig.fan.paths);
    expect(engine.hash(state)).toBe(before);
    // The same forecast as a game with no counties at all.
    const plain = playedGame(6, national);
    expect(forecast.months).toEqual(national.forecast(plain, { months: 24 }).months);
  });

  it('saves and opens a game with its counties exactly, and plays on identically', () => {
    const state = playedGame(14);
    const bytes = engine.save(state);
    expect(readSaveHeader(bytes).saveVersion).toBe(SAVE_VERSION);
    const opened = engine.load(bytes);
    expect(engine.hash(opened)).toBe(engine.hash(state));
    expect(opened.regional?.ring).toBeInstanceOf(Float32Array);
    engine.advanceMonth(state);
    engine.advanceMonth(opened);
    expect(engine.hash(opened)).toBe(engine.hash(state));
  });

  it('gives a version 3 save counties that start when it is opened', () => {
    const state = playedGame(5, national);
    const { regional: _none, ...tree } = state;
    void _none;
    const header = readSaveHeader(national.save(state));
    const old = packSave({ format: header.format, saveVersion: 3, bankName: header.bankName, seed: header.seed, monthIndex: header.monthIndex, status: header.status, savedAt: null, catalog: header.catalog }, tree);
    const opened = engine.load(old);
    expect(opened.regional?.unemployment).toHaveLength(COUNTIES);
    expect(Array.from(opened.regional?.housePriceIndex ?? [])).toEqual(Array.from({ length: COUNTIES }, () => 100));
    engine.advanceMonth(opened);
    // An engine without regional data opens the same save without counties.
    expect(national.load(old).regional).toBeNull();
  });

  it('refuses a save whose counties are not this engine\'s', () => {
    const bytes = engine.save(playedGame(3));
    expect(() => national.load(bytes)).toThrow(SaveError);
    expect(() => national.load(bytes)).toThrow(/without regional data/);
    const fewer = createEngine(config, { checkInvariants: true, assets: regionalAssets({}, { meta: (meta) => ({ ...meta, areas: { ...meta.areas, count: 5, kind: [...meta.areas.kind, 'restOfState'], ref: [...meta.areas.ref, 1], sd: { unemployment: [...(meta.areas.sd.unemployment ?? []), 0.01], income: [...(meta.areas.sd.income ?? []), 0.01], housePrices: [...(meta.areas.sd.housePrices ?? []), 0.01] } } }) }) });
    expect(() => fewer.load(bytes)).toThrow(/different set of counties/);
  });

  it('stops a month in which a county\'s figures stop making sense', () => {
    const state = engine.newGame(setup);
    if (!state.regional) throw new Error('the game has counties');
    state.regional.population[2] = Number.NaN;
    expect(() => engine.advanceMonth(state)).toThrow(/county 2: population/);
  });
});
