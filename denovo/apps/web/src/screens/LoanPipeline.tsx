import { TableScroll } from '../components/TableScroll';
import type { LendingProductView, LendingView } from '@denovo/sim';
import { DataTable, Figure, Figures, Panel, formatMoney, formatPercent, tableHeight, useUi, type DataColumn } from '@denovo/ui';
import { LOAN_FAMILY_NAMES } from '../labels';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import styles from './Markets.module.css';

const money = (v: unknown) => formatMoney(v as number);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const months = (n: number) => (n === 0 ? 'The month it is approved' : n === 1 ? 'A month later' : `${n} months later`);

const COLUMNS: readonly DataColumn<LendingProductView>[] = [
  { id: 'name', header: 'Loan type', value: (row) => row.name, width: 250, hideable: false },
  { id: 'family', header: 'Kind', value: (row) => LOAN_FAMILY_NAMES[row.family], width: 180 },
  { id: 'applications', header: 'Applied, month', kind: 'number', value: (row) => sum(row.applications), format: money, width: 130, description: 'What borrowers asked the bank for in the month just played.' },
  { id: 'approved', header: 'Approved', kind: 'number', value: (row) => sum(row.approved), format: money, width: 110, description: 'What the bank’s standards, terms and tier limits approved of those applications.' },
  { id: 'booked', header: 'Took the loan', kind: 'number', value: (row) => sum(row.booked), format: money, width: 124, description: 'Approvals the borrower accepted. The rest went to another lender or did not borrow.' },
  { id: 'closes', header: 'Closes', value: (row) => months(row.closingMonths), width: 140, description: 'How long after it is approved a loan of this kind is made.' },
  { id: 'closed', header: 'Closed, month', kind: 'number', value: (row) => row.closed, format: money, width: 124, description: 'Loans made in the month just played: those approved earlier whose time had come.' },
  { id: 'next', header: 'Closing next month', kind: 'number', value: (row) => row.pipeline[0] ?? 0, format: money, width: 160 },
  { id: 'later', header: 'Closing later', kind: 'number', value: (row) => sum(row.pipeline.slice(1)), format: money, width: 124 },
  { id: 'waiting', header: 'Waiting on lenders', kind: 'number', value: (row) => row.waiting, format: money, width: 156, description: 'Loans that were due to close and are waiting for the bank’s lenders to get to them.', tone: (v) => ((v as number) > 0 ? 'caution' : undefined) },
  { id: 'waitedOut', header: 'Went elsewhere', kind: 'number', value: (row) => row.waitedOut, format: money, width: 136, description: 'Approved borrowers who gave up waiting in the month just played.', tone: (v) => ((v as number) > 0 ? 'caution' : undefined) },
];

function Pipeline({ view }: { readonly view: LendingView }) {
  const { density } = useUi();
  const products = view.products.filter((p) => p.offered || p.waiting > 0 || sum(p.pipeline) > 0 || p.closed > 0);
  const total = (pick: (p: LendingProductView) => number) => products.reduce((all, p) => all + pick(p), 0);
  const waiting = total((p) => p.waiting);
  const { branches, loanOffices } = view.offices;
  return (
    <div className={styles.page}>
      <Panel title="Pipeline">
        <div className={table.stack}>
          <Figures>
            <Figure label="Applied for in the month" value={formatMoney(total((p) => sum(p.applications)))} />
            <Figure label="Approved" value={formatMoney(total((p) => sum(p.approved)))} />
            <Figure label="Approved and accepted by the borrower" value={formatMoney(total((p) => sum(p.booked)))} />
            <Figure label="Loans closed in the month" value={formatMoney(total((p) => p.closed))} />
            <Figure label="Closing next month" value={formatMoney(total((p) => p.pipeline[0] ?? 0))} />
            <Figure label="Closing later" value={formatMoney(total((p) => sum(p.pipeline.slice(1))))} />
            <Figure label="Waiting on the bank’s lenders" value={formatMoney(waiting)} />
            <Figure label="Went elsewhere in the month" value={formatMoney(total((p) => p.waitedOut))} />
          </Figures>
          <p className={table.muted}>
            A loan is approved on the rate and terms of the month it is applied for. About {formatPercent(view.pullThrough, { kind: 'ratio', decimals: 0 })} of approved borrowers take a loan priced at the market’s rate, more when the bank prices below it. How long a
            loan then takes to close depends on its kind, as set out below. A loan at a fixed rate closes at the rate it was approved at, whatever rates have done since; one at a floating rate closes at the rate of the month it closes in.
          </p>
        </div>
      </Panel>
      <Panel title="What the bank’s lenders can close" flush>
        <TableScroll>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Kind of loan</th>
                <th scope="col">A loan closes</th>
                <th scope="col" className={table.num}>
                  Can close in a month
                </th>
                <th scope="col" className={table.num}>
                  Closed in the month
                </th>
                <th scope="col" className={table.num}>
                  In use
                </th>
                <th scope="col" className={table.num}>
                  Waiting
                </th>
              </tr>
            </thead>
            <tbody>
              {view.capacity.map((entry) => (
                <tr key={entry.family}>
                  <th scope="row">{LOAN_FAMILY_NAMES[entry.family]}</th>
                  <td>{months(view.products.find((p) => p.family === entry.family)?.closingMonths ?? 0)}</td>
                  <td className={table.num}>{formatMoney(entry.perMonth)}</td>
                  <td className={table.num}>{formatMoney(entry.closed)}</td>
                  <td className={table.num}>{entry.perMonth > 0 ? formatPercent(entry.closed / entry.perMonth, { kind: 'ratio', decimals: 0 }) : ''}</td>
                  <td className={table.num}>{formatMoney(entry.waiting)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>
          The bank has {count(branches, 'branch', 'branches')}
          {loanOffices > 0 ? ` and ${count(loanOffices, 'loan production office', 'loan production offices')}` : ''}. Each lender closes so much of a kind of loan in a month; every office keeps lenders for the kinds the bank makes, and the bank hires more as loans wait on them. When more loans come due than
          they can close, the rest wait: {formatPercent(view.falloutPerMonth, { kind: 'ratio', decimals: 0 })} of those waiting go to another lender each month, and after {count(view.patienceMonths, 'month', 'months')} of waiting the rest do. Tighter standards, a
          dearer price or a limit on a credit tier bring fewer loans to close.
        </p>
      </Panel>
      <Panel title="By loan type" flush>
        {products.length === 0 ? (
          <p className={table.note}>The bank offers no loans yet.</p>
        ) : (
          <DataTable
            label="Pipeline by loan type"
            rows={products}
            columns={COLUMNS}
            rowId={(row) => row.id}
            defaultView={{ sort: [{ id: 'booked', desc: true }], hidden: ['family', 'closes'], filter: '' }}
            filterPlaceholder="Filter loan types"
            exportName="loan-pipeline"
            emptyText="No loan type matches the filter."
            height={tableHeight(products.length, density)}
          />
        )}
      </Panel>
    </div>
  );
}

export function LoanPipelineScreen() {
  const view = useView((engine) => engine.lending(), []);
  return view ? <Pipeline view={view} /> : null;
}
