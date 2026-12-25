import type { Calendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { derivedRng, parseSeed } from '../core/rng';
import { DISASTERS } from '../game/month/parts';
import type { GameState } from '../game/state';
import { lastMonth, rowsOf, type ShockModel, type Struck } from './disasters';

const whole = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
const only = (x: object, ...keys: string[]) => Object.keys(x).every((key) => keys.includes(key));
const row = (x: Struck, now: number, from: number) =>
  !!x && typeof x === 'object' && only(x, 'month', 'county', 'hazard', 'damage', 'value') && whole(x.month) && x.month < now && x.month >= from && whole(x.county) && whole(x.value) && typeof x.hazard === 'string' && Number.isFinite(x.damage) && x.damage > 0 && x.damage <= 1;
const same = (a: Struck, b: Struck) => a.county === b.county && a.hazard === b.hazard && a.damage === b.damage && a.value === b.value;

/**
 * What is wrong with the record of storms in a save, or null. What strikes hangs on the seed, the month
 * and the shipped odds alone, so every month the record covers is drawn again and must be what it says;
 * a month that followed a given economy met none of them, and must say so. A projection's copy holds only some
 * counties, and is held to its shape. `model` is null where the game draws no storms.
 */
export function shocksProblem(model: ShockModel | null, config: ShockModel['config']['shocks'], calendar: Calendar, state: GameState, projection: boolean): string | null {
  const { shocks } = state;
  const now = state.meta.monthIndex;
  const from = Math.max(0, now - 1 - lastMonth(config));
  const wrong = 'the storms of the save are not those that struck';
  if (shocks !== undefined) {
    if (shocks === null || typeof shocks !== 'object' || !only(shocks, 'struck', 'given') || !Array.isArray(shocks.struck)) return wrong;
    if (!shocks.struck.every((x, i, all) => row(x, now, from) && (i === 0 || x.month >= (all[i - 1] as Struck).month))) return wrong;
    const { given } = shocks;
    if (given !== undefined && (projection || !Array.isArray(given) || !given.length || !given.every((month, i) => whole(month) && month >= from && month < now && (i === 0 || month > (given[i - 1] as number))))) return wrong;
    if (!shocks.struck.length && !given) return wrong;
  }
  if (projection) return null;
  if (!model || !state.regional || !state.macro) return shocks === undefined ? null : wrong;
  const seed = parseSeed(state.meta.seed);
  const struck = shocks?.struck ?? [];
  let at = 0;
  for (let month = from; month < now; month++) {
    const monthOfYear = calendar.monthOfYear(monthIndex(month));
    const given = shocks?.given?.includes(month) === true;
    const events = model.mayStrike(monthOfYear) ? model.draw(monthOfYear, derivedRng(seed, 'disasters', DISASTERS, month)) : [];
    if (given) {
      // Nor may a month say it met none whose books still show what a storm did to the bank's offices.
      if (!events.length || state.bank.ledger.journal.some((entry) => entry.period === month && entry.source === 'operations.storms')) return wrong;
      continue;
    }
    const expected = rowsOf(model, events, month, state.macro, now - 1 - month);
    for (const next of expected) {
      const found = struck[at++];
      if (!found || found.month !== month || !same(found, next)) return wrong;
    }
  }
  return at === struck.length ? null : wrong;
}
