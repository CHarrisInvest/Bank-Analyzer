import { Group } from '@visx/group';
import { scaleBand, scaleLinear, scalePoint } from '@visx/scale';
import { LinePath } from '@visx/shape';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../components/cx';
import { ChartFrame, ChartTooltip, type ChartTable } from './ChartFrame';
import styles from './charts.module.css';

/** The width of an element, kept up to date, so an SVG chart can lay out text at its real size. */
function useWidth(): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Arrow keys, Home and End move along the categories. */
function useActive(count: number): [number | null, (index: number | null) => void, (event: KeyboardEvent<HTMLDivElement>) => void] {
  const [active, setActive] = useState<number | null>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (count === 0) return;
    const from = active ?? (event.key === 'ArrowLeft' ? count : -1);
    const next = event.key === 'ArrowRight' ? from + 1 : event.key === 'ArrowLeft' ? from - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
    if (next === null) return;
    event.preventDefault();
    setActive(Math.min(count - 1, Math.max(0, next)));
  };
  return [active, setActive, onKeyDown];
}

const MARGIN = { top: 12, right: 16, bottom: 28, left: 56 };
const READING = 'The arrow keys move along it; the data table holds the same figures.';

export interface PointSeries {
  readonly label: string;
  /** Position in the categorical data colors, from 0. */
  readonly slot: number;
  readonly values: readonly (number | null)[];
  /** An earlier period or a projection: drawn dashed, without markers. */
  readonly dashed?: boolean;
}

export interface PointChartProps {
  readonly label: string;
  /** The points along the bottom, in order: maturities, quarters. */
  readonly categories: readonly string[];
  readonly series: readonly PointSeries[];
  readonly format: (value: number) => string;
  readonly xHeader: string;
  readonly height?: number;
  readonly note?: string;
}

/** Lines over a short run of ordered points, such as the yield curve by maturity. */
export function PointChart({ label, categories, series, format, xHeader, height = 240, note }: PointChartProps) {
  const [ref, width] = useWidth();
  const [active, setActive, onKeyDown] = useActive(categories.length);
  const present = series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  const low = present.length > 0 ? Math.min(...present) : 0;
  const high = present.length > 0 ? Math.max(...present) : 1;
  const pad = (high - low || Math.abs(high) || 1) * 0.08;
  const innerWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const x = scalePoint({ domain: [...categories], range: [0, innerWidth], padding: 0.3 });
  const y = scaleLinear({ domain: [low - pad, high + pad], range: [innerHeight, 0], nice: true });
  const at = (i: number) => x(categories[i] as string) ?? 0;
  const step = categories.length > 1 ? at(1) - at(0) : innerWidth;
  // Bottom labels are thinned when they would touch.
  const every = Math.max(1, Math.ceil(44 / Math.max(1, step)));
  const table: ChartTable = { columns: [xHeader, ...series.map((s) => s.label)], rows: categories.map((name, i) => [name, ...series.map((s) => (s.values[i] === null || s.values[i] === undefined ? '' : format(s.values[i] as number)))]) };
  return (
    <ChartFrame label={label} legend={series.map((s) => ({ label: s.label, slot: s.slot, ...(s.dashed ? { dashed: true } : {}) }))} table={table} {...(note ? { note } : {})}>
      <div ref={ref} className={styles.plot} tabIndex={0} role="img" aria-label={`${label}. ${READING}`} onKeyDown={onKeyDown} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg className={styles.svg} width={width} height={height}>
            <Group left={MARGIN.left} top={MARGIN.top}>
              {y.ticks(4).map((tick) => (
                <g key={tick}>
                  <line className={styles.grid} x1={0} x2={innerWidth} y1={y(tick)} y2={y(tick)} />
                  <text className={styles.axisText} x={-8} y={y(tick)} dy="0.32em" textAnchor="end">
                    {format(tick)}
                  </text>
                </g>
              ))}
              {categories.map((name, i) =>
                i % every === 0 ? (
                  <text key={name} className={styles.axisText} x={at(i)} y={innerHeight + 18} textAnchor="middle">
                    {name}
                  </text>
                ) : null,
              )}
              {active !== null ? <line className={styles.crosshair} x1={at(active)} x2={at(active)} y1={0} y2={innerHeight} /> : null}
              {/* Earlier periods first, so the current line is drawn over them. */}
              {[...series].reverse().map((s) => (
                <LinePath key={s.label} className={cx(styles.line, s.dashed && styles.dashedLine)} stroke={`var(--data-${s.slot + 1})`} data={s.values.map((value, i) => ({ value, i })).filter((d) => d.value !== null)} x={(d) => at(d.i)} y={(d) => y(d.value as number)} />
              ))}
              {series.map((s) =>
                s.values.map((value, i) => (value !== null && (!s.dashed || i === active) ? <circle key={`${s.label}-${i}`} className={styles.marker} cx={at(i)} cy={y(value)} r={i === active ? 5 : 4} fill={`var(--data-${s.slot + 1})`} /> : null)),
              )}
              {categories.map((name, i) => (
                <rect key={name} className={styles.hit} x={at(i) - step / 2} y={0} width={Math.max(1, step)} height={innerHeight} onPointerEnter={() => setActive(i)} />
              ))}
            </Group>
          </svg>
        ) : (
          <div style={{ height }} />
        )}
        {active !== null && width > 0 ? (
          <ChartTooltip
            title={categories[active] ?? ''}
            rows={series.filter((s) => s.values[active] !== null && s.values[active] !== undefined).map((s) => ({ label: s.label, value: format(s.values[active] as number), slot: s.slot, ...(s.dashed ? { dashed: true } : {}) }))}
            left={MARGIN.left + at(active)}
            top={MARGIN.top + innerHeight / 2}
            flip={at(active) > innerWidth * 0.6}
          />
        ) : null}
      </div>
    </ChartFrame>
  );
}

export interface ColumnChartProps {
  readonly label: string;
  readonly categories: readonly string[];
  readonly values: readonly number[];
  readonly format: (value: number) => string;
  readonly xHeader: string;
  readonly valueHeader: string;
  /** The column the reader is at (this month): it carries its value, and its name is set apart below. */
  readonly current?: number;
  readonly height?: number;
  readonly note?: string;
}

const BAR_WIDTH = 24;
const BAR_RADIUS = 4;

/** One series as columns over a short run of categories, such as the months of a year. */
export function ColumnChart({ label, categories, values, format, xHeader, valueHeader, current, height = 200, note }: ColumnChartProps) {
  const [ref, width] = useWidth();
  const [active, setActive, onKeyDown] = useActive(categories.length);
  const innerWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const top = Math.max(...values, 0);
  const x = scaleBand({ domain: [...categories], range: [0, innerWidth], padding: 0.2 });
  const y = scaleLinear({ domain: [0, top > 0 ? top * 1.15 : 1], range: [innerHeight, 0], nice: true });
  const band = x.bandwidth();
  const barWidth = Math.min(BAR_WIDTH, Math.max(2, band - 2));
  const left = (i: number) => (x(categories[i] as string) ?? 0) + (band - barWidth) / 2;
  // Square at the baseline, rounded at the data end.
  const column = (i: number) => {
    const value = values[i] ?? 0;
    const h = innerHeight - y(value);
    if (!(h > 0)) return '';
    const r = Math.min(BAR_RADIUS, h, barWidth / 2);
    const x0 = left(i);
    return `M${x0} ${innerHeight}V${innerHeight - h + r}Q${x0} ${innerHeight - h} ${x0 + r} ${innerHeight - h}H${x0 + barWidth - r}Q${x0 + barWidth} ${innerHeight - h} ${x0 + barWidth} ${innerHeight - h + r}V${innerHeight}Z`;
  };
  const table: ChartTable = { columns: [xHeader, valueHeader], rows: categories.map((name, i) => [name, format(values[i] ?? 0)]) };
  return (
    <ChartFrame label={label} table={table} {...(note ? { note } : {})}>
      <div ref={ref} className={styles.plot} tabIndex={0} role="img" aria-label={`${label}. ${READING}`} onKeyDown={onKeyDown} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
        {width > 0 ? (
          <svg className={styles.svg} width={width} height={height}>
            <Group left={MARGIN.left} top={MARGIN.top}>
              {y.ticks(3).map((tick) => (
                <g key={tick}>
                  <line className={styles.grid} x1={0} x2={innerWidth} y1={y(tick)} y2={y(tick)} />
                  <text className={styles.axisText} x={-8} y={y(tick)} dy="0.32em" textAnchor="end">
                    {format(tick)}
                  </text>
                </g>
              ))}
              {categories.map((name, i) => (
                <g key={name}>
                  <path className={styles.column} d={column(i)} data-active={i === active} />
                  <text className={i === current ? styles.valueText : styles.axisText} x={left(i) + barWidth / 2} y={innerHeight + 18} textAnchor="middle" fontWeight={i === current ? 600 : 400}>
                    {name}
                  </text>
                  {i === current && (values[i] ?? 0) > 0 ? (
                    <text className={styles.valueText} x={left(i) + barWidth / 2} y={y(values[i] ?? 0) - 6} textAnchor="middle">
                      {format(values[i] ?? 0)}
                    </text>
                  ) : null}
                  <rect className={styles.hit} x={x(name) ?? 0} y={0} width={Math.max(1, band)} height={innerHeight} onPointerEnter={() => setActive(i)} />
                </g>
              ))}
            </Group>
          </svg>
        ) : (
          <div style={{ height }} />
        )}
        {active !== null && width > 0 ? <ChartTooltip title={categories[active] ?? ''} rows={[{ label: valueHeader, value: format(values[active] ?? 0) }]} left={MARGIN.left + left(active) + barWidth / 2} top={MARGIN.top + innerHeight / 2} flip={left(active) > innerWidth * 0.6} /> : null}
      </div>
    </ChartFrame>
  );
}

export interface GaugeProps {
  /** Names the gauge for screen readers. */
  readonly label: string;
  /** From −1 (all the way to `low`) to 1 (all the way to `high`). */
  readonly value: number;
  readonly low: string;
  readonly high: string;
  /** The reading in words, e.g. "Leaning hawkish": the gauge never speaks by position alone. */
  readonly reading: string;
}

/** A position between two opposites, with the reading in words beside it. */
export function Gauge({ label, value, low, high, reading }: GaugeProps) {
  const position = `${(Math.min(1, Math.max(-1, value)) + 1) * 50}%`;
  return (
    <div className={styles.gauge} role="img" aria-label={`${label}: ${reading}`}>
      <div className={styles.gaugeTrack}>
        <span className={styles.gaugeCenter} />
        <span className={styles.gaugeMarker} style={{ left: position }} />
      </div>
      <div className={styles.gaugeEnds} aria-hidden>
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}
