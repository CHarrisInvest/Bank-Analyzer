import { Group } from '@visx/group';
import { scaleBand, scaleLinear, scalePoint } from '@visx/scale';
import { LinePath } from '@visx/shape';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../components/cx';
import { useUi } from '../theme/UiProvider';
import { typeSizePx } from '../tokens/tokens';
import { asDrawn, layOut, type Measure } from './axis-labels';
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
/** Between two names along the bottom, and round an axis's figures, once the text has grown. */
const GAP = 8;

/** The size of a chart's text in px once it has grown past the usual, and how wide a text is at it; null at the usual size, where every chart keeps its own room. */
function useGrownText(): [React.RefObject<HTMLSpanElement>, { readonly size: number; readonly measure: Measure } | null] {
  const { density } = useUi();
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(0);
  useEffect(() => {
    const probe = ref.current;
    if (!probe) return;
    const observer = new ResizeObserver(([entry]) => setSize(entry?.contentRect.width ?? 0));
    observer.observe(probe);
    return () => observer.disconnect();
  }, []);
  // A hair over the usual size is a rounding of it.
  if (size <= typeSizePx('legend', density) * 1.02) return [ref, null];
  const pen = document.createElement('canvas').getContext('2d'), style = ref.current ? getComputedStyle(ref.current) : null;
  if (pen && style) pen.font = `600 ${style.fontSize} ${style.fontFamily}`;
  return [ref, { size, measure: (text) => (pen ? pen.measureText(asDrawn(text)).width : text.length * size * 0.6) }];
}

/** The names along the bottom, each over as many lines as it takes, the first one's middle at `x`. */
function Names({ lines, x, y, size, className, weight }: { readonly lines: readonly string[]; readonly x: number; readonly y: number; readonly size: number; readonly className: string | undefined; readonly weight?: number }) {
  return (
    <text className={className} y={y} textAnchor="middle" {...(weight === undefined ? {} : { fontWeight: weight })}>
      {lines.map((line, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 0 : size * LINE}>
          {/* The words of two lines stay two words to whoever copies them. */}
          {i < lines.length - 1 ? `${line} ` : line}
        </tspan>
      ))}
    </text>
  );
}
const LINE = 1.25;
/** How far under the plot the first line stands, clear of the lowest figure of the axis at the side, and what is left under the last, both in heights of the text. */
const DROP = 1.6;
const UNDER = 0.35;

type Text = ReturnType<typeof useGrownText>[1];
/** The room at the sides: at the left what the widest figure of the axis takes, at the right half of the widest word along the bottom. */
const marginOf = (text: Text, ticks: readonly string[], names: readonly string[]) => {
  if (!text) return { left: MARGIN.left, right: MARGIN.right };
  const widest = (all: readonly string[]) => Math.ceil(Math.max(0, ...all.map(text.measure)));
  return { left: Math.max(MARGIN.left, widest(ticks) + 2 * GAP), right: Math.max(MARGIN.right, widest(names.flatMap((name) => name.split(' '))) / 2) };
};
/** What the names take under the plot beyond their usual room: the chart is that much taller. */
const roomUnder = (text: Text, lines: readonly (readonly string[])[] = []): number => (text ? Math.max(0, Math.ceil(text.size * (DROP + LINE * Math.max(0, ...lines.map((one) => one.length - 1)) + UNDER)) - MARGIN.bottom) : 0);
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
  const [type, text] = useGrownText();
  const [active, setActive, onKeyDown] = useActive(categories.length);
  const present = series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  const low = present.length > 0 ? Math.min(...present) : 0;
  const high = present.length > 0 ? Math.max(...present) : 1;
  const pad = (high - low || Math.abs(high) || 1) * 0.08;
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const y = scaleLinear({ domain: [low - pad, high + pad], range: [innerHeight, 0], nice: true });
  const margin = marginOf(text, y.ticks(4).map(format), categories);
  const innerWidth = Math.max(0, width - margin.left - margin.right);
  const x = scalePoint({ domain: [...categories], range: [0, innerWidth], padding: 0.3 });
  const at = (i: number) => x(categories[i] as string) ?? 0;
  const step = categories.length > 1 ? at(1) - at(0) : innerWidth;
  // Bottom labels are thinned when they would touch.
  const names = text ? layOut(categories, step, GAP, text.measure) : null;
  const every = names?.every ?? Math.max(1, Math.ceil(44 / Math.max(1, step)));
  const drawn = height + roomUnder(text, names?.lines);
  const table: ChartTable = { columns: [xHeader, ...series.map((s) => s.label)], rows: categories.map((name, i) => [name, ...series.map((s) => (s.values[i] === null || s.values[i] === undefined ? '' : format(s.values[i] as number)))]) };
  return (
    <ChartFrame label={label} legend={series.map((s) => ({ label: s.label, slot: s.slot, ...(s.dashed ? { dashed: true } : {}) }))} table={table} {...(note ? { note } : {})}>
      <div ref={ref} className={styles.plot} tabIndex={0} role="img" aria-label={`${label}. ${READING}`} onKeyDown={onKeyDown} onBlur={() => setActive(null)} onPointerLeave={() => setActive(null)}>
        <span ref={type} className={styles.type} aria-hidden="true" />
        {width > 0 ? (
          <svg className={styles.svg} width={width} height={drawn}>
            <Group left={margin.left} top={MARGIN.top}>
              {y.ticks(4).map((tick) => (
                <g key={tick}>
                  <line className={styles.grid} x1={0} x2={innerWidth} y1={y(tick)} y2={y(tick)} />
                  <text className={styles.axisText} x={-8} y={y(tick)} dy="0.32em" textAnchor="end">
                    {format(tick)}
                  </text>
                </g>
              ))}
              {categories.map((name, i) =>
                i % every !== 0 ? null : text && names ? (
                  <Names key={name} lines={names.lines[i] ?? []} x={at(i)} y={innerHeight + text.size * DROP} size={text.size} className={styles.axisText} />
                ) : (
                  <text key={name} className={styles.axisText} x={at(i)} y={innerHeight + 18} textAnchor="middle">
                    {name}
                  </text>
                ),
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
            left={margin.left + at(active)}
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
  const [type, text] = useGrownText();
  const [active, setActive, onKeyDown] = useActive(categories.length);
  const innerHeight = height - MARGIN.top - MARGIN.bottom;
  const top = Math.max(...values, 0);
  const y = scaleLinear({ domain: [0, top > 0 ? top * 1.15 : 1], range: [innerHeight, 0], nice: true });
  const margin = marginOf(text, y.ticks(3).map(format), categories);
  const innerWidth = Math.max(0, width - margin.left - margin.right);
  const x = scaleBand({ domain: [...categories], range: [0, innerWidth], padding: 0.2 });
  const names = text ? layOut(categories, x.step(), GAP, text.measure, current) : null;
  const drawn = height + roomUnder(text, names?.lines);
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
        <span ref={type} className={styles.type} aria-hidden="true" />
        {width > 0 ? (
          <svg className={styles.svg} width={width} height={drawn}>
            <Group left={margin.left} top={MARGIN.top}>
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
                  {text && names ? (
                    <Names lines={names.lines[i] ?? []} x={left(i) + barWidth / 2} y={innerHeight + text.size * DROP} size={text.size} className={i === current ? styles.valueText : styles.axisText} weight={i === current ? 600 : 400} />
                  ) : (
                    <text className={i === current ? styles.valueText : styles.axisText} x={left(i) + barWidth / 2} y={innerHeight + 18} textAnchor="middle" fontWeight={i === current ? 600 : 400}>
                      {name}
                    </text>
                  )}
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
        {active !== null && width > 0 ? <ChartTooltip title={categories[active] ?? ''} rows={[{ label: valueHeader, value: format(values[active] ?? 0) }]} left={margin.left + left(active) + barWidth / 2} top={MARGIN.top + innerHeight / 2} flip={left(active) > innerWidth * 0.6} /> : null}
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
