import type { CountyEconomy, CountyVariable, Driver, RegionalTable } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatCount, formatMoney, formatNumber, type DataColumn } from '@denovo/ui';
import { useEffect, useMemo, useState } from 'react';
import type { Place } from '../../data/assets';
import { useGameData } from '../../data/use-game-data';
import { useGame } from '../../state/game';
import { useView } from '../../state/use-view';
import styles from './Economy.module.css';
import { Guidance, Unavailable, note, plain, points, rate, share } from './shared';

interface Row {
  readonly index: number;
  readonly name: string;
  readonly state: string;
}

const SECTOR_NAMES: Record<string, string> = {
  energy: 'energy and mining',
  agriculture: 'agriculture',
  manufacturing: 'manufacturing',
  tourism: 'tourism and leisure',
  techFinance: 'technology and finance',
  government: 'government',
  healthEducation: 'health care and education',
};
const DRIVER_SERIES: Record<string, string> = { oilPrice: 'Oil prices', farmPriceIndex: 'Farm prices', businessInvestmentGrowth: 'Business investment', consumerSpending: 'Consumer spending', equityIndex: 'Share prices' };
const SOURCE_TEXT: Record<string, string> = {
  reported: 'its own history',
  split: 'its own history, published for a group of counties',
  metro: 'its metro area, because its own history is incomplete',
  state: 'its state, because its own history is incomplete',
  national: 'the nation, because no history covers it',
  assumed: 'figures entered by hand',
};

function columns(table: RegionalTable): DataColumn<Row>[] {
  const growth = (id: keyof RegionalTable['change'], header: string, description: string): DataColumn<Row> => ({
    id,
    header,
    unit: '%',
    kind: 'number',
    width: id === 'commercialRealEstate' ? 190 : 136,
    description,
    value: (row) => table.change[id][row.index] ?? null,
    format: (v) => (typeof v === 'number' ? share(v, { signed: true }).replace('%', '') : '—'),
  });
  return [
    { id: 'name', header: 'County', value: (row) => row.name, width: 230, hideable: false },
    { id: 'state', header: 'State', value: (row) => row.state, width: 76 },
    { id: 'unemployment', header: 'Unemployment', unit: '%', kind: 'number', width: 152, value: (row) => table.unemployment[row.index] ?? null, format: (v) => (typeof v === 'number' ? (v * 100).toFixed(1) : '—'), description: 'The unemployment rate, with the season taken out.' },
    { id: 'unemploymentChange', header: 'Change', unit: 'pts', kind: 'number', width: 104, value: (row) => table.unemploymentChange[row.index] ?? null, format: (v) => (typeof v === 'number' ? points(v, 1).replace(' pts', '') : '—'), description: 'Change in the unemployment rate over twelve months, in percentage points.' },
    growth('housePrices', 'House prices', 'Change in house prices over twelve months.'),
    growth('income', 'Income', 'Change in total personal income over twelve months.'),
    growth('employment', 'Employment', 'Change in the number of people at work over twelve months.'),
    growth('population', 'Population', 'Change in population over twelve months.'),
    growth('commercialRealEstate', 'Commercial property', 'Change in commercial property prices over twelve months.'),
    growth('deposits', 'Deposits', 'Change in deposits held in the county over twelve months.'),
    { id: 'people', header: 'People', kind: 'number', width: 104, value: (row) => table.population[row.index] ?? null, format: (v) => formatCount(v as number) },
    { id: 'incomePerHead', header: 'Income a head', unit: '$', kind: 'number', width: 128, value: (row) => table.incomePerHead[row.index] ?? null, format: (v) => (typeof v === 'number' ? formatMoney(v, { bare: true }) : '—') },
  ];
}

const VARIABLE_NAMES: Record<CountyVariable['id'], { readonly subject: string; readonly national: string }> = {
  unemployment: { subject: 'Unemployment', national: 'the national rate' },
  income: { subject: 'Income growth this month, at a yearly rate,', national: 'national income growth' },
  housePrices: { subject: 'House price growth this month, at a yearly rate,', national: 'national house price growth' },
};

function driverText(driver: Driver, variable: CountyVariable): string {
  const amount = points(driver.amount);
  if (driver.kind === 'national') return `${amount} from ${VARIABLE_NAMES[variable.id].national} (${rate(variable.national)}) at this county's response of ${plain(variable.response, 2)}`;
  if (driver.kind === 'sector') return `${amount} from ${SECTOR_NAMES[driver.sector ?? ''] ?? driver.sector}`;
  if (driver.kind === 'area') return `${amount} shared with its area`;
  return `${amount} of its own`;
}

function CountyDetail({ place, view }: { readonly place: Place; readonly view: CountyEconomy }) {
  return (
    <Panel title={`${place.name}, ${place.state}`}>
      <Figures>
        <Figure label="Area" value={place.area ?? `Rest of ${place.stateName}`} />
        <Figure label="Population" value={formatCount(view.population)} />
        <Figure label="People at work" value={formatCount(view.employment)} />
        <Figure label="Personal income a year" value={formatMoney(view.personalIncome)} />
        <Figure label="House prices, start of play = 100" value={plain(view.housePriceIndex)} />
      </Figures>
      <Guidance title="What is driving this">
        {view.variables.map((variable) => (
          <div key={variable.id}>
            <p>
              {VARIABLE_NAMES[variable.id].subject} is {rate(variable.value, variable.id === 'unemployment' ? 1 : 1)}:
            </p>
            <ul>
              {variable.drivers
                .filter((driver, i) => i === 0 || Math.abs(driver.amount) >= 0.0002)
                .slice(0, 4)
                .map((driver, i) => (
                  <li key={i}>{driverText(driver, variable)}</li>
                ))}
            </ul>
            <p className={styles.small}>
              The response rests {variable.ownWeight >= 0.5 ? 'mostly' : variable.ownWeight > 0 ? 'partly' : 'wholly'} on {variable.ownWeight > 0 && variable.ownWeight < 0.5 ? `its area and ${SOURCE_TEXT[variable.source] ?? variable.source}` : (SOURCE_TEXT[variable.source] ?? variable.source)}.
            </p>
          </div>
        ))}
      </Guidance>
      <Guidance title="What the county lives on">
        <div className={styles.scroll}>
          <table className={styles.ledger}>
            <thead>
              <tr>
                <th scope="col">Share of output</th>
                <th scope="col">County</th>
                <th scope="col">Nation</th>
                <th scope="col">Driver now</th>
              </tr>
            </thead>
            <tbody>
              {view.sectors.map((sector) => (
                <tr key={sector.id}>
                  <th scope="row">{sector.label}</th>
                  <td>{share(sector.share)}</td>
                  <td>{share(sector.nationalShare)}</td>
                  <td className={styles.text}>{sector.driver === null ? 'Steady' : `${DRIVER_SERIES[sector.driverSeries ?? ''] ?? sector.driverSeries}: ${Math.abs(sector.driver) < 0.25 ? 'about normal' : `${plain(Math.abs(sector.driver))} deviations ${sector.driver > 0 ? 'above' : 'below'} normal`}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Guidance>
      <Guidance title="How to read this">
        <p>{note('regional')}</p>
        <p className={styles.small}>{note('regionalSource')}</p>
      </Guidance>
    </Panel>
  );
}

export function RegionalScreen() {
  const data = useGameData();
  const shell = useGame((s) => s.shell);
  const answer = useView(async (engine) => ({ table: await engine.regional() }), []);
  const places = data.status === 'ready' ? data.data.places : null;
  const [selected, setSelected] = useState<number | null>(null);
  // The bank's home county is where the reader starts.
  const home = useMemo(() => (places && shell ? places.findIndex((place) => place.name === shell.countyName && place.state === shell.homeState) : -1), [places, shell]);
  useEffect(() => {
    if (selected === null && home >= 0) setSelected(home);
  }, [home, selected]);
  const index = selected ?? (home >= 0 ? home : 0);
  const detail = useView(async (engine) => ({ view: await engine.county(index) }), [index]);
  const table = answer?.table ?? null;
  const rows = useMemo((): Row[] => (places && table ? places.slice(0, table.count).map((place, i) => ({ index: i, name: place.name, state: place.state })) : []), [places, table]);
  const tableColumns = useMemo(() => (table ? columns(table) : []), [table]);
  if (data.status === 'failed') return <Unavailable what="counties" />;
  if (!answer || !places) return null;
  if (!table) return <Unavailable what="counties" />;
  const place = places[index];
  return (
    <div className={styles.page}>
      <Panel title="The nation, from its counties">
        <Figures>
          <Figure label="Unemployment rate, counties weighted by labor force" value={rate(table.nation.unemployment, 1)} />
          <Figure label="Population" value={formatCount(table.nation.population)}>
            <span>Growing {share(table.nation.populationGrowth, { decimals: 2 })} a year</span>
          </Figure>
          <Figure label="Counties and county equivalents" value={formatNumber(table.count)} />
        </Figures>
      </Panel>
      <div className={styles.split}>
        <Panel title="Counties" flush>
          <div className={styles.tableBox}>
            <DataTable
              label="County economies"
              rows={rows}
              columns={tableColumns}
              rowId={(row) => String(row.index)}
              selectedId={String(index)}
              onSelect={(_, row) => setSelected(row.index)}
              defaultView={{ sort: [{ id: 'people', desc: true }], hidden: ['commercialRealEstate', 'deposits', 'incomePerHead'], filter: '' }}
              filterPlaceholder="Filter by county or state"
              exportName="county-economies"
              emptyText="No county matches the filter."
              height="100%"
            />
          </div>
        </Panel>
        {place && detail?.view ? <CountyDetail place={place} view={detail.view} /> : null}
      </div>
    </div>
  );
}
