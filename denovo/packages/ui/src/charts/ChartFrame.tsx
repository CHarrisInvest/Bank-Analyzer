import { useId, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { cx } from '../components/cx';
import styles from './charts.module.css';

/** The figures behind a chart, as a table: what a screen reader reads, and what anyone can switch to. */
export interface ChartTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
  /** More columns than fit beside each other: their names wrap, and the first column stays in sight as the others are read. */
  readonly wide?: boolean;
}

export interface LegendItem {
  readonly label: string;
  /** Position in the categorical data colors, from 0. A series keeps its position whatever else is shown. */
  readonly slot: number;
  /** A projection or an earlier period: drawn as a dashed line. */
  readonly dashed?: boolean;
  /** A range, drawn as a wash. */
  readonly band?: boolean;
}

export interface ChartFrameProps {
  /** Names the chart for screen readers. */
  readonly label: string;
  /** Shown when there are two or more series; one series is named by the panel's title. */
  readonly legend?: readonly LegendItem[];
  readonly table: ChartTable;
  /** A line under the chart: what it leaves out, or how to read it. */
  readonly note?: string;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * Wraps every chart: its legend, and a switch to the same figures as a table
 * (19_ui_ux_spec.md §8). The table is always in the page for screen readers.
 */
export function ChartFrame({ label, legend = [], table, note, className, children }: ChartFrameProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const tableId = useId();
  return (
    <figure className={cx(styles.frame, className)} aria-label={label}>
      <div className={styles.bar}>
        {legend.length >= 2 ? (
          <ul className={styles.legend} aria-label="Series">
            {legend.map((item) => (
              <li key={item.label}>
                <span className={cx(styles.key, item.dashed && styles.dashed, item.band && styles.band)} style={{ color: `var(--data-${item.slot + 1})` }} aria-hidden />
                {item.label}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <Button variant="quiet" aria-pressed={view === 'table'} aria-controls={tableId} onClick={() => setView(view === 'chart' ? 'table' : 'chart')}>
          {view === 'chart' ? 'Show data table' : 'Show chart'}
        </Button>
      </div>
      <div className={styles.chart} hidden={view !== 'chart'}>
        {children}
      </div>
      {/* Always in the page for screen readers; shown to everyone on request. */}
      <div id={tableId} className={view === 'table' ? styles.tableWrap : styles.srOnly} {...(view === 'table' ? { role: 'region', 'aria-label': `${label}, data table`, tabIndex: 0 } : {})}>
        <table className={cx(styles.table, table.wide && styles.wide)}>
          <caption className={styles.srOnly}>{label}</caption>
          <thead>
            <tr>
              {table.columns.map((column, i) => (
                <th key={i} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) =>
                  c === 0 ? (
                    <th key={c} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={c}>{cell}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {note ? <figcaption className={styles.note}>{note}</figcaption> : null}
    </figure>
  );
}

/** The readout beside the pointer: the position first, then every series at it. */
export function ChartTooltip({ title, rows, left, top, flip }: { readonly title: string; readonly rows: readonly { readonly label: string; readonly value: string; readonly slot?: number; readonly dashed?: boolean }[]; readonly left: number; readonly top: number; readonly flip: boolean }) {
  return (
    <div className={cx(styles.tooltip, flip && styles.flip)} style={{ left, top }} role="presentation">
      <div className={styles.tooltipTitle}>{title}</div>
      {rows.map((row) => (
        <div key={row.label} className={styles.tooltipRow}>
          {row.slot === undefined ? <span /> : <span className={cx(styles.key, row.dashed && styles.dashed)} style={{ color: `var(--data-${row.slot + 1})` }} />}
          <span className={styles.tooltipValue}>{row.value}</span>
          <span className={styles.tooltipLabel}>{row.label}</span>
        </div>
      ))}
    </div>
  );
}
