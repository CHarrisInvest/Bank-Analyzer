/**
 * The lines of business over the months of one forecast (Stage 35, F3; 20 §11): what each earns by period beside all the other
 * books, so that they add up to the statement; when each stops, closes or is gone on that path; and what is taken for granted
 * of those not open yet. A company that is over keeps its last close in every later month of a forecast (`projectedBusinesses`),
 * so nothing here is added up from those rows: results come from the month's own allocation, and a row counts only in the month
 * it is of. A read model: nothing in the month reads it.
 */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { Forecast } from '../game/loop';
import type { GameState } from '../game/state';
import { openingPaid } from './companies';
import { aheadOf, type LineAhead } from './impact';
import { revenue } from './profit';
import { finished, hostOf } from './standing';

/** A run of the forecast's months, from the first, both ends among them. */
export interface Span { readonly from: number; readonly to: number }
export interface LineForecast {
  readonly line: string;
  /** By period, dollars: what it brings in, and what is left after tax and its share of the common costs. Null where it has no month of its own in the period. */
  readonly periods: readonly ({ readonly revenue: number; readonly net: number } | null)[];
  readonly net: number;
}
/** What becomes of a business on the path, by its number. */
export interface LineTurn {
  readonly id: number;
  readonly line: string;
  /** Whether it had been set up before the forecast began. */
  readonly there: boolean;
  /** How it stands as the forecast begins and at its end. */
  readonly begins: BusinessCase['status'];
  readonly ends: BusinessCase['status'];
  /** The first month of the game at whose end it is stopped, and is not already; and the first at which it is winding down. Null where neither comes. */
  readonly stops: number | null;
  readonly closes: number | null;
  /** The last month of the game it closed a month of its own in: it is over from then on. Null where it goes on to the forecast's end and past it. */
  readonly last: number | null;
}
export interface LinesForecast {
  readonly lines: readonly LineForecast[];
  /** By period, dollars: net income of all the other books, and of the whole; the lines and `rest` are the whole. */
  readonly rest: readonly number[];
  readonly whole: readonly number[];
  readonly turns: readonly LineTurn[];
  readonly ahead: readonly LineAhead[];
}

type Row = Forecast['businesses'][number][number];
/** The month a projected business's own last close is of, whatever its family; null where it has none. */
export function closeOf(row: Row): number | null {
  const all: readonly unknown[] = [row.syndications, row.underwriting, row.insurer, row.community, row.titleCompany, row.dataServices, row.swaps, row.securitization, row.equipment, row.sba, row.servicing, row.mortgage, row.service];
  const months = all.flatMap((one) => (one !== null && typeof one === 'object' && 'month' in one && typeof one.month === 'number' ? [one.month] : []));
  return months.length > 0 ? Math.max(...months) : null;
}

/** `whole`: net income by period as the statement of the same forecast has it, dollars. */
export function linesForecast(catalog: Catalog, state: GameState, forecast: Forecast, spans: readonly Span[], whole: readonly number[]): LinesForecast {
  const known = new Set(catalog.config.authority.profiles.map((profile) => profile.id)), first = state.meta.monthIndex;
  const found = new Map<string, ({ revenue: number; net: number } | null)[]>();
  spans.forEach(({ from, to }, p) => {
    for (const row of forecast.profitability.slice(from, to + 1).flat()) {
      if (!known.has(row.line)) continue;
      const periods = found.get(row.line) ?? spans.map(() => null), one = (periods[p] ??= { revenue: 0, net: 0 });
      one.revenue += revenue(row) / 100;
      one.net += row.net / 100;
      found.set(row.line, periods);
    }
  });
  const lines = [...found].map(([line, periods]): LineForecast => ({ line, periods, net: periods.reduce((sum, one) => sum + (one?.net ?? 0), 0) }))
    .filter((one) => one.periods.some((period) => period !== null && (Math.abs(period.net) >= 0.5 || Math.abs(period.revenue) >= 0.5)))
    .sort((a, b) => b.net - a.net || (a.line < b.line ? -1 : 1));
  // One that is over as the forecast begins has no path: nothing is told of it.
  const cases = state.businesses.cases.filter((c) => !['refused', 'cancelled', 'marketplace'].includes(c.status) && !finished(state, c, hostOf(catalog, state, c)));
  const turns = cases.flatMap((c): LineTurn[] => {
    const rows = forecast.businesses.map((month) => month.find((one) => one.id === c.id)), end = rows.at(-1);
    if (!end) return [];
    const at = (status: BusinessCase['status']) => { const i = c.status === status ? -1 : rows.findIndex((row) => row?.status === status); return i < 0 ? null : first + i; };
    // A company stops closing months once it is over; a desk of the bank's may go on, with nothing in them, and is told by the first month it is over in.
    const close = closeOf(end), over = rows.findIndex((row) => row?.over), last = close !== null && close < first + rows.length - 1 ? close : over >= 0 ? first + over : null;
    return [{ id: c.id, line: c.terms.line, there: openingPaid(state, c), begins: c.status, ends: end.status, stops: at('suspended'), closes: at('runoff'), last }];
  });
  return {
    lines, whole, turns, rest: whole.map((all, p) => all - lines.reduce((sum, one) => sum + (one.periods[p]?.net ?? 0), 0)),
    ahead: aheadOf(catalog, state, forecast, forecast.businesses.length, state.businesses.cases),
  };
}
