/**
 * Paths of the economy: every series for a run of months ahead. The consensus outlook is one, a
 * forecast scenario is one, and each line of a fan is one. A path is made by running a copy of
 * the economy forward; the game's own economy is never touched.
 */
import type { Rng } from '../core/rng';
import { MONTHS_PER_YEAR } from '../core/time';
import { stepNational } from './national';
import { recordMonth, type MacroModel, type MacroState, type RecessionOrder } from './state';

export interface MacroPath {
  /** The month of the first row. */
  readonly start: number;
  readonly months: number;
  /** One row of every series per month, in layout order. */
  readonly values: Float64Array;
  /** 1 for each month the path is in a recession. */
  readonly inRecession: Uint8Array;
}

/** Where a path starts on the calendar. */
export interface PathStart {
  /** The first month of the path. */
  readonly month: number;
  /** Its month of the year, 1 = January. */
  readonly monthOfYear: number;
}

/** A copy of the economy that can be run forward without touching the original. The outlook is shared: running a month does not change it. */
export function cloneMacro(state: MacroState): MacroState {
  return {
    ...state,
    values: state.values.slice(),
    history: state.history.slice(),
    recession: state.recession ? { ...state.recession } : null,
    curveResidual: [...state.curveResidual],
    houseDrag: { ...state.houseDrag },
    creDrag: { perMonth: [...state.creDrag.perMonth], monthsLeft: state.creDrag.monthsLeft },
    oilDrift: { ...state.oilDrift },
    hazardBoosts: state.hazardBoosts.map((boost) => ({ ...boost })),
    turningPoints: state.turningPoints.map((point) => ({ ...point })),
    pendingAnnouncements: state.pendingAnnouncements.map((pending) => ({ ...pending })),
    announced: state.announced.map((point) => ({ ...point })),
    news: [...state.news],
  };
}

export interface PathOptions {
  /** A generator for each month of the path; left out, the path has no random parts (the expected path). */
  readonly rng?: (month: number) => Rng;
  /** Starts this recession in the path's first month. */
  readonly order?: RecessionOrder | null;
}

/** Runs a copy of `state` forward for `months` and returns what every series did. `state` is left as it was. */
export function projectPath(model: MacroModel, state: MacroState, start: PathStart, months: number, options: PathOptions = {}): MacroPath {
  const copy = cloneMacro(state);
  const { count } = model.layout;
  const values = new Float64Array(months * count);
  const inRecession = new Uint8Array(months);
  for (let h = 0; h < months; h++) {
    const month = start.month + h;
    stepNational(model, copy, {
      month,
      monthOfYear: ((start.monthOfYear - 1 + h) % MONTHS_PER_YEAR) + 1,
      rng: options.rng ? options.rng(month) : null,
      order: h === 0 ? (options.order ?? null) : null,
    });
    values.set(copy.values, h * count);
    inRecession[h] = copy.inRecession ? 1 : 0;
  }
  return { start: start.month, months, values, inRecession };
}

/** The value of a series in a month of a path. */
export function pathValue(model: MacroModel, path: MacroPath, series: number, month: number): number {
  const row = month - path.start;
  if (row < 0 || row >= path.months) throw new RangeError(`the path covers months ${path.start} to ${path.start + path.months - 1}, not ${month}`);
  return path.values[row * model.layout.count + series] as number;
}

/**
 * Puts the economy where a path says it is in `month`: every series takes the path's value and
 * the month joins the history. Used where the economy is driven rather than simulated (forecasts,
 * and test harnesses that replay a known path).
 */
export function followPath(model: MacroModel, state: MacroState, path: MacroPath, month: number): void {
  const row = month - path.start;
  if (row < 0 || row >= path.months) throw new RangeError(`the path covers months ${path.start} to ${path.start + path.months - 1}, not ${month}`);
  const { count } = model.layout;
  state.values.set(path.values.subarray(row * count, (row + 1) * count));
  state.inRecession = path.inRecession[row] === 1;
  recordMonth(model, state);
}

/** A path with every row changed by `change(row values, months ahead)`; the original is left as it was. */
export function reshapePath(model: MacroModel, path: MacroPath, change: (row: Float64Array, ahead: number) => void): MacroPath {
  const values = path.values.slice();
  const { count } = model.layout;
  for (let h = 0; h < path.months; h++) change(values.subarray(h * count, (h + 1) * count), h);
  return { ...path, values };
}
