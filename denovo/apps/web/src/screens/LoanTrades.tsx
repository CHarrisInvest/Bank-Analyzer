/** The loan market on Lending > Participations (07_lending_and_credit.md §§10–11, 15; Stage 35, E9): what became of each order the bank signed last month and why, and the loans bought from other banks, each of which can be sold on. */
import type { LoanMarketView, MonthRef, TitleView } from '@denovo/sim';
import { Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { SetAll } from '../components/SetAll';
import { monthNameAt, share, termText } from '../figures';
import { capital, resultText } from './businesses/family/syndications-words';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';


export function OrderResults({ results, month, now }: { readonly results: LoanMarketView['results']; readonly month: number; readonly now: MonthRef }) {
  return (
    <Panel title={`What became of your orders in ${monthNameAt(now, month)}`} flush>
      <TableScroll plain label={`What became of your orders in ${monthNameAt(now, month)}, sideways`}>
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Loan</th>
              <th scope="col">Order</th>
              {['Signed for', 'Done', 'Cash'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
              <th scope="col">What happened</th>
            </tr>
          </thead>
          <tbody>
            {results.map((row, i) => (
              <tr key={i}>
                <th scope="row" className={table.lead}>
                  <div>{capital(row.borrower)}</div>
                  <div className={table.under}>{row.productName}</div>
                </th>
                <td>{row.side === 'buy' ? 'Buy' : 'Sell'}</td>
                <td className={table.num}>{row.asked > 0 ? formatMoney(row.asked) : 'Nothing put on sale'}</td>
                <td className={table.num}>{row.filled > 0 ? formatMoney(row.filled) : 'None'}</td>
                <td className={cx(table.num, table.figure)}>
                  {row.filled > 0 ? formatMoney(row.side === 'buy' ? -row.cash : row.cash) : formatMoney(0)}
                  {row.price === null ? null : <span className={table.under}>{`${share(row.price, 1)} of what is owed`}</span>}
                </td>
                <td className={cx(table.prose, row.reason === 'filled' ? undefined : table.outside)}>
                  {resultText(row)}
                  {row.look > 0 ? ` The look into it cost ${formatMoney(row.look)}.` : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </Panel>
  );
}

export function BoughtLoans({ loans, now, sells, onSell, onFocus }: { readonly loans: readonly TitleView[]; readonly now: MonthRef; readonly sells: (loan: TitleView) => boolean; readonly onSell: (loans: readonly string[], on: boolean) => void; readonly onFocus: () => void }) {
  const open = loans.filter((loan) => loan.price !== null && loan.own > 0);
  return (
    <Panel
      title="Loans bought from other banks"
      flush
      actions={
        open.length > 1 ? (
          <div className={table.bulk} onFocus={onFocus}>
            <SetAll label="Set what is done with every loan bought" placeholder="Set all loans" options={[{ value: 'none', label: 'Keep it' }, { value: 'sell', label: 'Sell it' }]} onSet={(value) => onSell(open.map((loan) => loan.id), value === 'sell')} />
          </div>
        ) : undefined
      }
    >
      <TableScroll plain label="Loans bought from other banks, sideways">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Loan</th>
              <th scope="col">Bought from</th>
              <th scope="col" className={table.num}>
                The bank holds
              </th>
              <th scope="col">How it stands</th>
              <th scope="col">When the month is played</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => (
              <tr key={loan.id} onFocus={onFocus}>
                <th scope="row" className={table.lead}>
                  <div>{capital(loan.borrower)}</div>
                  <div className={table.under}>{`${loan.productName}, at ${formatPercent(loan.rate)}`}</div>
                </th>
                <td className={table.figure}>
                  {loan.seller}
                  <span className={table.under}>{monthNameAt(now, loan.since)}</span>
                </td>
                <td className={cx(table.num, table.figure)} title={formatMoneyFull(loan.own)}>
                  {formatMoney(loan.own)}
                  <span className={table.under}>{`${termText(Math.max(1, Math.round(loan.monthsLeft)))} left`}</span>
                </td>
                <td className={loan.behind ? table.outside : undefined}>{loan.own <= 0 ? 'Written off, still being collected' : loan.behind ? 'Behind' : 'Paying'}</td>
                <td className={table.controls}>
                  {loan.price === null || loan.own <= 0 ? (
                    <span className={table.under}>No one buys it now</span>
                  ) : (
                    <div className={table.stacked}>
                      <Select className={cx(table.select)} aria-label={`${capital(loan.borrower)}, ${loan.seller}, ${formatMoneyFull(loan.own)}: keep or sell`} value={sells(loan) ? 'sell' : 'none'} onValueChange={(value) => onSell([loan.id], value === 'sell')} options={[{ value: 'none', label: 'Keep it' }, { value: 'sell', label: 'Sell it' }]} />
                      <span className={table.under}>{`Investors pay about ${formatMoney(loan.own * loan.price)}. Another bank may bid more`}</span>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className={table.note}>The bank that sold a loan goes on collecting it. What the bank holds is sold whole. The projection holds no other banks: in it, a loan you sell goes to investors, and one that is behind stays.</p>
    </Panel>
  );
}
