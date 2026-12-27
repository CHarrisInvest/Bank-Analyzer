import { businessesUi, linesBeyondUi } from '@denovo/config';
import type { FanFigure, FanView, ForecastEconomySeries, ForecastView, MonthPoint, ScenarioId } from '@denovo/sim';
import { Button, DataTable, Field, Panel, SegmentedControl, Select, TimeSeriesChart, formatMoney, formatMoneyFull, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { askForecaster } from '../engine/forecast-client';
import { monthName, monthShort } from '../labels';
import { useGame } from '../state/game';
import { useAsk, useProjection } from '../state/use-ask';
import styles from './economy/Economy.module.css';
import { Guidance, note, rate, share } from './economy/shared';
import { ForecastLines } from './ForecastLines';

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
  { id: 'netInterestMargin', label: 'Tax-equivalent margin, annualized by month', kind: 'rate', pick: (p) => p.netInterestMargin },
  { id: 'totalAssets', label: 'Total assets', kind: 'money', fan: 'totalAssets', pick: (p) => p.totalAssets },
  { id: 'loans', label: 'Loans', kind: 'money', fan: 'loans', pick: (p) => p.loans },
  { id: 'deposits', label: 'Deposits', kind: 'money', fan: 'deposits', pick: (p) => p.deposits },
  { id: 'equity', label: 'Equity', kind: 'money', fan: 'equity', pick: (p) => p.equity },
  { id: 'leverageRatio', label: 'Tier 1 leverage ratio', kind: 'ratio', fan: 'leverageRatio', pick: (p) => p.leverageRatio },
];
const HISTORY_MONTHS = 12;
const show = (metric: Metric, value: number) => (metric.kind === 'money' ? formatMoney(value) : metric.kind === 'ratio' ? formatPercent(value, { kind: 'ratio' }) : formatPercent(value));

interface Line {
  readonly id: string;
  readonly label: string;
  readonly section: string;
  readonly kind: 'money' | 'ratio' | 'rate';
  readonly values: readonly (number | null)[];
}

function statementLines(list: ForecastView['periods']): Line[] {
  const end = (pick: (p: MonthPoint) => number | null) => list.map(period => pick(period.end));
  const flow = (id: string, label: string, key: 'interest' | 'provision' | 'other' | 'gains' | 'expense' | 'pretax' | 'tax' | 'net'): Line =>
    ({ id, label, section: 'Income for the period', kind: 'money', values: list.map(p => p[key]) });
  return [
    flow('nii', 'Net interest income', 'interest'),
    flow('provision', 'Provision for credit losses', 'provision'),
    flow('other', 'Noninterest income', 'other'),
    flow('gains', 'Securities gains and losses', 'gains'),
    flow('expense', 'Noninterest expense', 'expense'),
    flow('pretax', 'Income before tax', 'pretax'),
    flow('tax', 'Income tax', 'tax'),
    flow('net', 'Net income', 'net'),
    { id: 'fees', label: 'Deposit service charges', section: 'Included in RI 5', kind: 'money', values: list.map(p => p.depositFees) },
    { id: 'release', label: 'Deferred tax benefit on release', section: 'Reduces tax', kind: 'money', values: list.map(p => p.releaseBenefit) },
    { id: 'cash', label: 'Cash', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.cash) },
    { id: 'securities', label: 'Securities', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.securities) },
    { id: 'loans', label: 'Loans', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.loans) },
    { id: 'assets', label: 'Total assets', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.totalAssets) },
    { id: 'deposits', label: 'Deposits', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.deposits) },
    { id: 'borrowed', label: 'Borrowings', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.borrowed) },
    { id: 'equity', label: 'Equity', section: 'Balance sheet at its end', kind: 'money', values: end((p) => p.equity) },
    { id: 'nim', label: 'Annualized TE margin', section: 'Ratios', kind: 'rate', values: list.map(p => p.margin) },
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
  const band = fan && metric.fan && fan.survivors[0] ? fan.figures[metric.fan] : null;
  const dates = fan && band ? fan.months : forecast.months.map((point) => point.month);
  const pad = (values: readonly (number | null)[]) => [...before.map(() => null), ...values];
  // A single observation draws no line. Give it a visible value even with no history.
  const single = ahead.length === 1 && (running || !past.length);
  const rangeContinues = typeof band?.p50[1] === 'number';
  const plot = !single || rangeContinues;
  return (
    <>
      {single && dates[0] ? <p>{monthName(dates[0])} at closure — {typeof ahead[0] === 'number' ? show(metric, ahead[0]) : 'Unavailable'}</p> : null}
      {plot ? (
        <TimeSeriesChart
          label={`${metric.label}: the last ${past.length} months and the forecast`}
          x={[...past.map((point) => monthShort(point.month)), ...dates.map(monthShort)]}
          series={[{ label: metric.label, slot: 0, values: [...before, ...dates.map((_, i) => ahead[i] ?? null)] }, ...(band ? [{ label: 'Median of open banks', slot: 1, values: pad(band.p50), dashed: true }] : [])]}
          {...(band ? { band: { label: 'Middle 80% of the random economies with the bank still open', slot: 1, low: pad(band.p10), high: pad(band.p90) } } : {})}
          format={(v) => show(metric, v)}
          splitAt={past.length}
          {...(metric.kind === 'money' ? { baseline: 0 } : {})}
          height={320}
          {...(!fan ? { note: past.length > 0 ? 'Left of the rule: what happened. Right of it: the forecast.' : 'The forecast from the opening position.' } : {})}
        />
      ) : null}
      {fanPending ? <p role="status">Running the bank on fifty random economies.</p> : null}
      {fan && !metric.fan ? <p>The range of outcomes is not worked out for this figure.</p> : null}
      {fan && !fan.survivors[0] ? <p>No bank remains open after the first month. There is no range to show.</p> : null}
      {band && !rangeContinues && typeof band.p10[0] === 'number' && typeof band.p90[0] === 'number' ? <p>First month, middle 80% of open banks — {show(metric, band.p10[0])} to {show(metric, band.p90[0])}.</p> : null}
      {fan ? <Survival fan={fan} /> : null}
    </>
  );
}

function Survival({ fan }: { readonly fan: FanView }) {
  const closed = fan.failures.length;
  const rows = fan.months.flatMap((month, i) => {
    const failures = fan.failures.filter((failure) => failure.month === month.period);
    if (!failures.length) return [];
    const capital = failures.filter((failure) => failure.reason === 'capital').length;
    return [<li key={month.period}>{monthName(month)} — {capital} closed for lack of capital, {failures.length - capital} for lack of cash. {fan.survivors[i]} still open.</li>];
  });
  return (
    <div className={styles.muted}>
      <p role="status">{closed
        ? `By month ${fan.months.length}, the bank closed in ${closed} of ${fan.paths} random economies (${share(fan.shareClosed, { decimals: 0 })}).`
        : `The bank stayed open on all ${fan.paths} random economies. The band covers the middle 80% where a range is available.`}</p>
      {rows.length ? <details><summary>When and why banks closed</summary><ul>{rows}</ul></details> : null}
    </div>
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
  const home = useAsk((engine) => engine.home(), shell ? 'history' : '', 0).value;
  const active = shell?.status === 'active';
  const { value: forecast, pending, failed, retry } = useProjection(
    (revision) => askForecaster(revision, (worker) => worker.forecast({ months, scenario })),
    active ? `${scenario}|${months}` : '',
  );
  // The random economies are independent of the selected scenario.
  const fan = useProjection((revision) => askForecaster(revision, (worker) => worker.fan(months)), active && fanAsked ? String(months) : '');
  const metric = METRICS.find((m) => m.id === metricId) ?? (METRICS[0] as Metric);
  const list = useMemo(() => forecast?.periods ?? [], [forecast]);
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
          width: period.label.includes(',') ? 156 : 120,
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

      {!active ? <p className={styles.warning}>{shell?.status === 'removed' ? 'The board removed the CEO. Forecasts have ended.' : 'The bank is closed, so there is nothing to forecast.'}</p> : null}
      {failed ? <p className={styles.warning} role="alert">Forecast unavailable. <Button onClick={retry}>Retry forecast</Button></p> : null}
      {fan.failed && mode === 'metric' ? <p className={styles.warning} role="alert">Range unavailable. <Button onClick={fan.retry}>Retry range</Button></p> : null}
      {forecast?.failure ? (
        <p className={styles.warning} role="status">
          On this path the bank is closed in {monthName(forecast.failure.month)} for lack of {forecast.failure.reason === 'capital' ? 'capital' : 'cash'}. The figures include that month and stop there (month {forecast.months.length} of {forecast.requestedMonths}).
        </p>
      ) : null}

      <div className={styles.split}>
        <div className={styles.stack}>
          {forecast && forecast.months.length > 0 ? (
            mode === 'metric' ? (
              <Panel title={`${metric.label}, ${chosen?.label.toLowerCase() ?? ''} scenario`}>
                <MetricView metric={metric} forecast={forecast} history={home?.history ?? []} fan={fan.value} fanPending={fan.pending} />
              </Panel>
            ) : (
              <Panel title={`Forecast statement, ${chosen?.label.toLowerCase() ?? ''} scenario`} flush>
                <p className={styles.muted}>Scroll across for later periods or move between cells with the arrow keys. Income totals cover only the months shown.</p>
                <DataTable label="Forecast by period" rows={lines} columns={columns} rowId={(line) => line.id} exportName={`forecast-${scenario}-${months}-months`} filterPlaceholder="Filter lines" height={tableHeight(lines.length, density)} />
              </Panel>
            )
          ) : (
            <Panel title="Forecast">
              <p className={styles.muted}>{pending ? 'Calculating.' : active ? 'No months to show.' : 'Nothing to forecast.'}</p>
            </Panel>
          )}
          {forecast && forecast.months.length > 0 ? <ForecastLines lines={forecast.lines} periods={forecast.periods} now={shell.month} /> : null}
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
          {mode === 'statement' ? (
            <Guidance title="Book earnings">
              <p>Subtract provision from net interest income. Add noninterest income (RI 5) and realized securities gains or losses. Subtract noninterest expense and income tax. A negative tax adds to earnings.</p>
              <p>Service charges and the net deferred benefit from releasing the valuation allowance are already included. A release can lift profit for one period without bringing in cash.</p>
            </Guidance>
          ) : null}
          <Guidance title="Scenario">
            {forecast && !forecast.failure ? <p role="status">The bank stays open for all {months} months on this path.</p> : null}
            <p>{note('scenario')}</p>
            <p>{chosen?.text}</p>
          </Guidance>
          <Guidance title="Horizon">
            <p>{note('horizon')}</p>
          </Guidance>
          <Guidance title={linesBeyondUi.forecast.left}>
            <p>{businessesUi.projection}</p>
          </Guidance>
          <Guidance title="Range of outcomes">
            <p>{note('fan')}</p>
          </Guidance>
          <Guidance title="What it affects">
            <ul>
              <li>Nothing in the game: a forecast is read-only</li>
              <li>Margin uses annualized tax-equivalent (TE) net interest income over average month-end earning assets. The chart shows each month separately. Income lines use booked amounts.</li>
              <li>The projected effect beside each decision uses the consensus scenario over twelve months</li>
            </ul>
          </Guidance>
        </Panel>
      </div>
    </div>
  );
}
