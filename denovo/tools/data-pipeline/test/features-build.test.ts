import { describe, expect, it } from 'vitest';
import { countyFeaturesMetaSchema, decodeColumns, type GeoIndex, type GeoMsas, type GeoStates } from '@denovo/data-schema';
import { BEA_LINES, type BeaTable } from '../src/features/bea';
import { buildCountyFeatures, type CountyFeatureInputs } from '../src/features/build';
import { CBP_SECTORS, type AcsCounty, type CbpCounty } from '../src/features/census';
import { countyFeaturesConfigSchema, loadCountyFeaturesConfig, type CountyFeaturesConfig } from '../src/features/config';
import { quarterKey } from '../src/features/fhfa';
import { LEVEL } from '../src/features/impute';
import { formatFeature, renderCountyFeaturesReport } from '../src/features/report';
import { HAZARDS, type NriCounty, type SoiCounty } from '../src/features/soi-nri';

/**
 * State 01: 01001 and 01003 form metro area 10000; 01005 is rural; 01007 and 01009 are published
 * by BEA only as combined area 01901. State 66 is a territory covered only by the risk index
 * (66010) or by nothing at all (66020, population from config).
 */
const FIPS = ['01001', '01003', '01005', '01007', '01009', '66010', '66020'] as const;
const county = (idx: number, fips: string, state: number, cbsa: number | null): GeoIndex['counties'][number] => ({
  idx, fips, name: `County ${fips}`, state, cbsa, frame: 'main', lon: 0, lat: 0, x: 0, y: 0, landSqMi: 100, pointMarket: false, adjacent: [],
});
const geoIndex: GeoIndex = {
  schemaVersion: 1, canvas: { width: 100, height: 100 }, frames: [], lods: [], neighbors: { file: 'n.bin', radiusMiles: 150, pairs: 0 },
  counties: FIPS.map((fips, idx) => county(idx, fips, fips.startsWith('01') ? 0 : 1, idx < 2 ? 0 : null)),
};
const states: GeoStates = {
  schemaVersion: 1,
  states: [
    { idx: 0, fips: '01', abbr: 'AA', name: 'Alphaland', freelyAssociated: false, counties: [0, 1, 2, 3, 4] },
    { idx: 1, fips: '66', abbr: 'GU', name: 'Guam', freelyAssociated: false, counties: [5, 6] },
  ],
};
const msas: GeoMsas = {
  schemaVersion: 1,
  cbsas: [{ idx: 0, code: '10000', title: 'Alpha', type: 'metro', csa: null, counties: [0, 1], centralCounties: [0], divisions: [] }],
  csas: [],
};

const POPULATION: Record<string, number> = { '01001': 1000, '01003': 2000, '01005': 500, '01007': 300, '01009': 100 };
const YEARS = [2023, 2024, 2025];
const bea = (rows: Record<string, Record<number, number[]>>): BeaTable => ({
  years: YEARS,
  areas: new Map(Object.entries(rows).map(([code, lines]) => [code, new Map(Object.entries(lines).map(([line, values]) => [Number(line), Float64Array.from(values)]))])),
});
/** Personal income in $ thousands: $50,000 a head in 2025, growing 10% a year. */
const income = (people: number) => [people * 50 / 1.21, people * 50 / 1.1, people * 50];
const NA = Number.NaN;
const sectorLines = BEA_LINES.gdpSectors.map((sector) => sector.line);
/** GDP in $ thousands, spread evenly over the 16 sectors; `withheld` sectors are not published. */
const gdp = (total: number, withheld: number[] = []) => ({
  [BEA_LINES.gdpTotal]: [total / 2, total / 2, total],
  ...Object.fromEntries(sectorLines.map((line, k) => [line, [NA, NA, withheld.includes(k) ? NA : total / 16]])),
});

const acs = (fips: string): AcsCounty => {
  const people = POPULATION[fips] ?? 0;
  return {
    population: people, ageBands: [0.2, 0.1, 0.1, 0.1, 0.1, 0.1, 0.2, 0.1].map((share) => share * people), households: people / 2.5,
    medianHouseholdIncome: fips === '01005' ? NA : 80000, occupiedUnits: people / 2.5, ownerOccupied: people / 5, medianHomeValue: 300000,
    vehicles: [0.1, 0.3, 0.4, 0.1, 0.1].map((share) => (share * people) / 2.5), internetHouseholds: people / 2.5, broadband: people / 2.5 * 0.9, noInternet: people / 2.5 * 0.05,
  };
};
const cbp = (establishments: number): CbpCounty => ({
  establishments, employment: establishments * 10, payroll: establishments * 500, sizes: [establishments, 0, 0, 0, 0, 0, 0, 0],
  sectors: CBP_SECTORS.map((_, k) => (k === 6 ? establishments : 0)),
});
const soi = (people: number): SoiCounty => ({ returns: people / 2, agi: people * 40000, taxableInterest: people * 500, ordinaryDividends: people * 700, netCapitalGains: -people, iraDistributions: people * 300, pensionsAnnuities: people * 900, returnsHigh: people / 50, agiHigh: people * 10000 });
const nri = (people: number, scored: boolean): NriCounty => ({
  population: people, buildingValue: people * 100000, riskScore: scored ? 60 : NA, socialVulnerability: scored ? 40 : NA, communityResilience: scored ? 55 : NA,
  expectedAnnualLoss: people * 100, hazardLoss: HAZARDS.map((_, h) => (h === 0 ? people * 60 : NA)), hazardFrequency: HAZARDS.map((_, h) => (h === 0 ? 0.25 : NA)),
});
/** Quarterly index growing by `rate` a year from 100 in 2022. */
const quarterly = (rate: number) => new Map([2022, 2023, 2024, 2025, 2026].flatMap((year) => [1, 2, 3, 4].map((q): [number, number] => [quarterKey(year, q), 100 * (1 + rate) ** (year - 2022)])));

const CONFIG = countyFeaturesConfigSchema.parse({
  schemaVersion: 1, beaYear: 2025, incomeHistoryFromYear: 2024, growthYears: 2,
  unemployment: { annualFromYear: 2024, monthlyMonths: 3 }, housePrices: { baseYear: 2023, toYear: 2025 },
  permitAverageYears: 2, vehiclesInTopClass: 4, soiHighIncomeStub: 8, metroMinDonors: 1,
  beaCombinedAreas: { '01901': ['01007', '01009'] },
  populationOverrides: [{ fips: '66020', population: 0, basis: 'uninhabited' }],
  incomeRelativeToNation: [{ state: '66', ratio: 0.5, basis: 'test' }],
  gates: { minimumMatched: { popest: 5 }, combinedAreaPopulation: 0.01, nationalTotals: 0.001 },
});

function inputs(overrides: Partial<CountyFeatureInputs> = {}): CountyFeatureInputs {
  const mainland = FIPS.slice(0, 5);
  const published = ['01001', '01003', '01005'];
  const stateIncome = mainland.reduce((total, fips) => total + (POPULATION[fips] ?? 0), 0);
  return {
    geo: { geoIndex, states, msas },
    asOf: '2026-06',
    bea: {
      income: bea({
        ...Object.fromEntries(published.map((fips) => [fips, { 1: income(POPULATION[fips] ?? 0), 2: [0, 0, POPULATION[fips] ?? 0] }])),
        '01901': { 1: income(400), 2: [0, 0, 400] },
        '01000': { 1: income(stateIncome), 2: [0, 0, stateIncome] },
      }),
      components: bea({ ...Object.fromEntries(published.map((fips) => [fips, { 12: [0, 0, -5], 45: [0, 0, 30], 46: [0, 0, 10], 47: [0, 0, 10], 50: [0, 0, 25], 70: [0, 0, 5] }])) }),
      gdp: bea({
        '01001': gdp(64000, [0, 1]), '01003': gdp(128000), '01005': gdp(32000), '01901': gdp(16000, [15]),
        // In the state, sector 0 is three times the size of sector 1.
        '01000': { ...gdp(240000), [sectorLines[0] ?? 0]: [NA, NA, 30000], [sectorLines[1] ?? 0]: [NA, NA, 10000] },
      }),
      rppState: bea({ '01000': { 1: [0, 0, 99], 3: [0, 0, 90] } }),
      rppMetro: bea({ '10000': { 1: [0, 0, 104], 3: [0, 0, 120] }, '20000': { 1: [0, 0, 80], 3: [0, 0, 50] }, '00999': { 1: [0, 0, 88], 3: [0, 0, 60] } }),
    },
    population: {
      years: [2023, 2024, 2025],
      rows: new Map(mainland.map((fips) => [fips, { population: [(POPULATION[fips] ?? 0) / 1.21, (POPULATION[fips] ?? 0) / 1.1, POPULATION[fips] ?? 0], naturalChange: [0, 2, 4], netMigration: [0, -1, -3] }])),
    },
    acs: new Map(mainland.map((fips) => [fips, acs(fips)])),
    cbp: { year: 2023, rows: new Map([['01001', cbp(50)], ['01003', cbp(100)], ['01005', cbp(25)], ['01007', cbp(15)]]) },
    permits: new Map([
      [2024, new Map([['01001', { unitsSingle: 10, unitsMulti: 4, value: 3_000_000 }], ['01990', { unitsSingle: 1, unitsMulti: 0, value: 1 }]])],
      [2025, new Map([['01001', { unitsSingle: 20, unitsMulti: 0, value: 5_000_000 }], ['01003', { unitsSingle: 8, unitsMulti: 8, value: 4_000_000 }]])],
    ]),
    laus: {
      months: ['2026-04', '2026-05', '2026-06'],
      annualYears: [2024, 2025],
      rows: new Map(mainland.map((fips, k) => [fips, { monthlyRate: Float64Array.from([4, NA, 5 + k]), annualRate: Float64Array.from(k === 4 ? [NA, 4] : [3, 4]), laborForce: (POPULATION[fips] ?? 0) / 2, employed: ((POPULATION[fips] ?? 0) / 2) * (1 - (5 + k) / 100) }])),
    },
    hpi: {
      county: new Map([['01001', new Map([[2023, 200], [2024, 220], [2025, 231]])], ['01005', new Map([[2024, 100], [2025, 103]])]]),
      metro: new Map([['10000', quarterly(0.08)]]),
      state: new Map([['AA', quarterly(0.02)]]),
    },
    soi: { year: 2023, rows: new Map(mainland.map((fips) => [fips, soi(POPULATION[fips] ?? 0)])) },
    nri: new Map([...mainland.map((fips): [string, NriCounty] => [fips, nri(POPULATION[fips] ?? 0, true)]), ['66010', nri(800, false)]]),
    ...overrides,
  };
}

function build(overrides: Partial<CountyFeatureInputs> = {}, config: CountyFeaturesConfig = CONFIG) {
  const assets = buildCountyFeatures(inputs(overrides), config);
  const features = decodeColumns(assets.features);
  const history = decodeColumns(assets.history);
  const flagOf = new Map(assets.meta.features.columns.map((column) => [column.name, column.flag]));
  const value = (name: string, fips: string) => Number(features.columns[name]?.[FIPS.indexOf(fips as (typeof FIPS)[number])]);
  const flag = (name: string, fips: string) => Number(features.columns[flagOf.get(name) ?? '']?.[FIPS.indexOf(fips as (typeof FIPS)[number])]);
  const past = (name: string, fips: string) => Number(history.columns[name]?.[FIPS.indexOf(fips as (typeof FIPS)[number])]);
  return { assets, features, history, value, flag, past };
}

describe('buildCountyFeatures', () => {
  const built = build();
  const { assets, features, history, value, flag, past } = built;

  it('describes every column and flag it writes', () => {
    expect(() => countyFeaturesMetaSchema.parse(assets.meta)).not.toThrow();
    expect(features.count).toBe(FIPS.length);
    for (const column of assets.meta.features.columns) {
      expect(features.types[column.name], column.name).toBe(column.type);
      expect(features.types[column.flag], column.flag).toBe('u8');
    }
    for (const series of assets.meta.history.series) {
      expect(series.columns.length).toBe(series.periods.length);
      for (const name of series.columns) expect(history.columns[name], name).toBeDefined();
      expect(history.types[series.flag]).toBe('u8');
    }
    expect(assets.meta.history.series.find((series) => series.id === 'unemploymentRate')?.columns).toEqual(['unemploymentRate_202604', 'unemploymentRate_202605', 'unemploymentRate_202606']);
  });

  it('is deterministic', () => {
    const again = buildCountyFeatures(inputs(), CONFIG);
    expect(Buffer.from(again.features).equals(Buffer.from(assets.features))).toBe(true);
    expect(Buffer.from(again.history).equals(Buffer.from(assets.history))).toBe(true);
  });

  it('takes population from the estimates, then the risk index, then config', () => {
    expect([value('population', '01001'), value('population', '66010'), value('population', '66020')]).toEqual([1000, 800, 0]);
    expect([flag('population', '01001'), flag('population', '66010'), flag('population', '66020')]).toEqual([0, 0, LEVEL.assumed]);
    expect(value('populationGrowth', '01001')).toBeCloseTo(0.1);
    expect(value('naturalChangeRate', '01003')).toBeCloseTo(3 / 2000);
    expect(flag('populationGrowth', '66010')).toBe(LEVEL.national);
    expect(assets.summary.populationSources).toEqual({ 'Population estimates': 5, 'National Risk Index (2020 Census)': 1, 'Pipeline config': 1 });
  });

  it('fills a missing median from the state and scales national figures in a territory', () => {
    expect(value('medianHouseholdIncome', '01005')).toBeCloseTo(80000);
    expect(flag('medianHouseholdIncome', '01005')).toBe(LEVEL.state);
    expect(value('medianHouseholdIncome', '66010')).toBeCloseTo(40000);
    expect(flag('medianHouseholdIncome', '66010')).toBe(LEVEL.assumed);
    expect(value('households', '66010')).toBe(320);
    expect(flag('households', '66010')).toBe(LEVEL.national);
    expect(value('vehiclesPerHousehold', '01001')).toBeCloseTo(0.3 + 0.8 + 0.3 + 0.4);
    expect(value('ageUnder18', '66010')).toBeCloseTo(0.2);
  });

  it('divides a BEA combined area by population', () => {
    expect(value('personalIncome', '01007')).toBeCloseTo(400 * 50000 * 0.75);
    expect(value('personalIncome', '01009')).toBeCloseTo(400 * 50000 * 0.25);
    expect([flag('personalIncome', '01001'), flag('personalIncome', '01007')]).toEqual([0, LEVEL.split]);
    expect(assets.summary.combinedAreas).toEqual([{ code: '01901', members: ['01007', '01009'], published: 400, counties: 400 }]);
    expect(value('perCapitaPersonalIncome', '01009')).toBeCloseTo(50000);
    expect(value('personalIncomeGrowth', '01001')).toBeCloseTo(0.1);
    expect(past('personalIncome_2024', '01007')).toBeCloseTo((400 * 50000 * 0.75) / 1.1, -1);
  });

  it('places territory income by household income mass and reconciles with the state lines', () => {
    // National rate: $50,000 a head over households × median income of $32,000 a head.
    expect(value('personalIncome', '66010')).toBeCloseTo(320 * 40000 * (50000 / 32000));
    expect(flag('personalIncome', '66010')).toBe(LEVEL.national);
    expect(value('personalIncome', '66020')).toBe(0);
    expect(assets.summary.nationalChecks[0]?.gap).toBeCloseTo(0);
    expect(value('farmIncome', '01001')).toBe(-5000);
    expect(value('dividendsInterestRent', '01007')).toBeCloseTo((400 * 50000 * 0.75) * (30 / (3500 * 50)), 0);
  });

  it('fills withheld GDP sectors from the remainder so sectors add to the total', () => {
    const sectorNames = BEA_LINES.gdpSectors.map((sector) => `gdp${sector.key}`);
    for (const fips of FIPS) {
      const parts = sectorNames.reduce((total, name) => total + value(name, fips), 0);
      expect(parts, fips).toBeCloseTo(value('gdp', fips), 3);
    }
    // 01001: two sectors withheld, $8 million left over, split 3 to 1 as in the state.
    expect(value('gdpAgriculture', '01001')).toBeCloseTo(6_000_000);
    expect(value('gdpMining', '01001')).toBeCloseTo(2_000_000);
    expect([flag('gdpAgriculture', '01001'), flag('gdpUtilities', '01001'), flag('gdp', '01001')]).toEqual([LEVEL.state, 0, 0]);
    // The combined area's withheld sector is filled before the area is divided.
    expect(value('gdpGovernment', '01007')).toBeCloseTo(1_000_000 * 0.75);
    expect(flag('gdpGovernment', '01007')).toBe(LEVEL.state);
    expect(flag('gdpUtilities', '01007')).toBe(LEVEL.split);
    expect(assets.summary.gdpCellsEstimated).toBe(2 + 2);
  });

  it('estimates businesses for a county the file leaves out', () => {
    // State rate: 190 establishments on the personal income of the four covered counties.
    const rate = 190 / (3800 * 50000);
    expect(value('establishments', '01009')).toBe(Math.round(100 * 50000 * rate));
    expect(flag('establishments', '01009')).toBe(LEVEL.state);
    expect(value('establishmentsRetail', '01001')).toBe(50);
    expect(value('businessPayroll', '01001')).toBe(25_000_000);
    expect(flag('establishmentsRetail', '01009')).toBe(LEVEL.state);
  });

  it('treats a county absent from the permit file as having no permits', () => {
    expect(value('permitUnitsSingle', '01001')).toBe(15);
    expect(value('permitUnitsMulti', '01003')).toBe(4);
    expect(value('permitValue', '01005')).toBe(0);
    expect(flag('permitValue', '01005')).toBe(0);
    expect(flag('permitValue', '66010')).toBe(LEVEL.national);
    expect(past('permitUnits_2025', '01003')).toBe(16);
    expect(assets.summary.joins.find((join) => join.id === 'bps')).toMatchObject({ matched: 2, unmatched: [] });
    expect(assets.summary.joins.find((join) => join.id === 'rpp')).toMatchObject({ rows: 2, matched: 2, unmatched: ['20000'] });
  });

  it('reads the labor snapshot and interpolates a skipped month', () => {
    expect(value('unemploymentRate', '01003')).toBeCloseTo(0.06);
    expect(value('laborForce', '01003')).toBe(1000);
    expect(past('unemploymentRate_202605', '01003')).toBeCloseTo(0.05);
    expect(past('unemploymentRateAnnual_2024', '01009')).toBeCloseTo(0.03);
    expect(flag('unemploymentRate', '66010')).toBe(LEVEL.national);
  });

  it('chains house prices from the county, metro and state indexes', () => {
    expect(past('housePriceIndex_2023', '01001')).toBe(100);
    expect(past('housePriceIndex_2025', '01001')).toBeCloseTo(115.5);
    expect(past('housePriceIndex_2025', '01003')).toBeCloseTo(100 * 1.08 * 1.08, 3);
    // 01005 has its own index only from 2024: the 2024 change comes from the state.
    expect(past('housePriceIndex_2025', '01005')).toBeCloseTo(100 * 1.02 * 1.03, 3);
    expect([flag('housePriceGrowth', '01001'), flag('housePriceGrowth', '01003'), flag('housePriceGrowth', '01005'), flag('housePriceGrowth', '66010')]).toEqual([0, LEVEL.metro, LEVEL.state, LEVEL.national]);
    expect(value('housePriceChange1y', '01001')).toBeCloseTo(0.08);
    expect(value('housePriceChange1y', '01005')).toBeCloseTo(0.02);
  });

  it('treats an unrated hazard as zero and estimates hazards where there is no row', () => {
    expect(value('hurricaneAnnualLoss', '01001')).toBe(60000);
    expect(value('tornadoAnnualLoss', '01001')).toBe(0);
    expect(flag('tornadoAnnualLoss', '01001')).toBe(0);
    expect(value('hazardRiskScore', '66010')).toBeCloseTo(60);
    expect(flag('hazardRiskScore', '66010')).toBe(LEVEL.national);
    expect(value('buildingValue', '66010')).toBe(80_000_000);
    expect(value('buildingValue', '66020')).toBe(0);
  });

  it('uses the metro price parity and backs the metro out of the state figure elsewhere', () => {
    expect(value('priceParity', '01001')).toBeCloseTo(1.04);
    expect(flag('priceParity', '01001')).toBe(LEVEL.metro);
    // State 0.99 on income shares 3000 metro, 900 elsewhere.
    expect(value('priceParity', '01005')).toBeCloseTo((0.99 * 3900 - 1.04 * 3000) / 900);
    // Housing would come out negative; it is held at the cheapest metro area in the file.
    expect(value('priceParityHousing', '01005')).toBeCloseTo(0.5);
    expect(flag('priceParity', '01005')).toBe(LEVEL.state);
    expect(value('priceParity', '66010')).toBeCloseTo(0.88);
    expect(flag('priceParityHousing', '66010')).toBe(LEVEL.national);
  });

  it('fails when a combined area does not match its counties', () => {
    const base = inputs();
    const income = bea({ '01001': { 1: [1, 1, 1], 2: [0, 0, 1000] }, '01901': { 1: [1, 1, 1], 2: [0, 0, 999999] } });
    expect(() => buildCountyFeatures({ ...base, bea: { ...base.bea, income } }, CONFIG)).toThrow(/combined area 01901/);
  });

  it('fails when a source matches too few counties or a market has no population', () => {
    expect(() => build({}, { ...CONFIG, gates: { ...CONFIG.gates, minimumMatched: { cbp: 5 } } })).toThrow(/County Business Patterns: matched 4 counties/);
    expect(() => build({}, { ...CONFIG, populationOverrides: [] })).toThrow(/No population in any supplied file for: 66020/);
    expect(() => build({}, { ...CONFIG, beaCombinedAreas: { '01901': ['01007', '01999'] } })).toThrow(/01999, which is not a county/);
  });

  it('renders the validation report', () => {
    const html = renderCountyFeaturesReport(assets, { geoIndex, states });
    expect(html).toContain('Population of 66020 County 66020: 0');
    expect(html).toContain('Incomes and home values in state 66 set to 0.5');
    expect(formatFeature(26.42e12, 'dollars')).toBe('$26.42 trillion');
    expect(formatFeature(0.044, 'rate')).toBe('4.4%');
  });
});

describe('county-features.json', () => {
  it('loads, and no county sits in two combined areas', async () => {
    const config = await loadCountyFeaturesConfig();
    const members = Object.values(config.beaCombinedAreas).flat();
    expect(new Set(members).size).toBe(members.length);
    expect(new Set(config.populationOverrides.map((entry) => entry.fips)).size).toBe(config.populationOverrides.length);
  });
});
