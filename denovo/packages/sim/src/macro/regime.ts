/**
 * The business cycle (04_macro_economy.md §2.1): the chance each month that an expansion ends,
 * what kind of recession follows, and the dating committee's delayed announcements.
 */
import type { MacroModelConfig, RecessionSeverity, RecessionType } from '@denovo/config';
import { exp, log, pow } from '../core/dmath';
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { past, regimeOf, type MacroModel, type MacroState, type RecessionOrder, type RecessionState } from './state';

/** Months of curve history the hazard looks back over for inversions. */
const INVERSION_WINDOW_MONTHS = 36;
/** A hazard this high would end every expansion within months; it is a bound on arithmetic, not a tuning value. */
const MAX_MONTHLY_HAZARD = 0.5;
const MIN_IMBALANCE_MULTIPLE = 0.3;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Months of the last three years in which the 10-year yield stood below the 3-month. */
export function inversionMonths(model: MacroModel, state: MacroState): number {
  const { layout } = model;
  const [short, long] = [layout.yieldAt[layout.tenor3m] as number, layout.yieldAt[layout.tenor10y] as number];
  let count = 0;
  for (let ago = 0; ago < Math.min(INVERSION_WINDOW_MONTHS, state.historyRows); ago++) {
    if (past(layout, state, long, ago) < past(layout, state, short, ago)) count += 1;
  }
  return count;
}

/** What multiplies the hazard for the state of the economy, and each part of it. */
export function imbalances(model: MacroModel, state: MacroState): { multiple: number; creditGap: number; inversionYears: number; overvaluation: number; tightness: number; oil: number } {
  const { config, layout } = model;
  const { at } = layout;
  const v = state.values;
  const b = config.regime.imbalance;
  const creditGap = v[at.creditGap] as number;
  const inversionYears = inversionMonths(model, state) / MONTHS_PER_YEAR;
  const overvaluation = log((v[at.equityIndex] as number) / (v[at.equityTrend] as number));
  const middle = (v[at.fedFundsTargetLower] as number) + config.fed.rangeWidth / 2;
  const tightness = middle - (v[at.inflationExpectations] as number) - (v[at.neutralRealRate] as number);
  const oilAt = layout.index.oilPrice;
  const oilRise = oilAt === undefined ? 0 : (v[oilAt] as number) / past(layout, state, oilAt, MONTHS_PER_YEAR) - 1;
  const oil = Math.max(0, oilRise - b.oilShockThreshold);
  const exponent = b.creditGap * creditGap + b.curveInversionYears * inversionYears + b.equityOvervaluation * overvaluation + b.policyTightness * tightness + b.oilShock * oil;
  return { multiple: clamp(exp(exponent), MIN_IMBALANCE_MULTIPLE, b.maxMultiple), creditGap, inversionYears, overvaluation, tightness, oil };
}

/** Chance that the expansion ends this month (04_macro_economy.md §2.1). Zero in a recession. */
export function recessionHazard(model: MacroModel, state: MacroState): number {
  if (state.inRecession) return 0;
  const { regime, volatilitySettings } = model.config;
  const age = 1 + regime.ageHazard.perMonth * Math.max(0, state.expansionAge - regime.ageHazard.startMonths);
  const young = regimeOf(model, state) === 'recovery' ? regime.recoveryHazardMultiple : 1;
  let boost = 1;
  for (const b of state.hazardBoosts) boost *= 1 + ((b.multiple - 1) * b.monthsLeft) / b.months;
  return Math.min(MAX_MONTHLY_HAZARD, regime.baseHazardMonthly * young * age * imbalances(model, state).multiple * boost * volatilitySettings[state.setting].hazard);
}

/** Chance of a recession starting within twelve months, were this month's hazard to hold. */
export function probabilityWithinYear(monthlyHazard: number): number {
  return 1 - pow(1 - monthlyHazard, MONTHS_PER_YEAR);
}

function pick<T extends { weight: number }>(items: readonly T[], weights: readonly number[], rng: Rng): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let left = rng.uniform() * total;
  for (let i = 0; i < items.length; i++) {
    left -= weights[i] as number;
    if (left < 0) return items[i] as T;
  }
  return items[items.length - 1] as T;
}

/** A recession drawn from the mixture of severities and types; the volatility setting tilts the severities. */
export function drawRecession(config: MacroModelConfig, state: MacroState, rng: Rng): RecessionOrder {
  const { severities, types } = config.regime;
  const tilt = config.volatilitySettings[state.setting].severityTilt;
  const severity = pick(severities, severities.map((s, i) => s.weight * exp((tilt * i) / 2)), rng);
  const type = pick(types, types.map((t) => t.weight), rng);
  const [shortest, longest] = severity.months;
  return { severity: severity.id, type: type.id, months: shortest + rng.int(longest - shortest + 1) };
}

/** A recession of a given type with its severity drawn (a shock that starts one outright). */
export function drawRecessionOfType(config: MacroModelConfig, state: MacroState, typeId: string, rng: Rng): RecessionOrder {
  return { ...drawRecession(config, state, rng), type: typeId };
}

function find<T extends { id: string }>(items: readonly T[], id: string, what: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) throw new RangeError(`no recession ${what} "${id}" in macro/model.json`);
  return found;
}

/** The recession an order describes, with its type's multiples applied. */
export function recessionFrom(config: MacroModelConfig, order: RecessionOrder, startGap: number, startWedge: number): RecessionState {
  const severity: RecessionSeverity = find(config.regime.severities, order.severity, 'severity');
  const type: RecessionType = find(config.regime.types, order.type, 'type');
  const months = order.months ?? Math.round((severity.months[0] + severity.months[1]) / 2);
  return {
    severity: severity.id,
    type: type.id,
    month: 1,
    duration: Math.min(config.regime.lengthMonths[1], Math.max(config.regime.lengthMonths[0], Math.round(months * type.durationScale))),
    unemploymentRise: order.unemploymentRise ?? severity.unemploymentRise,
    equity: order.equity ?? Math.max(-0.9, severity.equity * type.equity),
    housePrices: order.housePrices ?? Math.max(-0.9, severity.housePrices * type.housePrices),
    crePrices: order.crePrices ?? Math.max(-0.9, severity.crePrices * type.crePrices),
    spreadAdd: severity.spreadAdd * type.spread,
    volatilityPeak: severity.volatilityPeak,
    frontLoading: type.frontLoading,
    recoverySpeed: type.recoverySpeed,
    startGap,
    startWedge,
  };
}

/** True when the recession lets the Federal Reserve cut between meetings. */
export function isCrisis(config: MacroModelConfig, recession: RecessionState): boolean {
  return find(config.regime.severities, recession.severity, 'severity').crisis === true || find(config.regime.types, recession.type, 'type').crisis === true;
}

/** Share of a recession's fall completed after a share `x` of its length. */
export function fallShare(x: number, frontLoading: number): number {
  return pow(clamp(x, 0, 1), frontLoading);
}

/** A hump over a recession: climbs to 1 over `rampShare` of its length, then eases to `endShare`. */
export function humpShare(x: number, rampShare: number, endShare: number): number {
  const at = clamp(x, 0, 1);
  if (at <= rampShare) return rampShare > 0 ? at / rampShare : 1;
  return 1 - ((1 - endShare) * (at - rampShare)) / (1 - rampShare);
}

/** Equity prices over a recession, in logs against their level at its start: down to the low, then part of the way back. */
export function equityPath(x: number, low: number, frontLoading: number, troughAt: number, reboundShare: number): number {
  const at = clamp(x, 0, 1);
  if (at <= troughAt) return low * fallShare(at / troughAt, frontLoading);
  return low * (1 - (reboundShare * (at - troughAt)) / (1 - troughAt));
}

/** Share of a fall completed a share `x` of the way through it, starting and ending gently (a raised cosine by its Taylor series would do; this is the cubic with the same ends). */
export function easedShare(x: number): number {
  const at = clamp(x, 0, 1);
  return at * at * (3 - 2 * at);
}

/** How long after a turning point it is announced: drawn inside the range, or its middle when nothing is random. */
export function announcementLag(range: readonly [number, number], rng: Rng | null): number {
  const [shortest, longest] = range;
  return rng ? shortest + rng.int(longest - shortest + 1) : Math.round((shortest + longest) / 2);
}
