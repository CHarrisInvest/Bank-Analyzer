import { corporateRecordsUi } from '@denovo/config';
import { formatMoney, formatMoneyFull, TimeSeriesChart, type ChartTable } from '@denovo/ui';
import type { ForecastApi } from '../../engine/api';
import { pct, useDate } from './display';

export type PathMonths = NonNullable<ReturnType<ForecastApi['review']>['projection']>['path'];
const { path: words } = corporateRecordsUi;
const FIGURES = ['capital', 'leverage', 'cash', 'spare'] as const, PATHS = ['applied', 'proposed'] as const;
/** Whole dollars: what a decision changes may be small beside the bank. */
const written = (figure: (typeof FIGURES)[number], value: number | null | undefined): string => (typeof value !== 'number' ? '' : figure === 'leverage' ? pct(value) : formatMoneyFull(value / 100, { cents: false }));
/** Every month of the path in force and of the one proposed, side by side. What neither has, a holding company's money where there is none, has no column. */
export function pathTable(months: PathMonths, at: (month: number) => string): ChartTable {
  const shown = FIGURES.filter((figure) => months.some((row) => PATHS.some((path) => typeof row[path]?.[figure] === 'number')));
  return {
    wide: true,
    columns: ['Month', ...shown.flatMap((figure) => PATHS.map((path) => words.column.replace('{figure}', words.figures[figure]).replace('{path}', words[path].toLowerCase())))],
    rows: months.map((row) => [at(row.month), ...shown.flatMap((figure) => PATHS.map((path) => written(figure, row[path]?.[figure])))]),
  };
}

/** The months a decision on capital leads through, beside those as things are signed: the capital drawn, and every figure in the chart's data table. */
export function CapitalPath({ months }: { readonly months: PathMonths }) {
  const at = useDate();
  if (months.length === 0) return null;
  return (
    <TimeSeriesChart
      label={words.label} note={`${words.label}.`} x={months.map((row) => at(row.month))} height={200} format={(value) => formatMoney(value)} table={pathTable(months, at)}
      series={PATHS.map((path, slot) => ({ label: words[path], slot, values: months.map((row) => { const value = row[path]?.capital; return typeof value === 'number' ? value / 100 : null; }) }))}
    />
  );
}
