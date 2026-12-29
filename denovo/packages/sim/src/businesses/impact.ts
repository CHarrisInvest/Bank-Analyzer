/**
 * What a change does to the lines of business themselves, read from the two forecasts a projection compares: each line's own
 * result, and what the projection takes for granted of a business that is not open yet. A read model for the screens alone
 * (Stage 35): nothing in the month reads it.
 */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Forecast } from '../game/loop';
import type { GameState } from '../game/state';
import { openingPaid } from './companies';
import { revenue } from './profit';

/** One line of business over the months compared, in dollars: after tax and its share of the bank's common costs. */
export interface LineEffect {
  readonly line: string;
  /** What it brings in with the change: interest, fees and what its funds earn it. */
  readonly revenue: number;
  readonly net: number;
  /** What it would earn as things stand; nothing where it would not be there. */
  readonly before: number;
  /** Its result with the change, year by year; the last may be cut short. */
  readonly years: readonly number[];
}
/** A business the change concerns that is not set up yet: what must still go well for it to open. */
export interface LineAhead {
  readonly id: number;
  readonly line: string;
  /** Reviews without an answer yet, and whether the projection takes each to be granted. */
  readonly reviews: readonly { readonly kind: BusinessCase['reviews'][number]['kind']; readonly due: number; readonly granted: boolean }[];
  /** The month of the game it may work from, on the projection; null where it does not come that far. */
  readonly allowed: number | null;
  /** Where the projection leaves it at the end: `expired` where the board's approval runs out first. */
  readonly ends: BusinessCase['status'];
  /** Whether its owner's payment for setting it up is signed. Without it the projection holds the business approved, and closed. */
  readonly paid: boolean;
  /** The month of the game the projection has it set up in, where that payment is signed and settles; its months from then on are in the figures. */
  readonly opens?: number;
  /** A purchase, which opens nothing. */
  readonly purchase?: true;
}
export interface BusinessImpact {
  readonly months: number;
  /** The lines the change moves, the most moved first. */
  readonly lines: readonly LineEffect[];
  /**
   * What sets the lines beside the company's own income, where any line moves: `total` is the change in its net income, which the
   * lines and every other book add up to; `taken` the common costs, before tax, that the lines carry with the change and those
   * other books carried before it: costs that only changed hands, and are no cost of the change.
   */
  readonly whole?: { readonly total: number; readonly taken: number };
  readonly ahead: readonly LineAhead[];
}

const DOLLARS = 100;
const YEAR = 12;

/** The businesses whose owner's payment for setting them up is signed. */
const commits = (game: GameState) => new Set((game.entityBooks?.pending ?? []).filter((order) => order.action === 'commit').map((order) => order.id));
/** Of these cases, those not set up yet that may still open: what the forecast takes for granted of each. `months`: how many of its months are read. */
export function aheadOf(catalog: Catalog, state: GameState, after: Forecast, months: number, cases: readonly BusinessCase[]): LineAhead[] {
  const reached = after.businesses[months - 1] ?? [], signed = commits(state);
  return cases
    .filter((c) => !openingPaid(state, c) && !['refused', 'cancelled', 'runoff', 'marketplace'].includes(c.status) && !['cancel', 'runoff'].includes(c.pending ?? ''))
    .map((c): LineAhead => {
      const row = reached.find((one) => one.id === c.id);
      // Its setup is the first thing its own books show. A service of another business has none, and is set up as the payment is.
      const own = after.profitability.findIndex((rows) => rows.some((entry) => entry.line === c.terms.line)), first = catalog.config.authority.profiles.some((p) => p.id === c.terms.line && p.addonOf) ? 0 : own;
      const answered = new Set(c.reviews.filter((review) => review.granted !== null).map((review) => review.kind));
      return {
        id: c.id,
        line: c.terms.line,
        reviews: (row?.reviews ?? c.reviews).filter((review) => !answered.has(review.kind)).map((review) => ({ kind: review.kind, due: review.due, granted: review.granted === true })),
        allowed: row?.effective ?? c.effective,
        ends: row?.status ?? c.status,
        paid: signed.has(c.id),
        ...(signed.has(c.id) && first >= 0 ? { opens: state.meta.monthIndex + first } : {}), ...(c.terms.route.mode === 'buy' ? { purchase: true as const } : {}),
      };
    });
}

/** `now`: the game as it stands, and `state` with the change submitted, from which `before` and `after` were forecast. `months`: those both forecasts last. */
export function businessImpact(catalog: Catalog, now: GameState, state: GameState, before: Forecast, after: Forecast, months: number): BusinessImpact {
  const known = new Set(catalog.config.authority.profiles.map((profile) => profile.id));
  const read = (forecast: Forecast) => {
    const lines = new Map<string, { revenue: number; years: number[] }>();
    forecast.profitability.slice(0, months).forEach((rows, month) => {
      for (const row of rows) {
        if (!known.has(row.line)) continue;
        const line = lines.get(row.line) ?? { revenue: 0, years: [] };
        const year = Math.floor(month / YEAR);
        line.revenue += revenue(row);
        line.years[year] = (line.years[year] ?? 0) + row.net;
        lines.set(row.line, line);
      }
    });
    return lines;
  };
  const total = (years: readonly number[] = []) => years.reduce((sum, year) => sum + year, 0) / DOLLARS;
  const [was, will] = [read(before), read(after)];
  const lines = [...new Set([...will.keys(), ...was.keys()])]
    .map((line): LineEffect => {
      const { revenue = 0, years = [] } = will.get(line) ?? {};
      return { line, revenue: revenue / DOLLARS, net: total(years), before: total(was.get(line)?.years), years: Array.from(years, (year = 0) => year / DOLLARS) };
    })
    .filter((line) => Math.abs(line.net - line.before) >= 1)
    .sort((a, b) => Math.abs(b.net - b.before) - Math.abs(a.net - a.before) || (a.line < b.line ? -1 : 1));
  /** Net income of all the books, and the common costs shared out: over the lines of the catalog, and over everything. The pools' own rows are what is shared, not a share. */
  const whole = (forecast: Forecast) => {
    const sum = { net: 0, lines: 0, all: 0 };
    for (const row of forecast.profitability.slice(0, months).flat()) {
      sum.net += row.net;
      if (row.driver !== null) continue;
      const shared = row.allocated + row.overhead;
      sum.all += shared;
      if (known.has(row.line)) sum.lines += shared;
    }
    return sum;
  };
  const [earlier, later] = [whole(before), whole(after)];
  const [signed, already] = [commits(state), commits(now)];
  const stood = new Map(now.businesses.cases.map((c) => [c.id, JSON.stringify(c)]));
  const touched = (c: BusinessCase) => stood.get(c.id) !== JSON.stringify(c) || signed.has(c.id) !== already.has(c.id);
  const ahead = aheadOf(catalog, state, after, months, state.businesses.cases.filter(touched));
  return {
    months, lines, ahead,
    ...(lines.length > 0 ? { whole: { total: (later.net - earlier.net) / DOLLARS, taken: (later.lines - earlier.lines - (later.all - earlier.all)) / DOLLARS } } : {}),
  };
}
