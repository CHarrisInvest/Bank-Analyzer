import { economyUiConfig } from '@denovo/config';
import type { EconomyNews, EconomyView, IndicatorView } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, Sparkline, TimeSeriesChart, formatCount, formatNumber, type DataColumn } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { TALL_LIST_HEIGHT } from '../../components/table-room';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { GROUP_LABELS, Guidance, INDICATORS, Unavailable, bps, drivenSentence, monthAfter, monthLabel, monthShortLabel, monthsFrom, note, plain, points, quarterLabel, rate, share } from './shared';

type Format = (typeof economyUiConfig.indicators)[number]['format'];

/** A figure in its indicator's own terms. */
function value(format: Format, v: number | null): string {
  if (v === null) return '—';
  if (format === 'percent') return rate(v);
  if (format === 'change') return share(v, { signed: true });
  if (format === 'count') return formatCount(v);
  if (format === 'price') return `$${formatNumber(v, { decimals: 2 })}`;
  return plain(v);
}

/** The change from an earlier figure: in points for rates and growth, as a share for counts and prices, in units for index levels. */
function change(format: Format, now: number, before: number | null): { amount: number; text: string } | null {
  if (before === null) return null;
  if (format === 'percent' || format === 'change') return { amount: now - before, text: points(now - before) };
  if (format === 'number') return { amount: now - before, text: formatNumber(now - before, { decimals: 1, signed: true }) };
  if (!(before > 0)) return null;
  return { amount: now / before - 1, text: share(now / before - 1, { signed: true }) };
}

interface Row extends IndicatorView {
  readonly label: string;
  readonly group: string;
  readonly format: Format;
}

function columns(): DataColumn<Row>[] {
  const changeColumn = (id: string, header: string, pick: (row: Row) => number | null, description: string): DataColumn<Row> => ({
    id,
    header,
    kind: 'number',
    width: 128,
    description,
    value: (row) => change(row.format, row.value, pick(row))?.amount ?? null,
    render: (row) => change(row.format, row.value, pick(row))?.text ?? '—',
    exportValue: (row) => change(row.format, row.value, pick(row))?.text ?? '',
  });
  return [
    { id: 'label', header: 'Indicator', value: (row) => row.label, width: 270, hideable: false },
    { id: 'group', header: 'Group', value: (row) => row.group, width: 200 },
    { id: 'value', header: 'Latest', kind: 'number', width: 110, value: (row) => row.value, render: (row) => value(row.format, row.value), exportValue: (row) => value(row.format, row.value), description: 'The latest published figure.' },
    { id: 'asOf', header: 'For', value: (row) => row.asOf.period, render: (row) => monthShortLabel(row.asOf), exportValue: (row) => monthShortLabel(row.asOf), width: 100, description: 'The month the latest figure describes.' },
    changeColumn('month', 'Over a month', (row) => row.monthBefore, 'The change from the month before: in points for rates and growth, as a share for amounts.'),
    changeColumn('year', 'Over a year', (row) => row.yearBefore, 'The change from a year before.'),
    { id: 'consensus', header: 'Survey, in a year', kind: 'number', width: 140, value: (row) => row.consensus, render: (row) => value(row.format, row.consensus), exportValue: (row) => value(row.format, row.consensus), description: 'What the consensus survey expects twelve months from now.' },
    { id: 'trend', header: 'Last five years', width: 120, sortable: false, value: () => null, render: (row) => <Sparkline values={row.history} width={96} label={`${row.label}, last five years`} />, exportValue: () => '' },
  ];
}

function newsLine(item: EconomyNews): string {
  if (item.kind === 'rateDecision') {
    const move = (item.to ?? 0) - (item.from ?? 0);
    if (move === 0) return 'The Federal Reserve left its target range unchanged.';
    return `The Federal Reserve ${move > 0 ? 'raised' : 'cut'} its target range by ${bps(Math.abs(move)).replace('+', '')}${item.emergency ? ', between meetings' : ''}.`;
  }
  if (item.kind === 'shock') return economyUiConfig.shocks[item.shock ?? ''] ?? 'Markets were unsettled.';
  if (item.kind === 'turningPoint') return item.point === 'peak' ? `The dating committee announced that a recession began after ${item.at ? monthLabel(item.at) : 'the peak'}.` : `The dating committee announced that the recession ended in ${item.at ? monthLabel(item.at) : 'the trough'}.`;
  return 'The Federal Reserve has a new chair.';
}

function Detail({ row, view }: { readonly row: Row; readonly view: EconomyView }) {
  const indicator = INDICATORS.get(row.id);
  const drivers = view.drivers[row.id];
  const first = monthAfter(row.asOf, -(row.history.length - 1));
  const month = change(row.format, row.value, row.monthBefore);
  const year = change(row.format, row.value, row.yearBefore);
  return (
    <Panel title={row.label}>
      <Guidance title="What it is">
        <p>{indicator?.what}</p>
      </Guidance>
      <Guidance title="What it affects">
        <ul>
          {indicator?.affects.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Guidance>
      <Guidance title="What is driving this">
        {drivers && drivers.length > 0 ? (
          <p>{drivenSentence(`The ${row.label.toLowerCase()}`, drivers, row.id === 'unemploymentRate' ? 'points' : 'bps')}</p>
        ) : (
          <p>
            {value(row.format, row.value)} for {monthLabel(row.asOf)}
            {month ? `, ${month.text} over the month` : ''}
            {year ? ` and ${year.text} over the year` : ''}.
          </p>
        )}
        {row.consensus !== null ? <p>The survey expects {value(row.format, row.consensus)} a year from now.</p> : null}
        {row.lagMonths > 0 ? <p className={styles.small}>Published {row.lagMonths === 1 ? 'a month' : `${row.lagMonths} months`} after the month it describes.</p> : null}
      </Guidance>
      <Guidance title="History">
        {row.history.length > 1 ? (
          <TimeSeriesChart label={`${row.label}, as published`} x={monthsFrom(first, row.history.length)} series={[{ label: row.label, slot: 0, values: row.history }]} format={(v) => value(row.format, v)} height={200} />
        ) : (
          <p className={styles.small}>The data the game starts from has no history of this figure. Its chart builds up as months are played.</p>
        )}
      </Guidance>
    </Panel>
  );
}

export function NationalScreen() {
  const answer = useView(async (engine) => ({ view: await engine.economy() }), []);
  const [selected, setSelected] = useState('unemploymentRate');
  const view = answer?.view ?? null;
  const rows = useMemo(
    (): Row[] =>
      (view?.indicators ?? []).map((indicator) => {
        const meta = INDICATORS.get(indicator.id);
        return { ...indicator, label: meta?.label ?? indicator.id, group: GROUP_LABELS.get(meta?.group ?? '') ?? '', format: meta?.format ?? 'number' };
      }),
    [view],
  );
  const tableColumns = useMemo(columns, []);
  if (!answer) return null;
  if (!view) return <Unavailable what="economy" />;
  const row = rows.find((r) => r.id === selected) ?? rows[0];
  const gdp = view.gdp[0];
  return (
    <div className={styles.page}>
      <div className={styles.pair}>
        <Panel title={`The economy as of ${monthLabel(view.month)}`}>
          <Figures>
            {gdp ? (
              <Figure label={`Real GDP growth, ${quarterLabel(gdp.quarter)}, at a yearly rate`} value={share(gdp.growth, { signed: true })}>
                <span>{gdp.final ? 'Final figure' : gdp.estimate === 0 ? 'First estimate' : 'Revised estimate'}</span>
              </Figure>
            ) : (
              <Figure label="Real GDP growth in the first quarter of play" value="Not yet published" />
            )}
            <Figure label="Chance of a recession within a year, by the survey" value={share(view.recessionProbability, { decimals: 0 })} />
            <Figure label="Recession dating" value={view.recessionAnnounced ? 'In a recession' : 'Not in a recession'}>
              <span>As last announced</span>
            </Figure>
          </Figures>
          <p className={styles.small}>{note('published')}</p>
        </Panel>
        <Panel title="Latest developments">
          {view.news.length === 0 ? (
            <p className={styles.muted}>Nothing to report yet. Rate decisions, shocks and recession dates appear here as they happen.</p>
          ) : (
            <ul className={styles.news}>
              {view.news.slice(0, 6).map((item, i) => (
                <li key={i}>
                  <span className={styles.when}>{monthShortLabel(item.when)}</span>
                  <span>{newsLine(item)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <div className={styles.split}>
        <Panel title="Indicators" flush>
          <DataTable label="Economic indicators" rows={rows} columns={tableColumns} rowId={(r) => r.id} selectedId={row?.id ?? null} onSelect={(id) => setSelected(id)} filterPlaceholder="Filter indicators" exportName="economy-indicators" emptyText="No indicator matches the filter." height={TALL_LIST_HEIGHT} />
        </Panel>
        {row ? <Detail row={row} view={view} /> : null}
      </div>
    </div>
  );
}
