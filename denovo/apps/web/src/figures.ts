/** How the Deposits, Treasury and Liquidity screens write their figures: one way for each kind, so that a figure reads the same on every screen. */
import type { FundingView, MonthRef } from '@denovo/sim';
import { formatMoney, formatPercent } from '@denovo/ui/format';
import { monthName } from './labels';

/** A share of something, to the whole percent unless more is asked for. */
export const share = (value: number, decimals = 0) => formatPercent(value, { kind: 'ratio', decimals });
/** A share that may have nothing to be a share of. */
export const shareOrNone = (value: number | null, decimals = 0) => (value === null ? 'Nothing to measure yet' : share(value, decimals));
/** An interest rate or a yield. */
export const rate = (value: number) => formatPercent(value);
/** A change as a share, signed: what a move in rates does to a measure. */
export const change = (value: number | null) => (value === null ? '' : formatPercent(value, { kind: 'ratio', decimals: 1, signed: true }));
/** The engine's policies report what they read in cents. */
export const dollarsOf = (cents: number) => cents / 100;
/** A gain or a loss, or nothing where there is neither. */
export const gainOrLoss = (value: number) => (Math.abs(value) < 0.5 ? formatMoney(0) : `${formatMoney(Math.abs(value))} ${value > 0 ? 'gain' : 'loss'}`);

/** The calendar month of a month of the game, reckoned from the month about to be played. */
export function monthAt(now: MonthRef, period: number): MonthRef {
  const index = now.year * 12 + (now.monthOfYear - 1) + (period - now.period);
  return { period, year: Math.floor(index / 12), monthOfYear: (index % 12) + 1 };
}

/** Storage keeps the next calendar position. A closed bank has no next turn. */
export function saveMonth(next: MonthRef, status: 'active' | 'failed' | 'removed'): MonthRef {
  return status !== 'active' ? monthAt(next, next.period - 1) : next;
}

/** The month a save is of, as every list and sentence names it. */
export const savedMonth = (save: { readonly monthIndex: number; readonly year: number; readonly monthOfYear: number; readonly status: 'active' | 'failed' | 'removed' }) =>
  monthName(saveMonth({ period: save.monthIndex, year: save.year, monthOfYear: save.monthOfYear }, save.status));

export const monthNameAt = (now: MonthRef, period: number) => monthName(monthAt(now, period));

/** A span of months as it reads in a sentence: "3 months", "1 year", "18 months", "5 years". */
export function termText(months: number): string {
  if (months % 12 !== 0 || months === 0) return `${months} ${months === 1 ? 'month' : 'months'}`;
  const years = months / 12;
  return `${years} ${years === 1 ? 'year' : 'years'}`;
}

/** A field of basis points as a rate: "25" as 0.0025. Null where it is not a number. */
export function readBps(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? value / 10_000 : null;
}
/** A rate as the text of a field of basis points, with every decimal it has: `readBps` reads the same rate back. */
export const asBps = (value: number) => String(Math.round(value * 1e12) / 1e8);

/** A field of a rate in percent: "3.25" as 0.0325, to the hundredth of a point. Null where it is not a number. */
export function readRate(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) ? Math.round(value * 100) / 10_000 : null;
}
export const asRate = (value: number) => (value * 100).toFixed(2);

/** A field of millions of dollars, as dollars. Null where it is not a number above zero. */
export function readMillions(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) && value > 0 ? Math.round(value * 1_000_000) : null;
}

/** A field of a whole number. Null where it is not one. */
export const readWhole = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);

/** A move in rates as a row or a sentence names it, from a scenario's id ("up100", "rampDown200"): "A rise of 1 point", "A fall of 2 points over a year". Any other scenario keeps its own label. */
export function scenarioName(scenario: { readonly id: string; readonly label: string }): string {
  const parts = /^(ramp)?(up|down)(\d+)$/i.exec(scenario.id);
  if (!parts) return scenario.label;
  const points = Number(parts[3]) / 100;
  return `A ${(parts[2] ?? '').toLowerCase() === 'up' ? 'rise' : 'fall'} of ${points} ${points === 1 ? 'point' : 'points'}${parts[1] ? ' over a year' : ''}`;
}
/** The same move as a chart's axis has it: "+1", "−2". */
export function scenarioPoints(scenario: { readonly id: string; readonly label: string }): string {
  const parts = /^(up|down)(\d+)$/i.exec(scenario.id);
  return parts ? `${(parts[1] ?? '').toLowerCase() === 'up' ? '+' : '−'}${Number(parts[2]) / 100}` : scenario.label;
}

/** Where the bank stands on a measure the board limits, whether or not the limit is judged yet: a limit on the mix of funding is not judged while the bank has no more deposits than equity, and the measure is there all the same. */
export function limitMeasureOf(limit: FundingView['limits'][number], measures: FundingView['measures']): number | null {
  if (limit.value !== null) return limit.value;
  return limit.id === 'loansToDeposits' ? measures.loansToDeposits : limit.id === 'wholesale' ? measures.wholesaleShare : limit.id === 'brokered' ? measures.brokeredShare : limit.id === 'concentration' ? measures.concentration : limit.id === 'liquidity' ? measures.liquidityRatio : null;
}
