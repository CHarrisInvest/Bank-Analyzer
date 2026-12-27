import type { CountyHazards, DisasterTable } from '@denovo/sim';
import { ColumnChart, DataTable, Field, Panel, Select, formatNumber, type DataColumn } from '@denovo/ui';
import { useEffect, useMemo, useState } from 'react';
import type { Place } from '../../data/assets';
import { useGameData } from '../../data/use-game-data';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { hazardName } from './hazards';
import { TableScroll } from '../../components/TableScroll';
import { Storms } from './Storms';
import { Guidance, MONTH_NAMES, Unavailable, note, share } from './shared';

interface Row {
  readonly index: number;
  readonly name: string;
  readonly state: string;
}

/** A chance: under a tenth of a percent is said so, not rounded to nothing. */
const chance = (value: number | null | undefined) => (value === null || value === undefined ? '—' : value > 0 && value < 0.001 ? 'Under 0.1%' : share(value));
const chanceCell = (v: unknown) => (typeof v === 'number' ? chance(v).replace('%', '') : '—');

function columns(table: DisasterTable, month: string): DataColumn<Row>[] {
  return [
    { id: 'name', header: 'County', value: (row) => row.name, width: 230, hideable: false },
    { id: 'state', header: 'State', value: (row) => row.state, width: 76 },
    { id: 'anyMonth', header: 'Any hazard', unit: '%', kind: 'number', width: 132, value: (row) => table.anyMonth[row.index] ?? null, format: chanceCell, description: `The chance of at least one damaging event of any kind in ${month}.` },
    { id: 'anyYear', header: 'In a year', unit: '%', kind: 'number', width: 120, value: (row) => table.anyYear[row.index] ?? null, format: chanceCell, description: 'The chance of at least one damaging event of any kind within a year.' },
    ...table.hazards.map(
      (hazard): DataColumn<Row> => ({
        id: hazard.id,
        header: hazardName(hazard.id),
        unit: '%',
        kind: 'number',
        width: hazard.id === 'coastalFlood' || hazard.id === 'inlandFlood' || hazard.id === 'winterWeather' ? 164 : 124,
        value: (row) => hazard.month[row.index] ?? null,
        format: chanceCell,
        description: `The chance of a damaging ${hazardName(hazard.id).toLowerCase()} event in ${month}.`,
      }),
    ),
  ];
}

function CountyDetail({ place, view, monthOfYear }: { readonly place: Place; readonly view: CountyHazards; readonly monthOfYear: number }) {
  const ranked = [...view.hazards].sort((a, b) => b.year - a.year);
  const [hazardId, setHazardId] = useState(ranked[0]?.id ?? 'hurricane');
  // A new county starts on its own largest hazard.
  useEffect(() => setHazardId(ranked[0]?.id ?? 'hurricane'), [view.county]); // eslint-disable-line react-hooks/exhaustive-deps
  const hazard = view.hazards.find((h) => h.id === hazardId) ?? ranked[0];
  return (
    <Panel title={`${place.name}, ${place.state}`}>
      <TableScroll plain label="Hazards of the county, sideways">
        <table className={styles.ledger}>
          <thead>
            <tr>
              <th scope="col">Hazard</th>
              <th scope="col">Events a year</th>
              <th scope="col">Damaging</th>
              <th scope="col">Chance in a year</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((h) => (
              <tr key={h.id}>
                <th scope="row">{hazardName(h.id)}</th>
                <td>{formatNumber(h.eventsPerYear, { decimals: 2 })}</td>
                <td>{formatNumber(h.damagingPerYear, { decimals: 2 })}</td>
                <td>{chance(h.year)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      {hazard ? (
        <Guidance title="Through the year">
          <Field label="Hazard">{(props) => <Select {...props} value={hazard.id} onValueChange={setHazardId} options={view.hazards.map((h) => ({ value: h.id, label: hazardName(h.id) }))} />}</Field>
          <ColumnChart
            label={`Chance of a damaging ${hazardName(hazard.id).toLowerCase()} event in ${place.name} by month`}
            categories={MONTH_NAMES.map((name) => name.slice(0, 3))}
            values={hazard.byMonth}
            current={monthOfYear - 1}
            xHeader="Month"
            valueHeader="Chance of a damaging event"
            format={(v) => chance(v)}
            height={190}
            note={`Season: ${hazard.season}. Expected loss a year: ${share(hazard.lossRate, { decimals: 2 })} of the value of the county's buildings.`}
          />
        </Guidance>
      ) : null}
      <Guidance title="How to read this">
        <p>{note('disasters')}</p>
        <p className={styles.small}>
          {note('disasterSource')} {view.source === 'assumed' ? 'This market uses those hand-entered figures.' : view.source === 'reported' ? '' : 'This county is not rated by the index and uses an estimate.'}
        </p>
      </Guidance>
    </Panel>
  );
}

export function DisastersScreen() {
  const data = useGameData();
  const shell = useGame((s) => s.shell);
  const places = data.status === 'ready' ? data.data.places : null;
  const [monthOfYear, setMonthOfYear] = useState<number | null>(null);
  const month = monthOfYear ?? shell?.month.monthOfYear ?? 1;
  const answer = useView(async (engine) => ({ table: await engine.disasters(month) }), [month]);
  const struck = useView(async (engine) => ({ shocks: await engine.shocks(), partnerships: await engine.partnerships(), network: await engine.network() }), []);
  const [selected, setSelected] = useState<number | null>(null);
  const home = useMemo(() => (places && shell ? places.findIndex((place) => place.name === shell.countyName && place.state === shell.homeState) : -1), [places, shell]);
  const index = selected ?? (home >= 0 ? home : 0);
  const detail = useView(async (engine) => ({ view: await engine.countyHazards(index) }), [index]);
  const table = answer?.table ?? null;
  const monthName = MONTH_NAMES[month - 1] ?? '';
  const rows = useMemo((): Row[] => (places && table ? places.slice(0, table.count).map((place, i) => ({ index: i, name: place.name, state: place.state })) : []), [places, table]);
  const tableColumns = useMemo(() => (table ? columns(table, monthName) : []), [table, monthName]);
  if (data.status === 'failed') return <Unavailable what="counties" />;
  if (!answer || !places) return null;
  if (!table) return <Unavailable what="counties" />;
  const place = places[index];
  return (
    <div className={styles.page}>
      {struck && shell ? <Storms shocks={struck.shocks} partnerships={struck.partnerships} offices={struck.network?.offices ?? []} places={places} now={shell.month} /> : null}
      <div className={styles.controls}>
        <Field label="Month">{(props) => <Select {...props} value={String(month)} onValueChange={(value) => setMonthOfYear(Number(value))} options={MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))} />}</Field>
        <p className={styles.small}>The month about to be played is {MONTH_NAMES[(shell?.month.monthOfYear ?? 1) - 1]}.</p>
      </div>
      <div className={styles.split}>
        <Panel title={`Across the country in ${monthName}`}>
          <div className={styles.scroll}>
            <table className={styles.ledger}>
              <thead>
                <tr>
                  <th scope="col">Hazard</th>
                  <th scope="col">Counties in season</th>
                  <th scope="col">Damaging events expected</th>
                </tr>
              </thead>
              <tbody>
                {table.hazards.map((hazard) => (
                  <tr key={hazard.id}>
                    <th scope="row">{hazardName(hazard.id)}</th>
                    <td>{formatNumber(hazard.countiesInSeason)}</td>
                    <td>{formatNumber(hazard.expectedEvents, { decimals: 1 })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel title="What counts as a disaster">
          <p className={styles.prose}>
            A damaging event costs at least {share(table.damagingLossShare, { decimals: 2 })} of the value of a county's buildings. The federal risk index counts events of any size, most of them small; the chances here are for the damaging ones only.
          </p>
          <p className={styles.warning}>These are odds. When one strikes a county where the bank has an office, the month’s alerts say so, and what it still does is told at the top of this page.</p>
        </Panel>
      </div>
      <div className={styles.split}>
        <Panel title={`Chance of a damaging event by county, ${monthName}`} flush>
          <div className={styles.tableBox}>
            <DataTable
              label="Disaster chances by county"
              rows={rows}
              columns={tableColumns}
              rowId={(row) => String(row.index)}
              selectedId={String(index)}
              onSelect={(_, row) => setSelected(row.index)}
              defaultView={{ sort: [{ id: 'anyMonth', desc: true }], hidden: ['hail', 'winterWeather', 'coastalFlood'], filter: '' }}
              filterPlaceholder="Filter by county or state"
              exportName="disaster-chances"
              emptyText="No county matches the filter."
              height="100%"
            />
          </div>
        </Panel>
        {place && detail?.view ? <CountyDetail place={place} view={detail.view} monthOfYear={month} /> : null}
      </div>
    </div>
  );
}
