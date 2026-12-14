/** Pure reporting conventions. Flows and balances must use the same units. Rates are decimals. */
import { monthIndex } from '../core/ids';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';

export const trailingYear = <T>(history: readonly T[]) => history.slice(-MONTHS_PER_YEAR);
/** Sum the last available closes in order. The caller chooses whether to require a full span. */
export function recentIncome(history: readonly { readonly netIncome: number }[], span: number) {
  const months = history.slice(-span);
  return { total: months.reduce((sum, month) => sum + month.netIncome, 0), count: months.length };
}
export const annualized = (flow: number, months: number) => months > 0 ? (flow * MONTHS_PER_YEAR) / months : 0;
export const ratio = (amount: number, base: number) => base > 0 ? amount / base : null;

/** Inclusive calendar spans. Opening entries are shown separately by the statement. */
export function calendarSpans(calendar: Calendar, first: number, last: number, grouping: 'month' | 'quarter' | 'year') {
  const size = grouping === 'year' ? MONTHS_PER_YEAR : grouping === 'quarter' ? MONTHS_PER_QUARTER : 1;
  const spans = [];
  for (let from = first; from <= last;) {
    const offset = (calendar.monthOfYear(monthIndex(from)) - 1) % size;
    const end = from + size - offset - 1;
    const to = Math.min(last, end);
    spans.push({ from, to, partial: to < end, months: to - from + 1 });
    from = to + 1;
  }
  return spans;
}

/** Capital reviews and assessments use annualized book amounts, including realizations.
 * Keep their exact operation order because these inputs can change simulation decisions. */
export function bookPeriod(months: readonly {
  totalAssets: number; netIncome: number; pretaxIncome: number; provision: number;
  noninterestExpense: number; netChargeOffs: number;
}[]) {
  let assets = 0;
  let netIncome = 0;
  let pretaxIncome = 0;
  let netChargeOffs = 0;
  let expense = 0;
  let revenue = 0;
  for (const s of months) {
    assets += s.totalAssets;
    netIncome += s.netIncome;
    pretaxIncome += s.pretaxIncome;
    netChargeOffs += s.netChargeOffs;
    expense += s.noninterestExpense;
    revenue += s.pretaxIncome + s.provision + s.noninterestExpense;
  }
  const count = months.length;
  const averageAssets = count ? assets / count : 0;
  return {
    averageAssets, netIncome, pretaxIncome, netChargeOffs, expense,
    annualLoss: annualized(netChargeOffs, count),
    annualPretax: annualized(pretaxIncome, count),
    returnOnAssets: ratio(annualized(netIncome, count), averageAssets),
    costRatio: ratio(annualized(expense, count), averageAssets),
    supervisoryEfficiency: ratio(expense, revenue),
  };
}
