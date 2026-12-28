import type { GameState } from '../game/state';
import { companiesOf, platformProvider } from './companies';

type State = Pick<GameState, 'incidents' | 'businesses' | 'meta'> & { readonly shocks?: GameState['shocks'] };
/** What failed in a month stops work from the month after until it is back, as an incident does. */
const stands = (row: { readonly month: number; readonly until: number }, now: number) => row.month < now && now < row.until;

/** The companies a line relies on that are down as a month opens: those its terms name, and the provider of the bank's core, on which every line runs. */
export function downFor(state: State, id: number, at: number = state.meta.monthIndex): string[] {
  const failed = state.shocks?.suppliers?.filter((row) => stands(row, at)) ?? [];
  if (!failed.length) return [];
  const item = state.businesses.cases.find((entry) => entry.id === id);
  const names = new Set([platformProvider('core'), ...(item ? companiesOf(state, item, at) : [])]);
  return failed.flatMap((row) => (names.has(row.name) ? [row.name] : []));
}
/** Whether a shock stops a line this month: a company it relies on is down, which stops no other line; or the head office is shut, which stops them all. */
export const stopped = (state: State, id: number, at: number = state.meta.monthIndex): boolean => !!state.shocks && (!!state.shocks.headOffice?.some((row) => stands(row, at)) || downFor(state, id, at).length > 0);
/** Why a line that asks for a reason is stopped. */
export const STOPPED = 'Supplier down or head office shut';

/**
 * Whether a business line opens a month interrupted, by what stood when the last one closed: an incident
 * of the bank's own, which stops them all, or a shock. `id` is the line's case. The close asks of the month
 * to come (`at`). A line takes up its work again by itself unless its own rules ask for a restart.
 */
export const interrupted = (state: State, id: number, at: number = state.meta.monthIndex): boolean => state.incidents.tail > 0 || stopped(state, id, at);
/** Why an incident of the bank's own stops a line. */
export const INCIDENT = 'Service interruption';
/** What stops a line's work as a month opens, for the desks that write their reason down; null where nothing does. */
export const stopReason = (state: State, id: number): string | null => (stopped(state, id) ? STOPPED : interrupted(state, id) ? INCIDENT : null);
