/**
 * County features stage (02_data_pipeline.md §7): joins the regional sources to the county index
 * and fills what a source does not publish from the metro area, state or nation, flagging every
 * filled value.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { gameConfig } from '@denovo/config';
import { IMPUTATION_LEVELS, countyFeaturesMetaSchema, type CountyFeaturesMeta, type FeatureUnit } from '@denovo/data-schema';
import type { GeoContext } from '../geo/context';
import { BEA_LINES, beaValue, readBea, requireBeaYear, type BeaInputs, type BeaTable } from './bea';
import {
  AGE_BANDS,
  CBP_SECTORS,
  SIZE_CLASSES,
  readAcs,
  readCbp,
  readPermits,
  readPopulationEstimates,
  type AcsCounty,
  type CbpCounty,
  type PermitCounty,
  type PopulationEstimates,
} from './census';
import type { CountyFeaturesConfig } from './config';
import { annualChange, readHpi, yearOverYear, type HpiData } from './fhfa';
import { LEVEL, imputeAmount, imputeAverage, worstFlags, type Scope } from './impute';
import { interpolateGaps, readLaus, type LausCounty, type LausData } from './laus';
import { renderCountyFeaturesReport } from './report';
import { HAZARDS, readNri, readSoi, type NriCounty, type SoiCounty } from './soi-nri';
import { FeatureTable } from './table';

export interface CountyFeatureInputs {
  geo: Pick<GeoContext, 'geoIndex' | 'states' | 'msas'>;
  /** Snapshot month, `YYYY-MM`. */
  asOf: string;
  bea: BeaInputs;
  population: PopulationEstimates;
  acs: ReadonlyMap<string, AcsCounty>;
  cbp: { rows: ReadonlyMap<string, CbpCounty>; year: number };
  permits: ReadonlyMap<number, ReadonlyMap<string, PermitCounty>>;
  laus: LausData;
  hpi: HpiData;
  soi: { rows: ReadonlyMap<string, SoiCounty>; year: number };
  nri: ReadonlyMap<string, NriCounty>;
}

export interface SourceJoin {
  id: string;
  title: string;
  period: string;
  /** County-level rows in the file. */
  rows: number;
  /** Counties of the game that the file covers. */
  matched: number;
  /** Codes in the file that are not counties of the game. */
  unmatched: string[];
}

export interface CountyFeaturesSummary {
  counties: number;
  asOf: string;
  populationSources: Record<string, number>;
  joins: SourceJoin[];
  /** Counties at each imputation level, for every flag column. */
  coverage: { table: 'features' | 'history'; flag: string; columns: string[]; levels: number[] }[];
  nationalChecks: { label: string; counties: number; published: number; gap: number }[];
  combinedAreas: { code: string; members: string[]; published: number; counties: number }[];
  /** National sums of the main amounts, for a sense check. */
  totals: { label: string; value: number; unit: FeatureUnit }[];
  extremes: { label: string; unit: FeatureUnit; top: { county: number; value: number }[]; bottom: { county: number; value: number }[] }[];
  /** GDP sector cells withheld by the source and estimated from the county's undisclosed remainder. */
  gdpCellsEstimated: number;
  gdpCells: number;
  assumptions: { what: string; basis: string; counties: number }[];
  files: { file: string; bytes: number; gzipBytes: number; columns: number }[];
}

export interface CountyFeatureAssets {
  meta: CountyFeaturesMeta;
  features: Uint8Array;
  history: Uint8Array;
  /** The feature columns in memory, for the stages that follow. */
  table: FeatureTable;
  summary: CountyFeaturesSummary;
}

type PopulationRow = NonNullable<ReturnType<PopulationEstimates['rows']['get']>>;

const FEATURES_FILE = 'county-features.bin';
const HISTORY_FILE = 'county-history.bin';

export function buildCountyFeatures(inputs: CountyFeatureInputs, config: CountyFeaturesConfig): CountyFeatureAssets {
  const counties = inputs.geo.geoIndex.counties;
  const n = counties.length;
  const states = inputs.geo.states.states;
  const cbsas = inputs.geo.msas.cbsas;
  const indexOf = new Map(counties.map((county) => [county.fips, county.idx]));
  const stateFipsOf = counties.map((county) => states[county.state]?.fips ?? '');
  const scope: Scope = {
    count: n,
    cbsa: Int32Array.from(counties, (county) => county.cbsa ?? -1),
    state: Int32Array.from(counties, (county) => county.state),
  };
  const impute = (name: string) => ({ name, metroMinDonors: config.metroMinDonors });
  const blank = () => new Float64Array(n).fill(Number.NaN);
  const noFlags = () => new Uint8Array(n);
  const features = new FeatureTable(n);
  const history = new FeatureTable(n);
  const joins: SourceJoin[] = [];
  const sources: CountyFeaturesMeta['sources'] = [];

  /** Line a source up with the county index and record how well it matched. */
  function join<T>(id: string, title: string, period: string, rows: ReadonlyMap<string, T>, countsAsMatch: (row: T) => boolean = () => true) {
    const byCounty = counties.map((county) => rows.get(county.fips));
    sources.push({ id, title, period });
    joins.push({
      id,
      title,
      period,
      rows: rows.size,
      matched: byCounty.filter((row) => row !== undefined && countsAsMatch(row)).length,
      unmatched: [...rows.keys()].filter((code) => !indexOf.has(code)).sort(),
    });
    return byCounty;
  }
  const column = <T>(rows: readonly (T | undefined)[], pick: (row: T) => number) =>
    Float64Array.from(rows, (row) => (row === undefined ? Number.NaN : pick(row)));
  const sum = (values: ArrayLike<number>, when: (c: number) => boolean = () => true) => {
    let total = 0;
    for (let c = 0; c < n; c += 1) if (when(c)) total += values[c] ?? 0;
    return total;
  };
  /** Annualized growth between two positive levels `years` apart. */
  const growth = (from: number, to: number, years: number) => (from > 0 && to > 0 ? (to / from) ** (1 / years) - 1 : Number.NaN);

  // ---- 1. Population ----
  const popRows = join('popest', 'Census Bureau county population estimates', `${inputs.population.years[0]}-${inputs.population.years.at(-1)}`, inputs.population.rows);
  const acsRows = join('acs', 'American Community Survey 5-year tables', 'latest 5-year release', inputs.acs);
  const nriRows = join('nri', 'FEMA National Risk Index county table', 'latest release', inputs.nri);
  const overrides = new Map(config.populationOverrides.map((entry) => [entry.fips, entry]));
  const population = blank();
  const populationFlags = noFlags();
  const populationSources: Record<string, number> = {};
  const assumptions: CountyFeaturesSummary['assumptions'] = [];
  const noPopulation: string[] = [];
  counties.forEach((county, c) => {
    const candidates: [string, number | undefined][] = [
      ['Population estimates', popRows[c]?.population.at(-1)],
      ['American Community Survey', acsRows[c]?.population],
      ['National Risk Index (2020 Census)', nriRows[c]?.population],
    ];
    const found = candidates.find(([, value]) => value !== undefined && Number.isFinite(value));
    const override = overrides.get(county.fips);
    if (found) population[c] = found[1] ?? 0;
    else if (override) {
      population[c] = override.population;
      populationFlags[c] = LEVEL.assumed;
      assumptions.push({ what: `Population of ${county.fips} ${county.name}: ${override.population.toLocaleString('en-US')}`, basis: override.basis, counties: 1 });
    } else noPopulation.push(`${county.fips} ${county.name}`);
    const label = found ? found[0] : 'Pipeline config';
    populationSources[label] = (populationSources[label] ?? 0) + 1;
  });
  if (noPopulation.length > 0) {
    throw new Error(`No population in any supplied file for: ${noPopulation.join('; ')}. Add them to populationOverrides in config/county-features.json.`);
  }
  features.add({ name: 'population', type: 'u32', unit: 'count', label: 'Resident population', source: 'popest' }, population, populationFlags);

  const popYears = inputs.population.years;
  const lastPop = popYears.length - 1;
  const firstPop = Math.max(0, lastPop - config.growthYears);
  const spanPop = (popYears[lastPop] ?? 0) - (popYears[firstPop] ?? 0);
  const averageOfLast = (values: readonly number[]) => values.slice(firstPop + 1).reduce((a, b) => a + b, 0) / Math.max(1, lastPop - firstPop);
  const demographics: [string, string, (row: PopulationRow) => number][] = [
    ['populationGrowth', `Population growth per year over ${spanPop} years`, (row) => growth(row.population[firstPop] ?? 0, row.population[lastPop] ?? 0, spanPop)],
    ['naturalChangeRate', 'Births minus deaths per year, per resident', (row) => averageOfLast(row.naturalChange) / (row.population[lastPop] || Number.NaN)],
    ['netMigrationRate', 'Net migration per year, per resident', (row) => averageOfLast(row.netMigration) / (row.population[lastPop] || Number.NaN)],
  ];
  for (const [name, label, pick] of demographics) {
    const values = column(popRows, pick);
    const flags = noFlags();
    imputeAverage(values, population, flags, scope, impute(name));
    features.add({ name, type: 'f32', unit: 'rate', label, source: 'popest', signed: true }, values, flags);
  }

  // ---- 2. Households, age, income, housing, vehicles, internet (ACS) ----
  const households = column(acsRows, (row) => row.households);
  const householdFlags = noFlags();
  imputeAmount(households, population, householdFlags, scope, impute('households'));
  features.add({ name: 'households', type: 'u32', unit: 'count', label: 'Households', source: 'acs' }, households, householdFlags);

  const ageFlags = noFlags();
  AGE_BANDS.forEach((band, b) => {
    const values = column(acsRows, (row) => (row.ageBands[b] ?? Number.NaN) / (row.population || Number.NaN));
    imputeAverage(values, population, ageFlags, scope, impute(`age${band}`));
    features.add({ name: `age${band}`, type: 'f32', unit: 'share', label: `Share of residents aged ${band.replace('to', '-').replace('Under', 'under ').replace('Plus', ' and over')}`, source: 'acs', flag: 'ageFlag' }, values, ageFlags);
  });

  const incomeRatio = new Map(config.incomeRelativeToNation.map((entry) => [entry.state, entry]));
  /** A national figure standing in for a territory is scaled by the configured income ratio. */
  const scaleAssumed = (values: Float64Array, flags: Uint8Array) => {
    for (let c = 0; c < n; c += 1) {
      const entry = incomeRatio.get(stateFipsOf[c] ?? '');
      if (!entry || flags[c] !== LEVEL.national) continue;
      values[c] = (values[c] ?? 0) * entry.ratio;
      flags[c] = LEVEL.assumed;
    }
  };
  const medianIncome = column(acsRows, (row) => row.medianHouseholdIncome);
  const medianIncomeFlags = noFlags();
  imputeAverage(medianIncome, households, medianIncomeFlags, scope, impute('medianHouseholdIncome'));
  scaleAssumed(medianIncome, medianIncomeFlags);
  features.add({ name: 'medianHouseholdIncome', type: 'f32', unit: 'dollars', label: 'Median household income', source: 'acs' }, medianIncome, medianIncomeFlags);
  for (const entry of config.incomeRelativeToNation) {
    const affected = sum(Float64Array.from(medianIncomeFlags, (flag, c) => (flag === LEVEL.assumed && stateFipsOf[c] === entry.state ? 1 : 0)));
    if (affected > 0) assumptions.push({ what: `Incomes and home values in state ${entry.state} set to ${entry.ratio} × national`, basis: entry.basis, counties: affected });
  }

  const ownership = column(acsRows, (row) => row.ownerOccupied / (row.occupiedUnits || Number.NaN));
  const ownershipFlags = noFlags();
  imputeAverage(ownership, households, ownershipFlags, scope, impute('homeownershipRate'));
  features.add({ name: 'homeownershipRate', type: 'f32', unit: 'share', label: 'Share of occupied homes that are owner occupied', source: 'acs' }, ownership, ownershipFlags);
  const ownerHouseholds = Float64Array.from(households, (value, c) => value * (ownership[c] ?? 0));

  const homeValue = column(acsRows, (row) => row.medianHomeValue);
  const homeValueFlags = noFlags();
  imputeAverage(homeValue, ownerHouseholds, homeValueFlags, scope, impute('medianHomeValue'));
  scaleAssumed(homeValue, homeValueFlags);
  features.add({ name: 'medianHomeValue', type: 'f32', unit: 'dollars', label: 'Median value of owner-occupied homes', source: 'acs' }, homeValue, homeValueFlags);

  const vehicleHouseholds = (row: AcsCounty) => row.vehicles.reduce((a, b) => a + b, 0) || Number.NaN;
  const acsRatios: [string, FeatureUnit, string, (row: AcsCounty) => number][] = [
    ['vehiclesPerHousehold', 'ratio', 'Vehicles per household', (row) => row.vehicles.reduce((total, count, k) => total + count * (k === 4 ? config.vehiclesInTopClass : k), 0) / vehicleHouseholds(row)],
    ['noVehicleShare', 'share', 'Share of households with no vehicle', (row) => (row.vehicles[0] ?? Number.NaN) / vehicleHouseholds(row)],
    ['broadbandShare', 'share', 'Share of households with a broadband subscription', (row) => row.broadband / (row.internetHouseholds || Number.NaN)],
    ['noInternetShare', 'share', 'Share of households with no internet access', (row) => row.noInternet / (row.internetHouseholds || Number.NaN)],
  ];
  for (const [name, unit, label, pick] of acsRatios) {
    const values = column(acsRows, pick);
    const flags = noFlags();
    imputeAverage(values, households, flags, scope, impute(name));
    features.add({ name, type: 'f32', unit, label, source: 'acs' }, values, flags);
  }
  /** Household income mass: the basis for placing personal income where BEA has no figure. */
  const incomeMass = Float64Array.from(households, (value, c) => value * (medianIncome[c] ?? 0));

  // ---- 3. BEA personal income ----
  const year = config.beaYear;
  requireBeaYear(inputs.bea.income, year, 'CAINC1');
  requireBeaYear(inputs.bea.components, year, 'CAINC4');
  requireBeaYear(inputs.bea.gdp, year, 'CAGDP2');
  const combined = Object.entries(config.beaCombinedAreas).map(([code, members]) => ({
    code,
    members: members.map((fips) => {
      const index = indexOf.get(fips);
      if (index === undefined) throw new Error(`config/county-features.json: beaCombinedAreas ${code} names ${fips}, which is not a county`);
      return index;
    }),
  }));
  /** Divide a combined area's value among its counties by population (evenly if nobody lives there). */
  function splitCombined(values: Float64Array, flags: Uint8Array, areaValue: (code: string) => number): void {
    for (const area of combined) {
      const value = areaValue(area.code);
      if (!Number.isFinite(value)) continue;
      const people = area.members.reduce((total, c) => total + (population[c] ?? 0), 0);
      for (const c of area.members) {
        if (Number.isFinite(values[c])) continue;
        values[c] = value * (people > 0 ? (population[c] ?? 0) / people : 1 / area.members.length);
        flags[c] = Math.max(flags[c] ?? 0, LEVEL.split);
      }
    }
  }
  /** One line and year of a BEA table by county, in dollars. */
  function beaCounties(table: BeaTable, line: number, atYear: number): { values: Float64Array; flags: Uint8Array } {
    const values = Float64Array.from(counties, (county) => beaValue(table, county.fips, line, atYear) * 1000);
    const flags = noFlags();
    splitCombined(values, flags, (code) => beaValue(table, code, line, atYear) * 1000);
    return { values, flags };
  }
  const countyCodes = (table: BeaTable) => new Map([...table.areas].filter(([code]) => !code.endsWith('000') && !(code in config.beaCombinedAreas)));

  const combinedAreas: CountyFeaturesSummary['combinedAreas'] = [];
  for (const area of combined) {
    const published = beaValue(inputs.bea.income, area.code, BEA_LINES.income.population, year);
    if (!Number.isFinite(published)) continue;
    const ours = area.members.reduce((total, c) => total + (population[c] ?? 0), 0);
    combinedAreas.push({ code: area.code, members: area.members.map((c) => counties[c]?.fips ?? ''), published, counties: ours });
    if (Math.abs(ours - published) > config.gates.combinedAreaPopulation * published) {
      throw new Error(`BEA combined area ${area.code}: population ${published} in the file but ${ours} for the counties in config/county-features.json`);
    }
  }

  const income = beaCounties(inputs.bea.income, BEA_LINES.income.personalIncome, year);
  const incomeReported = Uint8Array.from(income.values, (value) => (Number.isFinite(value) ? 1 : 0));
  const beaPeriod = `${inputs.bea.income.years[0]}-${inputs.bea.income.years.at(-1)}`;
  join('bea', 'BEA county personal income (CAINC1, CAINC4)', beaPeriod, countyCodes(inputs.bea.income));
  (joins.at(-1) as SourceJoin).matched = sum(incomeReported);
  imputeAmount(income.values, incomeMass, income.flags, scope, impute('personalIncome'));
  const personalIncome = income.values;
  features.add({ name: 'personalIncome', type: 'f64', unit: 'dollars', label: `Personal income, ${year}`, source: 'bea' }, personalIncome, income.flags);

  const nationalChecks: CountyFeaturesSummary['nationalChecks'] = [];
  function checkNational(label: string, values: Float64Array, reported: Uint8Array, table: BeaTable, line: number): void {
    // State lines, not the U.S. line: national GDP includes federal activity abroad that no county receives.
    const published = states.reduce((total, state) => total + (beaValue(table, `${state.fips}000`, line, year) * 1000 || 0), 0);
    if (!(published > 0)) return;
    const ours = sum(values, (c) => reported[c] === 1);
    const gap = ours / published - 1;
    nationalChecks.push({ label, counties: ours, published, gap });
    if (Math.abs(gap) > config.gates.nationalTotals) {
      throw new Error(`${label}: counties add to ${ours.toFixed(0)} but the state lines add to ${published.toFixed(0)}`);
    }
  }
  checkNational(`Personal income ${year}`, personalIncome, incomeReported, inputs.bea.income, BEA_LINES.income.personalIncome);

  const perCapita = Float64Array.from(personalIncome, (value, c) => ((population[c] ?? 0) > 0 ? value / (population[c] ?? 1) : Number.NaN));
  const perCapitaFlags = Uint8Array.from(income.flags);
  imputeAverage(perCapita, population, perCapitaFlags, scope, impute('perCapitaPersonalIncome'));
  features.add({ name: 'perCapitaPersonalIncome', type: 'f32', unit: 'dollars', label: `Personal income per resident, ${year}`, source: 'bea' }, perCapita, perCapitaFlags);

  const componentLabels: Record<keyof typeof BEA_LINES.components, string> = {
    netEarnings: 'Net earnings by place of residence',
    dividendsInterestRent: 'Dividends, interest and rent',
    transferReceipts: 'Personal current transfer receipts',
    wagesAndSalaries: 'Wages and salaries by place of work',
    proprietorsIncome: "Proprietors' income",
    farmIncome: 'Farm income',
  };
  for (const [name, label] of Object.entries(componentLabels) as [keyof typeof BEA_LINES.components, string][]) {
    const part = beaCounties(inputs.bea.components, BEA_LINES.components[name], year);
    imputeAmount(part.values, personalIncome, part.flags, scope, impute(name));
    features.add({ name, type: 'f64', unit: 'dollars', label: `${label}, ${year}`, source: 'bea', signed: name === 'farmIncome' || name === 'proprietorsIncome' }, part.values, part.flags);
  }

  /** Annualized growth of a BEA line over `growthYears`, and its annual history. */
  function growthAndHistory(table: BeaTable, line: number, latest: Float64Array, latestFlags: Uint8Array, name: string, label: string): void {
    const fromYear = Math.max(year - config.growthYears, table.years[0] ?? year);
    const earlier = beaCounties(table, line, fromYear).values;
    const reportedNow = beaCounties(table, line, year).values;
    const rate = Float64Array.from(earlier, (value, c) => growth(value, reportedNow[c] ?? Number.NaN, year - fromYear));
    const rateFlags = noFlags();
    imputeAverage(rate, latest, rateFlags, scope, impute(`${name}Growth`));
    features.add({ name: `${name}Growth`, type: 'f32', unit: 'rate', label: `${label} growth per year, ${fromYear}-${year}`, source: 'bea', signed: true }, rate, rateFlags);

    const years = table.years.filter((y) => y >= config.incomeHistoryFromYear && y <= year);
    let flags = latestFlags;
    const columns = years.map((y) => {
      const past = beaCounties(table, line, y);
      imputeAmount(past.values, latest, past.flags, scope, impute(`${name} ${y}`));
      flags = worstFlags(n, flags, past.flags);
      return past.values;
    });
    history.addSeries({ id: name, type: 'f32', unit: 'dollars', label, source: 'bea', frequency: 'annual' }, years.map(String), columns, flags);
  }
  growthAndHistory(inputs.bea.income, BEA_LINES.income.personalIncome, personalIncome, income.flags, 'personalIncome', 'Personal income');

  // ---- 4. BEA GDP by sector ----
  const sectors = BEA_LINES.gdpSectors;
  let gdpCellsEstimated = 0;
  let gdpCells = 0;
  /** A BEA area's sector values with withheld cells filled from its undisclosed remainder. */
  function gdpArea(code: string): { total: number; values: number[]; level: number[] } | null {
    const total = beaValue(inputs.bea.gdp, code, BEA_LINES.gdpTotal, year) * 1000;
    if (!Number.isFinite(total)) return null;
    const values = sectors.map((sector) => beaValue(inputs.bea.gdp, code, sector.line, year) * 1000);
    const level = values.map(() => LEVEL.reported);
    const withheld = values.flatMap((value, k) => (Number.isFinite(value) ? [] : [k]));
    if (withheld.length === 0) return { total, values, level };
    const remainder = Math.max(0, total - values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0));
    // Weight the withheld sectors by their size in the state, or in the nation where the state withholds too.
    const weights = withheld.map((k) => {
      const line = sectors[k]?.line ?? 0;
      const inState = beaValue(inputs.bea.gdp, `${code.slice(0, 2)}000`, line, year);
      const usable = inState > 0;
      level[k] = usable ? LEVEL.state : LEVEL.national;
      return usable ? inState : Math.max(0, beaValue(inputs.bea.gdp, '00000', line, year)) || 0;
    });
    const weightTotal = weights.reduce((a, b) => a + b, 0);
    withheld.forEach((k, i) => {
      values[k] = remainder * (weightTotal > 0 ? (weights[i] ?? 0) / weightTotal : 1 / withheld.length);
    });
    return { total, values, level };
  }
  const gdp = blank();
  const gdpFlags = noFlags();
  const sectorValues = sectors.map(() => blank());
  const sectorFlags = sectors.map(() => noFlags());
  const place = (c: number, area: NonNullable<ReturnType<typeof gdpArea>>, share: number, level: number) => {
    gdp[c] = area.total * share;
    gdpFlags[c] = level;
    sectors.forEach((_, k) => {
      (sectorValues[k] as Float64Array)[c] = (area.values[k] ?? 0) * share;
      (sectorFlags[k] as Uint8Array)[c] = Math.max(level, area.level[k] ?? 0);
      gdpCells += 1;
      if ((area.level[k] ?? 0) > LEVEL.reported) gdpCellsEstimated += 1;
    });
  };
  counties.forEach((county, c) => {
    const area = gdpArea(county.fips);
    if (area) place(c, area, 1, LEVEL.reported);
  });
  for (const group of combined) {
    const area = gdpArea(group.code);
    if (!area) continue;
    const people = group.members.reduce((total, c) => total + (population[c] ?? 0), 0);
    for (const c of group.members) {
      if (!Number.isFinite(gdp[c])) place(c, area, people > 0 ? (population[c] ?? 0) / people : 1 / group.members.length, LEVEL.split);
    }
  }
  const gdpReported = Uint8Array.from(gdp, (value) => (Number.isFinite(value) ? 1 : 0));
  join('gdp', 'BEA county GDP by industry (CAGDP2)', `${inputs.bea.gdp.years[0]}-${inputs.bea.gdp.years.at(-1)}`, countyCodes(inputs.bea.gdp));
  (joins.at(-1) as SourceJoin).matched = sum(gdpReported);
  imputeAmount(gdp, personalIncome, gdpFlags, scope, impute('gdp'));
  features.add({ name: 'gdp', type: 'f64', unit: 'dollars', label: `Gross domestic product, ${year}`, source: 'gdp' }, gdp, gdpFlags);
  checkNational(`GDP ${year}`, gdp, gdpReported, inputs.bea.gdp, BEA_LINES.gdpTotal);
  sectors.forEach((sector, k) => {
    const values = sectorValues[k] as Float64Array;
    const flags = sectorFlags[k] as Uint8Array;
    imputeAmount(values, gdp, flags, scope, impute(`gdp${sector.key}`));
    features.add({ name: `gdp${sector.key}`, type: 'f64', unit: 'dollars', label: `GDP: ${sector.label}, ${year}`, source: 'gdp', signed: true }, values, flags);
  });
  for (let c = 0; c < n; c += 1) {
    const parts = sectorValues.reduce((total, values) => total + (values[c] ?? 0), 0);
    // The source rounds every sector to $1,000.
    if (Math.abs(parts - (gdp[c] ?? 0)) > 1000 * sectors.length + 1e-6 * Math.abs(gdp[c] ?? 0)) {
      throw new Error(`GDP sectors of ${counties[c]?.fips ?? c} add to ${parts.toFixed(0)}, not the total ${(gdp[c] ?? 0).toFixed(0)}`);
    }
  }
  growthAndHistory(inputs.bea.gdp, BEA_LINES.gdpTotal, gdp, gdpFlags, 'gdp', 'Gross domestic product');

  // ---- 5. Businesses (County Business Patterns) ----
  const cbpRows = join('cbp', 'Census Bureau County Business Patterns', String(inputs.cbp.year), inputs.cbp.rows);
  const cbpYear = inputs.cbp.year;
  const establishments = column(cbpRows, (row) => row.establishments);
  const businessTotals: [string, 'u32' | 'f64', FeatureUnit, string, Float64Array][] = [
    ['establishments', 'u32', 'count', `Business establishments, ${cbpYear}`, establishments],
    ['businessEmployment', 'u32', 'count', `Employees of business establishments, mid-March ${cbpYear}`, column(cbpRows, (row) => row.employment)],
    ['businessPayroll', 'f64', 'dollars', `Annual payroll of business establishments, ${cbpYear}`, column(cbpRows, (row) => row.payroll * 1000)],
  ];
  for (const [name, type, unit, label, values] of businessTotals) {
    const flags = noFlags();
    imputeAmount(values, personalIncome, flags, scope, impute(name));
    features.add({ name, type, unit, label, source: 'cbp' }, values, flags);
  }
  const sizeFlags = noFlags();
  SIZE_CLASSES.forEach((size, k) => {
    const values = column(cbpRows, (row) => row.sizes[k] ?? 0);
    imputeAmount(values, establishments, sizeFlags, scope, impute(`establishments${size.key}`));
    features.add({ name: `establishments${size.key}`, type: 'u32', unit: 'count', label: `Establishments with ${size.label} (classes the source withholds are estimated)`, source: 'cbp', flag: 'establishmentSizeFlag' }, values, sizeFlags);
  });
  const businessSectorFlags = noFlags();
  CBP_SECTORS.forEach((sector, k) => {
    const values = column(cbpRows, (row) => row.sectors[k] ?? 0);
    imputeAmount(values, establishments, businessSectorFlags, scope, impute(`establishments${sector.key}`));
    features.add({ name: `establishments${sector.key}`, type: 'u32', unit: 'count', label: `Establishments: ${sector.label}`, source: 'cbp', flag: 'establishmentSectorFlag' }, values, businessSectorFlags);
  });

  // ---- 6. Income composition (IRS Statistics of Income) ----
  const soiRows = join('soi', 'IRS Statistics of Income county data', `tax year ${inputs.soi.year}`, inputs.soi.rows);
  const soiColumns: [string, 'u32' | 'f64', FeatureUnit, string, (row: SoiCounty) => number, Float64Array, boolean][] = [
    ['taxReturns', 'u32', 'count', 'Individual income tax returns', (row) => row.returns, households, false],
    ['adjustedGrossIncome', 'f64', 'dollars', 'Adjusted gross income', (row) => row.agi, personalIncome, true],
    ['taxableInterest', 'f64', 'dollars', 'Taxable interest income', (row) => row.taxableInterest, personalIncome, false],
    ['ordinaryDividends', 'f64', 'dollars', 'Ordinary dividend income', (row) => row.ordinaryDividends, personalIncome, false],
    ['netCapitalGains', 'f64', 'dollars', 'Net capital gains', (row) => row.netCapitalGains, personalIncome, true],
    ['iraDistributions', 'f64', 'dollars', 'Taxable IRA distributions', (row) => row.iraDistributions, personalIncome, false],
    ['pensionsAnnuities', 'f64', 'dollars', 'Taxable pensions and annuities', (row) => row.pensionsAnnuities, personalIncome, false],
    ['highIncomeReturns', 'u32', 'count', 'Returns with adjusted gross income of $200,000 or more', (row) => row.returnsHigh, households, false],
    ['highIncomeAgi', 'f64', 'dollars', 'Adjusted gross income on returns of $200,000 or more', (row) => row.agiHigh, personalIncome, false],
  ];
  for (const [name, type, unit, label, pick, basis, signed] of soiColumns) {
    const values = column(soiRows, pick);
    const flags = noFlags();
    imputeAmount(values, basis, flags, scope, impute(name));
    features.add({ name, type, unit, label: `${label}, ${inputs.soi.year}`, source: 'soi', signed }, values, flags);
  }

  // ---- 7. Labor market (BLS LAUS) ----
  const lausRows = join('laus', 'BLS Local Area Unemployment Statistics', `${inputs.laus.annualYears[0] ?? ''}-${inputs.asOf}`, inputs.laus.rows, (row) => Number.isFinite(row.laborForce));
  const laborForce = column(lausRows, (row) => row.laborForce);
  const laborForceFlags = noFlags();
  imputeAmount(laborForce, population, laborForceFlags, scope, impute('laborForce'));
  features.add({ name: 'laborForce', type: 'u32', unit: 'count', label: `Labor force, ${inputs.asOf}`, source: 'laus' }, laborForce, laborForceFlags);
  const employed = column(lausRows, (row) => row.employed);
  const employedFlags = noFlags();
  imputeAmount(employed, laborForce, employedFlags, scope, impute('employed'));
  features.add({ name: 'employed', type: 'u32', unit: 'count', label: `Employed residents, ${inputs.asOf}`, source: 'laus' }, employed, employedFlags);
  const lastMonth = inputs.laus.months.length - 1;
  const unemploymentRate = column(lausRows, (row) => {
    const published = (row.monthlyRate[lastMonth] ?? Number.NaN) / 100;
    return Number.isFinite(published) ? published : 1 - row.employed / (row.laborForce || Number.NaN);
  });
  const unemploymentFlags = noFlags();
  imputeAverage(unemploymentRate, laborForce, unemploymentFlags, scope, impute('unemploymentRate'));
  features.add({ name: 'unemploymentRate', type: 'f32', unit: 'rate', label: `Unemployment rate, ${inputs.asOf}`, source: 'laus' }, unemploymentRate, unemploymentFlags);

  const rateSeries = (id: string, label: string, frequency: 'annual' | 'monthly', periods: string[], pick: (row: LausCounty) => Float64Array) => {
    const perCounty = lausRows.map((row) => {
      if (!row) return null;
      const values = Float64Array.from(pick(row));
      if (frequency === 'monthly') interpolateGaps(values);
      return values;
    });
    let flags: Uint8Array = noFlags();
    const columns = periods.map((period, p) => {
      const values = Float64Array.from(perCounty, (series) => (series?.[p] ?? Number.NaN) / 100);
      const columnFlags = noFlags();
      imputeAverage(values, laborForce, columnFlags, scope, impute(`${id} ${period}`));
      flags = worstFlags(n, flags, columnFlags);
      return values;
    });
    history.addSeries({ id, type: 'f32', unit: 'rate', label, source: 'laus', frequency }, periods, columns, flags);
  };
  rateSeries('unemploymentRateAnnual', 'Unemployment rate, annual average', 'annual', inputs.laus.annualYears.map(String), (row) => row.annualRate);
  rateSeries('unemploymentRate', 'Unemployment rate (months the source skipped are interpolated)', 'monthly', inputs.laus.months, (row) => row.monthlyRate);

  // ---- 8. House prices (FHFA) ----
  const { baseYear, toYear } = config.housePrices;
  const hpiRows = join('fhfa', 'FHFA house price index (county annual; metro and state quarterly)', `${baseYear}-${toYear}`, inputs.hpi.county, (series) => series.has(toYear));
  if (!hpiRows.some((series) => series?.has(toYear))) throw new Error(`FHFA county index has no values for ${toYear}`);
  const metroCode = counties.map(() => '');
  for (const cbsa of cbsas) {
    for (const c of cbsa.counties) metroCode[c] = cbsa.code;
    // FHFA reports the divisions of the largest metro areas instead of the whole area.
    for (const division of cbsa.divisions) for (const c of division.counties) if (inputs.hpi.metro.has(division.code)) metroCode[c] = division.code;
  }
  const stateSeries = states.map((state) => inputs.hpi.state.get(state.abbr));
  const ownersByState = states.map((state) => state.counties.reduce((total, c) => total + (ownerHouseholds[c] ?? 0), 0));
  /** Owner-household-weighted average of the states that have a value. */
  const acrossStates = (pick: (series: ReadonlyMap<number, number> | undefined) => number) => {
    let top = 0;
    let bottom = 0;
    stateSeries.forEach((series, s) => {
      const value = pick(series);
      if (!Number.isFinite(value)) return;
      top += value * (ownersByState[s] ?? 0);
      bottom += ownersByState[s] ?? 0;
    });
    return bottom > 0 ? top / bottom : Number.NaN;
  };
  /** First finite of the metro, state and national figures, with its level. */
  const fromAbove = (c: number, pick: (series: ReadonlyMap<number, number> | undefined) => number, national: number): [number, number] => {
    const metro = pick(inputs.hpi.metro.get(metroCode[c] ?? ''));
    if (Number.isFinite(metro)) return [metro, LEVEL.metro];
    const state = pick(stateSeries[counties[c]?.state ?? -1]);
    if (Number.isFinite(state)) return [state, LEVEL.state];
    if (!Number.isFinite(national)) throw new Error('FHFA state index has no values for the requested period');
    return [national, LEVEL.national];
  };
  const hpiYears = Array.from({ length: toYear - baseYear + 1 }, (_, i) => baseYear + i);
  const hpiColumns = hpiYears.map(() => new Float64Array(n).fill(100));
  const hpiFlags = noFlags();
  hpiYears.slice(1).forEach((y, i) => {
    const national = acrossStates((series) => annualChange(series, y));
    for (let c = 0; c < n; c += 1) {
      const own = (hpiRows[c]?.get(y) ?? Number.NaN) / (hpiRows[c]?.get(y - 1) ?? Number.NaN) - 1;
      const [change, level] = Number.isFinite(own) ? [own, LEVEL.reported] : fromAbove(c, (series) => annualChange(series, y), national);
      (hpiColumns[i + 1] as Float64Array)[c] = ((hpiColumns[i] as Float64Array)[c] ?? 100) * (1 + change);
      hpiFlags[c] = Math.max(hpiFlags[c] ?? 0, level);
    }
  });
  history.addSeries({ id: 'housePriceIndex', type: 'f32', unit: 'index', label: `House price index, ${baseYear} = 100`, source: 'fhfa', frequency: 'annual' }, hpiYears.map(String), hpiColumns, hpiFlags);
  const hpiSpan = Math.min(config.growthYears, hpiYears.length - 1);
  const hpiGrowth = Float64Array.from({ length: n }, (_, c) => growth((hpiColumns.at(-1 - hpiSpan) as Float64Array)[c] ?? 0, (hpiColumns.at(-1) as Float64Array)[c] ?? 0, hpiSpan));
  features.add({ name: 'housePriceGrowth', type: 'f32', unit: 'rate', label: `House price growth per year, ${toYear - hpiSpan}-${toYear}`, source: 'fhfa', signed: true, flag: 'housePriceFlag' }, hpiGrowth, hpiFlags);
  const [asOfYear, asOfMonth] = inputs.asOf.split('-').map(Number) as [number, number];
  const asOfQuarter = Math.ceil(asOfMonth / 3);
  const latestNational = acrossStates((series) => yearOverYear(series, asOfYear, asOfQuarter));
  const latestChange = blank();
  const latestFlags = noFlags();
  for (let c = 0; c < n; c += 1) {
    [latestChange[c], latestFlags[c]] = fromAbove(c, (series) => yearOverYear(series, asOfYear, asOfQuarter), latestNational);
  }
  features.add({ name: 'housePriceChange1y', type: 'f32', unit: 'rate', label: `House price change over the year to ${asOfYear} Q${asOfQuarter} (metro area or state index)`, source: 'fhfa', signed: true }, latestChange, latestFlags);

  // ---- 9. Building permits ----
  const permitYears = [...inputs.permits.keys()].sort((a, b) => a - b);
  const latestPermits = inputs.permits.get(permitYears.at(-1) ?? 0) ?? new Map<string, PermitCounty>();
  join('bps', 'Census Bureau building permits, annual county files', `${permitYears[0] ?? ''}-${permitYears.at(-1) ?? ''}`, latestPermits);
  const permitPicks = { single: (row: PermitCounty) => row.unitsSingle, multi: (row: PermitCounty) => row.unitsMulti, value: (row: PermitCounty) => row.value };
  const permitsByYear = permitYears.map((permitYear) => {
    const rows = inputs.permits.get(permitYear) ?? new Map<string, PermitCounty>();
    const statesInFile = new Set<number>();
    counties.forEach((county) => {
      if (rows.has(county.fips)) statesInFile.add(county.state);
    });
    // A state the file reports only under codes that are not counties of the game (Connecticut before its planning regions).
    const loose = new Map<string, PermitCounty>();
    for (const [code, row] of rows) {
      if (indexOf.has(code)) continue;
      const total = loose.get(code.slice(0, 2)) ?? { unitsSingle: 0, unitsMulti: 0, value: 0 };
      loose.set(code.slice(0, 2), { unitsSingle: total.unitsSingle + row.unitsSingle, unitsMulti: total.unitsMulti + row.unitsMulti, value: total.value + row.value });
    }
    const flags = noFlags();
    const out = {} as Record<keyof typeof permitPicks, Float64Array>;
    for (const [key, pick] of Object.entries(permitPicks) as [keyof typeof permitPicks, (row: PermitCounty) => number][]) {
      const values = Float64Array.from(counties, (county, c) => {
        const row = rows.get(county.fips);
        if (row) return pick(row);
        // No permit-issuing place in a county of a state the file covers: no permits.
        if (statesInFile.has(county.state)) return 0;
        const stateTotal = loose.get(stateFipsOf[c] ?? '');
        const stateIncome = (states[county.state]?.counties ?? []).reduce((total, other) => total + (personalIncome[other] ?? 0), 0);
        if (!stateTotal || !(stateIncome > 0)) return Number.NaN;
        flags[c] = LEVEL.state;
        return (pick(stateTotal) * (personalIncome[c] ?? 0)) / stateIncome;
      });
      imputeAmount(values, personalIncome, flags, scope, impute(`permits ${permitYear}`));
      out[key] = values;
    }
    return { ...out, flags };
  });
  const recent = permitsByYear.slice(-config.permitAverageYears);
  const recentFlags = worstFlags(n, ...recent.map((entry) => entry.flags));
  const recentLabel = `average of ${permitYears.slice(-config.permitAverageYears).join(', ')}`;
  const averageRecent = (key: keyof typeof permitPicks) => Float64Array.from({ length: n }, (_, c) => recent.reduce((total, entry) => total + (entry[key][c] ?? 0), 0) / Math.max(1, recent.length));
  features.add({ name: 'permitUnitsSingle', type: 'f32', unit: 'count', label: `Single-family homes permitted per year (${recentLabel})`, source: 'bps', flag: 'permitFlag' }, averageRecent('single'), recentFlags);
  features.add({ name: 'permitUnitsMulti', type: 'f32', unit: 'count', label: `Homes in multi-unit buildings permitted per year (${recentLabel})`, source: 'bps', flag: 'permitFlag' }, averageRecent('multi'), recentFlags);
  features.add({ name: 'permitValue', type: 'f64', unit: 'dollars', label: `Construction value of homes permitted per year (${recentLabel})`, source: 'bps', flag: 'permitFlag' }, averageRecent('value'), recentFlags);
  history.addSeries(
    { id: 'permitUnits', type: 'f32', unit: 'count', label: 'Homes permitted', source: 'bps', frequency: 'annual' },
    permitYears.map(String),
    permitsByYear.map((entry) => Float64Array.from(entry.single, (value, c) => value + (entry.multi[c] ?? 0))),
    worstFlags(n, ...permitsByYear.map((entry) => entry.flags)),
  );

  // ---- 10. Natural hazards (FEMA National Risk Index) ----
  const buildingValue = column(nriRows, (row) => row.buildingValue);
  const buildingFlags = noFlags();
  imputeAmount(buildingValue, personalIncome, buildingFlags, scope, impute('buildingValue'));
  features.add({ name: 'buildingValue', type: 'f64', unit: 'dollars', label: 'Replacement value of buildings', source: 'nri' }, buildingValue, buildingFlags);
  const annualLoss = column(nriRows, (row) => row.expectedAnnualLoss);
  const annualLossFlags = noFlags();
  imputeAmount(annualLoss, buildingValue, annualLossFlags, scope, impute('expectedAnnualLoss'));
  features.add({ name: 'expectedAnnualLoss', type: 'f64', unit: 'dollars', label: 'Expected annual loss from natural hazards', source: 'nri' }, annualLoss, annualLossFlags);
  const scores: [string, string, (row: NriCounty) => number][] = [
    ['hazardRiskScore', 'National Risk Index score (not scored in the territories)', (row) => row.riskScore],
    ['socialVulnerabilityScore', 'Social vulnerability score (not scored in the territories)', (row) => row.socialVulnerability],
    ['communityResilienceScore', 'Community resilience score (not scored in the territories)', (row) => row.communityResilience],
  ];
  for (const [name, label, pick] of scores) {
    const values = column(nriRows, pick);
    const flags = noFlags();
    imputeAverage(values, population, flags, scope, impute(name));
    features.add({ name, type: 'f32', unit: 'score', label, source: 'nri' }, values, flags);
  }
  const hazardFlags = noFlags();
  HAZARDS.forEach((hazard, h) => {
    // A blank on a county's own row means the hazard is not rated there: zero, not missing.
    const loss = column(nriRows, (row) => (Number.isFinite(row.hazardLoss[h]) ? (row.hazardLoss[h] ?? 0) : 0));
    imputeAmount(loss, buildingValue, hazardFlags, scope, impute(`${hazard.key}AnnualLoss`));
    features.add({ name: `${hazard.key}AnnualLoss`, type: 'f64', unit: 'dollars', label: `Expected annual loss: ${hazard.label}`, source: 'nri', flag: 'hazardFlag' }, loss, hazardFlags);
    const frequency = column(nriRows, (row) => (Number.isFinite(row.hazardFrequency[h]) ? (row.hazardFrequency[h] ?? 0) : 0));
    imputeAverage(frequency, population, hazardFlags, scope, impute(`${hazard.key}Frequency`));
    features.add({ name: `${hazard.key}Frequency`, type: 'f32', unit: 'perYear', label: `Events per year: ${hazard.label}`, source: 'nri', flag: 'hazardFlag' }, frequency, hazardFlags);
  });

  // ---- 11. Price levels (BEA regional price parities) ----
  const rppYear = inputs.bea.rppMetro.years.at(-1) ?? 0;
  requireBeaYear(inputs.bea.rppState, rppYear, 'SARPP');
  const metroAreas = new Map([...inputs.bea.rppMetro.areas].filter(([code]) => !code.startsWith('00')));
  sources.push({ id: 'rpp', title: 'BEA regional price parities (metro areas and states)', period: String(rppYear) });
  joins.push({
    id: 'rpp',
    title: 'BEA regional price parities (metro areas and states)',
    period: String(rppYear),
    rows: metroAreas.size,
    matched: counties.filter((county) => metroAreas.has(cbsas[county.cbsa ?? -1]?.code ?? '')).length,
    unmatched: [...metroAreas.keys()].filter((code) => !cbsas.some((cbsa) => cbsa.code === code)).sort(),
  });
  const parities: [string, number, string][] = [
    ['priceParity', BEA_LINES.rpp.all, 'Price level relative to the nation (all items)'],
    ['priceParityHousing', BEA_LINES.rpp.housing, 'Housing rent level relative to the nation'],
  ];
  for (const [name, line, label] of parities) {
    const values = blank();
    const flags = noFlags();
    // Floor for the estimate outside metro areas: the cheapest metro area in the country.
    const lowestMetro = Math.min(...[...metroAreas.keys()].map((code) => beaValue(inputs.bea.rppMetro, code, line, rppYear) / 100).filter(Number.isFinite));
    counties.forEach((county, c) => {
      const metro = beaValue(inputs.bea.rppMetro, cbsas[county.cbsa ?? -1]?.code ?? '', line, rppYear);
      if (!Number.isFinite(metro)) return;
      values[c] = metro / 100;
      flags[c] = LEVEL.metro;
    });
    const nonmetroNation = beaValue(inputs.bea.rppMetro, '00999', line, rppYear) / 100;
    states.forEach((state) => {
      const rest = state.counties.filter((c) => !Number.isFinite(values[c]));
      if (rest.length === 0) return;
      const stateParity = beaValue(inputs.bea.rppState, `${state.fips}000`, line, rppYear) / 100;
      let estimate = Number.isFinite(nonmetroNation) ? nonmetroNation : 1;
      let level = LEVEL.national;
      if (Number.isFinite(stateParity)) {
        // The state figure covers its metro areas too: back them out, weighting by personal income.
        const all = state.counties.reduce((total, c) => total + (personalIncome[c] ?? 0), 0);
        const outside = rest.reduce((total, c) => total + (personalIncome[c] ?? 0), 0);
        const inMetros = state.counties.reduce((total, c) => total + (Number.isFinite(values[c]) ? (values[c] ?? 0) * (personalIncome[c] ?? 0) : 0), 0);
        const implied = outside > 0 ? (stateParity * all - inMetros) / outside : stateParity;
        estimate = Math.min(stateParity, Math.max(Math.min(lowestMetro, stateParity), implied));
        level = LEVEL.state;
      }
      for (const c of rest) {
        values[c] = estimate;
        flags[c] = level;
      }
    });
    features.add({ name, type: 'f32', unit: 'index', label: `${label}, ${rppYear} (1 = national average; outside metro areas estimated from the state figure)`, source: 'rpp' }, values, flags);
  }

  // ---- Assemble ----
  const meta = countyFeaturesMetaSchema.parse({
    schemaVersion: 1,
    count: n,
    asOf: inputs.asOf,
    levels: [...IMPUTATION_LEVELS],
    sources,
    features: { file: FEATURES_FILE, columns: features.meta() },
    history: { file: HISTORY_FILE, series: history.series },
  } satisfies CountyFeaturesMeta);
  for (const entry of joins) {
    const minimum = config.gates.minimumMatched[entry.id] ?? 0;
    if (entry.matched < minimum) throw new Error(`${entry.title}: matched ${entry.matched} counties, fewer than the ${minimum} required. The file may have changed format.`);
  }
  const featureBytes = features.encode();
  const historyBytes = history.encode();
  const coverage = ([['features', features], ['history', history]] as const).flatMap(([name, table]) =>
    [...table.flags].map(([flag, values]) => ({
      table: name,
      flag,
      columns: table.columns.filter((entry) => entry.flag === flag).map((entry) => entry.def.name),
      levels: IMPUTATION_LEVELS.map((_, level) => values.reduce((count, value) => count + (value === level ? 1 : 0), 0)),
    })),
  );
  const extreme = (name: string) => {
    const entry = features.columns.find((candidate) => candidate.def.name === name);
    if (!entry) throw new Error(`County features: no column ${name}`);
    const ranked = [...entry.values.keys()].filter((c) => (population[c] ?? 0) > 0).sort((a, b) => (entry.values[b] ?? 0) - (entry.values[a] ?? 0));
    const rows = (list: number[]) => list.map((c) => ({ county: c, value: entry.values[c] ?? 0 }));
    return { label: entry.def.label, unit: entry.def.unit, top: rows(ranked.slice(0, 8)), bottom: rows(ranked.slice(-8).reverse()) };
  };
  const total = (name: string) => {
    const entry = features.columns.find((candidate) => candidate.def.name === name);
    return { label: entry?.def.label ?? name, value: sum(entry?.values ?? []), unit: entry?.def.unit ?? 'count' };
  };
  const fileInfo = (file: string, bytes: Uint8Array, table: FeatureTable) => ({ file, bytes: bytes.byteLength, gzipBytes: gzipSync(bytes).byteLength, columns: table.columns.length + table.flags.size });
  return {
    meta,
    features: featureBytes,
    history: historyBytes,
    table: features,
    summary: {
      counties: n,
      asOf: inputs.asOf,
      populationSources,
      joins,
      coverage,
      nationalChecks,
      combinedAreas,
      totals: ['population', 'households', 'personalIncome', 'gdp', 'establishments', 'businessPayroll', 'adjustedGrossIncome', 'laborForce', 'buildingValue', 'expectedAnnualLoss'].map(total),
      extremes: ['perCapitaPersonalIncome', 'medianHouseholdIncome', 'medianHomeValue', 'unemploymentRate', 'populationGrowth', 'housePriceGrowth', 'priceParity'].map(extreme),
      gdpCellsEstimated,
      gdpCells,
      assumptions,
      files: [fileInfo(FEATURES_FILE, featureBytes, features), fileInfo(HISTORY_FILE, historyBytes, history)],
    },
  };
}

/** Read the regional sources, build, and write `markets/county-*` plus the validation report. */
export async function runCountyFeaturesStage(
  rawDir: string,
  processedDir: string,
  geo: GeoContext,
  config: CountyFeaturesConfig,
): Promise<{ assets: CountyFeatureAssets; files: string[] }> {
  const asOf = gameConfig.dataAsOf.slice(0, 7);
  const firstBeaYear = Math.min(config.incomeHistoryFromYear, config.beaYear - config.growthYears);
  const [bea, population, acs, cbp, permits, laus, hpi, soi, nri] = await Promise.all([
    readBea(rawDir, firstBeaYear),
    readPopulationEstimates(rawDir),
    readAcs(rawDir),
    readCbp(rawDir),
    readPermits(rawDir),
    readLaus(rawDir, { asOf, monthlyMonths: config.unemployment.monthlyMonths, annualFromYear: config.unemployment.annualFromYear }),
    readHpi(rawDir),
    readSoi(rawDir, config.soiHighIncomeStub),
    readNri(rawDir),
  ]);
  const assets = buildCountyFeatures({ geo, asOf, bea, population, acs, cbp, permits, laus, hpi, soi, nri }, config);

  const marketsDir = path.join(processedDir, 'markets');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(marketsDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(marketsDir, 'county-features.json'), JSON.stringify(assets.meta)],
    [path.join(marketsDir, FEATURES_FILE), assets.features],
    [path.join(marketsDir, HISTORY_FILE), assets.history],
    [path.join(reportDir, 'county-features.html'), renderCountyFeaturesReport(assets, geo)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  return { assets, files: outputs.map(([file]) => file) };
}
