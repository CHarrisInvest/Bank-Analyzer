import type { DecisionPatch, LoanSalesView, MortgageSaleView, NoteSaleView, PoolSaleView } from '@denovo/sim';
import { Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { useGame } from '../state/game';
import { useImpact } from '../state/use-impact';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const TOPICS = {
  loanSales: 'Selling loans',
  mortgageSales: 'Mortgages made to be sold',
  poolSales: 'Selling loans from the portfolio',
  noteSales: 'Selling loans in default',
} as const;

/** The shares of a product's new mortgages that can be made for sale, and of a pool that can be sold. */
const MADE_FOR_SALE = [0, 0.25, 0.5, 0.75, 1] as const;
const POOL_SHARES = [0, 0.1, 0.25, 0.5, 1] as const;
const NOTE_SHARES = [0, 0.5, 1] as const;

const share = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 0 });
/** A price as a share of what is owed: 1.0073 as "100.73%". */
const price = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 2 });
const points = (value: number) => formatPercent(value, { kind: 'ratio', decimals: 2 });
/** A gain or a loss, or nothing where there was neither. */
const gainText = (value: number) => (Math.abs(value) < 0.5 ? formatMoney(0) : `${formatMoney(Math.abs(value))} ${value > 0 ? 'gain' : 'loss'}`);
/** What a sale gains or loses against what is owed, as the end of a sentence; nothing where it is neither. */
const against = (value: number) => (Math.abs(value) < 0.5 ? '' : `, a ${value > 0 ? 'gain' : 'loss'} of ${formatMoney(Math.abs(value))}`);
const madeLabel = (value: number) => (value === 0 ? 'Keep them all' : value === 1 ? 'Make them all to be sold' : `Make ${share(value)} to be sold`);
const sellLabel = (value: number) => (value === 0 ? 'Sell none' : value === 1 ? 'Sell them all' : `Sell ${share(value)}`);
/** The choices of a list, with the share in force added where it is not one of them. */
const choices = (standard: readonly number[], current: number, label: (value: number) => string) => [...new Set([...standard, current])].sort((a, b) => a - b).map((value) => ({ value: String(value), label: label(value) }));

interface Draft {
  /** By loan type id: the share chosen here and not yet applied. */
  readonly made: Readonly<Record<string, number>>;
  readonly pools: Readonly<Record<string, number>>;
  readonly notes: Readonly<Record<string, number>>;
}
const EMPTY: Draft = { made: {}, pools: {}, notes: {} };

function Editor({ view }: { readonly view: LoanSalesView }) {
  const submit = useGame((s) => s.submit);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [topic, setTopic] = useState<keyof typeof TOPICS>('loanSales');
  const { totals, market } = view;
  const madeOf = (product: MortgageSaleView) => draft.made[product.id] ?? product.share;
  const poolOf = (product: PoolSaleView) => draft.pools[product.id] ?? product.queued;
  const noteOf = (product: NoteSaleView) => draft.notes[product.id] ?? product.queued;

  const patch = useMemo<DecisionPatch | null>(() => {
    const mortgageShare: Record<string, number> = {};
    for (const product of view.mortgages) {
      const chosen = draft.made[product.id];
      if (chosen !== undefined && chosen !== product.share) mortgageShare[product.id] = chosen;
    }
    // The queue is sent whole: every sale that is to be made when the month is played.
    const queueChanged = view.pools.some((product) => (draft.pools[product.id] ?? product.queued) !== product.queued) || view.notes.some((product) => (draft.notes[product.id] ?? product.queued) !== product.queued);
    const next: { loanSales?: { mortgageShare: Record<string, number> }; poolSales?: { product: string; share: number; kind: 'paying' | 'defaulted' }[] } = {};
    if (Object.keys(mortgageShare).length > 0) next.loanSales = { mortgageShare };
    if (queueChanged) {
      next.poolSales = [
        ...view.pools.flatMap((product) => ((draft.pools[product.id] ?? product.queued) > 0 ? [{ product: product.id, share: draft.pools[product.id] ?? product.queued, kind: 'paying' as const }] : [])),
        ...view.notes.flatMap((product) => ((draft.notes[product.id] ?? product.queued) > 0 ? [{ product: product.id, share: draft.notes[product.id] ?? product.queued, kind: 'defaulted' as const }] : [])),
      ];
    }
    return Object.keys(next).length > 0 ? next : null;
  }, [draft, view.mortgages, view.pools, view.notes]);
  const impact = useImpact(patch);
  const offered = view.mortgages.filter((product) => product.offered || product.owed > 0);

  return (
    <DecisionPage
      topic={topic}
      topicLabel={TOPICS[topic]}
      impact={impact}
      dirty={patch !== null}
      applyLabel="Set loan sales"
      onApply={() => {
        if (patch) void submit(patch).then((result) => (result.ok ? setDraft(EMPTY) : undefined));
      }}
      onReset={() => setDraft(EMPTY)}
    >
      <Panel title="Loans sold and held for sale">
        <div className={table.stack}>
          <Figures>
            <Figure label="Loans held for sale" value={formatMoney(totals.heldForSale)} title={formatMoneyFull(totals.heldForSale)} />
            <Figure label="Mortgages made for sale last month" value={formatMoney(totals.made)} />
            <Figure label="Mortgages sold last month" value={totals.sold > 0 ? `${formatMoney(totals.sold)} (${gainText(totals.gain)}, and ${formatMoney(totals.commission)} of commissions)` : formatMoney(0)} />
            <Figure label="Sold from the portfolio last month" value={totals.poolSold > 0 ? `${formatMoney(totals.poolSold)} (${gainText(totals.poolGain)})` : formatMoney(0)} />
            <Figure label="Loans in default sold last month" value={totals.noteSold > 0 ? `${formatMoney(totals.noteSold)} (${formatMoney(totals.noteChargedOff)} charged off)` : formatMoney(0)} />
            <Figure label="What buyers pay over what is owed on a 30-year mortgage" value={`${points(market.margin)} today, ${points(market.ordinaryMargin)} when rates are steady`} />
          </Figures>
          <p className={table.muted}>
            A mortgage made to be sold is held for a month and then sold with its servicing. The buyer pays what is owed and a margin on top, which runs from {points(market.lowestMargin)} when rates have risen to {points(market.highestMargin)} when they have fallen and lenders
            are busy. Selling costs {points(market.commission)} of the loan in commissions. A loan is priced a month or two before it is sold: if rates rise in between, it sells for less.
            {market.stress > 1.005 ? ` Credit markets are strained: buyers are taking ${share(market.stress - 1)} more off every loan than they ordinarily do.` : ''}
          </p>
        </div>
      </Panel>

      <Panel title="Mortgages made to be sold" flush>
        {offered.length === 0 ? (
          <p className={table.note}>The bank offers no mortgage that buyers take. Thirty-year and fifteen-year fixed mortgages, and FHA and VA mortgages, can be made to be sold: add them under Products.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col">Of its new loans</th>
                  <th scope="col" className={table.num}>
                    A buyer pays today
                  </th>
                  <th scope="col" className={table.num}>
                    Held for sale
                  </th>
                  <th scope="col" className={table.num}>
                    Sold last month
                  </th>
                </tr>
              </thead>
              <tbody>
                {offered.map((product) => (
                  <tr key={product.id} onFocus={() => setTopic('mortgageSales')}>
                    <th scope="row" className={table.lead}>
                      {product.name}
                    </th>
                    <td className={table.controls}>
                      <div className={table.stacked}>
                        <Select
                          className={cx(table.select)}
                          aria-label={`${product.name}: share made to be sold`}
                          value={String(madeOf(product))}
                          onValueChange={(value) => setDraft((d) => ({ ...d, made: { ...d.made, [product.id]: Number(value) } }))}
                          options={choices(MADE_FOR_SALE, product.share, madeLabel)}
                        />
                        <span className={table.under}>{product.tiers < 5 ? `Buyers take the ${String(product.tiers)} strongest credit tiers; the weakest stays with the bank` : 'Buyers take every credit tier'}</span>
                      </div>
                    </td>
                    <td className={cx(table.num, table.figure)}>
                      {price(product.price)}
                      <span className={table.under}>of what is owed</span>
                    </td>
                    <td className={table.num} title={product.owed > 0 ? `${formatMoneyFull(product.owed)} owed on them.` : undefined}>
                      {formatMoney(product.carried)}
                    </td>
                    <td className={cx(table.num, table.figure)} title={product.month.marked !== 0 ? `Loans still held were written ${product.month.marked > 0 ? 'down' : 'up'} by ${formatMoney(Math.abs(product.month.marked))}.` : undefined}>
                      {formatMoney(product.month.sold)}
                      {product.month.sold > 0 || product.month.marked !== 0 ? <span className={table.under}>{gainText(product.month.gain - product.month.marked)}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>What a buyer pays is a share of what is owed on a loan made today at the bank’s rate. The fee the bank takes on the loan comes into the gain when it is sold. A change applies to loans that close from the coming month.</p>
      </Panel>

      <Panel title="Sell loans from the portfolio" flush>
        {view.pools.length === 0 ? (
          <p className={table.note}>The bank has no paying loans to sell yet.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col" className={table.num}>
                    Can be sold
                  </th>
                  <th scope="col" className={table.num}>
                    Their rate
                  </th>
                  <th scope="col" className={table.num}>
                    A buyer pays today
                  </th>
                  <th scope="col">When the month is played</th>
                </tr>
              </thead>
              <tbody>
                {view.pools.map((product) => {
                  const chosen = poolOf(product);
                  const amount = product.sellable * chosen;
                  return (
                    <tr key={product.id} onFocus={() => setTopic('poolSales')}>
                      <th scope="row" className={table.lead}>
                        {product.name}
                        {product.month.sold > 0 ? <div className={table.under}>{`${formatMoney(product.month.sold)} sold last month for ${formatMoney(product.month.proceeds)}`}</div> : null}
                      </th>
                      <td className={table.num} title={formatMoneyFull(product.sellable)}>
                        {formatMoney(product.sellable)}
                      </td>
                      <td className={cx(table.num, table.figure)}>
                        {product.sellable > 0 ? formatPercent(product.rate) : ''}
                        <span className={table.under}>{`new loans pay ${formatPercent(product.marketRate)}`}</span>
                      </td>
                      <td className={cx(table.num, table.figure)}>
                        {product.sellable > 0 ? price(product.price) : ''}
                        {product.sellable > 0 ? <span className={table.under}>of what is owed</span> : null}
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${product.name}: share of paying loans to sell`}
                            value={String(chosen)}
                            onValueChange={(value) => setDraft((d) => ({ ...d, pools: { ...d.pools, [product.id]: Number(value) } }))}
                            options={choices(POOL_SHARES, product.queued, sellLabel)}
                          />
                          <span className={table.under}>{chosen > 0 ? `About ${formatMoney(amount)} for ${formatMoney(amount * product.price)}${against(amount * (product.price - 1))}` : 'Nothing is sold'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>
          A pool sells for what its loans are worth at the rate new loans like them pay today, less what a buyer takes off for the trouble and for losses he expects beyond the ordinary. A sale is made once, when the month is played, at that month’s prices. Loans kept one by
          one are sold from Material loans, and loans on modified terms are not sold.
        </p>
      </Panel>

      <Panel title="Sell loans in default" flush>
        {view.notes.length === 0 ? (
          <p className={table.note}>The bank has no loans 90 days late or written down. When it has, they can be sold here to a buyer of loans in default, for less than they should bring if the bank worked them out itself.</p>
        ) : (
          <div className={table.scroll}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col" className={table.num}>
                    90 days late
                  </th>
                  <th scope="col" className={table.num}>
                    Written down
                  </th>
                  <th scope="col" className={table.num}>
                    A buyer pays today
                  </th>
                  <th scope="col">When the month is played</th>
                </tr>
              </thead>
              <tbody>
                {view.notes.map((product) => {
                  const chosen = noteOf(product);
                  const owed = product.overdue + product.writtenDown;
                  return (
                    <tr key={product.id} onFocus={() => setTopic('noteSales')}>
                      <th scope="row" className={table.lead}>
                        {product.name}
                        {product.month.sold > 0 ? <div className={table.under}>{`${formatMoney(product.month.sold)} sold last month for ${formatMoney(product.month.proceeds)}`}</div> : null}
                      </th>
                      <td className={table.num}>{formatMoney(product.overdue)}</td>
                      <td className={table.num}>{formatMoney(product.writtenDown)}</td>
                      <td className={cx(table.num, table.figure)}>
                        {owed > 0 ? formatMoney(product.brings) : ''}
                        {owed > 0 ? <span className={table.under}>for all of them</span> : null}
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${product.name}: share of loans in default to sell`}
                            value={String(chosen)}
                            onValueChange={(value) => setDraft((d) => ({ ...d, notes: { ...d.notes, [product.id]: Number(value) } }))}
                            options={choices(NOTE_SHARES, product.queued, sellLabel)}
                          />
                          <span className={table.under}>{chosen > 0 ? `About ${formatMoney(product.brings * chosen)} in cash, and ${formatMoney((owed - product.brings) * chosen)} charged off` : 'Nothing is sold'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className={table.note}>A buyer of loans in default pays {share(1 - market.noteDiscount)} of what they should still bring. What was owed beyond that is charged off against the allowance when they are sold.</p>
      </Panel>
      <p className={table.muted}>Selling loans stays where you set it in every control mode.</p>
    </DecisionPage>
  );
}

export function LoanSalesScreen() {
  const view = useView((engine) => engine.loanSales(), []);
  return view ? <Editor view={view} /> : null;
}
