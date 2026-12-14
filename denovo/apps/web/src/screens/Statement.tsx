import type { PostingsView, StatementColumn, StatementGrouping, StatementKind, StatementRow, StatementView } from '@denovo/sim';
import { Button, Checkbox, Dialog, DownloadIcon, SegmentedControl, cx, downloadText, formatFiscalYear, formatMoneyFull, formatQuarter, toCsv } from '@denovo/ui';
import { useEffect, useState } from 'react';
import { engine } from '../engine/client';
import { monthName, monthShort } from '../labels';
import { nameOf } from '../names';
import { useGame } from '../state/game';
import { useView } from '../state/use-view';
import styles from './Statement.module.css';

const COLUMNS: Record<StatementGrouping, number> = { month: 6, quarter: 5, year: 5 };
const GROUPINGS = [
  { value: 'month', label: 'Monthly' },
  { value: 'quarter', label: 'Quarterly' },
  { value: 'year', label: 'Annual' },
] as const;
const TITLES: Record<StatementKind, string> = { balanceSheet: 'Balance sheet', incomeStatement: 'Income statement' };

/** Whole dollars, negatives in parentheses, as a printed statement shows them. */
const amount = (value: number) => formatMoneyFull(value, { accounting: true, bare: true, cents: false });

function columnLabel(kind: StatementKind, grouping: StatementGrouping, column: StatementColumn): string {
  if (column.opening) return kind === 'balanceSheet' ? 'At opening' : 'Before opening';
  const date = { year: column.to.year, month: column.to.monthOfYear };
  if (kind === 'balanceSheet' || grouping === 'month') return monthShort(column.to);
  const label = grouping === 'quarter' ? formatQuarter(date) : formatFiscalYear(date);
  if (grouping === 'year' && column.from.monthOfYear !== 1) return `${label}, ${column.to.period - column.from.period + 1} mo`;
  return column.partial ? `${label} to date` : label;
}

const DETAIL_NAMES: Record<string, string> = { product: 'Product', class: 'Security', maturityMonths: 'Months to maturity', tier: 'Credit tier', vintage: 'Month made', designation: 'Designation' };

/** What produced an entry, in a banker's words; a source not listed here is spelled out from its key. */
const SOURCE_NAMES: Record<string, string> = {
  'cash.interestEarned': 'Interest earned on cash at the Federal Reserve',
  'depositInsurance.accrued': 'Deposit insurance assessment accrued',
  'depositInsurance.paid': 'Deposit insurance assessment paid',
  'deposits.certificatesPaidOut': 'Certificates of deposit paid out at maturity',
  'deposits.flows': 'Deposits received and withdrawn',
  'deposits.interestAccrued': 'Deposit interest accrued',
  'deposits.interestPaid': 'Deposit interest paid',
  'funding.borrowed': 'Borrowed overnight',
  'funding.repaid': 'Overnight borrowing repaid',
  'funding.interestPaid': 'Interest paid on overnight borrowing',
  'homeLoanBank.joined': 'Stock bought on joining the Federal Home Loan Bank',
  'homeLoanBank.stockBought': 'Federal Home Loan Bank stock bought',
  'homeLoanBank.stockRedeemed': 'Federal Home Loan Bank stock redeemed',
  'homeLoanBank.dividend': 'Dividend on Federal Home Loan Bank stock',
  'homeLoanBank.advanceTaken': 'Advance taken from the Federal Home Loan Bank',
  'homeLoanBank.advancesRepaid': 'Advances from the Federal Home Loan Bank repaid',
  'homeLoanBank.borrowed': 'Borrowed overnight from the Federal Home Loan Bank',
  'homeLoanBank.repaid': 'Overnight advance repaid',
  'homeLoanBank.interestPaid': 'Interest paid on Federal Home Loan Bank advances',
  'repurchase.borrowed': 'Borrowed under repurchase agreements',
  'repurchase.repaid': 'Repurchase agreements repaid',
  'repurchase.interestPaid': 'Interest paid on repurchase agreements',
  'discountWindow.borrowed': 'Borrowed at the discount window',
  'discountWindow.repaid': 'Discount window borrowing repaid',
  'discountWindow.interestPaid': 'Interest paid at the discount window',
  'fedFundsSold.lent': 'Lent to other banks overnight',
  'fedFundsSold.returned': 'Overnight lending returned',
  'fedFundsSold.interestEarned': 'Interest earned on federal funds sold',
  'deposits.certificatesSold': 'Brokered certificates sold for cash',
  'loans.chargedOff': 'Loans charged off',
  'loans.interestAccrued': 'Loan interest accrued',
  'loans.interestCollected': 'Loan interest collected',
  'loans.originated': 'Loans made',
  'loans.principalRepaid': 'Loan principal repaid',
  'loans.prepaymentPenalties': 'Prepayment penalties collected',
  'loans.provision': 'Provision for credit losses',
  'opening.capitalRaised': 'Capital raised from investors',
  'opening.preOpeningCosts': 'Costs before opening',
  'opex.paid': 'Operating expenses paid',
  'securities.interestAccrued': 'Securities interest accrued',
  'securities.interestCollected': 'Securities interest collected',
  'securities.marked': 'Securities marked to fair value',
  'securities.matured': 'Securities matured',
  'securities.purchased': 'Securities bought',
  'securities.sold': 'Securities sold',
  'securities.principalRepaid': 'Principal repaid on pooled securities',
  'securities.transferred': 'Securities moved to held to maturity',
  'securities.transferAmortized': 'Gain or loss frozen at transfer, amortized',
  'securities.transferReleased': 'Gain or loss frozen at transfer, released',
  'securities.heldToMaturityTainted': 'Held-to-maturity securities made available for sale',
  'tax.current': 'Income tax for the period',
  'tax.deferred': 'Deferred income tax',
  'tax.onOci': 'Tax on unrealized gains and losses on securities and hedges',
  'hedges.settled': 'Hedges: the month’s interest, and premiums taken to income',
  'hedges.marked': 'Hedges marked to fair value',
  'hedges.premiumPaid': 'Premium paid for a cap or a floor',
  'hedges.closed': 'Hedge closed before its end',
  'hedges.collateralPosted': 'Cash posted with the dealer for hedges',
  'hedges.collateralReturned': 'Cash returned by the dealer',
  'hedges.collateralInterest': 'Interest on cash posted for hedges',
  'tax.refund': 'Prior-year income tax refund',
  'tax.paid': 'Income tax paid',
};

function sourceName(source: string): string {
  const known = SOURCE_NAMES[source];
  if (known) return known;
  const words = source
    .split('.')
    .map((part) => part.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())
    .join(': ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

interface Drill {
  readonly row: StatementRow;
  readonly column: StatementColumn;
}

function Postings({ drill, onClose }: { readonly drill: Drill | null; readonly onClose: () => void }) {
  const [view, setView] = useState<PostingsView | null>(null);
  const report = useGame((s) => s.report);
  useEffect(() => {
    setView(null);
    if (!drill?.row.code) return;
    let current = true;
    void engine()
      .postings(drill.row.code, drill.column.from.period, drill.column.to.period)
      .then(
        (next) => {
          if (current) setView(next);
        },
        (error: unknown) => {
          if (!current) return;
          onClose();
          report(`The entries could not be read. ${error instanceof Error ? error.message : ''}`.trim());
        },
      );
    return () => {
      current = false;
    };
    // `onClose` and `report` do not change what is asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drill]);

  const span = drill ? (drill.column.from.period === drill.column.to.period ? monthName(drill.column.to) : `${monthName(drill.column.from)} to ${monthName(drill.column.to)}`) : '';
  const total = view ? view.postings.reduce((sum, p) => sum + p.amount, 0) : 0;
  return (
    <Dialog
      open={drill !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={drill ? `${drill.row.name}, account ${drill.row.code ?? ''}` : ''}
      description={drill?.column.opening ? 'Entries made at opening.' : `Entries posted in ${span}.`}
      width="wide"
      footer={<Button onClick={onClose}>Close</Button>}
    >
      {!view ? (
        <p className={styles.muted}>Reading the ledger</p>
      ) : (
        <>
          {view.monthsNotKept > 0 ? (
            <p className={styles.muted}>
              Individual entries are kept for two years. {view.monthsNotKept === 1 ? 'One month' : `${view.monthsNotKept} months`} of this period {view.monthsNotKept === 1 ? 'is' : 'are'} older than that, so the
              entries below do not add up to the statement figure.
            </p>
          ) : null}
          {view.postings.length === 0 ? (
            <p className={styles.muted}>No entries were posted to this account in the period.</p>
          ) : (
            <div className={styles.postingsScroll}>
              <table className={styles.postings}>
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col">Entry</th>
                    <th scope="col">What it was</th>
                    <th scope="col">Detail</th>
                    <th scope="col" className={styles.num}>
                      Amount, $
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {view.postings.map((p, i) => (
                    <tr key={`${p.entryId}-${i}`}>
                      <td>{p.month.period < 0 ? 'Opening' : monthShort(p.month)}</td>
                      <td>{p.entryId}</td>
                      <td>{sourceName(p.source)}</td>
                      <td>{p.detail.map((d) => `${DETAIL_NAMES[d.key] ?? d.key}: ${nameOf(d.value)}`).join('; ')}</td>
                      <td className={styles.num}>{formatMoneyFull(p.amount, { accounting: true, bare: true })}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={4}>
                      Net change
                    </th>
                    <td className={styles.num}>{formatMoneyFull(total, { accounting: true, bare: true })}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}

function exportCsv(view: StatementView, labels: readonly string[], fileName: string) {
  const rows = view.rows.map((row) => [row.code ?? '', `${'  '.repeat(row.depth)}${row.name}`, ...(row.kind === 'section' ? labels.map(() => null) : row.amounts)]);
  downloadText(fileName, toCsv(['Account', 'Line', ...labels], rows));
}

export function StatementScreen({ kind }: { readonly kind: StatementKind }) {
  const shell = useGame((s) => s.shell);
  const [grouping, setGrouping] = useState<StatementGrouping>('month');
  const [hideEmpty, setHideEmpty] = useState(true);
  const [drill, setDrill] = useState<Drill | null>(null);
  const view = useView((client) => client.statement(kind, grouping, COLUMNS[grouping]), [kind, grouping]);
  if (!shell || !view) return null;
  const labels = view.columns.map((c) => columnLabel(kind, grouping, c));
  const rows = view.rows.filter((row) => !(hideEmpty && row.empty && (row.kind === 'line' || row.kind === 'group')));

  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <SegmentedControl label="Periods shown" value={grouping} onValueChange={setGrouping} options={GROUPINGS} />
        <Checkbox checked={hideEmpty} onCheckedChange={setHideEmpty} label="Hide lines with no balance" />
        <Button variant="quiet" icon={<DownloadIcon size={14} />} className={styles.export} onClick={() => exportCsv(view, labels, `${TITLES[kind].toLowerCase().replace(/ /g, '-')}.csv`)}>
          Export CSV
        </Button>
      </div>
      <div className={styles.sheet}>
        <table className={styles.statement}>
          <caption>
            <span className={styles.bank}>{shell.bankName}</span>
            <span className={styles.title}>{TITLES[kind]}</span>
            <span className={styles.units}>In dollars. Select an amount to see the entries behind it.</span>
          </caption>
          <thead>
            <tr>
              <th scope="col" className={styles.lineHead}>
                <span className="sr-only">Line</span>
              </th>
              {labels.map((label, i) => (
                <th scope="col" key={i} className={styles.num}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className={cx(styles[row.kind])}>
                <th scope="row" style={{ paddingLeft: `calc(var(--pad-x) + ${row.depth} * var(--space-6))` }} colSpan={row.kind === 'section' ? labels.length + 1 : 1}>
                  {row.name}
                </th>
                {row.kind === 'section'
                  ? null
                  : row.amounts.map((value, i) => {
                      const column = view.columns[i] as StatementColumn;
                      return (
                        <td key={i} className={styles.num}>
                          {row.drillable && value !== 0 ? (
                            <button type="button" className={styles.drill} onClick={() => setDrill({ row, column })} aria-label={`${row.name}, ${labels[i] ?? ''}: ${amount(value)}. Show entries`}>
                              {amount(value)}
                            </button>
                          ) : (
                            amount(value)
                          )}
                        </td>
                      );
                    })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Postings drill={drill} onClose={() => setDrill(null)} />
    </div>
  );
}
