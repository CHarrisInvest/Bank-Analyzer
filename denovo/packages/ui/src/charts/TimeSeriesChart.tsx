import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { monthOnAxis } from '../format/format';
import { useUi } from '../theme/UiProvider';
import { COLORS, DATA_COLORS, FONTS } from '../tokens/tokens';
import { ChartFrame, ChartTooltip, type ChartTable, type LegendItem } from './ChartFrame';
import styles from './charts.module.css';

export interface TimeSeries {
  readonly label: string;
  /** Position in the categorical data colors, from 0. */
  readonly slot: number;
  /** One value a point; null where the series has none. */
  readonly values: readonly (number | null)[];
  /** A projection: drawn dashed. */
  readonly dashed?: boolean;
}

export interface TimeBand {
  readonly label: string;
  readonly slot: number;
  readonly low: readonly (number | null)[];
  readonly high: readonly (number | null)[];
}

export interface TimeSeriesChartProps {
  /** Names the chart for screen readers and the table view. */
  readonly label: string;
  /** One label a point, oldest first: "July 2026", which stands shorter under the axis. */
  readonly x: readonly string[];
  readonly series: readonly TimeSeries[];
  /** A range drawn as a wash behind the lines. */
  readonly band?: TimeBand;
  readonly format: (value: number) => string;
  /** Header of the table view's first column. */
  readonly xHeader?: string;
  readonly height?: number;
  /** Draws a line at this value: zero, a minimum. */
  readonly baseline?: number;
  /** The first point of a projection: a rule is drawn before it. */
  readonly splitAt?: number;
  readonly note?: string;
  /** The table behind the chart, where it holds more than the lines do: the first column the same points. */
  readonly table?: ChartTable;
}

const hexToRgba = (hex: string, alpha: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

/** The least room at the right of the plot, and a hair beside a label. */
const EDGE = 12;
const HAIR = 2;
/** The room at the right that half of the widest label takes: the last one stands under the last point, in the middle of itself. */
function roomFor(ctx: CanvasRenderingContext2D, labels: readonly string[], font: string): number {
  ctx.save();
  ctx.font = font;
  const widest = labels.reduce((most, text) => Math.max(most, ctx.measureText(monthOnAxis(text)).width), 0);
  ctx.restore();
  return Math.max(EDGE, Math.ceil(widest / 2) + HAIR);
}

/**
 * Lines over time, for long series (01_architecture.md §3: uPlot). One y axis. A crosshair finds
 * the month and the readout lists every series at it; the arrow keys move it too.
 */
export function TimeSeriesChart({ label, x, series, band, format, xHeader = 'Month', height = 260, baseline, splitAt, note, table: more }: TimeSeriesChartProps) {
  const { theme } = useUi();
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const [cursor, setCursor] = useState<{ index: number; left: number; top: number; flip: boolean } | null>(null);
  const [undrawn, setUndrawn] = useState(false);
  // Refs so the plot's callbacks read today's props without the plot being rebuilt for them.
  const latest = useRef({ x, format, baseline, splitAt });
  latest.current = { x, format, baseline, splitAt };

  const data = useMemo((): uPlot.AlignedData => {
    const columns: (number | null)[][] = [x.map((_, i) => i), ...series.map((s) => [...s.values])];
    if (band) columns.push([...band.low], [...band.high]);
    return columns as uPlot.AlignedData;
  }, [x, series, band]);
  const latestData = useRef(data);
  latestData.current = data;
  const shape = `${theme}|${series.map((s) => `${s.slot}${s.dashed ? 'd' : ''}`).join(',')}|${band ? band.slot : ''}|${height}`;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const colors = COLORS[theme];
    const palette = DATA_COLORS[theme].categorical;
    const color = (slot: number) => palette[slot % palette.length] as string;
    const font = `12px ${FONTS.ui}`;
    const axis = { stroke: colors.inkMuted, font, grid: { stroke: colors.rule, width: 1 }, ticks: { show: false } };
    const lines: uPlot.Series[] = series.map((s) => ({ label: s.label, stroke: color(s.slot), width: 2, ...(s.dashed ? { dash: [5, 4] } : {}), points: { show: false }, spanGaps: false }));
    const bandAt = series.length + 1;
    const options: uPlot.Options = {
      width: Math.max(160, element.clientWidth),
      height,
      legend: { show: false },
      scales: { x: { time: false } },
      cursor: { y: false, points: { size: 8, width: 2, stroke: colors.surface1 }, drag: { x: false, y: false } },
      padding: [8, (u) => roomFor(u.ctx, latest.current.x, font), 0, 0],
      series: [{}, ...lines, ...(band ? [{ label: `${band.label}, low`, stroke: 'transparent', points: { show: false } }, { label: `${band.label}, high`, stroke: 'transparent', points: { show: false } }] : [])],
      ...(band ? { bands: [{ series: [bandAt + 1, bandAt] as [number, number], fill: hexToRgba(color(band.slot), 0.16) }] } : {}),
      axes: [
        {
          ...axis,
          space: 72,
          // Clear of the lowest label of the other axis, which sits on the corner.
          gap: 10,
          size: 34,
          incrs: [1, 2, 3, 6, 12, 24, 36, 60, 120],
          values: (_u, splits) => splits.map((value) => monthOnAxis(latest.current.x[Math.round(value)] ?? '')),
        },
        { ...axis, size: 64, values: (_u, splits) => splits.map((value) => latest.current.format(value)) },
      ],
      hooks: {
        draw: [
          (u) => {
            const { ctx, bbox } = u;
            const rule = (from: [number, number], to: [number, number], stroke: string) => {
              ctx.save();
              ctx.strokeStyle = stroke;
              ctx.lineWidth = devicePixelRatio;
              ctx.beginPath();
              ctx.moveTo(...from);
              ctx.lineTo(...to);
              ctx.stroke();
              ctx.restore();
            };
            const base = latest.current.baseline;
            if (base !== undefined) {
              const y = Math.round(u.valToPos(base, 'y', true));
              if (y >= bbox.top && y <= bbox.top + bbox.height) rule([bbox.left, y], [bbox.left + bbox.width, y], colors.ruleStrong);
            }
            const split = latest.current.splitAt;
            if (split !== undefined && split > 0) {
              const xPos = Math.round(u.valToPos(split - 0.5, 'x', true));
              rule([xPos, bbox.top], [xPos, bbox.top + bbox.height], colors.ruleStrong);
            }
          },
        ],
        setCursor: [
          (u) => {
            const index = u.cursor.idx;
            if (index === null || index === undefined || u.cursor.left === undefined || u.cursor.left < 0) return setCursor(null);
            const left = u.valToPos(index, 'x') + u.bbox.left / devicePixelRatio;
            setCursor({ index, left, top: u.bbox.top / devicePixelRatio + u.bbox.height / devicePixelRatio / 2, flip: left > u.width * 0.6 });
          },
        ],
      },
    };
    // The plotting library is loaded when the first chart is shown, and reads the screen as it loads.
    let built: uPlot | null = null;
    let gone = false;
    const observer = new ResizeObserver(() => built?.setSize({ width: Math.max(160, element.clientWidth), height }));
    import('uplot').then(
      ({ default: Plot }) => {
        if (gone) return;
        built = new Plot(options, latestData.current, element);
        plot.current = built;
        observer.observe(element);
      },
      // Without the library there is no drawing; the table view still has every figure.
      () => {
        if (!gone) setUndrawn(true);
      },
    );
    return () => {
      gone = true;
      observer.disconnect();
      built?.destroy();
      plot.current = null;
    };
    // The plot is rebuilt when its shape changes; new figures of the same shape go in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  useEffect(() => {
    plot.current?.setData(data);
  }, [data]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const u = plot.current;
    if (!u || x.length === 0) return;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'Home' ? -x.length : event.key === 'End' ? x.length : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = Math.min(x.length - 1, Math.max(0, (cursor?.index ?? x.length - 1) + step));
    u.setCursor({ left: u.valToPos(index, 'x'), top: u.bbox.height / devicePixelRatio / 2 });
  };

  const legend: LegendItem[] = [...series.map((s) => ({ label: s.label, slot: s.slot, ...(s.dashed ? { dashed: true } : {}) })), ...(band ? [{ label: band.label, slot: band.slot, band: true }] : [])];
  const show = (value: number | null | undefined) => (value === null || value === undefined || !Number.isFinite(value) ? '' : format(value));
  const table: ChartTable = more ?? {
    columns: [xHeader, ...series.map((s) => s.label), ...(band ? [`${band.label}, low`, `${band.label}, high`] : [])],
    rows: x.map((name, i) => [name, ...series.map((s) => show(s.values[i])), ...(band ? [show(band.low[i]), show(band.high[i])] : [])]),
  };
  const readout = cursor
    ? [
        ...series.filter((s) => s.values[cursor.index] !== null && s.values[cursor.index] !== undefined).map((s) => ({ label: s.label, value: show(s.values[cursor.index]), slot: s.slot, ...(s.dashed ? { dashed: true } : {}) })),
        ...(band && band.low[cursor.index] !== null && band.low[cursor.index] !== undefined ? [{ label: band.label, value: `${show(band.low[cursor.index])} to ${show(band.high[cursor.index])}` }] : []),
      ]
    : [];

  return (
    <ChartFrame label={label} legend={legend} table={table} {...(note ? { note } : {})}>
      {/* The arrow keys move the crosshair; the table view holds the same figures for a screen reader. */}
      <div ref={host} className={styles.plot} style={{ height }} tabIndex={0} role="img" aria-label={`${label}. The arrow keys move along it; the data table holds the same figures.`} onKeyDown={onKeyDown} onBlur={() => plot.current?.setCursor({ left: -10, top: -10 })} />
      {undrawn ? <p className={styles.note}>The chart could not be drawn. The data table has the same figures.</p> : null}
      <div className={styles.srOnly} aria-live="polite">
        {cursor && readout.length > 0 ? `${x[cursor.index] ?? ''}: ${readout.map((row) => `${row.label} ${row.value}`).join(', ')}` : ''}
      </div>
      {cursor && readout.length > 0 ? <ChartTooltip title={x[cursor.index] ?? ''} rows={readout} left={cursor.left} top={cursor.top} flip={cursor.flip} /> : null}
    </ChartFrame>
  );
}
