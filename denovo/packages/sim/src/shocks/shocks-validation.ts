import { PLATFORMS } from '@denovo/config';
import type { Calendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { derivedRng, parseSeed } from '../core/rng';
import { DISASTERS } from '../game/month/parts';
import type { GameState } from '../game/state';
import { hitsOf } from './effects';
import { shutFor } from './offices';
import { COUNTED, companiesOf, openedIn, platformProvider } from './companies';
import { fateOf, supplierEntity } from './suppliers';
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
    if (shocks === null || typeof shocks !== 'object' || !only(shocks, 'struck', 'given', 'spared', 'headOffice', 'suppliers') || !Array.isArray(shocks.struck)) return wrong;
    if (!shocks.struck.every((x, i, all) => row(x, now, from) && (i === 0 || x.month >= (all[i - 1] as Struck).month))) return wrong;
    const { given, spared, headOffice, suppliers } = shocks;
    if (given !== undefined && (projection || !Array.isArray(given) || !given.length || !given.every((month, i) => whole(month) && month >= from && month < now && (i === 0 || month > (given[i - 1] as number))))) return wrong;
    if (spared !== undefined && (projection || !Array.isArray(spared) || !spared.length || !spared.every((month, i) => whole(month) && month < now && month + config.suppliers.months[1] + 1 > now - 1 && (i === 0 || month > (spared[i - 1] as number))))) return wrong;
    // What is over was dropped as the last month opened.
    const lasts = (x: { month: number; until: number }) => !!x && typeof x === 'object' && whole(x.month) && x.month < now && whole(x.until) && x.until > now - 1;
    if (headOffice !== undefined && (!Array.isArray(headOffice) || !headOffice.length || !headOffice.every((x) => lasts(x) && only(x, 'month', 'until')))) return wrong;
    if (suppliers !== undefined && (!Array.isArray(suppliers) || !suppliers.length || !suppliers.every((x) => lasts(x) && only(x, 'name', 'month', 'until', 'cost') && typeof x.name === 'string' && !!x.name && whole(x.cost)) || new Set(suppliers.map((x) => x.name)).size !== suppliers.length)) return wrong;
    if (!shocks.struck.length && !given && !spared && !headOffice && !suppliers) return wrong;
  }
  if (projection) return null;
  if (supplierProblem(config, state, now)) return 'the outside companies of the save did not fail as it says';
  if (!model || !state.regional || !state.macro) return shocks?.struck.length || shocks?.given || shocks?.headOffice ? wrong : null;
  // The main office was shut where its county was struck hard; one that has moved since says only when.
  const main = state.premises.offices.find((office) => office.main);
  const shut = (shocks?.headOffice ?? []).map((x) => ({ ...x }));
  for (const hit of hitsOf(shocks)) {
    const until = hit.month + 1 + shutFor(config, hit.damage);
    if (main && main.county === hit.county && main.opened <= hit.month && until > hit.month + 1 && until > now - 1 && !shut.some((x) => x.month === hit.month && x.until === until)) return wrong;
  }
  if (!shut.every((x, i) => (i === 0 || x.month > (shut[i - 1]?.month ?? 0)) && x.until > x.month + 1 && hitsOf(shocks).some((hit) => hit.month === x.month && hit.month + 1 + shutFor(config, hit.damage) === x.until))) return wrong;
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

/** Each company said to have failed did so by its own draw, and cost what the bank's books show; and each failure the books show that still lasts is there. */
function supplierProblem(config: ShockModel['config']['shocks'], state: GameState, now: number): boolean {
  const rows = state.shocks?.suppliers ?? [];
  const seed = parseSeed(state.meta.seed);
  const until = (name: string, month: number) => fateOf(config, month, derivedRng(seed, 'events', supplierEntity(name), month));
  const { journal } = state.bank.ledger;
  const oldest = journal[0]?.period ?? now;
  const booked = journal.flatMap((entry) => (entry.source === 'operations.suppliers' ? entry.lines.flatMap((line) => (line.amount > 0 && line.dims?.kind ? [{ month: entry.period, name: String(line.dims.kind), cost: line.amount }] : [])) : []));
  // Nor does one fail again that a swap line had already seen fail.
  const gone = (x: { name: string; month: number }) => state.entityBooks?.swaps?.some((desk) => desk.history.some((h) => h.month < x.month && h.tape.failed.includes(x.name))) === true;
  if (rows.some((x) => gone(x) || until(x.name, x.month) !== x.until || (x.month > oldest && x.cost !== (booked.find((y) => y.month === x.month && y.name === x.name)?.cost ?? 0)))) return true;
  if (booked.some((y) => (until(y.name, y.month) ?? 0) > now - 1 && !rows.some((x) => x.month === y.month && x.name === y.name))) return true;
  // A failure that cost the bank nothing left no entry: the draw itself is asked, for the months that can still last.
  const spared = state.shocks?.spared ?? [];
  const lasts = config.suppliers.months[1] + 1;
  const { cases } = state.businesses;
  const platforms = PLATFORMS.map(platformProvider);
  // A month said to have been spared had something to be spared: a company of some line there ever was, or a platform's; and none is booked in it.
  const named = (month: number) => [...platforms, ...cases.flatMap((item) => companiesOf(state, item, month))];
  if (spared.some((month) => booked.some((y) => y.month === month) || !named(month).some((name) => until(name, month) !== null))) return true;
  if (!config.suppliers.drawn) return false;
  for (let month = Math.max(0, now - lasts); month < now; month++) {
    if (spared.includes(month)) continue;
    // Whoever is relied on today by a line opened before the month was relied on in it; of any other nothing is asked.
    const relied = cases.flatMap((item) => (COUNTED.includes(item.status) && (openedIn(state, item.id) ?? month) < month ? companiesOf(state, item, month) : []));
    for (const name of new Set([...platforms, ...relied])) {
      // Nor is a dealer missing that a swap line had seen fail by then: it is drawn for nobody any more. A projection keeps a desk's last months alone, and its first tells of those before.
      if (state.entityBooks?.swaps?.some((desk) => (desk.history.findLast((h) => h.month < month) ?? desk.history[0])?.tape.failed.includes(name))) continue;
      if ((until(name, month) ?? 0) <= now - 1 || rows.some((x) => x.name === name && x.month === month)) continue;
      // One that was down already does not fail again: where an earlier draw may still have stood, the row may rightly be missing.
      const down = Array.from({ length: Math.min(lasts, month) }, (_, k) => month - 1 - k).some((earlier) => !spared.includes(earlier) && (until(name, earlier) ?? 0) > month);
      if (!down) return true;
    }
  }
  return false;
}
