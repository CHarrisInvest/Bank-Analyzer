import type { MarketRow } from '@denovo/sim';
import { COLORS, DATA_COLORS, Field, Panel, Select, cx, formatMoney, formatNumber, formatPercent, useUi } from '@denovo/ui';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Boundary, RefreshPage } from '../components/Trouble';
import trouble from '../components/Trouble.module.css';
import { classOf, quantileBreaks, rampSteps, type CountyShapes } from '../data/shapes';
import { useGameData } from '../data/use-game-data';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { CountyDetail, MarketsScreen } from './Markets';
import styles from './MarketsMap.module.css';

// The map's drawing code is large and only this tab needs it.
const CountyMap = lazy(() => import('../components/CountyMap'));

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
const css = (color: Rgb) => `rgb(${color[0]}, ${color[1]}, ${color[2]})`;

interface Metric {
  readonly id: string;
  readonly label: string;
  /** What a county's figure is, in a sentence for the reader. */
  readonly note: string;
  readonly value: (row: MarketRow) => number | null;
  readonly format: (value: number) => string;
}

const METRICS: readonly Metric[] = [
  { id: 'deposits', label: 'Deposits', note: 'Deposits held in the county by every kind of holder.', value: (row) => row.deposits, format: (v) => formatMoney(v) },
  { id: 'loans', label: 'Loans', note: 'Loans owed by the county’s households and businesses, to every kind of lender.', value: (row) => row.loans, format: (v) => formatMoney(v) },
  { id: 'banks', label: 'Banks with an office', note: 'Banks with at least one office in the county.', value: (row) => row.banks, format: (v) => formatNumber(v, { decimals: 0 }) },
  { id: 'hhi', label: 'Concentration (HHI)', note: 'How concentrated deposits are among their holders: under 1,000 is crowded, over 1,800 dominated by a few.', value: (row) => (row.deposits > 0 ? row.hhi : null), format: (v) => formatNumber(v, { decimals: 0 }) },
  { id: 'creditUnions', label: 'Credit union share', note: 'The share of the county’s deposits held by credit unions.', value: (row) => (row.deposits > 0 ? row.creditUnionShare : null), format: (v) => formatPercent(v, { kind: 'ratio' }) },
  { id: 'yourShare', label: 'Your share of deposits', note: 'Your bank’s share of the county’s deposits, where it has an office.', value: (row) => (row.player && row.player.deposits > 0 ? row.player.depositShare : null), format: (v) => formatPercent(v, { kind: 'ratio', decimals: 2 }) },
];

/** Groups a county's figure can fall in: one for each step of the design system's ramp for quantities. */
const CLASSES = 7;

/** The map's own file can be missing: a page left open while the game is updated asks for one that is no longer served. */
export function MarketsMapScreen() {
  return (
    <Boundary
      fallback={
        <div className={trouble.stack}>
          <Panel title="Map">
            <p className={table.muted}>The map could not be loaded, so here is the list: every county, with the same figures. The game may have been updated since this page was opened. Refresh the page to load the map again. Your game is saved first, and opens again from the title screen.</p>
            <div className={trouble.buttons}>
              <RefreshPage />
            </div>
          </Panel>
          <MarketsScreen />
        </div>
      }
    >
      <CountiesMap />
    </Boundary>
  );
}

function CountiesMap() {
  const data = useGameData();
  const shell = useGame((s) => s.shell);
  const { theme } = useUi();
  const answer = useView(async (engine) => ({ rows: await engine.markets() }), []);
  const [metricId, setMetricId] = useState(METRICS[0]?.id ?? 'deposits');
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<{ readonly county: number; readonly x: number; readonly y: number } | null>(null);
  const [shapes, setShapes] = useState<CountyShapes | null>(null);
  const [shapesProblem, setShapesProblem] = useState<string | null>(null);
  const ready = data.status === 'ready' ? data.data : null;
  const places = ready?.places ?? null;

  useEffect(() => {
    if (!ready) return undefined;
    let current = true;
    ready.countyShapes().then(
      (loaded) => {
        if (current) setShapes(loaded);
      },
      (error: unknown) => {
        if (current) setShapesProblem(error instanceof Error ? error.message : 'The county shapes could not be read.');
      },
    );
    return () => {
      current = false;
    };
  }, [ready]);

  // The bank's home county is where the reader starts.
  const home = useMemo(() => (places && shell ? places.findIndex((place) => place.name === shell.countyName && place.state === shell.homeState) : -1), [places, shell]);
  useEffect(() => {
    if (selected === null && home >= 0) setSelected(home);
  }, [home, selected]);
  const index = selected ?? (home >= 0 ? home : 0);
  const detail = useView(async (engine) => ({ view: await engine.marketCounty(index) }), [index]);

  const metric = METRICS.find((entry) => entry.id === metricId) ?? (METRICS[0] as Metric);
  const rows = answer?.rows ?? null;
  const drawn = useMemo(() => {
    if (!rows) return null;
    const values = rows.map((row) => metric.value(row));
    const breaks = quantileBreaks(values, CLASSES);
    const groups = new Int8Array(rows.length).fill(-1);
    rows.forEach((row, i) => (groups[row.county] = classOf(values[i] ?? null, breaks)));
    const ramp = DATA_COLORS[theme].sequential.map(rgb);
    const fills = rampSteps(breaks.length, ramp.length).map((step) => ramp[step] as Rgb);
    return { values, breaks, groups, fills, missing: values.some((value) => value === null) };
  }, [rows, metric, theme]);
  const marked = useMemo(() => new Set((rows ?? []).filter((row) => row.player && row.player.branches + row.player.loanOffices > 0).map((row) => row.county)), [rows]);
  const colors = useMemo(() => ({ empty: rgb(COLORS[theme].surface2), border: rgb(COLORS[theme].surface1), ink: rgb(COLORS[theme].ink), accent: rgb(COLORS[theme].brass) }), [theme]);

  if (data.status === 'failed') {
    return (
      <Panel title="Map">
        <p className={table.muted}>The map could not be read. {data.message}</p>
      </Panel>
    );
  }
  if (!answer || !ready || !places) return null;
  if (!rows || !drawn) {
    return (
      <Panel title="Map">
        <p className={table.muted}>This game was started without the other banks and the county markets, so there are no markets to map. A game founded with the full data set has every county’s.</p>
      </Panel>
    );
  }
  const place = places[index];
  const under = hover ? places[hover.county] : null;
  const underValue = hover ? (drawn.values[rows.findIndex((row) => row.county === hover.county)] ?? null) : null;
  return (
    <div className={styles.page}>
      <Panel title="Counties">
        <div className={styles.controls}>
          <Field label="Shade counties by" hint={metric.note}>
            {(control) => <Select {...control} className={cx(styles.metric)} value={metric.id} onValueChange={setMetricId} options={METRICS.map((entry) => ({ value: entry.id, label: entry.label }))} />}
          </Field>
        </div>
        <div className={styles.mapBox}>
          {shapesProblem ? (
            <p className={table.muted}>The county shapes could not be read, so the map cannot be drawn. {shapesProblem} Every county is in the List tab.</p>
          ) : shapes ? (
            <Suspense fallback={<p className={table.muted}>Loading the map</p>}>
              <CountyMap
                label={`Map of counties shaded by ${metric.label.toLowerCase()}. The same figures are in the List tab.`}
                shapes={shapes}
                groups={drawn.groups}
                fills={drawn.fills}
                empty={colors.empty}
                border={colors.border}
                ink={colors.ink}
                accent={colors.accent}
                selected={index}
                marked={marked}
                onSelect={setSelected}
                onHover={setHover}
              />
            </Suspense>
          ) : (
            <p className={table.muted}>Loading the map</p>
          )}
          {hover && under ? (
            <div className={styles.tip} style={{ left: hover.x, top: hover.y }} role="status">
              <strong>
                {under.name}, {under.state}
              </strong>
              <span>
                {metric.label}: {underValue === null ? 'no figure' : metric.format(underValue)}
              </span>
            </div>
          ) : null}
        </div>
        <ul className={styles.legend} aria-label={`${metric.label}, by shade`}>
          {drawn.breaks.map((bound, k) => (
            <li key={k}>
              <span className={styles.swatch} style={{ background: css(drawn.fills[k] ?? colors.empty) }} />
              {k === 0 ? (bound === 0 ? 'None' : `Up to ${metric.format(bound)}`) : `${metric.format(drawn.breaks[k - 1] as number)} to ${metric.format(bound)}`}
            </li>
          ))}
          {drawn.missing ? (
            <li>
              <span className={styles.swatch} style={{ background: css(colors.empty) }} />
              No figure
            </li>
          ) : null}
          <li>
            <span className={styles.outline} style={{ borderColor: css(colors.ink) }} />
            Your offices
          </li>
          <li>
            <span className={styles.outline} style={{ borderColor: css(colors.accent), borderWidth: 3 }} />
            Selected
          </li>
        </ul>
        <p className={table.muted}>Each shade holds about the same number of counties. Drag to move the map and scroll to zoom; select a county to see it below. Every county is in the List tab, with the same figures.</p>
      </Panel>
      {place && detail?.view ? <CountyDetail place={place} view={detail.view} /> : null}
    </div>
  );
}
