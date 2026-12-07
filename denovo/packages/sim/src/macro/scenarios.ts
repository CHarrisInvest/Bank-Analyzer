/**
 * The economies a forecast can be run on (03_time_and_turn_loop.md §5.2): the consensus, the
 * model's own expectation, rates moved up or down, two recessions, and shocks of the player's
 * own choosing laid over the consensus.
 */
import { derivedRng } from '../core/rng';
import type { MacroLayout } from './layout';
import { consensusPath, perceivedEconomy } from './outlook';
import { cloneMacro, projectPath, reshapePath, type MacroPath, type PathStart } from './path';
import type { MacroModel, MacroState } from './state';

export const SCENARIOS = ['consensus', 'model', 'ratesUp', 'ratesDown', 'adverse', 'severelyAdverse'] as const;
export type ScenarioId = (typeof SCENARIOS)[number];

/** A change to one series, laid over the consensus. */
export interface CustomShock {
  readonly series: string;
  /** Added to a rate, share or level; a proportional change (−0.1 is 10% lower) to an index or a dollar amount. */
  readonly change: number;
  /** `instant`: in full from the first month. `ramp`: growing evenly to full over `rampMonths`. */
  readonly shape: 'instant' | 'ramp';
  readonly rampMonths?: number;
}

/**
 * A move in interest rates alone, laid over the consensus (09_securities_alm_irr.md §5): every
 * rate by the same amount at once (`parallel`) or reached evenly over so many months (`ramp`), or
 * short rates by one amount and long rates by another (`twist`: rates of `shortMonths` and under
 * take the short move, those of `longMonths` and over the long one, those between a straight line).
 */
export interface RateShock {
  readonly move: { readonly kind: 'parallel'; readonly shift: number } | { readonly kind: 'ramp'; readonly shift: number; readonly months: number } | { readonly kind: 'twist'; readonly short: number; readonly long: number };
  readonly twist: { readonly shortMonths: number; readonly longMonths: number };
}

export type Scenario = ScenarioId | { readonly custom: readonly CustomShock[] } | { readonly rates: RateShock };

/** Every series that is an interest rate: what a parallel move of rates moves. */
function rateSeries(layout: MacroLayout): number[] {
  const { at } = layout;
  const named = [at.fedFundsTargetLower, at.fedFundsTargetUpper, at.fedFundsEffective, at.interestOnReserves, at.discountRate, at.sofr, at.primeRate, at.mortgage30y, at.bbbYield];
  const moneyFund = layout.index.moneyFundYield;
  return [...named, ...layout.yieldAt, ...(moneyFund === undefined ? [] : [moneyFund])];
}

/** Ten years: where the mortgage rate and corporate yields sit along the curve. */
const LONG_MONTHS = 120;

/** Every interest rate with how far along the curve it lies, months: what a twist turns on. */
function rateTenors(layout: MacroLayout): { readonly series: number; readonly months: number }[] {
  const { at } = layout;
  const moneyFund = layout.index.moneyFundYield;
  const short = [at.fedFundsTargetLower, at.fedFundsTargetUpper, at.fedFundsEffective, at.interestOnReserves, at.discountRate, at.sofr, at.primeRate, ...(moneyFund === undefined ? [] : [moneyFund])];
  return [...short.map((series) => ({ series, months: 0 })), ...[at.mortgage30y, at.bbbYield].map((series) => ({ series, months: LONG_MONTHS })), ...layout.yieldAt.map((series, i) => ({ series, months: layout.tenors[i] as number }))];
}

/** The consensus for the months asked: the survey's own path, which must be the one taken on the month before `start`. */
function consensus(state: MacroState, start: PathStart, months: number): MacroPath {
  const path = consensusPath(state.outlook);
  if (path.start !== start.month) throw new RangeError(`the consensus in hand is for month ${path.start} on, not ${start.month}`);
  if (months > path.months) throw new RangeError(`the consensus runs ${path.months} months ahead; ${months} were asked for`);
  return months === path.months ? path : { start: path.start, months, values: path.values.subarray(0, months * (path.values.length / path.months)), inRecession: path.inRecession.subarray(0, months) };
}

/**
 * The economy with any recession under way set aside, so that a scenario's recession starts from
 * where things stand today: in a recession, an adverse scenario is a further one on top of it.
 */
function clearOfRecession(state: MacroState): MacroState {
  if (!state.inRecession) return state;
  const copy = cloneMacro(state);
  copy.inRecession = false;
  copy.recession = null;
  return copy;
}

/** The economy of a scenario for `months` from `start`. The game's own economy is not touched. */
export function scenarioPath(model: MacroModel, state: MacroState, start: PathStart, months: number, scenario: Scenario): MacroPath {
  const { outlook, layout, config } = model;
  if (typeof scenario !== 'string' && 'rates' in scenario) {
    const { move, twist } = scenario.rates;
    const rates = rateTenors(layout);
    const shiftAt = (months: number, ahead: number): number => {
      if (move.kind === 'parallel') return move.shift;
      // The first month of the path is a month into the ramp.
      if (move.kind === 'ramp') return move.shift * Math.min(1, (ahead + 1) / move.months);
      if (months <= twist.shortMonths) return move.short;
      if (months >= twist.longMonths) return move.long;
      return move.short + ((move.long - move.short) * (months - twist.shortMonths)) / (twist.longMonths - twist.shortMonths);
    };
    // No rate is taken below its floor, as in a parallel move of the forecast's own.
    return reshapePath(model, consensus(state, start, months), (row, ahead) => {
      for (const { series, months: tenor } of rates) row[series] = Math.max(Math.min(row[series] as number, config.curve.lowestYield), (row[series] as number) + shiftAt(tenor, ahead));
    });
  }
  if (typeof scenario !== 'string') {
    const shocks = scenario.custom.map((shock) => {
      const at = layout.index[shock.series];
      if (at === undefined) throw new RangeError(`no series "${shock.series}" in the economy`);
      if (!Number.isFinite(shock.change)) throw new RangeError(`the change to ${shock.series} must be a number`);
      const proportional = layout.units[at] === 'index' || layout.units[at] === 'dollars';
      if (proportional && shock.change <= -1) throw new RangeError(`${shock.series} cannot fall by all of its value or more`);
      return { ...shock, at, proportional, ramp: shock.shape === 'ramp' ? Math.max(1, shock.rampMonths ?? 12) : 1 };
    });
    return reshapePath(model, consensus(state, start, months), (row, ahead) => {
      for (const shock of shocks) {
        const applied = shock.change * Math.min(1, (ahead + 1) / shock.ramp);
        row[shock.at] = shock.proportional ? (row[shock.at] as number) * (1 + applied) : (row[shock.at] as number) + applied;
      }
    });
  }
  switch (scenario) {
    case 'consensus':
      return consensus(state, start, months);
    case 'model':
      return projectPath(model, state, start, months);
    case 'ratesUp':
    case 'ratesDown': {
      const shift = scenario === 'ratesUp' ? outlook.scenarios.ratesShift : -outlook.scenarios.ratesShift;
      const rates = rateSeries(layout);
      // A parallel move, except that no rate is taken below its floor.
      return reshapePath(model, consensus(state, start, months), (row) => {
        for (const series of rates) row[series] = Math.max(Math.min(row[series] as number, config.curve.lowestYield), (row[series] as number) + shift);
      });
    }
    case 'adverse':
      return projectPath(model, clearOfRecession(state), start, months, { order: outlook.scenarios.adverse });
    case 'severelyAdverse':
      return projectPath(model, clearOfRecession(state), start, months, { order: outlook.scenarios.severelyAdverse });
  }
}

/**
 * One random future of the economy, for the fan around a forecast. It starts from the economy as
 * forecasters see it and draws from its own generator, never the game's: a fan must not show what
 * the game's random months ahead will be.
 */
export function fanPath(model: MacroModel, state: MacroState, start: PathStart, months: number, masterSeed: bigint, pathNumber: number): MacroPath {
  return projectPath(model, perceivedEconomy(state), start, months, { rng: (month) => derivedRng(masterSeed, 'noise_ui', pathNumber, month) });
}
