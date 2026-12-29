/** What a loan bought of another bank pays from month to month (07 §5,
 * 14 §4.5), for a forecast and for the bank's rate risk. Its share that
 * follows an index moves with it at once. The rest keeps its rate, until
 * loans of its book reach the age their rate is set again at. All of it is
 * the buyer's: net of what the bank that services the loan keeps. */
import { marketBook } from '../industry/loan-market';
import type { Catalog } from './catalog';
import { benchmarkRate, type MarketRates } from './market-rates';

export interface TitleRate {
  /** Share of the loans whose rate follows the index of their book. */
  readonly floats: number;
  /** What they are all to pay next month, a year, beside that share of the index. */
  readonly over: number;
  /** Where their book sets fixed rates again: how one dollar of them is spread over its ages now, what those never set again
   * pay beside the index, and what is paid over the benchmark once they are. */
  readonly resets?: { readonly ages: readonly number[]; readonly first: number; readonly margin: number };
}

/** One dollar of loans moves a month on through the ages of the other banks' books, in place. */
export function ageMonth(ages: number[] | Float64Array, widths: readonly number[]): void {
  for (let k = ages.length - 2; k >= 0; k--) {
    const moving = Number(ages[k]) / Number(widths[k]);
    ages[k] = Number(ages[k]) - moving;
    ages[k + 1] = Number(ages[k + 1]) + moving;
  }
}

function bookOf(c: Catalog, product: number) {
  const id = marketBook(c, product), book = id === undefined ? undefined : c.config.industry.books[id];
  if (!book) throw new RangeError('Unknown book of a loan held by title');
  return book;
}

/** What the share that floats follows, and what the rest is set again off. */
export function titleBenchmarks(c: Catalog, product: number) {
  const { floating, fixed } = bookOf(c, product);
  return { index: floating?.benchmark ?? null, fixed: fixed?.benchmark ?? null };
}

/** What a title pays in a month at these rates, a year. */
export function titlePays(c: Catalog, product: number, { floats, over }: TitleRate, rates: MarketRates): number {
  const { index } = titleBenchmarks(c, product);
  return Math.min(c.config.industry.rates.maxLoanCoupon, Math.max(0, over + (index === null ? 0 : floats * benchmarkRate(rates, index))));
}

/** The same loans a month on: those that came to the age are set again at the month's rates, as `matched-credit.ts` reads it back. */
export function titleMonth(c: Catalog, product: number, x: TitleRate, rates: MarketRates): TitleRate {
  const { fixed } = bookOf(c, product), { resets, floats } = x;
  if (!resets || !fixed?.resetMonths) return x;
  const { first, margin } = resets, ages = resets.ages.slice(), widths = c.config.cohorts.aiSeasoningBucketMonths;
  const last = ages.length - 1, share = fixed.resetShare ?? 1, again = benchmarkRate(rates, fixed.benchmark) * (1 - floats) + margin;
  const old = Number(ages[last]), moving = Number(ages[last - 1]) / Number(widths[last - 1]);
  // What the oldest loans pay: some of them are set again each month, and those that join them are as they come.
  let paid = x.over - (1 - old) * first;
  paid += share / fixed.resetMonths * (old * again - paid) + moving * (share * again + (1 - share) * first);
  ageMonth(ages, widths);
  return { floats, over: (1 - Number(ages[last])) * first + paid, resets: { ages, first, margin } };
}

/** Months until the fixed part is next set again, on average over its ages; null where it never is. */
export function titleResetMonths(c: Catalog, product: number, { resets }: TitleRate): number | null {
  const every = bookOf(c, product).fixed?.resetMonths;
  if (!resets || !every) return null;
  const widths = c.config.cohorts.aiSeasoningBucketMonths;
  let start = 0, months = 0;
  resets.ages.forEach((share, k) => {
    const width = widths[k];
    months += share * (width === undefined ? every / 2 : Math.max(0, every - start - width / 2));
    start += width ?? 0;
  });
  return months;
}
