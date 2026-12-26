/** The figures of a family of businesses (Stage 35, E): each with how it is reckoned and from what, over the last month and the last twelve; and its months as a chart with their table. */
import type { MonthRef } from '@denovo/sim';
import { cx, formatMoney, TimeSeriesChart } from '@denovo/ui';
import type { ReactNode } from 'react';
import { TableScroll } from '../../components/TableScroll';
import { monthShortAt } from '../../figures';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';

export interface FamilyFigure {
  readonly id: string;
  readonly name: string;
  readonly last: string;
  readonly year: string;
  readonly how: string;
  /** What it is reckoned from in the last month: "2 of 5 asked". */
  readonly from?: string | undefined;
  /** A sum of the lines over it. */
  readonly sum?: boolean;
}
export function FigureTable({ label, last, year, rows }: { readonly label: string; readonly last: string; readonly year: string; readonly rows: readonly FamilyFigure[] }) {
  return (
    <div className={styles.family}>
      <TableScroll label={label}>
      <table className={cx(table.table, table.wrapHead, styles.reckoned)}>
        <thead>
          <tr>
            <th scope="col">Figure</th>
            <th scope="col" className={table.num}>
              {last}
            </th>
            <th scope="col" className={table.num}>
              {year}
            </th>
            <th scope="col">How it is reckoned</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} {...(row.sum ? { className: cx(table.sum) } : {})}>
              <th scope="row">{row.name}</th>
              <td className={table.num}>{row.last}</td>
              <td className={table.num}>{row.year}</td>
              <td className={cx(table.prose, styles.prose)}>
                <span>{row.how}</span>
                {row.from ? <span className={styles.what}>{row.from}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
    </div>
  );
}

/** Two or three amounts month by month, cents; the chart holds its own table. `children`: what is said of a business too young for a trend. */
export function FamilyTrend({ label, now, months, series, children }: {
  readonly label: string; readonly now: MonthRef; readonly months: readonly number[]; readonly series: readonly { readonly label: string; readonly values: readonly number[] }[]; readonly children?: ReactNode;
}) {
  if (months.length < 2) return <p className={table.muted}>{children ?? 'A trend needs two months or more.'}</p>;
  return (
    <TimeSeriesChart
      label={label} x={months.map((month) => monthShortAt(now, month))} height={200} baseline={0} format={(value) => formatMoney(value)}
      series={series.map((one, slot) => ({ label: one.label, slot, values: one.values.map((cents) => cents / 100) }))}
    />
  );
}
