import { TableScroll } from '../components/TableScroll';
import type { MarketRow } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatMoney, formatMoneyFull, formatNumber, formatPercent, type DataColumn } from '@denovo/ui';
import { useEffect, useMemo, useState } from 'react';
import { LIST_HEIGHT } from '../components/table-room';
import type { Place } from '../data/assets';
import { useGameData } from '../data/use-game-data';
import type { MarketCountyView } from '../engine/api';
import { CHANNEL_NAMES, HOLDER_KIND_NAMES, SEGMENT_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

interface Row extends MarketRow {
  readonly name: string;
  readonly state: string;
}

const share = (value: number) => formatPercent(value, { kind: 'ratio' });
const offices = (branches: number, loanOffices: number): string => [branches > 0 ? `${branches} ${branches === 1 ? 'branch' : 'branches'}` : '', loanOffices > 0 ? `${loanOffices} loan ${loanOffices === 1 ? 'office' : 'offices'}` : ''].filter((part) => part !== '').join(', ');

const COLUMNS: readonly DataColumn<Row>[] = [
  { id: 'name', header: 'County', value: (row) => row.name, width: 220, hideable: false },
  { id: 'state', header: 'State', value: (row) => row.state, width: 72 },
  { id: 'deposits', header: 'Deposits', kind: 'number', value: (row) => row.deposits, format: (v) => formatMoney(v as number), width: 120, description: 'Deposits held in the county by banks and credit unions, and by banks that gather them there with no office.' },
  { id: 'loans', header: 'Loans', kind: 'number', value: (row) => row.loans, format: (v) => formatMoney(v as number), width: 120, description: 'Loans owed by the county’s households and businesses, to every kind of lender.' },
  { id: 'banks', header: 'Banks', kind: 'number', value: (row) => row.banks, width: 84, description: 'Banks with an office in the county.' },
  { id: 'offices', header: 'Bank offices', kind: 'number', value: (row) => row.offices, width: 116 },
  { id: 'hhi', header: 'Concentration', kind: 'number', value: (row) => row.hhi, format: (v) => formatNumber(v as number, { decimals: 0 }), width: 128, description: 'The Herfindahl-Hirschman index of deposit shares: under 1,000 is a crowded market, over 1,800 one that a few holders dominate.' },
  { id: 'creditUnions', header: 'Credit union share', kind: 'number', value: (row) => row.creditUnionShare, format: (v) => share(v as number), width: 150 },
  { id: 'noOffice', header: 'Held with no office', kind: 'number', value: (row) => row.channelShare, format: (v) => share(v as number), width: 156, description: 'The share of the county’s deposits held by online banks, by corporate deposits booked elsewhere and in custody and brokerage sweeps.' },
  { id: 'yourDeposits', header: 'Your deposits', kind: 'number', value: (row) => row.player?.deposits ?? null, format: (v) => (v === null ? '' : formatMoney(v as number)), width: 128 },
  { id: 'yourShare', header: 'Your share', kind: 'number', value: (row) => row.player?.depositShare ?? null, format: (v) => (v === null ? '' : formatPercent(v as number, { kind: 'ratio', decimals: 2 })), width: 112, description: 'Your bank’s share of the deposits held in the county.' },
  { id: 'yourLoans', header: 'Your loans', kind: 'number', value: (row) => row.player?.loans ?? null, format: (v) => (v === null ? '' : formatMoney(v as number)), width: 116 },
  { id: 'yourOffices', header: 'Your offices', value: (row) => (row.player ? offices(row.player.branches, row.player.loanOffices) || 'Opening' : ''), width: 170 },
];

/** What kind of holder a line of the county's deposits is, in a word or two. */
const holderName = (holder: MarketCountyView['holders'][number]): string => (holder.kind === 'channel' ? (CHANNEL_NAMES[holder.name] ?? holder.name) : holder.name);

/** Holders shown one by one; the rest of a large county's are added together below them. */
const HOLDERS_SHOWN = 12;

export function CountyDetail({ place, view }: { readonly place: Place; readonly view: MarketCountyView }) {
  const shown = view.holders.slice(0, HOLDERS_SHOWN);
  const rest = view.holders.slice(HOLDERS_SHOWN);
  const restDeposits = rest.reduce((total, holder) => total + holder.deposits, 0);
  const yours = view.holders.find((holder) => holder.kind === 'player') ?? null;
  return (
    <div className={styles.detail}>
      <Panel title={`${place.name}, ${place.state}`}>
        <Figures>
          <Figure label="Deposits held" value={formatMoney(view.deposits)} title={formatMoneyFull(view.deposits, { cents: false })} />
          <Figure label="Concentration (HHI)" value={formatNumber(view.hhi, { decimals: 0 })} />
          <Figure label="Holders" value={formatNumber(view.holders.length)} />
          <Figure label="Your share of deposits" value={yours ? formatPercent(yours.share, { kind: 'ratio', decimals: 2 }) : 'No office here'} />
          <Figure label="What households without an account could bring" value={formatMoney(view.unbanked)} />
        </Figures>
      </Panel>
      <Panel title="Who holds the deposits" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Holder</th>
                <th scope="col">Kind</th>
                <th scope="col" className={table.num}>
                  Offices
                </th>
                <th scope="col" className={table.num}>
                  Deposits
                </th>
                <th scope="col" className={table.num}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((holder, i) => (
                <tr key={`${holder.kind}-${holder.name}-${i}`} className={holder.kind === 'player' ? styles.own : undefined}>
                  <th scope="row" className={table.wrap}>
                    {holderName(holder)}
                  </th>
                  <td>{HOLDER_KIND_NAMES[holder.kind]}</td>
                  <td className={table.num}>{holder.kind === 'channel' ? '' : formatNumber(holder.offices)}</td>
                  <td className={table.num} title={formatMoneyFull(holder.deposits, { cents: false })}>
                    {formatMoney(holder.deposits)}
                  </td>
                  <td className={table.num}>{share(holder.share)}</td>
                </tr>
              ))}
              {rest.length > 0 ? (
                <tr>
                  <th scope="row">
                    {formatNumber(rest.length)} smaller {rest.length === 1 ? 'holder' : 'holders'}
                  </th>
                  <td />
                  <td className={table.num}>{formatNumber(rest.reduce((total, holder) => total + holder.offices, 0))}</td>
                  <td className={table.num}>{formatMoney(restDeposits)}</td>
                  <td className={table.num}>{share(view.deposits > 0 ? restDeposits / view.deposits : 0)}</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title="Whose deposits they are" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Customers</th>
                <th scope="col" className={table.num}>
                  Deposits
                </th>
                <th scope="col" className={table.num}>
                  Share
                </th>
              </tr>
            </thead>
            <tbody>
              {view.segments.map((segment) => (
                <tr key={segment.id}>
                  <th scope="row">{SEGMENT_NAMES[segment.id] ?? segment.id}</th>
                  <td className={table.num}>{formatMoney(segment.deposits)}</td>
                  <td className={table.num}>{share(view.deposits > 0 ? segment.deposits / view.deposits : 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <Panel title="Who lends here" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Loans</th>
                <th scope="col" className={table.num}>
                  Owed
                </th>
                <th scope="col" className={table.num}>
                  You
                </th>
                <th scope="col" className={table.num}>
                  Banks here
                </th>
                <th scope="col" className={table.num}>
                  Banks elsewhere
                </th>
                <th scope="col" className={table.num}>
                  Credit unions
                </th>
                <th scope="col" className={table.num}>
                  Others
                </th>
              </tr>
            </thead>
            <tbody>
              {view.loans.map((market) => (
                <tr key={market.id} title={market.largest ? `Largest local lender: ${market.largest.name}, ${share(market.largest.share)}` : undefined}>
                  <th scope="row" className={table.wrap}>
                    {market.label}
                  </th>
                  <td className={table.num}>{formatMoney(market.stock)}</td>
                  <td className={table.num}>{market.player > 0 ? formatPercent(market.player, { kind: 'ratio', decimals: 2 }) : ''}</td>
                  <td className={table.num}>{share(market.localBanks)}</td>
                  <td className={table.num}>{share(market.remoteBanks)}</td>
                  <td className={table.num}>{share(market.creditUnions)}</td>
                  <td className={table.num}>{share(market.other)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <p className={table.muted}>Others are lenders that are not banks or credit unions: finance companies, mortgage companies, insurers and the government agencies. Banks elsewhere lend here with no office in the county.</p>
    </div>
  );
}

export function MarketsScreen() {
  const data = useGameData();
  const shell = useGame((s) => s.shell);
  const answer = useView(async (engine) => ({ rows: await engine.markets() }), []);
  const places = data.status === 'ready' ? data.data.places : null;
  const [selected, setSelected] = useState<number | null>(null);
  // The bank's home county is where the reader starts.
  const home = useMemo(() => (places && shell ? places.findIndex((place) => place.name === shell.countyName && place.state === shell.homeState) : -1), [places, shell]);
  useEffect(() => {
    if (selected === null && home >= 0) setSelected(home);
  }, [home, selected]);
  const index = selected ?? (home >= 0 ? home : 0);
  const detail = useView(async (engine) => ({ view: await engine.marketCounty(index) }), [index]);
  const rows = useMemo((): Row[] => (places && answer?.rows ? answer.rows.map((row) => ({ ...row, name: places[row.county]?.name ?? '', state: places[row.county]?.state ?? '' })) : []), [places, answer]);
  if (data.status === 'failed') {
    return (
      <Panel title="Markets">
        <p className={table.muted}>The list of counties could not be read. {data.message}</p>
      </Panel>
    );
  }
  if (!answer || !places) return null;
  if (!answer.rows) {
    return (
      <Panel title="Markets">
        <p className={table.muted}>This game was started without the other banks and the county markets, so there are no markets to show. A game founded with the full data set has every county’s.</p>
      </Panel>
    );
  }
  const yours = rows.filter((row) => row.player);
  const place = places[index];
  return (
    <div className={styles.page}>
      <Panel title="Your markets">
        <Figures>
          <Figure label="Counties you are in" value={formatNumber(yours.length)} />
          <Figure label="Deposits held in them, all holders" value={formatMoney(yours.reduce((total, row) => total + row.deposits, 0))} />
          <Figure label="Your deposits" value={formatMoney(yours.reduce((total, row) => total + (row.player?.deposits ?? 0), 0))} />
          <Figure label="Your loans" value={formatMoney(yours.reduce((total, row) => total + (row.player?.loans ?? 0), 0))} />
          <Figure label="Counties in all" value={formatNumber(rows.length)} />
        </Figures>
      </Panel>
      <Panel title="Counties" flush>
        <DataTable
          label="County markets"
          rows={rows}
          columns={COLUMNS}
          rowId={(row) => String(row.county)}
          selectedId={String(index)}
          onSelect={(_, row) => setSelected(row.county)}
          defaultView={{ sort: [{ id: 'deposits', desc: true }], hidden: ['offices', 'noOffice', 'yourLoans'], filter: '' }}
          filterPlaceholder="Filter by county or state"
          exportName="county-markets"
          emptyText="No county matches the filter."
          height={LIST_HEIGHT}
        />
      </Panel>
      {place && detail?.view ? <CountyDetail place={place} view={detail.view} /> : null}
    </div>
  );
}
