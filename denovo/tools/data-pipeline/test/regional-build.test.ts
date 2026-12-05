import { describe, expect, it } from 'vitest';
import {
  countyFeaturesMetaSchema,
  decodeColumns,
  IMPUTATION_LEVELS,
  REGIONAL_HAZARDS,
  regionalMetaSchema,
  type ColumnTable,
  type CountyFeaturesMeta,
  type GeoIndex,
  type GeoMsas,
  type GeoStates,
  type MacroHistoryMeta,
} from '@denovo/data-schema';
import { LEVEL } from '../src/features/impute';
import { buildRegional, type RegionalInputs } from '../src/regional/build';
import { loadRegionalConfig, regionalConfigSchema, type RegionalConfig } from '../src/regional/config';
import { renderRegionalReport } from '../src/regional/report';

/**
 * Florida: 12001 and 12003 form one metro area, 12005 is a metro area of its own, 12007 and
 * 12009 are outside any. Hawaii: 15001. Micronesia: the point market 64002, which no source covers.
 */
const FIPS = ['12001', '12003', '12005', '12007', '12009', '15001', '64002'] as const;
const COUNT = FIPS.length;
const STATE = [0, 0, 0, 0, 0, 1, 2];
const CBSA = [0, 0, 1, null, null, null, null];
const geo = {
  geoIndex: {
    schemaVersion: 1, canvas: { width: 100, height: 100 }, frames: [], lods: [], neighbors: { file: 'n.bin', radiusMiles: 150, pairs: 0 },
    counties: FIPS.map((fips, idx) => ({ idx, fips, name: `County ${fips}`, state: STATE[idx] as number, cbsa: CBSA[idx] as number | null, frame: 'main', lon: 0, lat: 0, x: 0, y: 0, landSqMi: 100, pointMarket: fips === '64002', adjacent: [] })),
  } satisfies GeoIndex,
  states: {
    schemaVersion: 1,
    states: [
      { idx: 0, fips: '12', abbr: 'FL', name: 'Florida', freelyAssociated: false, counties: [0, 1, 2, 3, 4] },
      { idx: 1, fips: '15', abbr: 'HI', name: 'Hawaii', freelyAssociated: false, counties: [5] },
      { idx: 2, fips: '64', abbr: 'FM', name: 'Micronesia', freelyAssociated: true, counties: [6] },
    ],
  } satisfies GeoStates,
  msas: {
    schemaVersion: 1,
    cbsas: [
      { idx: 0, code: '10000', title: 'Alpha', type: 'metro', csa: null, counties: [0, 1], centralCounties: [0], divisions: [] },
      { idx: 1, code: '20000', title: 'Beta', type: 'micro', csa: null, counties: [2], centralCounties: [2], divisions: [] },
    ],
    csas: [],
  } satisfies GeoMsas,
};

// ---- National history: monthly, January 1999 to June 2026 ----
const START_YEAR = 1999;
const ROWS = (2026 - START_YEAR) * 12 + 6;
const yearOf = (row: number) => START_YEAR + Math.floor(row / 12);
/** National unemployment by year: a cycle between 4% and 9%. */
const nationalRate = (year: number) => 0.065 + 0.025 * Math.sin((year - 2000) * 0.9);
/** Yearly growth of the national income, house price and driver series. */
const nationalGrowth = (year: number) => 0.04 + 0.03 * Math.cos((year - 2000) * 0.7);
const oilGrowth = (year: number) => 0.3 * Math.sin((year - 2000) * 1.7);
const level = (growth: (year: number) => number) => {
  const out = new Float64Array(ROWS);
  let value = 100;
  for (let row = 0; row < ROWS; row += 1) {
    value *= Math.exp(growth(yearOf(row)) / 12);
    out[row] = value;
  }
  return out;
};
const NATIONAL: Record<string, Float64Array> = {
  unemploymentRate: Float64Array.from({ length: ROWS }, (_, row) => nationalRate(yearOf(row))),
  disposableIncome: level(nationalGrowth),
  housePriceIndex: level(nationalGrowth),
  oilPrice: level(oilGrowth),
  farmPriceIndex: level(() => 0.02),
  industrialProduction: level((year) => 0.02 + 0.03 * Math.sin(year)),
  consumerSpending: level((year) => 0.04 + 0.02 * Math.cos(year * 1.3)),
  equityIndex: level((year) => 0.07 + 0.15 * Math.sin(year * 2.1)),
};
/** Average of a national series over the twelve months of a year. */
const yearly = (series: Float64Array, year: number) => {
  const first = (year - START_YEAR) * 12;
  return series.slice(first, first + 12).reduce((a, b) => a + b, 0) / 12;
};
const macroMeta = (rows = ROWS): MacroHistoryMeta => ({
  schemaVersion: 1, file: 'history.bin', count: rows, start: `${START_YEAR}-01`, end: '2026-06', monthIndexOfLastRow: -1,
  columns: Object.keys(NATIONAL).map((name) => ({ name, label: name, unit: 'rate' as const, frequency: 'monthly' as const, firstRow: 0, lastRow: rows - 1, estimatedFromRow: null, filledRows: [], source: 'test' })),
});
const macroTable = (columns: Record<string, Float64Array> = NATIONAL): ColumnTable => ({ count: ROWS, columns, types: Object.fromEntries(Object.keys(columns).map((name) => [name, 'f64' as const])) });

// ---- County history ----
const YEARS = Array.from({ length: 26 }, (_, i) => 2000 + i);
const MONTHS = Array.from({ length: 24 }, (_, i) => {
  const index = 2024 * 12 + 6 + i;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
});
/** Response of each county's unemployment to the nation's, and its level when the nation is at zero. Equal labor forces: the responses average 1. */
const BETA = [1.4, 0.6, 1.0, 1.2, 0.8, 1.0, 1.0];
const ALPHA = [0.01, -0.005, 0, 0.002, -0.007, 0, 0];
/** A wobble that differs by county and year and has no trend. */
const wobble = (county: number, year: number) => Math.sin(county * 12.9898 + year * 78.233) * 43758.5453 % 1;

interface Shape {
  /** Noise added to a county's yearly unemployment, in points of rate. */
  noise?: (county: number, year: number) => number;
  /** Imputation level of each county's unemployment history. */
  flags?: number[];
  /** Extra income growth of a county for a unit of oil price growth. */
  oilOnIncome?: number[];
}

function countyInputs(shape: Shape = {}): Pick<RegionalInputs, 'features' | 'featuresMeta' | 'history'> {
  const flags = shape.flags ?? [0, 0, 0, 0, 0, 0, LEVEL.national];
  const noise = shape.noise ?? (() => 0);
  const columns: Record<string, Float64Array | Uint8Array> = {};
  const types: ColumnTable['types'] = {};
  const series: CountyFeaturesMeta['history']['series'] = [];
  const add = (id: string, frequency: 'annual' | 'monthly', periods: string[], value: (county: number, period: number) => number, flag: number[]) => {
    const names = periods.map((period) => `${id}_${period.replace('-', '')}`);
    names.forEach((name, p) => {
      columns[name] = Float64Array.from({ length: COUNT }, (_, c) => value(c, p));
      types[name] = 'f32';
    });
    columns[`${id}Flag`] = Uint8Array.from(flag);
    types[`${id}Flag`] = 'u8';
    series.push({ id, label: id, unit: 'rate', source: 'test', frequency, periods, columns: names, flag: `${id}Flag` });
  };
  add('unemploymentRateAnnual', 'annual', YEARS.map(String), (c, p) => (ALPHA[c] as number) + (BETA[c] as number) * nationalRate(YEARS[p] as number) + noise(c, YEARS[p] as number), flags);
  // Not seasonally adjusted: three points higher in the first half of each year than in the second.
  add('unemploymentRate', 'monthly', MONTHS, (c, p) => (ALPHA[c] as number) + (BETA[c] as number) * nationalRate(Number((MONTHS[p] as string).slice(0, 4))) + (Number((MONTHS[p] as string).slice(5)) <= 6 ? 0.015 : -0.015), [0, 0, 0, 0, 0, 0, LEVEL.national]);
  // A county level that moves `response` for one with the yearly average of a national series, on a trend of its own.
  const follows = (national: Float64Array, response: (county: number) => number, trend: (county: number) => number, also: (county: number, year: number) => number = () => 0) => (c: number, p: number) => {
    const year = YEARS[p] as number;
    return 1000 * Math.exp(response(c) * Math.log(yearly(national, year)) + trend(c) * (year - 2000) + also(c, year));
  };
  add('personalIncome', 'annual', YEARS.map(String), follows(NATIONAL['disposableIncome'] as Float64Array, () => 1, (c) => 0.005 * (c - 3), (c, year) => (shape.oilOnIncome?.[c] ?? 0) * Math.log(yearly(NATIONAL['oilPrice'] as Float64Array, year))), [0, 0, 0, 0, 0, 0, LEVEL.national]);
  add('housePriceIndex', 'annual', YEARS.map(String), follows(NATIONAL['housePriceIndex'] as Float64Array, (c) => 0.5 + 0.2 * c, () => 0), [0, 0, 0, 0, 0, 0, LEVEL.national]);

  const featureColumns: Record<string, Float64Array | Uint8Array> = {};
  const feature = (name: string, values: number[]) => {
    featureColumns[name] = Float64Array.from(values);
  };
  const same = (value: number) => Array.from({ length: COUNT }, () => value);
  feature('laborForce', same(10_000));
  feature('population', [20_000, 20_000, 20_000, 20_000, 20_000, 20_000, 50_000]);
  feature('populationGrowth', [0.01, 0.02, 0, -0.01, 0.005, 0.003, 0]);
  feature('housePriceChange1y', [0.03, 0.02, 0.01, 0, -0.01, 0.04, 0.016]);
  feature('personalIncomeGrowth', same(0.05));
  feature('personalIncome', same(1e9));
  feature('households', same(8_000));
  feature('medianHomeValue', same(300_000));
  feature('unemploymentRate', [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.043]);
  feature('gdp', same(1000));
  // County 0 is half energy; county 3 is all agriculture; the others have neither.
  feature('gdpMining', [500, 0, 0, 0, 0, 0, 0]);
  feature('gdpAgriculture', [0, 0, 0, 1000, 0, 0, 0]);
  for (const name of ['gdpManufacturing', 'gdpLeisure', 'gdpInformation', 'gdpProfessional', 'gdpGovernment', 'gdpEducationHealth']) feature(name, same(50));
  feature('gdpFinance', same(100));
  feature('buildingValue', [1e9, 1e9, 1e9, 1e9, 1e9, 1e9, 5e8]);
  for (const hazard of REGIONAL_HAZARDS) {
    // The point market carries the national average the features stage gave it, which is wrong for an island.
    feature(`${hazard}Frequency`, [0.3, 0.3, 0.3, 0.3, 0.3, 0.02, 2.5]);
    feature(`${hazard}AnnualLoss`, [2e6, 2e6, 2e6, 2e6, 1e9, 1e5, 1e6]);
  }
  featureColumns['hazardFlag'] = Uint8Array.from([0, 0, 0, 0, 0, 0, LEVEL.national]);
  const featuresMeta = countyFeaturesMetaSchema.parse({
    schemaVersion: 1, count: COUNT, asOf: '2026-06', levels: [...IMPUTATION_LEVELS], sources: [{ id: 'test', title: 'Test', period: '2026' }],
    features: { file: 'county-features.bin', columns: [{ name: 'hurricaneFrequency', type: 'f32', unit: 'perYear', label: 'Hurricanes a year', source: 'test', flag: 'hazardFlag' }] },
    history: { file: 'county-history.bin', series },
  });
  return {
    features: { count: COUNT, columns: featureColumns, types: {} },
    featuresMeta,
    history: { count: COUNT, columns, types },
  };
}

const inputs = (shape: Shape = {}, macro: Partial<Pick<RegionalInputs, 'macro' | 'macroMeta'>> = {}): RegionalInputs => ({ geo, asOf: '2026-06', macro: macroTable(), macroMeta: macroMeta(), ...countyInputs(shape), ...macro });

const realConfig = await loadRegionalConfig();
const config = (over: Partial<RegionalConfig> = {}): RegionalConfig =>
  regionalConfigSchema.parse({
    ...realConfig,
    freelyAssociated: realConfig.freelyAssociated.filter((entry) => entry.fips === '64002'),
    gates: { minimumOwn: { unemployment: 0, income: 0, housePrices: 0 }, betaMeanTolerance: 0.25 },
    ...over,
  });

const built = (shape: Shape = {}, over: Partial<RegionalConfig> = {}) => {
  const assets = buildRegional(inputs(shape), config(over));
  const table = decodeColumns(assets.table);
  const column = (name: string) => Array.from(table.columns[name] ?? []);
  return { assets, table, column };
};

describe('regional stage: how counties move with the nation', () => {
  const { assets, column } = built();
  const meta = assets.meta;
  const unemployment = meta.variables.find((variable) => variable.id === 'unemployment');

  it('recovers each county\'s response and level from its own history when the history is clean', () => {
    const beta = column('unemploymentBeta');
    const alpha = column('unemploymentAlpha');
    for (const c of [0, 1, 2, 3, 4, 5]) {
      expect(beta[c]).toBeCloseTo(BETA[c] as number, 4);
      expect(alpha[c]).toBeCloseTo(ALPHA[c] as number, 5);
    }
    expect(column('unemploymentWeight').slice(0, 6).every((weight) => weight > 0.999)).toBe(true);
    expect(column('unemploymentLevel').slice(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(unemployment?.years).toEqual({ from: 2000, to: 2025, count: 26 });
    expect(unemployment?.form).toBe('level');
  });

  it('gives a market with no history of its own the nation\'s response, and says so', () => {
    // Micronesia is alone in its state and its area: nothing nearer than the nation to take from.
    expect(column('unemploymentBeta')[6]).toBeCloseTo(1, 4);
    expect(column('unemploymentWeight')[6]).toBe(0);
    expect(column('unemploymentLevel')[6]).toBe(LEVEL.national);
  });

  it('makes the counties add up to the nation: weighted response 1, weighted intercept 0', () => {
    for (const variable of meta.variables) {
      const beta = column(variable.columns.beta);
      const alpha = column(variable.columns.alpha);
      // Equal weights in this geography.
      expect(beta.reduce((a, b) => a + b, 0) / COUNT).toBeCloseTo(1, 5);
      expect(alpha.reduce((a, b) => a + b, 0) / COUNT).toBeCloseTo(0, 6);
    }
  });

  it('fits growth for income and house prices, and house prices to the national index', () => {
    const house = column('housePricesBeta');
    // Built as 0.5, 0.7, 0.9, 1.1, 1.3, 1.5 of national growth, the seventh on the nation's: rescaled to average 1.
    const raw = [0.5, 0.7, 0.9, 1.1, 1.3, 1.5];
    for (let c = 1; c < 6; c += 1) expect((house[c] as number) / (house[0] as number)).toBeCloseTo((raw[c] as number) / 0.5, 2);
    expect(assets.summary.variables.find((v) => v.id === 'housePrices')?.years[0]).toBe(2001);
    // Income is fitted to the counties' own total: every county grows with it one for one here.
    for (const beta of column('incomeBeta')) expect(beta).toBeCloseTo(1, 2);
    expect(meta.variables.find((variable) => variable.id === 'income')?.national).toBe('disposableIncome');
  });

  it('describes the table it writes, and writes the same bytes each time', () => {
    expect(regionalMetaSchema.parse(meta)).toEqual(meta);
    const again = buildRegional(inputs(), config());
    expect(Buffer.from(again.table).equals(Buffer.from(assets.table))).toBe(true);
    expect(JSON.stringify(again.meta)).toBe(JSON.stringify(meta));
    const names = [
      'area', ...Object.values(meta.start), meta.hazardLevel,
      ...meta.variables.flatMap((variable) => Object.values(variable.columns)),
      ...meta.sectors.map((sector) => sector.column),
      ...meta.hazards.flatMap((hazard) => Object.values(hazard.columns)),
    ];
    for (const name of names) expect(column(name)).toHaveLength(COUNT);
  });
});

describe('regional stage: areas and shrinkage', () => {
  it('groups counties by metro or micro area, then by the rest of their state', () => {
    const { assets, column } = built();
    expect(assets.meta.areas.kind).toEqual(['cbsa', 'cbsa', 'restOfState', 'restOfState', 'restOfState']);
    expect(assets.meta.areas.ref).toEqual([0, 1, 0, 1, 2]);
    expect(column('area')).toEqual([0, 0, 1, 2, 2, 3, 4]);
    expect(assets.summary.areas).toEqual({ cbsa: 2, restOfState: 3, withSeveralCounties: 2 });
  });

  it('gives a county whose history was filled in the figure of its area\'s own counties', () => {
    // 12003's history was estimated from its metro area; 12009's from its state.
    const { column } = built({ flags: [0, LEVEL.metro, 0, 0, LEVEL.state, 0, LEVEL.national] });
    const beta = column('unemploymentBeta');
    expect((beta[1] as number) / (beta[0] as number)).toBeCloseTo(1, 4);
    expect((beta[4] as number) / (beta[3] as number)).toBeCloseTo(1, 4);
    expect(column('unemploymentLevel')).toEqual([0, LEVEL.metro, 0, 0, LEVEL.state, 0, LEVEL.national]);
    expect(column('unemploymentWeight')[1]).toBe(0);
  });

  it('pulls a county with a noisy history toward its area, further the noisier it is', () => {
    const noisy = (size: number) => built({ noise: (county, year) => (county === 0 ? size * wobble(county, year) : 0) });
    const clean = built().column('unemploymentBeta');
    const some = noisy(0.01);
    const much = noisy(0.04);
    const weight = (run: ReturnType<typeof built>) => run.column('unemploymentWeight')[0] as number;
    expect(weight(some)).toBeLessThan(0.999);
    expect(weight(much)).toBeLessThan(weight(some));
    // The other counties' histories are as clean as before and keep nearly all their weight.
    expect(weight(much)).toBeLessThan(much.column('unemploymentWeight')[2] as number);
    expect(much.column('unemploymentSd')[0]).toBeGreaterThan((some.column('unemploymentSd')[0] as number) * 2);
    expect(clean[0]).toBeGreaterThan(1.39);
  });

  it('measures how long the unexplained part lasts and how much of it an area shares', () => {
    // Both counties of the metro area carry the same slow swing; nothing else is unexplained.
    const { assets } = built({ noise: (county, year) => (county <= 1 ? 0.01 * Math.sin((year - 2000) * 0.35) : 0) });
    const unemployment = assets.meta.variables.find((variable) => variable.id === 'unemployment');
    expect(unemployment?.area.share).toBeGreaterThan(0.8);
    expect(unemployment?.area.persistence).toBeGreaterThan(0.9);
    expect(unemployment?.area.persistence).toBeLessThan(1);
    expect(unemployment?.area.sdFactor).toBeGreaterThan(0);
    expect(unemployment?.county.kind).toBe('term');
    expect(assets.meta.areas.sd.unemployment?.[0]).toBeGreaterThan((assets.meta.areas.sd.unemployment?.[1] as number) * 2);
  });

  it('holds responses inside the limits in config and counts those it held', () => {
    const { assets, column } = built({}, { variables: realConfig.variables.map((variable) => (variable.id === 'unemployment' ? { ...variable, betaRange: [0.9, 1.1] as [number, number] } : variable)) });
    const beta = column('unemploymentBeta');
    expect(Math.max(...beta) / Math.min(...beta)).toBeCloseTo(1.1 / 0.9, 4);
    expect(assets.summary.variables[0]?.clamped.beta).toBe(4);
  });
});

describe('regional stage: starting figures and sectors', () => {
  const { assets, column } = built();

  it('starts unemployment from the average of the last twelve months, which takes the season out', () => {
    const start = column('startUnemploymentRate');
    // Each county's months swing three points with the season around ALPHA + BETA × the national rate.
    for (const c of [0, 1, 2, 3, 4, 5]) {
      const national = 0.5 * (nationalRate(2025) + nationalRate(2026));
      const moved = (BETA[c] as number) * (nationalRate(2026) - national);
      expect(start[c]).toBeCloseTo((ALPHA[c] as number) + (BETA[c] as number) * national + moved, 4);
    }
    // No monthly history of its own: the rate the features stage estimated.
    expect(start[6]).toBeCloseTo(0.043, 6);
    expect(assets.summary.start.smoothed).toBe(6);
    // Over the year the national rate moved from its 2024-25 average to its 2025-26 one; the season cancels.
    const change = column('startUnemploymentChange1y');
    for (const c of [0, 1, 2, 3, 4, 5]) expect(change[c]).toBeCloseTo((BETA[c] as number) * 0.5 * (nationalRate(2026) - nationalRate(2024)), 5);
    expect(change[6]).toBe(0);
    expect(column('housePriceChange1y')[5]).toBeCloseTo(0.04, 6);
    expect(assets.summary.start.unemploymentNational).toBeCloseTo(nationalRate(2026), 12);
  });

  it('carries the labor force, population and income the regional economy starts from', () => {
    expect(column('population')).toEqual([20_000, 20_000, 20_000, 20_000, 20_000, 20_000, 50_000]);
    expect(column('laborForce')[0]).toBe(10_000);
    expect(column('populationGrowth')[3]).toBeCloseTo(-0.01, 6);
    expect(column('personalIncome')[0]).toBe(1e9);
  });

  it('gives each sector\'s share of county output and of the nation\'s', () => {
    expect(column('sectorEnergy')).toEqual([0.5, 0, 0, 0, 0, 0, 0]);
    expect(column('sectorAgriculture')).toEqual([0, 0, 0, 1, 0, 0, 0]);
    // Technology and finance is three columns: 50 + 100 + 50 of 1,000.
    expect(column('sectorTechFinance')[1]).toBeCloseTo(0.2, 6);
    const energy = assets.meta.sectors.find((sector) => sector.id === 'energy');
    expect(energy?.nationalShare).toBeCloseTo(500 / 7000, 12);
    expect(assets.meta.sectors.map((sector) => sector.id)).toEqual(['energy', 'agriculture', 'manufacturing', 'tourism', 'techFinance', 'government', 'healthEducation']);
  });

  it('estimates what a sector\'s driver adds, for the report', () => {
    // County 0, half energy, gains 0.2 of income growth for each unit of oil price growth.
    // With six counties there is room to estimate one sector, not five.
    const energyOnly = { sectors: realConfig.sectors.map((sector) => (sector.id === 'energy' ? sector : { ...sector, driver: null })) };
    const energyOf = (run: ReturnType<typeof built>) => run.assets.summary.variables.find((variable) => variable.id === 'income')?.sensitivities.find((row) => row.sector === 'energy');
    const energy = energyOf(built({ oilOnIncome: [0.2, 0, 0, 0, 0, 0, 0] }, energyOnly));
    expect(energy?.driver).toBe('oilPrice');
    expect(energy?.estimate).toBeGreaterThan(0);
    expect(Math.abs((energy?.estimate ?? 0) / (energy?.standardError ?? 1))).toBeGreaterThan(3);
    expect(Math.abs(energyOf(built({}, energyOnly))?.estimate ?? 1)).toBeLessThan((energy?.estimate ?? 0) / 10);
    // The full list of sectors needs more counties than this geography has: none is estimated, and nothing fails.
    expect(assets.summary.variables.every((variable) => variable.sensitivities.length === 0)).toBe(true);
  });
});

describe('regional stage: hazards', () => {
  const { assets, column } = built();
  const hurricane = assets.meta.hazards.find((hazard) => hazard.id === 'hurricane');

  it('carries events a year and turns expected loss into a share of building value', () => {
    expect(column('tornadoFrequency').slice(0, 6).map((value) => Number(value.toFixed(4)))).toEqual([0.3, 0.3, 0.3, 0.3, 0.3, 0.02]);
    expect(column('tornadoLossRate')[0]).toBeCloseTo(0.002, 8);
    expect(column('tornadoLossRate')[5]).toBeCloseTo(0.0001, 8);
  });

  it('holds a loss rate at the ceiling and counts it', () => {
    // 12009: a loss equal to the whole value of its buildings every year is a bad join.
    expect(column('tornadoLossRate')[4]).toBeCloseTo(realConfig.hazards.highestLossRate, 8);
    expect(assets.summary.lossRatesCapped).toBe(REGIONAL_HAZARDS.length);
  });

  it('takes the freely associated states from config, not from the national average', () => {
    const chuuk = realConfig.freelyAssociated.find((entry) => entry.fips === '64002');
    expect(column('hurricaneFrequency')[6]).toBeCloseTo(chuuk?.hazards.hurricane?.perYear ?? -1, 6);
    expect(column('hurricaneLossRate')[6]).toBeCloseTo(chuuk?.hazards.hurricane?.lossRate ?? -1, 8);
    // Not listed for the market: does not occur there.
    expect(column('winterWeatherFrequency')[6]).toBe(0);
    expect(column('hailLossRate')[6]).toBe(0);
    expect(column('hazardLevel')).toEqual([0, 0, 0, 0, 0, 0, LEVEL.assumed]);
    expect(assets.summary.freelyAssociated.map((row) => row.county)).toEqual([6]);
  });

  it('gives each county the season of its ocean', () => {
    const season = (c: number) => hurricane?.seasons[column('hurricaneSeason')[c] as number]?.id;
    expect([0, 5, 6].map(season)).toEqual(['atlantic', 'centralPacific', 'westernPacific']);
    expect(column('tornadoSeason')).toEqual([0, 0, 0, 0, 0, 0, 0]);
    for (const hazard of assets.meta.hazards) for (const entry of hazard.seasons) expect(entry.months.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(hurricane?.label).toBe('Hurricanes a year');
  });
});

describe('regional stage: gates', () => {
  it('stops when a freely associated market has no exposure in config, or config names a market that does not exist', () => {
    expect(() => buildRegional(inputs(), config({ freelyAssociated: [] }))).toThrow(/no disaster exposure.*64002 County 64002/);
    expect(() => buildRegional(inputs(), config({ freelyAssociated: realConfig.freelyAssociated }))).toThrow(/64005.*not markets of the game/);
  });

  it('stops when the counties do not move one for one with the national series', () => {
    // A national rate in percent where the counties are decimals: the counties would move a hundredth as much.
    const percent = { ...NATIONAL, unemploymentRate: NATIONAL['unemploymentRate']?.map((value) => value * 100) as Float64Array };
    expect(() => buildRegional(inputs({}, { macro: macroTable(percent) }), config())).toThrow(/unemployment rate moves 0\.01 for 1 of the national series unemploymentRate/);
  });

  it('stops when too few counties have a history of their own', () => {
    expect(() => buildRegional(inputs(), config({ gates: { minimumOwn: { unemployment: 7, income: 0, housePrices: 0 }, betaMeanTolerance: 0.25 } }))).toThrow(/only 6 counties have their own unemployment rate history; the gate is 7/);
  });

  it('names a missing series, column or month', () => {
    const rest = Object.fromEntries(Object.entries(NATIONAL).filter(([name]) => name !== 'unemploymentRate'));
    expect(() => buildRegional(inputs({}, { macro: macroTable(rest), macroMeta: { ...macroMeta(), columns: macroMeta().columns.filter((entry) => entry.name !== 'unemploymentRate') } }), config())).toThrow(/national history has no series "unemploymentRate"/);
    const without = inputs();
    const columns = Object.fromEntries(Object.entries(without.features.columns).filter(([name]) => name !== 'laborForce'));
    expect(() => buildRegional({ ...without, features: { ...without.features, columns } }, config())).toThrow(/county features have no column "laborForce"/);
    expect(() => buildRegional({ ...inputs(), asOf: '2026-07' }, config())).toThrow(/no monthly unemployment rate ending 2026-07/);
    const short = inputs({}, { macroMeta: { ...macroMeta(), columns: macroMeta().columns.map((entry) => ({ ...entry, firstRow: ROWS - 40 })) } });
    expect(() => buildRegional(short, config())).toThrow(/has 2 years to fit \(in common with the national series unemploymentRate\); 15 are needed/);
  });
});

describe('regional stage: report', () => {
  it('shows the estimates, the seasons and every figure that rests on judgment', () => {
    const { assets } = built();
    const html = renderRegionalReport(assets, geo, config());
    for (const text of ['Unemployment rate', 'House price growth', 'Strongest response', 'County 12001, FL', 'Western Pacific, all year', 'Freely associated states', 'County 64002, FM', 'entered by hand', 'own history']) expect(html).toContain(text);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('undefined');
  });
});
