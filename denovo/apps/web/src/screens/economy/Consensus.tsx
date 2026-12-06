import type { ConsensusView, SurveyFigure, SurveyRow, SurveySeries } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, PointChart, TimeSeriesChart, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { Guidance, Unavailable, monthLabel, monthsFrom, note, quarterLabel, rate, share } from './shared';

const LABELS: Record<SurveySeries, { readonly label: string; readonly terms: string }> = {
  realGdp: { label: 'Real GDP growth', terms: 'Growth in the period at a yearly rate' },
  unemploymentRate: { label: 'Unemployment rate', terms: 'The rate at the end of the period' },
  cpiInflation: { label: 'Consumer price inflation', terms: 'Rise in prices in the period at a yearly rate' },
  policyRate: { label: 'Federal funds rate', terms: 'The middle of the target range at the end of the period' },
  treasury10y: { label: '10-year Treasury yield', terms: 'The yield at the end of the period' },
  mortgage30y: { label: '30-year mortgage rate', terms: 'The rate at the end of the period' },
  housePriceIndex: { label: 'House prices', terms: 'Change in the period at a yearly rate' },
  crePriceIndex: { label: 'Commercial property prices', terms: 'Change in the period at a yearly rate' },
  equityIndex: { label: 'Share prices', terms: 'Change over the period at a yearly rate; over the calendar year in the yearly columns' },
};

const show = (row: SurveyRow, value: number | null) => (value === null ? '—' : row.kind === 'rate' ? rate(value) : share(value, { signed: true }));

function columns(view: ConsensusView): DataColumn<SurveyRow>[] {
  const figure = (id: string, header: string, pick: (row: SurveyRow) => SurveyFigure | undefined): DataColumn<SurveyRow> => ({
    id,
    header,
    kind: 'number',
    width: 104,
    value: (row) => pick(row)?.value ?? null,
    render: (row) => show(row, pick(row)?.value ?? null),
    title: (_, row) => {
      const f = pick(row);
      return f ? `Forecasters range from ${show(row, f.low)} to ${show(row, f.high)}` : undefined;
    },
    exportValue: (row) => show(row, pick(row)?.value ?? null),
  });
  return [
    { id: 'label', header: 'Figure', value: (row) => LABELS[row.id].label, width: 240, hideable: false, sortable: false },
    { id: 'latest', header: 'Latest', kind: 'number', width: 100, sortable: false, value: (row) => row.latest, render: (row) => show(row, row.latest), exportValue: (row) => show(row, row.latest), description: 'The latest figure in the same terms as the forecasts.' },
    ...view.quarters.map((quarter, q) => ({ ...figure(`q${q}`, quarterLabel(quarter), (row) => row.quarters[q]), sortable: false })),
    ...view.years.map((year, y) => ({ ...figure(`y${y}`, String(year), (row) => row.years[y]), sortable: false, description: 'The calendar year.' })),
  ];
}

export function ConsensusScreen() {
  const answer = useView(async (engine) => ({ view: await engine.consensus() }), []);
  const [selected, setSelected] = useState<SurveySeries>('unemploymentRate');
  const { density } = useUi();
  const view = answer?.view ?? null;
  const tableColumns = useMemo(() => (view ? columns(view) : []), [view]);
  if (!answer) return null;
  if (!view) return <Unavailable what="economy" />;
  const row = view.rows.find((r) => r.id === selected) ?? view.rows[0];
  const history = view.recessionHistory;
  return (
    <div className={styles.page}>
      <Panel title={`${view.surveyName}, taken after ${monthLabel(view.madeIn)}`} flush>
        <DataTable label="Consensus forecasts by quarter and year" rows={view.rows} columns={tableColumns} rowId={(r) => r.id} selectedId={row?.id ?? null} onSelect={(id) => setSelected(id as SurveySeries)} toolbar exportName="consensus-survey" filterPlaceholder="Filter figures" height={tableHeight(view.rows.length, density)} />
      </Panel>
      <div className={styles.split}>
        {row ? (
          <Panel title={`${LABELS[row.id].label}: the range of forecasters`}>
            <PointChart
              label={`${LABELS[row.id].label}, consensus and the highest and lowest forecaster by quarter`}
              categories={view.quarters.map(quarterLabel)}
              xHeader="Quarter"
              format={(v) => show(row, v)}
              series={[
                { label: 'Consensus', slot: 0, values: row.quarters.map((f) => f.value) },
                { label: 'Highest forecaster', slot: 1, values: row.quarters.map((f) => f.high), dashed: true },
                { label: 'Lowest forecaster', slot: 2, values: row.quarters.map((f) => f.low), dashed: true },
              ]}
              note={`${LABELS[row.id].terms}. Select a row of the table to see another figure.`}
            />
          </Panel>
        ) : null}
        <Panel title="How to read the survey">
          <Guidance title="What it is">
            <p>{note('consensus')}</p>
          </Guidance>
          <Guidance title="What it affects">
            <ul>
              <li>Forecasts of the bank on the Plan screen run on the survey's path unless another scenario is chosen</li>
              <li>The projected effect shown beside every decision</li>
            </ul>
          </Guidance>
        </Panel>
      </div>
      <div className={styles.split}>
        <Panel title="Chance of a recession within a year">
          <Figures>
            <Figure label="Consensus survey" value={share(view.recessionProbability, { decimals: 0 })} />
          </Figures>
          {history.values.length > 1 ? (
            <TimeSeriesChart label="The survey's chance of a recession within twelve months, by month" x={monthsFrom(history.firstMonth, history.values.length)} series={[{ label: 'Chance of a recession', slot: 0, values: history.values }]} format={(v) => share(v, { decimals: 0 })} baseline={0} height={200} />
          ) : (
            <p className={styles.small}>The chart begins once the survey has been taken for two months.</p>
          )}
          <p className={styles.small}>{note('recessionProbability')}</p>
        </Panel>
        <Panel title="Recession dates announced">
          {view.announced.length === 0 ? (
            <p className={styles.muted}>None since the bank opened. The dating committee names the start of a recession 4 to 12 months after it begins, and its end later still.</p>
          ) : (
            <ul className={styles.news}>
              {view.announced.map((point, i) => (
                <li key={i}>
                  <span className={styles.when}>{monthLabel(point.announcedIn)}</span>
                  <span>{point.kind === 'peak' ? `A recession began after ${monthLabel(point.at)}.` : `The recession ended in ${monthLabel(point.at)}.`}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
