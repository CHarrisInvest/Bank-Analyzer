/**
 * Number and date formatting for display (19_ui_ux_spec.md §7). The engine never formats; the
 * UI formats only through these functions, so every screen writes a figure the same way.
 *
 * Amounts are dollars. Rates and ratios are decimals (0.0525 is 5.25%).
 */

const MINUS = '−';
const NO_VALUE = '—';

const UNITS = [
  { suffix: '', scale: 1 },
  { suffix: 'K', scale: 1e3 },
  { suffix: 'M', scale: 1e6 },
  { suffix: 'B', scale: 1e9 },
  { suffix: 'T', scale: 1e12 },
] as const;
export type MoneyUnit = 'auto' | 'K' | 'M' | 'B' | 'T' | 'none';

export interface MoneyOptions {
  /** Magnitude suffix; `auto` picks the one that leaves one to three digits before the point. */
  readonly unit?: MoneyUnit;
  /** Decimal places. Default: three significant digits with `auto`, otherwise 2 (0 for `none`). */
  readonly decimals?: number;
  /** Statement style: negatives in parentheses rather than with a minus sign. */
  readonly accounting?: boolean;
  /** Write a plus sign on positive amounts (for changes). */
  readonly signed?: boolean;
  /** Leave out the dollar sign (for columns whose header carries the unit). */
  readonly bare?: boolean;
}

const grouped = (value: number, decimals: number) => value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

function wrap(negative: boolean, body: string, options: { accounting?: boolean | undefined; signed?: boolean | undefined }, zero: boolean): string {
  if (zero) return body;
  if (negative) return options.accounting ? `(${body})` : `${MINUS}${body}`;
  return options.signed ? `+${body}` : body;
}

const usable = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value);

/** "$812K", "$24.1M", "$3.42B"; with `unit: 'M'`, "$0.21M". */
export function formatMoney(dollars: number | null | undefined, options: MoneyOptions = {}): string {
  if (!usable(dollars)) return NO_VALUE;
  const unit = options.unit ?? 'auto';
  const magnitude = Math.abs(dollars);
  const symbol = options.bare ? '' : '$';
  let index: number;
  let decimals: number;
  if (unit === 'auto') {
    index = 0;
    while (index < UNITS.length - 1 && magnitude >= (UNITS[index + 1] as (typeof UNITS)[number]).scale) index += 1;
    const places = (i: number) => {
      const scaled = magnitude / (UNITS[i] as (typeof UNITS)[number]).scale;
      return i === 0 ? 0 : scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    };
    decimals = options.decimals ?? places(index);
    // 999,950 would print as "1000K": step up when rounding reaches the next unit.
    const rounded = Number((magnitude / (UNITS[index] as (typeof UNITS)[number]).scale).toFixed(decimals));
    if (index < UNITS.length - 1 && rounded >= 1000) {
      index += 1;
      decimals = options.decimals ?? 2;
    } else if (options.decimals === undefined && index > 0) {
      decimals = rounded >= 100 ? 0 : rounded >= 10 ? 1 : 2;
    }
  } else {
    index = unit === 'none' ? 0 : UNITS.findIndex((u) => u.suffix === unit);
    decimals = options.decimals ?? (unit === 'none' ? 0 : 2);
  }
  const { suffix, scale } = UNITS[index] as (typeof UNITS)[number];
  const text = grouped(magnitude / scale, decimals);
  const zero = Number(text.replace(/,/g, '')) === 0;
  return wrap(dollars < 0, `${symbol}${text}${suffix}`, options, zero);
}

/** Every digit, for hover text and statements: "$24,123,456.78". */
export function formatMoneyFull(dollars: number | null | undefined, options: Pick<MoneyOptions, 'accounting' | 'signed' | 'bare'> & { cents?: boolean } = {}): string {
  if (!usable(dollars)) return NO_VALUE;
  const decimals = options.cents === false ? 0 : 2;
  const text = grouped(Math.abs(dollars), decimals);
  const zero = Number(text.replace(/,/g, '')) === 0;
  return wrap(dollars < 0, `${options.bare ? '' : '$'}${text}`, options, zero);
}

export interface PercentOptions {
  /** `rate` (interest rates, yields) shows two decimals; `ratio` (capital, shares, growth) one. */
  readonly kind?: 'rate' | 'ratio';
  readonly decimals?: number;
  readonly signed?: boolean;
  readonly accounting?: boolean;
}

/** 0.0525 as "5.25%" (rate) or 0.318 as "31.8%" (ratio). */
export function formatPercent(value: number | null | undefined, options: PercentOptions = {}): string {
  if (!usable(value)) return NO_VALUE;
  const decimals = options.decimals ?? (options.kind === 'ratio' ? 1 : 2);
  const text = grouped(Math.abs(value) * 100, decimals);
  const zero = Number(text.replace(/,/g, '')) === 0;
  return wrap(value < 0, `${text}%`, options, zero);
}

/** A share somebody set, to as many decimals as it was given with, no more than two: 0.6 as "60%", 0.0945 as "9.45%", or with `least` 1 as "60.0%". */
export function formatShareSet(value: number, least = 0): string {
  const needed = [0, 1].find((places) => Math.abs(value * 100 - Number((value * 100).toFixed(places))) < 1e-9) ?? 2;
  return formatPercent(value, { kind: 'ratio', decimals: Math.max(least, needed) });
}

/** A decimal rate difference in basis points: 0.0025 as "25 bps". */
export function formatBps(value: number | null | undefined, options: { signed?: boolean; decimals?: number } = {}): string {
  if (!usable(value)) return NO_VALUE;
  const text = grouped(Math.abs(value) * 10_000, options.decimals ?? 0);
  const zero = Number(text.replace(/,/g, '')) === 0;
  return wrap(value < 0, `${text} bps`, options, zero);
}

/** A plain number with thousands separators. */
export function formatNumber(value: number | null | undefined, options: { decimals?: number; signed?: boolean; accounting?: boolean } = {}): string {
  if (!usable(value)) return NO_VALUE;
  const text = grouped(Math.abs(value), options.decimals ?? 0);
  const zero = Number(text.replace(/,/g, '')) === 0;
  return wrap(value < 0, text, options, zero);
}

/** A count with a magnitude suffix: 401,000 as "401K". */
export function formatCount(value: number | null | undefined): string {
  return formatMoney(value, { bare: true });
}

/** A multiple: 1.42 as "1.42x". */
export function formatMultiple(value: number | null | undefined, decimals = 2): string {
  if (!usable(value)) return NO_VALUE;
  return `${value < 0 ? MINUS : ''}${grouped(Math.abs(value), decimals)}x`;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** A calendar month: `month` runs from 1 (January) to 12. */
export interface YearMonth {
  readonly year: number;
  readonly month: number;
}

function checked(date: YearMonth): YearMonth {
  if (!Number.isInteger(date.year) || !Number.isInteger(date.month) || date.month < 1 || date.month > 12) {
    throw new RangeError(`not a calendar month: ${date.year}-${date.month}`);
  }
  return date;
}

/** "July 2026". */
export function formatMonth(date: YearMonth): string {
  const { year, month } = checked(date);
  return `${MONTH_NAMES[month - 1] as string} ${year}`;
}

/** A month as it stands under a chart's axis, where there is no room for the whole of it: "July 2026" as "Jul 2026". What is no month stays as it is. */
export function monthOnAxis(name: string): string {
  const [month = '', year = '', ...rest] = name.split(' ');
  return year !== '' && rest.length === 0 && MONTH_NAMES.some((one) => one === month) ? `${month.slice(0, 3)} ${year}` : name;
}

/** "Q3 2026". */
export function formatQuarter(date: YearMonth): string {
  const { year, month } = checked(date);
  return `Q${Math.floor((month - 1) / 3) + 1} ${year}`;
}

/** "FY2026". Fiscal years are calendar years. */
export function formatFiscalYear(date: YearMonth): string {
  return `FY${checked(date).year}`;
}

/** The direction of a value, for the arrow that accompanies color (§1.3: never color alone). */
export function directionOf(value: number | null | undefined): 'up' | 'down' | 'flat' {
  if (!usable(value) || value === 0) return 'flat';
  return value > 0 ? 'up' : 'down';
}
