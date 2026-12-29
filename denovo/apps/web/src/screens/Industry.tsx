import { TableScroll } from '../components/TableScroll';
import type { PeerFigure, RunsView } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatMoney, formatNumber, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { useMemo } from 'react';
import { useGameData } from '../data/use-game-data';
import type { CompetitorRow } from '../engine/api';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';
import { IndustryCostsPanel } from '../components/IndustryCosts';
import { NOTED } from '../components/noted';
import { LIST_HEIGHT } from '../components/table-room';

interface Row extends CompetitorRow {
  readonly based: string;
}

const rate = (value: number | null) => (value === null ? '' : formatPercent(value));
const ratio = (value: number | null) => (value === null ? '' : formatPercent(value, { kind: 'ratio' }));

const COLUMNS: readonly DataColumn<Row>[] = [
  { id: 'name', header: 'Bank', value: (row) => row.name, width: 260, hideable: false },
  { id: 'based', header: 'Based in', value: (row) => row.based, width: 210 },
  { id: 'assets', header: 'Assets', kind: 'number', value: (row) => row.assets, format: (v) => formatMoney(v as number), width: 112 },
  { id: 'loans', header: 'Loans', kind: 'number', value: (row) => row.loans, format: (v) => formatMoney(v as number), width: 112 },
  { id: 'deposits', header: 'Deposits', kind: 'number', value: (row) => row.deposits, format: (v) => formatMoney(v as number), width: 112 },
  { id: 'grade', header: 'Issuer rating', value: row => row.grade, width: 135 },
  { id: 'placement', header: 'Latest net raise', kind:'number', value: row => row.placement, format:v=>formatMoney(v as number|null),width:155 },
  { id: 'offices', header: 'Offices', kind: 'number', value: (row) => row.offices, width: 92 },
  { id: 'margin', header: 'Net interest margin', kind: 'number', value: (row) => row.netInterestMargin, format: (v) => rate(v as number), width: 160, description: 'Book net interest income for twelve months over average month-end earning assets.' },
  { id: 'return', header: 'Return on assets', kind: 'number', value: (row) => row.returnOnAssets, format: (v) => rate(v as number), width: 144, description: 'Net income over the latest twelve months, over average assets.' },
  { id: 'efficiency', header: 'Efficiency ratio', kind: 'number', value: (row) => row.efficiencyRatio, format: (v) => ratio(v as number | null), width: 136, description: 'Noninterest expense over book net interest income plus noninterest income.' },
  { id: 'equity', header: 'Equity to assets', kind: 'number', value: (row) => row.equityToAssets, format: (v) => ratio(v as number), width: 140 },
  { id: 'loansToDeposits', header: 'Loans to deposits', kind: 'number', value: (row) => row.loansToDeposits, format: (v) => ratio(v as number | null), width: 148 },
  { id: 'chargeOffs', header: 'Net charge-offs', kind: 'number', value: (row) => row.chargeOffRate, format: (v) => rate(v as number), width: 136, description: 'Net losses for twelve months over ending loans. Expected recoveries reduce losses immediately.' },
  { id: 'pastDue', header: '30 to 89 days late', kind: 'number', value: (row) => row.pastDueShare, format: (v) => rate(v as number), width: 156, description: 'Loans 30 to 89 days past due, over loans. Before a month is played, as the bank last reported them.' },
  { id: 'noncurrent', header: 'Noncurrent loans', kind: 'number', value: (row) => row.noncurrentShare, format: (v) => rate(v as number), width: 148, description: 'Loans 90 days late, written down and waiting on their collateral, or not accruing, over loans.' },
  { id: 'standards', header: 'Credit standards', kind: 'number', value: (row) => row.standards, format: (v) => (v as number).toFixed(1), width: 144, description: 'From 1, very loose, to 5, very tight. A bank tightens when lenders everywhere do and when its own losses rise.' },
  { id: 'income', header: 'Net income, a year', kind: 'number', value: (row) => row.netIncome, format: (v) => formatMoney(v as number), width: 156 },
];

function Unavailable() {
  return (
    <Panel title="Industry">
      <p className={table.muted}>This game was started without the other banks, so there is no industry to show. A game founded with the full data set has every bank in it.</p>
    </Panel>
  );
}

export function CompetitorsScreen() {
  const data = useGameData();
  const answer = useView(async (engine) => ({ rows: await engine.competitors() }), []);
  const places = data.status === 'ready' ? data.data.places : null;
  const rows = useMemo((): Row[] => (answer?.rows ? answer.rows.map((row) => ({ ...row, based: places?.[row.hqCounty] ? `${places[row.hqCounty]?.name}, ${places[row.hqCounty]?.state}` : '' })) : []), [answer, places]);
  if (!answer) return null;
  if (!answer.rows) return <Unavailable />;
  const total = (pick: (row: Row) => number) => rows.reduce((sum, row) => sum + pick(row), 0);
  return (
    <div className={styles.page}>
      <Panel title="Every other bank">
        <Figures>
          <Figure label="Banks" value={formatNumber(rows.length)} />
          <Figure label="Assets" value={formatMoney(total((row) => row.assets))} />
          <Figure label="Loans" value={formatMoney(total((row) => row.loans))} />
          <Figure label="Deposits" value={formatMoney(total((row) => row.deposits))} />
          <Figure label="Net income, latest twelve months" value={formatMoney(total((row) => row.netIncome))} />
        </Figures>
      </Panel>
      <Panel title="Banks" flush>
        <DataTable
          label="Banks"
          rows={rows}
          columns={COLUMNS}
          rowId={(row) => String(row.bank)}
          defaultView={{ sort: [{ id: 'assets', desc: true }], hidden: ['loansToDeposits', 'chargeOffs', 'pastDue', 'noncurrent', 'standards', 'income'], filter: '' }}
          filterPlaceholder="Filter by bank or place"
          exportName="banks"
          emptyText="No bank matches the filter."
          height={LIST_HEIGHT}
        />
      </Panel>
      <p className={table.muted}>Book results cover twelve months. Net losses use ending loans and include expected recoveries immediately. Until a year has been played, the months before the game began are as the bank last reported them.</p>
    </div>
  );
}

const FIGURES: readonly { readonly id: PeerFigure; readonly label: string; readonly kind: 'rate' | 'ratio'; readonly note: string }[] = [
  { id: 'netInterestMargin', label: 'Net interest margin', kind: 'rate', note: 'Annualized book net interest income over average month-end earning assets.' },
  { id: 'returnOnAssets', label: 'Return on assets', kind: 'rate', note: 'Annualized income over average month-end assets.' },
  { id: 'efficiencyRatio', label: 'Efficiency ratio', kind: 'ratio', note: 'Noninterest expense over book net interest income plus noninterest income.' },
  { id: 'chargeOffRate', label: 'Net charge-offs over loans', kind: 'rate', note: 'Annualized net losses over ending loans. Peers recognize expected recoveries immediately.' },
  { id: 'noncurrentShare', label: 'Noncurrent loans over loans', kind: 'rate', note: 'Loans 90 days late, written down and waiting on their collateral, or not accruing.' },
  { id: 'equityToAssets', label: 'Equity to assets', kind: 'ratio', note: 'A new bank starts with far more capital than it will keep.' },
  { id: 'loansToDeposits', label: 'Loans to deposits', kind: 'ratio', note: 'How much of its deposits a bank has lent.' },
];

export function PeersScreen() {
  const shell = useGame((s) => s.shell);
  const answer = useView(async (engine) => ({ view: await engine.peers(), costs: await engine.industryCosts() }), []);
  if (!answer) return null;
  const view = answer.view;
  if (!view) return <Unavailable />;
  const show = (kind: 'rate' | 'ratio', value: number | null | undefined) => (value === null || value === undefined ? 'Nothing to measure yet' : kind === 'rate' ? formatPercent(value) : formatPercent(value, { kind: 'ratio' }));
  return (
    <div className={styles.page}>
      <Panel title="Banks of your size">
        <Figures>
          <Figure label="Size group" value={view.group.label} />
          <Figure label="Banks in it today" value={formatNumber(view.group.banks)} />
          <Figure label={`${shell?.bankName ?? 'Your bank'}, assets`} value={formatMoney(view.assets)} />
          <Figure label="Months of your own results" value={view.months === 0 ? 'None yet' : formatNumber(view.months)} />
        </Figures>
      </Panel>
      <Panel title="Where you stand" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Figure</th>
                <th scope="col" className={table.num}>
                  Yours, peer basis
                </th>
                <th scope="col" className={table.num}>
                  Lower quarter
                </th>
                <th scope="col" className={table.num}>
                  Middle bank
                </th>
                <th scope="col" className={table.num}>
                  Upper quarter
                </th>
                <th scope="col">What it is</th>
              </tr>
            </thead>
            <tbody>
              {FIGURES.map((figure) => {
                const range = view.group.figures[figure.id];
                return (
                  <tr key={figure.id}>
                    <th scope="row">{figure.label}</th>
                    <td className={table.num}>{show(figure.kind, view.comparable[figure.id])}</td>
                    <td className={table.num}>{range ? show(figure.kind, range.p25) : ''}</td>
                    <td className={table.num}>{range ? show(figure.kind, range.median) : ''}</td>
                    <td className={table.num}>{range ? show(figure.kind, range.p75) : ''}</td>
                    <td className={table.prose}>{figure.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      </Panel>
      <p className={table.muted}>
        Peers are the banks whose assets put them in the same size group today; a bank that grows moves up a group. A quarter of them are below the lower quarter and a quarter above the upper one. Their figures are their latest twelve months; yours are the months
        you have played, up to twelve. Bank KPIs also show tax-equivalent results and losses over average loans.
      </p>
      {answer.costs ? <IndustryCostsPanel view={answer.costs} mark={view.group.group} /> : null}
    </div>
  );
}

type RunRow = NonNullable<RunsView['otherBanks']>['largest'][number];

const RUN_COLUMNS: readonly DataColumn<RunRow>[] = [
  { id: 'name', header: 'Bank', value: (row) => row.name, width: 260, hideable: false },
  { id: 'deposits', header: 'Deposits', kind: 'number', value: (row) => row.deposits, format: (v) => formatMoney(v as number), width: 120 },
  { id: 'uninsured', header: 'Over the insurance limit', kind: 'number', value: (row) => row.uninsuredShare, format: (v) => ratio(v as number), width: 190 },
  { id: 'score', header: 'Run score', kind: 'number', value: (row) => row.score, format: (v) => (v as number).toFixed(2), width: 110, description: 'What its depositors make of it: how much of their money is uninsured, its capital with its unrealized losses counted, and what it has been losing.' },
  { id: 'months', header: 'Months run on', kind: 'number', value: (row) => row.months, width: 136 },
  { id: 'fled', header: 'Left last month', kind: 'number', value: (row) => row.fled, format: (v) => formatMoney(v as number), width: 140 },
  { id: 'emergency', header: 'Emergency borrowing', kind: 'number', value: (row) => row.emergency, format: (v) => formatMoney(v as number), width: 176, description: 'What it has borrowed beyond what any lender would lend it. A bank that runs out of liquidity is kept open on it, at a penalty rate.' },
];

export function BankRunsScreen() {
  const { density } = useUi();
  const answer = useView(async (engine) => ({ view: await engine.runs() }), []);
  if (!answer) return null;
  const others = answer.view.otherBanks;
  if (!others) return <Unavailable />;
  const { view } = answer;
  return (
    <div className={styles.page}>
      <Panel title="Depositors everywhere">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Alarm among depositors" value={formatPercent(view.alarm, { kind: 'ratio', decimals: 0 })}>
              <span>{view.facility.open ? `The Federal Reserve’s emergency facility is open for ${view.facility.monthsLeft} more ${view.facility.monthsLeft === 1 ? 'month' : 'months'}` : 'No emergency facility is open'}</span>
            </Figure>
            <Figure label="Banks being run on" value={formatNumber(others.running)}>
              <span>{others.running > 0 ? `Holding ${formatMoney(others.runningDeposits)} of deposits; ${formatMoney(others.fled)} left them last month` : `Of ${formatNumber(others.banks)}`}</span>
            </Figure>
            <Figure label="Banks whose depositors are uneasy" value={formatNumber(others.uneasy)} />
            <Figure label="Banks kept open on emergency borrowing" value={formatNumber(others.onEmergency)}>
              <span>{others.onEmergency > 0 ? `Owing ${formatMoney(others.emergencyOwed)}` : ''}</span>
            </Figure>
            <Figure label="Your own run score" value={view.score.toFixed(2)}>
              <span>{`Depositors grow uneasy at ${view.watch}; a run may begin from ${view.threshold}`}</span>
            </Figure>
          </Figures>
          <p className={table.muted}>
            A run at a large bank, or strain in credit markets, alarms depositors everywhere for a few months. The alarm reaches a bank as far as it is like those run on: much of its money over the insurance limit, and losses on its securities. While the emergency
            facility is open, alarm spreads no further and the Federal Reserve lends against securities at what they cost.
          </p>
        </div>
      </Panel>
      <Panel title="Banks run on, or kept open on emergency borrowing" flush>
        {others.largest.length === 0 ? (
          <p className={table.note}>No bank is being run on, and none is on emergency borrowing.</p>
        ) : (
          <DataTable label="Banks run on" rows={others.largest} columns={RUN_COLUMNS} rowId={(row) => String(row.bank)} defaultView={{ sort: [{ id: 'deposits', desc: true }], hidden: [], filter: '' }} toolbar={false} emptyText="No bank matches." height={tableHeight(others.largest.length, density)} />
        )}
        <p className={table.note}>The largest are listed. A bank that runs out of liquidity is counted and kept open on emergency borrowing: no bank is closed for it yet.</p>
      </Panel>
    </div>
  );
}
