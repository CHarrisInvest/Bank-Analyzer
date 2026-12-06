import type { FanFigure, FanView, ForecastEconomySeries, ForecastView, MonthPoint, ScenarioId } from '@denovo/sim';
import { Button, DataTable, Field, Panel, SegmentedControl, Select, TimeSeriesChart, formatMoney, formatMoneyFull, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useEffect, useMemo, useState } from 'react';
import { forecaster } from '../engine/forecast-client';
import { monthName, monthShort } from '../labels';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import styles from './economy/Economy.module.css';
import { Guidance, note, rate, share } from './economy/shared';

const SCENARIOS: readonly { readonly value: ScenarioId; readonly label: string; readonly text: string }[] = [
  { value: 'consensus', label: 'Consensus', text: 'What the consensus survey expects, with no recession it does not already see.' },
  { value: 'ratesUp', label: 'Rates up 2 points', text: 'Every rate two points above the consensus path, from next month.' },
  { value: 'ratesDown', label: 'Rates down 2 points', text: 'Every rate two points below the consensus path, never below zero.' },
  { value: 'adverse', label: 'Adverse', text: 'A moderate recession starting next month: unemployment up about 2.5 points, house prices down 10%.' },
  { value: 'severelyAdverse', label: 'Severely adverse', text: 'A severe financial-crisis recession starting next month: unemployment up nearly 6 points, house prices down 30%, commercial property down 39%.' },
];
const HORIZONS = [
  { value: '12', label: '12 months' },
  { value: '24', label: '24 months' },
  { value: '36', label: '36 months' },
  { value: '60', label: '60 months' },
] as const;
const VIEWS = [
  { value: 'metric', label: 'One figure' },
  { value: 'statement', label: 'Statement' },
] as const;

type MetricId = 'netIncome' | 'cumulativeNetIncome' | 'netInterestIncome' | 'provision' | 'netInterestMargin' | 'totalAssets' | 'loans' | 'deposits' | 'equity' | 'leverageRatio';
interface Metric {
  readonly id: MetricId;
  readonly label: string;
  readonly kind: 'money' | 'ratio' | 'rate';
  /** The fan's figure for it, where the fan has one. */
  readonly fan?: FanFigure;
  readonly pick: (point: MonthPoint) => number | null;
}
const METRICS: readonly Metric[] = [
  { id: 'netIncome', label: 'Net income a month', kind: 'money', fan: 'netIncome', pick: (p) => p.netIncome },
  { id: 'cumulativeNetIncome', label: 'Net income from today, running total', kind: 'money', fan: 'cumulativeNetIncome', pick: (p) => p.netIncome },
  { id: 'netInterestIncome', label: 'Net interest income a month', kind: 'money', fan: 'netInterestIncome', pick: (p) => p.netInterestIncome },
  { id: 'provision', label: 'Provision for credit losses a month', kind: 'money', fan: 'provision', pick: (p) => p.provision },
  { id: 'netInterestMargin', label: 'Net interest margin', kind: 'rate', pick: (p) => p.netInterestMargin },
  { id: 'totalAssets', label: 'Total assets', kind: 'money', fan: 'totalAssets', pick: (p) => p.totalAssets },
  { id: 'loans', label: 'Loans', kind: 'money', fan: 'loans', pick: (p) => p.loans },
  { id: 'deposits', label: 'Deposits', kind: 'money', fan: 'deposits', pick: (p) => p.deposits },
  { id: 'equity', label: 'Equity', kind: 'money', fan: 'equity', pick: (p) => p.equity },
  { id: 'leverageRatio', label: 'Tier 1 leverage ratio', kind: 'ratio', fan: 'leverageRatio', pick: (p) => p.leverageRatio },
];
const HISTORY_MONTHS = 12;
const show = (metric: Metric, value: number) => (metric.kind === 'money' ? formatMoney(value) : metric.kind === 'ratio' ? formatPercent(value, { kind: 'ratio' }) : formatPercent(value));

type Asked<T> = { readonly status: 'working' } | { readonly status: 'done'; readonly value: T } | { readonly status: 'failed'; readonly message: string };

/** Asks the forecast worker, again whenever the game or the request changes. The last answer stays up while the next is worked out. */
function useForecastWorker<T>(ask: ((worker: Awaited<ReturnType<typeof forecaster>>) => Promise<T>) | null, key: string): { readonly answer: Asked<T> | null; readonly pending: boolean } {
  const revision = useGame((s) => s.revision);
  const [state, setState] = useState<{ answer: Asked<T> | null; pending: boolean }>({ answer: null, pending: false });
  useEffect(() => {
    if (!ask) {
      setState({ answer: null, pending: false });
      return;
    }
    let current = true;
    setState((s) => ({ answer: s.answer, pending: true }));
    forecaster(revision)
      .then(ask)
      .then(
        (value) => {
          if (current) setState({ answer: { status: 'done', value }, pending: false });
        },
        (error: unknown) => {
          if (current) setState({ answer: { status: 'failed', message: error instanceof Error ? error.message : '' }, pending: false });
        },
      );
    return () => {
      current = false;
    };
    // `ask` is a fresh closure every render; what it asks for is in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, key]);
  return state;
}

interface Period {
  readonly label: string;
  readonly months: readonly MonthPoint[];
}

/** Quarters for a short forecast, calendar years for a long one. A part period at either end is labeled as one. */
function periods(months: readonly MonthPoint[], byYear: boolean): Period[] {
  const out: { key: string; label: string; months: MonthPoint[] }[] = [];
  for (const point of months) {
    const quarter = Math.floor((point.month.monthOfYear - 1) / 3) + 1;
    const key = byYear ? String(point.month.year) : `${point.month.year}-${quarter}`;
    const last = out[out.length - 1];
    if (last?.key === key) last.months.push(point);
    else out.push({ key, label: byYear ? String(point.month.year) : `Q${quarter} ${point.month.year}`, months: [point] });
  }
  const whole = byYear ? 12 : 3;
  return out.map((period) => ({ label: period.months.length < whole ? `${period.label}, ${period.months.length} mo` : period.label, months: period.months }));
}

interface Line {
  readonly id: string;
  readonly label: string;
  readonly section: string;
  readonly kind: 'money' | 'ratio' | 'rate';
  readonly values: readonly (number | null)[];
}

function statementLines(list: readonly Period[]): Line[] {
  const sum = (pick: (p: MonthPoint) => number) => list.map((period) => period.months.reduce((total, p) => total + pick(p), 0));
  const end = (pick: (p: MonthPoint) => number | null) => list.map((period) => pick(period.months[period.months.length - 1] as MonthPoint));
  const average = (pick: (p: MonthPoint) => number | null) =>
    list.map((period) => {
      const values = period.months.map(pick).filter((v): v is number => v !== null);
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null;
    });
  return [
    { id: 'nii', label: 'Net interest income', section: 'Income for the period', kind: 'money', values: sum((p) => p.netInterestIncome) },
    { id: 'provision', label: 'Provision for credit losses', section: 'Income for the period', kind: 'money', values: sum((p) => p.provision) },
    { id: 'expense', label: 'Noninterest expense', section: 'Income for the period', kind: 'money', values: sum((p) => p.noninterestExpense) },
    { id: 'pretax', label: 'Income before tax', section: 'Income for the period', kind: 'money', values: sum((p) => p.pretaxIncome) },
    { id: 'net', label: 'Net income', section: 'Income for the period', kind: 'money', values: sum((p) => p.netIncome) },
    { id: 'cash', label: 'Cash', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.cash) },
    { id: 'securities', label: 'Securities', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.securities) },
    { id: 'loans', label: 'Loans', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.loans) },
    { id: 'assets', label: 'Total assets', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.totalAssets) },
    { id: 'deposits', label: 'Deposits', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.deposits) },
    { id: 'borrowed', label: 'Borrowings', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.borrowed) },
    { id: 'equity', label: 'Equity', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.equity) },
    { id: 'nim', label: 'Net interest margin, average', section: 'Ratios', kind: 'rate', values: average((p) => p.netInterestMargin) },
    { id: 'leverage', label: 'Tier 1 leverage ratio, at its end', section: 'Ratios', kind: 'ratio', values: end((p) => p.leverageRatio) },
  ];
}

const ECONOMY_LINES: readonly { readonly id: ForecastEconomySeries; readonly label: string; readonly kind: 'rate' | 'change' }[] = [
  { id: 'policyRate', label: 'Policy rate', kind: 'rate' },
  { id: 'treasury2y', label: '2-year Treasury yield', kind: 'rate' },
  { id: 'treasury10y', label: '10-year Treasury yield', kind: 'rate' },
  { id: 'mortgage30y', label: '30-year mortgage rate', kind: 'rate' },
  { id: 'primeRate', label: 'Prime rate', kind: 'rate' },
  { id: 'unemploymentRate', label: 'Unemployment rate', kind: 'rate' },
  { id: 'housePrices', label: 'House prices, from today', kind: 'change' },
  { id: 'commercialRealEstate', label: 'Commercial property prices, from today', kind: 'change' },
  { id: 'equities', label: 'Share prices, from today', kind: 'change' },
];

function MetricView({ metric, forecast, history, fan, fanPending }: { readonly metric: Metric; readonly forecast: ForecastView; readonly history: readonly MonthPoint[]; readonly fan: FanView | null; readonly fanPending: boolean }) {
  const past = history.slice(-HISTORY_MONTHS);
  const running = metric.id === 'cumulativeNetIncome';
  let total = 0;
  const ahead = forecast.months.map((point) => {
    const value = metric.pick(point);
    if (!running) return value;
    total += value ?? 0;
    return total;
  });
  // A running total starts today: the months before it have none.
  const before = past.map((point) => (running ? null : metric.pick(point)));
  const pad = (values: readonly number[]) => [...before.map(() => null), ...values.slice(0, ahead.length)];
  const band = fan && metric.fan ? fan.figures[metric.fan] : null;
  return (
    <TimeSeriesChart
      label={`${metric.label}: the last ${past.length} months and the forecast`}
      x={[...past.map((point) => monthShort(point.month)), ...forecast.months.map((point) => monthShort(point.month))]}
      series={[{ label: metric.label, slot: 0, values: [...before, ...ahead] }, ...(band ? [{ label: 'Middle of the random economies', slot: 1, values: pad(band.p50), dashed: true }] : [])]}
      {...(band ? { band: { label: 'Middle 80% of the random economies', slot: 1, low: pad(band.p10), high: pad(band.p90) } } : {})}
      format={(v) => show(metric, v)}
      splitAt={past.length}
      {...(metric.kind === 'money' ? { baseline: 0 } : {})}
      height={320}
      note={
        fanPending
          ? 'Running the bank on fifty random economies.'
          : fan && !metric.fan
            ? 'The range of outcomes is not worked out for this figure.'
            : fan
              ? fan.shareClosed > 0
                ? `The bank was closed on ${share(fan.shareClosed, { decimals: 0 })} of the ${fan.paths} random economies. The wash covers the banks still open.`
                : `The bank stayed open on all ${fan.paths} random economies. The wash covers the middle 80% of them.`
              : past.length > 0
                ? 'Left of the rule: what happened. Right of it: the forecast.'
                : 'The forecast from the opening position.'
      }
    />
  );
}

export function ForecastScreen() {
  const shell = useGame((s) => s.shell);
  const [scenario, setScenario] = useState<ScenarioId>('consensus');
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]['value']>('24');
  const [mode, setMode] = useState<(typeof VIEWS)[number]['value']>('metric');
  const [metricId, setMetricId] = useState<MetricId>('netIncome');
  const [fanAsked, setFanAsked] = useState(false);
  const { density } = useUi();
  const months = Number(horizon);
  const home = useView((engine) => engine.home(), []);
  const active = shell?.status === 'active';
  const { answer, pending } = useForecastWorker(active ? (worker) => worker.forecast({ months, scenario }) : null, `${scenario}|${months}`);
  const fan = useForecastWorker(active && fanAsked ? (worker) => worker.fan(months) : null, `${fanAsked}|${months}`);
  const forecast = answer?.status === 'done' ? answer.value : null;
  const metric = METRICS.find((m) => m.id === metricId) ?? (METRICS[0] as Metric);
  const byYear = months > 24;
  const list = useMemo(() => (forecast ? periods(forecast.months, byYear) : []), [forecast, byYear]);
  const lines = useMemo(() => statementLines(list), [list]);
  const columns = useMemo(
    (): DataColumn<Line>[] => [
      { id: 'label', header: 'Line', value: (line) => line.label, width: 260, hideable: false, sortable: false },
      { id: 'section', header: 'Part', value: (line) => line.section, width: 190, sortable: false },
      ...list.map(
        (period, i): DataColumn<Line> => ({
          id: `p${i}`,
          header: period.label,
          kind: 'number',
          width: 120,
          sortable: false,
          value: (line) => line.values[i] ?? null,
          render: (line) => (line.values[i] === null || line.values[i] === undefined ? '—' : line.kind === 'money' ? formatMoney(line.values[i]) : line.kind === 'ratio' ? formatPercent(line.values[i], { kind: 'ratio' }) : formatPercent(line.values[i])),
          title: (value, line) => (line.kind === 'money' && typeof value === 'number' ? formatMoneyFull(value) : undefined),
        }),
      ),
    ],
    [list],
  );
  if (!shell) return null;
  const chosen = SCENARIOS.find((s) => s.value === scenario);
  const steps = forecast ? [11, 23, 35, 59].filter((h) => h < forecast.months.length) : [];
  return (
    <div className={styles.page}>
      <div className={styles.controls}>
        <Field label="Scenario">{(props) => <Select {...props} value={scenario} onValueChange={setScenario} options={SCENARIOS.map(({ value, label }) => ({ value, label }))} />}</Field>
        <div>
          <SegmentedControl label="Horizon" value={horizon} onValueChange={setHorizon} options={HORIZONS} />
        </div>
        <div>
          <SegmentedControl label="View" value={mode} onValueChange={setMode} options={VIEWS} />
        </div>
        {mode === 'metric' ? <Field label="Figure">{(props) => <Select {...props} value={metricId} onValueChange={setMetricId} options={METRICS.map(({ id, label }) => ({ value: id, label }))} />}</Field> : null}
        {mode === 'metric' ? (
          <Button onClick={() => setFanAsked(!fanAsked)} aria-pressed={fanAsked} disabled={!active}>
            {fanAsked ? 'Hide the range of outcomes' : 'Show the range of outcomes'}
          </Button>
        ) : null}
      </div>

      {!active ? <p className={styles.warning}>The bank is closed, so there is nothing to forecast.</p> : null}
      {answer?.status === 'failed' ? <p className={styles.warning}>The forecast could not be worked out. {answer.message}</p> : null}
      {forecast?.failure ? (
        <p className={styles.warning} role="status">
          On this path the bank is closed in {monthName(forecast.failure.month)} for lack of {forecast.failure.reason === 'capital' ? 'capital' : 'cash'}. The forecast stops there.
        </p>
      ) : null}

      <div className={styles.split}>
        <div className={styles.stack}>
          {forecast && forecast.months.length > 0 ? (
            mode === 'metric' ? (
              <Panel title={`${metric.label}, ${chosen?.label.toLowerCase() ?? ''} scenario`}>
                <MetricView metric={metric} forecast={forecast} history={home?.history ?? []} fan={fan.answer?.status === 'done' ? fan.answer.value : null} fanPending={fan.pending} />
              </Panel>
            ) : (
              <Panel title={`Forecast statement, ${chosen?.label.toLowerCase() ?? ''} scenario`} flush>
                <DataTable label="Forecast by period" rows={lines} columns={columns} rowId={(line) => line.id} exportName={`forecast-${scenario}-${months}-months`} filterPlaceholder="Filter lines" height={tableHeight(lines.length, density)} />
              </Panel>
            )
          ) : (
            <Panel title="Forecast">
              <p className={styles.muted}>{pending ? 'Calculating.' : active ? 'No months to show.' : 'Nothing to forecast.'}</p>
            </Panel>
          )}
          {forecast?.economy && steps.length > 0 ? (
            <Panel title="The economy this forecast runs on">
              <div className={styles.scroll}>
                <table className={styles.ledger}>
                  <thead>
                    <tr>
                      <th scope="col">Figure</th>
                      {steps.map((h) => (
                        <th key={h} scope="col">
                          {monthShort((forecast.months[h] as MonthPoint).month)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {ECONOMY_LINES.map((line) => (
                      <tr key={line.id}>
                        <th scope="row">{line.label}</th>
                        {steps.map((h) => {
                          const value = forecast.economy?.[line.id][h];
                          return <td key={h}>{value === undefined ? '—' : line.kind === 'rate' ? rate(value) : share(value, { signed: true })}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}
        </div>
        <Panel title="About this forecast">
          <Guidance title="What it is">
            <p>{note('forecast')}</p>
          </Guidance>
          <Guidance title="Scenario">
            <p>{note('scenario')}</p>
            <p>{chosen?.text}</p>
          </Guidance>
          <Guidance title="Horizon">
            <p>{note('horizon')}</p>
          </Guidance>
          <Guidance title="Range of outcomes">
            <p>{note('fan')}</p>
          </Guidance>
          <Guidance title="What it affects">
            <ul>
              <li>Nothing in the game: a forecast is read-only</li>
              <li>The projected effect beside each decision uses the consensus scenario over twelve months</li>
            </ul>
          </Guidance>
        </Panel>
      </div>
    </div>
  );
}
