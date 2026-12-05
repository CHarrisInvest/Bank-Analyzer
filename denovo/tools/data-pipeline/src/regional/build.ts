/**
 * Regional stage (04_macro_economy.md §4-§5, 22_calibration_and_validation.md §1 "Regional"):
 * from the county history the features stage built, how each county's unemployment, income and
 * house prices move with the nation's, how much of its output each sector group is, and how
 * often and in which months each hazard strikes. Writes `markets/regional.{json,bin}`.
 *
 * A county's own estimate is noisy where its history is short or its economy small, so each is
 * pulled toward the estimate for its area (metro or micro area, or the rest of its state), the
 * area's toward its state's, and the state's toward the nation's.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { gameConfig } from '@denovo/config';
import {
  decodeColumns,
  encodeColumns,
  IMPUTATION_LEVELS,
  REGIONAL_HAZARDS,
  regionalMetaSchema,
  type ColumnSpec,
  type ColumnTable,
  type CountyFeaturesMeta,
  type MacroHistoryMeta,
  type RegionalMeta,
  type RegionalVariable,
} from '@denovo/data-schema';
import type { CountyFeatureAssets } from '../features/build';
import { LEVEL } from '../features/impute';
import type { GeoContext } from '../geo/context';
import type { MacroAssets } from '../macro/build';
import type { RegionalConfig } from './config';
import { deviationGrowthVariance, deviationPersistence, fitLine, monthlyPersistence, pooledYearlyCorrelation, shrink, spreadAroundPriors, weightedRegression, yearlyAverageVariance, type Fit } from './estimate';
import { renderRegionalReport } from './report';

export interface RegionalInputs {
  geo: Pick<GeoContext, 'geoIndex' | 'states' | 'msas'>;
  /** Data month, `YYYY-MM`. */
  asOf: string;
  /** `markets/county-features.bin` and its description. */
  features: ColumnTable;
  featuresMeta: CountyFeaturesMeta;
  /** `markets/county-history.bin`. */
  history: ColumnTable;
  /** `macro/history.bin` and its description. */
  macro: ColumnTable;
  macroMeta: MacroHistoryMeta;
}

export interface Quantiles {
  min: number;
  p10: number;
  median: number;
  p90: number;
  max: number;
}

export interface VariableSummary {
  id: RegionalVariable;
  label: string;
  form: 'level' | 'growth';
  years: number[];
  nationalMean: number;
  /** Counties by where their estimate comes from, in the order of the imputation levels. */
  levels: number[];
  /** Standard deviation of true values around their priors at each level, as found. */
  spread: { level: 'state' | 'area' | 'county'; center: number; beta: number }[];
  /** Weighted averages before the estimates were rescaled so the counties add up to the nation. */
  beforeRescaling: { beta: number; alpha: number };
  clamped: { beta: number; gap: number };
  beta: Quantiles;
  /** County's average gap to the nation. */
  gap: Quantiles;
  /** Yearly standard deviation of the unexplained part. */
  sd: Quantiles;
  ownWeight: Quantiles;
  yearlyCorrelation: { area: number; county: number };
  /** Whether a county's own unexplained part is a term of the figure or a passing departure of its level. */
  countyKind: 'term' | 'deviation';
  areaShare: number;
  persistence: { area: number; county: number };
  highestBeta: { county: number; beta: number; weight: number }[];
  lowestBeta: { county: number; beta: number; weight: number }[];
  /**
   * What a sector's driver adds to the variable in a county with all its output in the sector,
   * for a move of one standard deviation in the driver's yearly change: estimated across
   * counties year by year, then against the driver over the years.
   */
  sensitivities: { sector: string; driver: string; estimate: number; standardError: number; years: number; driverMean: number; driverSd: number }[];
}

export interface RegionalSummary {
  counties: number;
  asOf: string;
  areas: { cbsa: number; restOfState: number; withSeveralCounties: number };
  variables: VariableSummary[];
  sectors: { id: string; label: string; nationalShare: number; highest: { county: number; share: number }[] }[];
  hazards: {
    id: string;
    label: string;
    /** Counties where the hazard occurs at all, and the sum of events a year over all counties. */
    counties: number;
    eventsPerYear: number;
    seasons: { id: string; label: string; counties: number; months: number[]; basis: string }[];
  }[];
  freelyAssociated: { county: number; basis: string; hazards: { id: string; perYear: number; lossRate: number }[] }[];
  /** Loss rates held at the configured ceiling. */
  lossRatesCapped: number;
  start: { unemploymentNational: number; unemploymentWeighted: number; smoothed: number };
  assumptions: { what: string; basis: string }[];
  files: { file: string; bytes: number; gzipBytes: number; columns: number }[];
}

export interface RegionalAssets {
  meta: RegionalMeta;
  table: Uint8Array;
  summary: RegionalSummary;
}

const TABLE_FILE = 'regional.bin';
const capitalized = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

function quantiles(values: ArrayLike<number>): Quantiles {
  const sorted = Array.from(values).filter(Number.isFinite).sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? Number.NaN;
  return { min: sorted[0] ?? Number.NaN, p10: at(0.1), median: at(0.5), p90: at(0.9), max: sorted.at(-1) ?? Number.NaN };
}

const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));

/** Yearly averages of a national series: the mean of the year's twelve months, NaN for a year the series does not cover. */
export function nationalYearly(macro: ColumnTable, meta: MacroHistoryMeta, series: string, years: readonly number[]): Float64Array {
  const column = meta.columns.find((entry) => entry.name === series);
  const values = macro.columns[series];
  if (!column || !values) throw new Error(`Regional: the national history has no series "${series}"`);
  const [startYear, startMonth] = meta.start.split('-').map(Number) as [number, number];
  return Float64Array.from(years, (year) => {
    const first = (year - startYear) * 12 - (startMonth - 1);
    if (first < column.firstRow || first + 11 > column.lastRow) return Number.NaN;
    let sum = 0;
    for (let row = first; row < first + 12; row += 1) sum += values[row] as number;
    return sum / 12;
  });
}

interface Estimate {
  center: number;
  beta: number;
}

interface Group {
  members: number[];
  fit: Fit | null;
  value: Estimate | null;
}

export function buildRegional(inputs: RegionalInputs, config: RegionalConfig): RegionalAssets {
  const { geo, features, featuresMeta, history, macro, macroMeta } = inputs;
  const counties = geo.geoIndex.counties;
  const count = counties.length;
  const feature = (name: string): ArrayLike<number> => {
    const column = features.columns[name];
    if (!column || column.length !== count) throw new Error(`Regional: the county features have no column "${name}" of ${count} rows`);
    return column;
  };
  const historyColumn = (name: string): ArrayLike<number> => {
    const column = history.columns[name];
    if (!column || column.length !== count) throw new Error(`Regional: the county history has no column "${name}" of ${count} rows`);
    return column;
  };
  const assumptions: RegionalSummary['assumptions'] = [];

  // ---- Areas: each metro or micro area, then the rest of each state ----
  const areaKind: ('cbsa' | 'restOfState')[] = [];
  const areaRef: number[] = [];
  const areaMembers: number[][] = [];
  const areaOf = new Uint16Array(count);
  const cbsaArea = new Map<number, number>();
  const restArea = new Map<number, number>();
  const place = (kind: 'cbsa' | 'restOfState', ref: number, lookup: Map<number, number>, county: number) => {
    let area = lookup.get(ref);
    if (area === undefined) {
      area = areaKind.length;
      lookup.set(ref, area);
      areaKind.push(kind);
      areaRef.push(ref);
      areaMembers.push([]);
    }
    areaOf[county] = area;
    (areaMembers[area] as number[]).push(county);
  };
  for (const county of counties) if (county.cbsa !== null) place('cbsa', county.cbsa, cbsaArea, county.idx);
  for (const county of counties) if (county.cbsa === null) place('restOfState', county.state, restArea, county.idx);
  const areaCount = areaKind.length;
  const stateOf = Int32Array.from(counties, (county) => county.state);

  // ---- Variables: how each county moves with the nation ----
  const specs: ColumnSpec[] = [{ name: 'area', type: 'u16', values: areaOf }];
  const variablesMeta: RegionalMeta['variables'] = [];
  const variableSummaries: VariableSummary[] = [];
  const areaSd: Partial<Record<RegionalVariable, number[]>> = {};
  const betaOf: Partial<Record<RegionalVariable, Float64Array>> = {};

  const sectorShare = config.sectors.map((sector) => {
    const total = feature('gdp');
    const parts = sector.gdpColumns.map(feature);
    return Float64Array.from({ length: count }, (_, c) => {
      const gdp = total[c] as number;
      return gdp > 0 ? Math.min(1, parts.reduce((sum, part) => sum + (part[c] as number), 0) / gdp) : 0;
    });
  });
  const totalGdp = Array.from(feature('gdp')).reduce((a, b) => a + b, 0);
  const nationalShare = config.sectors.map((sector) => (totalGdp > 0 ? sector.gdpColumns.reduce((sum, name) => sum + Array.from(feature(name)).reduce((a, b) => a + b, 0), 0) / totalGdp : 0));
  const driven = config.sectors.map((sector, k) => ({ sector, k })).filter((entry) => entry.sector.driver !== null);

  for (const variable of config.variables) {
    const series = featuresMeta.history.series.find((entry) => entry.id === variable.countySeries);
    if (!series || series.frequency !== 'annual') throw new Error(`Regional: the county history has no annual series "${variable.countySeries}"`);
    const seriesYears = series.periods.map(Number);
    const columns = series.columns.map(historyColumn);
    const flags = historyColumn(series.flag);
    // Named even when not fitted to, so a config that names a series the engine cannot apply fails here.
    const nationalSeries = nationalYearly(macro, macroMeta, variable.national, seriesYears);
    const nationalLevels =
      variable.fitTo === 'national'
        ? nationalSeries
        : Float64Array.from(columns, (column) => {
            let sum = 0;
            for (let c = 0; c < count; c += 1) if ((flags[c] as number) <= LEVEL.split) sum += column[c] as number;
            return sum;
          });

    // The years both sides have, and the figure fitted in each.
    const growth = variable.form === 'growth';
    const picks: number[] = [];
    for (let i = growth ? 1 : 0; i < seriesYears.length; i += 1) {
      if (Number.isFinite(nationalLevels[i]) && (!growth || Number.isFinite(nationalLevels[i - 1]))) picks.push(i);
    }
    if (picks.length < variable.minYears) throw new Error(`Regional: ${variable.label} has ${picks.length} years to fit (${variable.fitTo === 'national' ? `in common with the national series ${variable.national}` : 'of county history'}); ${variable.minYears} are needed`);
    const years = picks.map((i) => seriesYears[i] as number);
    const n = picks.length;
    const x = Float64Array.from(picks, (i) => (growth ? Math.log((nationalLevels[i] as number) / (nationalLevels[i - 1] as number)) : (nationalLevels[i] as number)));
    const meanX = x.reduce((a, b) => a + b, 0) / n;
    const yOf = (c: number): Float64Array =>
      Float64Array.from(picks, (i) => {
        const now = (columns[i] as ArrayLike<number>)[c] as number;
        if (!growth) return now;
        const before = (columns[i - 1] as ArrayLike<number>)[c] as number;
        return now > 0 && before > 0 ? Math.log(now / before) : Number.NaN;
      });

    const weights = Float64Array.from({ length: count }, (_, c) => variable.weight.reduce((product, name) => product * (feature(name)[c] as number), 1));
    const y: (Float64Array | null)[] = [];
    const fits: (Fit | null)[] = [];
    for (let c = 0; c < count; c += 1) {
      const own = (flags[c] as number) <= LEVEL.split && (weights[c] as number) > 0;
      const values = own ? yOf(c) : null;
      const usable = values !== null && values.every(Number.isFinite);
      y.push(usable ? values : null);
      fits.push(usable ? fitLine(values, x, variable.minYears) : null);
    }
    const own = fits.map((fit) => fit !== null);
    const ownCount = own.filter(Boolean).length;
    const needed = config.gates.minimumOwn[variable.id] ?? 0;
    if (ownCount < needed) throw new Error(`Regional: only ${ownCount} counties have their own ${variable.label.toLowerCase()} history; the gate is ${needed}`);

    // Weighted average series of a set of counties, fitted like a county.
    const aggregate = (members: readonly number[]): Fit | null => {
      const used = members.filter((c) => own[c]);
      if (used.length === 0) return null;
      const total = used.reduce((sum, c) => sum + (weights[c] as number), 0);
      const mean = new Float64Array(n);
      for (const c of used) {
        const values = y[c] as Float64Array;
        const w = (weights[c] as number) / total;
        for (let i = 0; i < n; i += 1) mean[i] = (mean[i] as number) + w * (values[i] as number);
      }
      return fitLine(mean, x, variable.minYears);
    };
    const all = Array.from({ length: count }, (_, c) => c);
    const nation = aggregate(all);
    if (!nation) throw new Error(`Regional: no county has ${variable.label.toLowerCase()} history to fit`);
    const nationValue: Estimate = { center: nation.center, beta: nation.beta };
    const floorCenter = config.shrinkage.minSpread.center ** 2;
    const floorBeta = config.shrinkage.minSpread.beta ** 2;

    /** Pull each group's fit toward its prior, by how far such groups truly spread around theirs. */
    const pull = (groups: readonly Group[], priors: readonly Estimate[]): { center: number; beta: number } => {
      const fitted = groups.map((group, g) => ({ group, prior: priors[g] as Estimate })).filter((entry) => entry.group.fit !== null);
      const spreadCenter = spreadAroundPriors(fitted.map((e) => (e.group.fit as Fit).center), fitted.map((e) => (e.group.fit as Fit).centerVariance), fitted.map((e) => e.prior.center), floorCenter);
      const spreadBeta = spreadAroundPriors(fitted.map((e) => (e.group.fit as Fit).beta), fitted.map((e) => (e.group.fit as Fit).betaVariance), fitted.map((e) => e.prior.beta), floorBeta);
      for (const { group, prior } of fitted) {
        const fit = group.fit as Fit;
        group.value = { center: shrink(fit.center, fit.centerVariance, prior.center, spreadCenter).value, beta: shrink(fit.beta, fit.betaVariance, prior.beta, spreadBeta).value };
      }
      return { center: Math.sqrt(spreadCenter), beta: Math.sqrt(spreadBeta) };
    };

    const states: Group[] = geo.states.states.map((state) => ({ members: state.counties, fit: aggregate(state.counties), value: null }));
    const stateSpread = pull(states, states.map(() => nationValue));
    const stateValue = (s: number): Estimate => states[s]?.value ?? nationValue;

    const areas: Group[] = areaMembers.map((members) => ({ members, fit: aggregate(members), value: null }));
    // An area that crosses state lines takes the weighted average of its states as its prior.
    const areaPrior = areas.map((area): Estimate => {
      let total = 0;
      let center = 0;
      let beta = 0;
      for (const c of area.members) {
        const w = Math.max(weights[c] as number, 0) || 1e-9;
        const value = stateValue(stateOf[c] as number);
        total += w;
        center += w * value.center;
        beta += w * value.beta;
      }
      return { center: center / total, beta: beta / total };
    });
    const areaSpread = pull(areas, areaPrior);
    const areaValue = (a: number): Estimate => areas[a]?.value ?? (areaPrior[a] as Estimate);

    const countyFits = fits.map((fit) => ({ fit }));
    const fittedCounties = all.filter((c) => own[c]);
    const countyPrior = (c: number) => areaValue(areaOf[c] as number);
    const spreadCenter = spreadAroundPriors(fittedCounties.map((c) => (countyFits[c]?.fit as Fit).center), fittedCounties.map((c) => (countyFits[c]?.fit as Fit).centerVariance), fittedCounties.map((c) => countyPrior(c).center), floorCenter);
    const spreadBeta = spreadAroundPriors(fittedCounties.map((c) => (countyFits[c]?.fit as Fit).beta), fittedCounties.map((c) => (countyFits[c]?.fit as Fit).betaVariance), fittedCounties.map((c) => countyPrior(c).beta), floorBeta);

    const beta = new Float64Array(count);
    const center = new Float64Array(count);
    const ownWeight = new Float64Array(count);
    const level = new Uint8Array(count);
    const clamped = { beta: 0, gap: 0 };
    let unboundedBeta = 0;
    for (let c = 0; c < count; c += 1) {
      const fit = fits[c];
      const area = areaOf[c] as number;
      const prior = countyPrior(c);
      if (fit) {
        const b = shrink(fit.beta, fit.betaVariance, prior.beta, spreadBeta);
        beta[c] = b.value;
        center[c] = shrink(fit.center, fit.centerVariance, prior.center, spreadCenter).value;
        ownWeight[c] = b.weight;
        level[c] = Math.min(flags[c] as number, LEVEL.split);
      } else {
        beta[c] = prior.beta;
        center[c] = prior.center;
        // Named for where the figure in fact comes from: the area's own counties, else the state's, else the nation's.
        level[c] = areas[area]?.fit && areaKind[area] === 'cbsa' ? LEVEL.metro : (areas[area]?.fit ?? states[stateOf[c] as number]?.fit) ? LEVEL.state : LEVEL.national;
      }
      unboundedBeta += Math.max(weights[c] as number, 0) * (beta[c] as number);
      const boundedBeta = clamp(beta[c] as number, variable.betaRange);
      if (boundedBeta !== beta[c]) clamped.beta += 1;
      beta[c] = boundedBeta;
      const gap = clamp((center[c] as number) - nationValue.center, variable.gapRange);
      if (gap !== (center[c] as number) - nationValue.center) clamped.gap += 1;
      center[c] = nationValue.center + gap;
    }

    // Rescale so the counties, weighted, add up to the national series: average response 1, average intercept 0.
    const totalWeight = weights.reduce((a, b) => a + Math.max(b, 0), 0);
    const weighted = (values: ArrayLike<number>) => {
      let sum = 0;
      for (let c = 0; c < count; c += 1) sum += Math.max(weights[c] as number, 0) * (values[c] as number);
      return sum / totalWeight;
    };
    const alpha = Float64Array.from({ length: count }, (_, c) => (center[c] as number) - (beta[c] as number) * meanX);
    const beforeRescaling = { beta: weighted(beta), alpha: weighted(alpha) };
    // Checked before the limits are applied, which would hide a wrong unit.
    const fittedResponse = unboundedBeta / totalWeight;
    if (Math.abs(fittedResponse - 1) > config.gates.betaMeanTolerance) {
      throw new Error(`Regional: the counties' ${variable.label.toLowerCase()} moves ${fittedResponse.toFixed(2)} for 1 of the national series ${variable.national}; the gate is within ${config.gates.betaMeanTolerance} of 1 (is it the right series and unit?)`);
    }
    for (let c = 0; c < count; c += 1) beta[c] = (beta[c] as number) / beforeRescaling.beta;
    for (let c = 0; c < count; c += 1) alpha[c] = (center[c] as number) - (beta[c] as number) * meanX;
    const alphaMean = weighted(alpha);
    for (let c = 0; c < count; c += 1) alpha[c] = (alpha[c] as number) - alphaMean;

    // What the fit leaves, with the final figures: its size, how much of it an area shares, and how long it lasts.
    const residual: (Float64Array | null)[] = y.map((values, c) => (values ? Float64Array.from(values, (v, i) => v - (alpha[c] as number) - (beta[c] as number) * (x[i] as number)) : null));
    const variance = new Float64Array(count).fill(Number.NaN);
    for (const c of fittedCounties) variance[c] = (residual[c] as Float64Array).reduce((sum, r) => sum + r * r, 0) / (n - 2);
    const meanVariance = (members: readonly number[]) => {
      const used = members.filter((c) => own[c]);
      return used.length > 0 ? used.reduce((sum, c) => sum + (variance[c] as number), 0) / used.length : Number.NaN;
    };
    const nationVariance = meanVariance(all);
    const stateVariance = geo.states.states.map((state) => meanVariance(state.counties));
    const areaVariance = areaMembers.map(meanVariance);
    const k = config.shrinkage.residualPriorYears;
    const finalVariance = Float64Array.from({ length: count }, (_, c) => {
      const stateMean = Number.isFinite(stateVariance[stateOf[c] as number]) ? (stateVariance[stateOf[c] as number] as number) : nationVariance;
      if (own[c]) return (n * (variance[c] as number) + k * stateMean) / (n + k);
      const areaMean = areaVariance[areaOf[c] as number] as number;
      return Number.isFinite(areaMean) ? areaMean : stateMean;
    });

    let shared = 0;
    let total = 0;
    const areaSeries: Float64Array[] = [];
    const countySeries: Float64Array[] = [];
    for (const members of areaMembers) {
      const used = members.filter((c) => own[c]);
      if (used.length < 2) continue;
      const weightSum = used.reduce((sum, c) => sum + (weights[c] as number), 0);
      const mean = new Float64Array(n);
      for (const c of used) for (let i = 0; i < n; i += 1) mean[i] = (mean[i] as number) + ((weights[c] as number) / weightSum) * ((residual[c] as Float64Array)[i] as number);
      areaSeries.push(mean);
      for (const c of used) {
        const r = residual[c] as Float64Array;
        const w = weights[c] as number;
        const others = weightSum - w;
        const apart = new Float64Array(n);
        for (let i = 0; i < n; i += 1) {
          // The rest of the area without this county: what the county has in common with it is the shared part.
          const rest = ((mean[i] as number) * weightSum - w * (r[i] as number)) / others;
          shared += w * (r[i] as number) * rest;
          total += w * (r[i] as number) * (r[i] as number);
          apart[i] = (r[i] as number) - (mean[i] as number);
        }
        countySeries.push(apart);
      }
    }
    const areaShare = total > 0 ? Math.min(0.9, Math.max(0, shared / total)) : 0;
    const allResiduals = fittedCounties.map((c) => residual[c] as Float64Array);
    const yearlyCorrelation = {
      area: areaSeries.length > 0 ? pooledYearlyCorrelation(areaSeries) : pooledYearlyCorrelation(allResiduals),
      county: countySeries.length > 0 ? pooledYearlyCorrelation(countySeries) : pooledYearlyCorrelation(allResiduals),
    };
    // Growth whose unexplained part reverses from year to year is a passing departure of the level, not a lasting change in growth.
    const countyKind: 'term' | 'deviation' = growth && yearlyCorrelation.county < 0 ? 'deviation' : 'term';
    const persistence = { area: monthlyPersistence(yearlyCorrelation.area), county: countyKind === 'deviation' ? deviationPersistence(yearlyCorrelation.county) : monthlyPersistence(yearlyCorrelation.county) };

    // ---- What each sector's driver adds, for the report ----
    const sensitivities: VariableSummary['sensitivities'] = [];
    if (driven.length > 0 && fittedCounties.length > driven.length + 1) {
      const exposures = driven.map(({ k: sector }) => Float64Array.from(fittedCounties, (c) => ((sectorShare[sector] as Float64Array)[c] as number) - (nationalShare[sector] as number)));
      const fittedWeights = Float64Array.from(fittedCounties, (c) => weights[c] as number);
      const byYear = Array.from({ length: n }, (_, i) => weightedRegression(Float64Array.from(fittedCounties, (c) => (residual[c] as Float64Array)[i] as number), exposures, fittedWeights));
      driven.forEach(({ sector }, d) => {
        const driverLevels = nationalYearly(macro, macroMeta, sector.driver as string, seriesYears);
        const points: { coefficient: number; change: number }[] = [];
        picks.forEach((i, at) => {
          if (i === 0) return;
          const change = Math.log((driverLevels[i] as number) / (driverLevels[i - 1] as number));
          const coefficient = byYear[at]?.[d];
          if (Number.isFinite(change) && coefficient !== undefined && Number.isFinite(coefficient)) points.push({ coefficient, change });
        });
        if (points.length < 4) return;
        const driverMean = points.reduce((sum, p) => sum + p.change, 0) / points.length;
        const driverSd = Math.sqrt(points.reduce((sum, p) => sum + (p.change - driverMean) ** 2, 0) / points.length);
        if (!(driverSd > 0)) return;
        const line = fitLine(points.map((p) => p.coefficient), points.map((p) => (p.change - driverMean) / driverSd), 4);
        if (line) sensitivities.push({ sector: sector.id, driver: sector.driver as string, estimate: line.beta, standardError: Math.sqrt(line.betaVariance), years: points.length, driverMean, driverSd });
      });
    }

    const id = variable.id;
    const names = { alpha: `${id}Alpha`, beta: `${id}Beta`, sd: `${id}Sd`, weight: `${id}Weight`, level: `${id}Level` };
    const sd = finalVariance.map(Math.sqrt);
    specs.push(
      { name: names.alpha, type: 'f32', values: alpha },
      { name: names.beta, type: 'f32', values: beta },
      { name: names.sd, type: 'f32', values: sd },
      { name: names.weight, type: 'f32', values: ownWeight },
      { name: names.level, type: 'u8', values: level },
    );
    areaSd[id] = areaMembers.map((members) => Math.sqrt(members.reduce((sum, c) => sum + Math.max(weights[c] as number, 1e-9) * (finalVariance[c] as number), 0) / members.reduce((sum, c) => sum + Math.max(weights[c] as number, 1e-9), 0)));
    betaOf[id] = beta;
    variablesMeta.push({
      id,
      label: variable.label,
      form: variable.form,
      national: variable.national,
      nationalMean: meanX,
      years: { from: years[0] as number, to: years.at(-1) as number, count: n },
      columns: names,
      area: { share: areaShare, yearlyCorrelation: yearlyCorrelation.area, persistence: persistence.area, sdFactor: Math.sqrt(areaShare / yearlyAverageVariance(persistence.area)) },
      county: {
        kind: countyKind,
        yearlyCorrelation: yearlyCorrelation.county,
        persistence: persistence.county,
        sdFactor: Math.sqrt((1 - areaShare) / (countyKind === 'deviation' ? deviationGrowthVariance(persistence.county) : yearlyAverageVariance(persistence.county))),
      },
    });
    const ranked = fittedCounties.map((c) => ({ county: c, beta: beta[c] as number, weight: ownWeight[c] as number })).sort((a, b) => b.beta - a.beta || a.county - b.county);
    const levels = IMPUTATION_LEVELS.map((_, l) => level.reduce((sum, value) => sum + (value === l ? 1 : 0), 0));
    variableSummaries.push({
      id,
      label: variable.label,
      form: variable.form,
      years,
      nationalMean: meanX,
      levels,
      spread: [
        { level: 'state', ...stateSpread },
        { level: 'area', ...areaSpread },
        { level: 'county', center: Math.sqrt(spreadCenter), beta: Math.sqrt(spreadBeta) },
      ],
      beforeRescaling,
      clamped,
      beta: quantiles(beta),
      gap: quantiles(Float64Array.from({ length: count }, (_, c) => (alpha[c] as number) + ((beta[c] as number) - 1) * meanX)),
      sd: quantiles(sd),
      ownWeight: quantiles(fittedCounties.map((c) => ownWeight[c] as number)),
      yearlyCorrelation,
      areaShare,
      persistence,
      countyKind,
      highestBeta: ranked.slice(0, 12),
      lowestBeta: ranked.slice(-12).reverse(),
      sensitivities,
    });
  }

  // ---- Starting figures ----
  const monthly = featuresMeta.history.series.find((entry) => entry.id === 'unemploymentRate' && entry.frequency === 'monthly');
  if (!monthly || monthly.periods.at(-1) !== inputs.asOf) throw new Error(`Regional: the county history has no monthly unemployment rate ending ${inputs.asOf}`);
  const span = Math.min(config.startUnemploymentMonths, monthly.periods.length);
  const monthlyColumns = monthly.columns.slice(-span).map(historyColumn);
  const monthlyFlags = historyColumn(monthly.flag);
  const nationalColumn = macroMeta.columns.find((entry) => entry.name === 'unemploymentRate');
  const nationalValues = macro.columns['unemploymentRate'];
  if (!nationalColumn || !nationalValues || nationalColumn.lastRow - span + 1 < nationalColumn.firstRow) throw new Error('Regional: the national history has no unemployment rate for the months before the data date');
  if (macroMeta.end !== inputs.asOf) throw new Error(`Regional: the national history ends ${macroMeta.end}, not at the data date ${inputs.asOf}`);
  const nationalNow = nationalValues[nationalColumn.lastRow] as number;
  let nationalSpan = 0;
  for (let row = nationalColumn.lastRow - span + 1; row <= nationalColumn.lastRow; row += 1) nationalSpan += (nationalValues[row] as number) / span;
  const unemploymentBeta = betaOf.unemployment as Float64Array;
  const reported = feature('unemploymentRate');
  let smoothed = 0;
  // The same months a year earlier, where the history reaches: the change over the year, season taken out.
  const earlierColumns = monthly.periods.length >= 2 * span ? monthly.columns.slice(-2 * span, -span).map(historyColumn) : null;
  const unemploymentChange = new Float64Array(count);
  const startUnemployment = Float64Array.from({ length: count }, (_, c) => {
    if ((monthlyFlags[c] as number) > LEVEL.split) return clamp(reported[c] as number, config.startUnemploymentRange);
    smoothed += 1;
    const mean = monthlyColumns.reduce((sum, column) => sum + (column[c] as number), 0) / span;
    if (earlierColumns) unemploymentChange[c] = mean - earlierColumns.reduce((sum, column) => sum + (column[c] as number), 0) / span;
    return clamp(mean + (unemploymentBeta[c] as number) * (nationalNow - nationalSpan), config.startUnemploymentRange);
  });
  const laborForce = feature('laborForce');
  const totalLaborForce = Array.from(laborForce).reduce((a, b) => a + b, 0);
  const start = {
    unemploymentRate: 'startUnemploymentRate',
    unemploymentChange1y: 'startUnemploymentChange1y',
    housePriceChange1y: 'housePriceChange1y',
    personalIncomeGrowth: 'personalIncomeGrowth',
    laborForce: 'laborForce',
    population: 'population',
    populationGrowth: 'populationGrowth',
    personalIncome: 'personalIncome',
  };
  specs.push(
    { name: start.unemploymentRate, type: 'f32', values: startUnemployment },
    { name: start.unemploymentChange1y, type: 'f32', values: unemploymentChange },
    { name: start.housePriceChange1y, type: 'f32', values: feature('housePriceChange1y') },
    { name: start.personalIncomeGrowth, type: 'f32', values: feature('personalIncomeGrowth') },
    { name: start.laborForce, type: 'u32', values: laborForce },
    { name: start.population, type: 'u32', values: feature('population') },
    { name: start.populationGrowth, type: 'f32', values: feature('populationGrowth') },
    { name: start.personalIncome, type: 'f64', values: feature('personalIncome') },
  );
  assumptions.push({
    what: `Starting unemployment rate of ${smoothed} counties`,
    basis: `Monthly county rates are not seasonally adjusted. The start is the average of the last ${span} months, moved to ${inputs.asOf} by the county's response to the change in the national rate over those months.`,
  });

  // ---- Sectors ----
  const sectorsMeta: RegionalMeta['sectors'] = config.sectors.map((sector, k) => {
    const column = `sector${capitalized(sector.id)}`;
    specs.push({ name: column, type: 'f32', values: sectorShare[k] as Float64Array });
    return { id: sector.id, label: sector.label, column, nationalShare: nationalShare[k] as number };
  });
  const sectorSummaries = config.sectors.map((sector, k) => ({
    id: sector.id,
    label: sector.label,
    nationalShare: nationalShare[k] as number,
    highest: Array.from(sectorShare[k] as Float64Array, (share, county) => ({ county, share }))
      .filter((entry) => (feature('population')[entry.county] as number) >= 10_000)
      .sort((a, b) => b.share - a.share || a.county - b.county)
      .slice(0, 8),
  }));

  // ---- Hazards: events a year, loss rate and season; the freely associated states from config ----
  const pointMarkets = counties.filter((county) => geo.states.states[county.state]?.freelyAssociated === true);
  const exposure = new Map(config.freelyAssociated.map((entry) => [entry.fips, entry]));
  const uncovered = pointMarkets.filter((county) => !exposure.has(county.fips));
  if (uncovered.length > 0) throw new Error(`Regional: no disaster exposure in config/regional.json for ${uncovered.map((county) => `${county.fips} ${county.name}`).join(', ')}`);
  const known = new Set(counties.map((county) => county.fips));
  const stray = config.freelyAssociated.filter((entry) => !known.has(entry.fips));
  if (stray.length > 0) throw new Error(`Regional: config/regional.json gives disaster exposure for ${stray.map((entry) => entry.fips).join(', ')}, which are not markets of the game`);
  const hazardLevel = Uint8Array.from(feature('hazardFlag'));
  for (const county of pointMarkets) hazardLevel[county.idx] = LEVEL.assumed;
  const buildingValue = feature('buildingValue');
  let lossRatesCapped = 0;
  const hazardsMeta: RegionalMeta['hazards'] = [];
  const hazardSummaries: RegionalSummary['hazards'] = [];
  for (const hazard of REGIONAL_HAZARDS) {
    const season = config.hazards.seasons.find((entry) => entry.hazard === hazard);
    if (!season) throw new Error(`Regional: config/regional.json has no season for ${hazard}`);
    const reportedFrequency = feature(`${hazard}Frequency`);
    const reportedLoss = feature(`${hazard}AnnualLoss`);
    const frequency = new Float64Array(count);
    const lossRate = new Float64Array(count);
    const seasonOf = new Uint8Array(count);
    for (const county of counties) {
      const c = county.idx;
      const assumed = exposure.get(county.fips)?.hazards[hazard];
      if (exposure.has(county.fips)) {
        frequency[c] = assumed?.perYear ?? 0;
        lossRate[c] = assumed?.lossRate ?? 0;
      } else {
        frequency[c] = reportedFrequency[c] as number;
        const value = buildingValue[c] as number;
        const rate = value > 0 ? (reportedLoss[c] as number) / value : 0;
        if (rate > config.hazards.highestLossRate) lossRatesCapped += 1;
        lossRate[c] = Math.min(rate, config.hazards.highestLossRate);
      }
      const stateFips = geo.states.states[county.state]?.fips ?? '';
      const special = season.profiles.findIndex((profile, p) => p > 0 && profile.states?.includes(stateFips));
      seasonOf[c] = special === -1 ? 0 : special;
    }
    const columns = { frequency: `${hazard}Frequency`, lossRate: `${hazard}LossRate`, season: `${hazard}Season` };
    specs.push({ name: columns.frequency, type: 'f32', values: frequency }, { name: columns.lossRate, type: 'f32', values: lossRate }, { name: columns.season, type: 'u8', values: seasonOf });
    const label = featuresMeta.features.columns.find((column) => column.name === `${hazard}Frequency`)?.label ?? hazard;
    hazardsMeta.push({ id: hazard, label, columns, seasons: season.profiles.map((profile) => ({ id: profile.id, label: profile.label, months: profile.months })) });
    hazardSummaries.push({
      id: hazard,
      label,
      counties: frequency.reduce((sum, value) => sum + (value > 0 ? 1 : 0), 0),
      eventsPerYear: frequency.reduce((a, b) => a + b, 0),
      seasons: season.profiles.map((profile, p) => ({ id: profile.id, label: profile.label, counties: seasonOf.reduce((sum, value) => sum + (value === p ? 1 : 0), 0), months: profile.months, basis: profile.basis })),
    });
    for (const profile of season.profiles) assumptions.push({ what: `Season of ${hazard}: ${profile.label}`, basis: profile.basis });
  }
  specs.push({ name: 'hazardLevel', type: 'u8', values: hazardLevel });
  const freelyAssociated = pointMarkets.map((county) => {
    const entry = exposure.get(county.fips) as RegionalConfig['freelyAssociated'][number];
    assumptions.push({ what: `Disaster exposure of ${county.name}`, basis: entry.basis });
    return { county: county.idx, basis: entry.basis, hazards: REGIONAL_HAZARDS.filter((hazard) => entry.hazards[hazard]).map((hazard) => ({ id: hazard, perYear: entry.hazards[hazard]?.perYear ?? 0, lossRate: entry.hazards[hazard]?.lossRate ?? 0 })) };
  });

  const table = encodeColumns(count, specs);
  const meta = regionalMetaSchema.parse({
    schemaVersion: 1,
    file: TABLE_FILE,
    count,
    asOf: inputs.asOf,
    levels: [...IMPUTATION_LEVELS],
    // The config holds each variable exactly once, so every list is there.
    areas: { count: areaCount, kind: areaKind, ref: areaRef, sd: areaSd as Record<RegionalVariable, number[]> },
    start,
    variables: variablesMeta,
    sectors: sectorsMeta,
    hazards: hazardsMeta,
    hazardLevel: 'hazardLevel',
  } satisfies RegionalMeta);
  const metaBytes = Buffer.from(JSON.stringify(meta));
  return {
    meta,
    table,
    summary: {
      counties: count,
      asOf: inputs.asOf,
      areas: { cbsa: cbsaArea.size, restOfState: restArea.size, withSeveralCounties: areaMembers.filter((members) => members.length > 1).length },
      variables: variableSummaries,
      sectors: sectorSummaries,
      hazards: hazardSummaries,
      freelyAssociated,
      lossRatesCapped,
      start: {
        unemploymentNational: nationalNow,
        unemploymentWeighted: totalLaborForce > 0 ? startUnemployment.reduce((sum, rate, c) => sum + rate * (laborForce[c] as number), 0) / totalLaborForce : Number.NaN,
        smoothed,
      },
      assumptions,
      files: [
        { file: `markets/${TABLE_FILE}`, bytes: table.byteLength, gzipBytes: gzipSync(table, { level: 9 }).byteLength, columns: specs.length },
        { file: 'markets/regional.json', bytes: metaBytes.byteLength, gzipBytes: gzipSync(metaBytes, { level: 9 }).byteLength, columns: 0 },
      ],
    },
  };
}

/** Build from the stages before it and write `markets/regional.*` plus the validation report. */
export async function runRegionalStage(
  processedDir: string,
  geo: GeoContext,
  countyFeatures: CountyFeatureAssets,
  macro: MacroAssets,
  config: RegionalConfig,
): Promise<{ assets: RegionalAssets; files: string[] }> {
  const assets = buildRegional(
    {
      geo,
      asOf: gameConfig.dataAsOf.slice(0, 7),
      features: decodeColumns(countyFeatures.features),
      featuresMeta: countyFeatures.meta,
      history: decodeColumns(countyFeatures.history),
      macro: decodeColumns(macro.history),
      macroMeta: macro.historyMeta,
    },
    config,
  );
  const marketsDir = path.join(processedDir, 'markets');
  const reportDir = path.join(processedDir, 'reports');
  await mkdir(marketsDir, { recursive: true });
  await mkdir(reportDir, { recursive: true });
  const outputs: [string, string | Uint8Array][] = [
    [path.join(marketsDir, 'regional.json'), JSON.stringify(assets.meta)],
    [path.join(marketsDir, TABLE_FILE), assets.table],
    [path.join(reportDir, 'regional.html'), renderRegionalReport(assets, geo, config)],
  ];
  for (const [file, content] of outputs) await writeFile(file, content);
  return { assets, files: outputs.map(([file]) => file) };
}
