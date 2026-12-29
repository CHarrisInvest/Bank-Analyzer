import { TableScroll } from '../components/TableScroll';
import type { ControlMode } from '@denovo/config';
import type { DecisionPatch, DecisionsView, LoanSalesView, MortgageSaleView, NoteSaleView, PoolSaleView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent, formatShareSet } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { ModeControl } from '../components/ModeControl';
import { NumberField, asPercent, readPercent } from '../components/NumberField';
import { PolicyPanel, RuleStatus } from '../components/PolicyPanel';
import { SetAll } from '../components/SetAll';
import { useDecision, useDraft, useTopics, useWhoDecides, type ModePatch } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';

const TOPICS = {
  loanSales: 'Selling loans',
  mortgageSales: 'Mortgages made to be sold',
  poolSales: 'Selling loans from the portfolio',
  noteSales: 'Selling loans in default',
  mortgageRule: 'Rule for selling mortgages',
  mortgageForward: 'Selling mortgages forward',
  mode: 'Who decides mortgage sales',
} as const;

/** The shares of a product's new mortgages that can be made for sale, and of a pool that can be sold. */
const MADE_FOR_SALE = [0, 0.25, 0.5, 0.75, 1] as const;
const POOL_SHARES = [0, 0.1, 0.25, 0.5, 1] as const;
const NOTE_SHARES = [0, 0.5, 1] as const;
const FORWARD_SHARES = [0, 0.25, 0.5, 0.75, 1] as const;
const forwardLabel = (value: number) => (value === 0 ? 'Sell at the price of the day they are sold' : value === 1 ? 'Sell them all forward' : `Sell ${formatPercent(value, { kind: 'ratio', decimals: 0 })} forward`);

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
  readonly mode: ControlMode | null;
  /** The rule: the most held, as the field has it, and whether mortgages are sold for want of funding. */
  readonly cap: string | null;
  readonly whenShort: boolean | null;
  /** By loan type id: the share chosen here and not yet applied. */
  readonly made: Readonly<Record<string, number>>;
  readonly pools: Readonly<Record<string, number>>;
  readonly notes: Readonly<Record<string, number>>;
  /** The share of the mortgages made for sale that is sold forward, chosen here and not yet applied. */
  readonly forward: number | null;
}
const EMPTY: Draft = { mode: null, cap: null, whenShort: null, made: {}, pools: {}, notes: {}, forward: null };

function Editor({ view, decisions }: { readonly view: LoanSalesView; readonly decisions: DecisionsView }) {
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'loanSales');
  const { totals, market } = view;
  const rule = decisions.policies.mortgageSales;
  const who = useWhoDecides('mortgageSales', decisions.modes, draft.mode);
  const { mode, saved } = who;
  const capText = draft.cap ?? asPercent(rule.holdCap);
  const cap = readPercent(capText, { min: 0, max: 100 });
  const capError = mode === 'policy' && cap === null ? 'Enter a share of assets from 0% to 100%.' : undefined;
  const whenShort = draft.whenShort ?? rule.sellWhenFundingShort;
  const house = rule.house;
  const band = decisions.funding;
  const modeNotes: Record<ControlMode, string> = {
    manual: 'You set the share of each mortgage type’s new loans that is made to be sold.',
    policy: 'The bank makes the share you set for each mortgage type to be sold, and all of them while your rule says to sell.',
    delegated: `The head of mortgage lending holds what the bank makes, and makes every new mortgage to be sold while those it could have sold are more than ${share(house.holdCap)} of assets${house.sellWhenFundingShort ? ', or while loans have outgrown the bank’s funding' : ''}.`,
  };
  // What the rule is doing, where the mode on screen is the one in force.
  const status =
    mode === 'manual' || !who.inForce
      ? null
      : `Mortgages the bank could have sold are ${share(rule.held)} of its assets. ${rule.selling === 'overCap' ? 'That is over what the rule holds: every new one is being made to be sold.' : rule.selling === 'fundingShort' ? 'Loans have outgrown the bank’s funding: every new one is being made to be sold.' : mode === 'policy' ? 'The rule is not selling: each mortgage type is made to be sold in the share you set.' : 'The rule is not selling: the bank holds what it makes.'}`;
  // Taken back into the player's own hands from a rule, each mortgage type starts from the share in force (26 §1: no reset).
  const ownShare = (product: MortgageSaleView) => (who.takenBack ? (rule.inForce[product.id] ?? product.share) : product.share);
  const madeOf = (product: MortgageSaleView) => draft.made[product.id] ?? ownShare(product);
  const poolOf = (product: PoolSaleView) => draft.pools[product.id] ?? product.queued;
  const noteOf = (product: NoteSaleView) => draft.notes[product.id] ?? product.queued;
  // Taken back from a department head, the share sold forward starts from the house's, which is what is in force.
  const ownForward = who.takenBack ? rule.forwardShareInForce : rule.forwardShare;
  const forward = draft.forward ?? ownForward;

  const patch = useMemo<DecisionPatch | null>(() => {
    const mortgageShare: Record<string, number> = {};
    for (const product of view.mortgages) {
      const chosen = draft.made[product.id];
      if (chosen !== undefined && chosen !== ownShare(product)) mortgageShare[product.id] = chosen;
    }
    // The queue is sent whole: every sale that is to be made when the month is played.
    const queueChanged = view.pools.some((product) => (draft.pools[product.id] ?? product.queued) !== product.queued) || view.notes.some((product) => (draft.notes[product.id] ?? product.queued) !== product.queued);
    const next: ModePatch & { mortgagePolicy?: { holdCap?: number; sellWhenFundingShort?: boolean }; loanSales?: { mortgageShare: Record<string, number> }; poolSales?: { product: string; share: number; kind: 'paying' | 'defaulted' }[]; mortgageForwardShare?: number } = { ...who.patch };
    if (mode !== 'delegated' && draft.forward !== null && draft.forward !== ownForward) next.mortgageForwardShare = draft.forward;
    if (mode === 'policy') {
      const changed = { ...(cap !== null && Math.abs(cap - rule.holdCap) > 1e-9 ? { holdCap: cap } : {}), ...(whenShort !== rule.sellWhenFundingShort ? { sellWhenFundingShort: whenShort } : {}) };
      if (Object.keys(changed).length > 0) next.mortgagePolicy = changed;
    }
    // A department head holds what the bank makes: the shares are the player's to set by hand or as a policy's base.
    if (mode !== 'delegated' && Object.keys(mortgageShare).length > 0) next.loanSales = { mortgageShare };
    if (queueChanged) {
      next.poolSales = [
        ...view.pools.flatMap((product) => ((draft.pools[product.id] ?? product.queued) > 0 ? [{ product: product.id, share: draft.pools[product.id] ?? product.queued, kind: 'paying' as const }] : [])),
        ...view.notes.flatMap((product) => ((draft.notes[product.id] ?? product.queued) > 0 ? [{ product: product.id, share: draft.notes[product.id] ?? product.queued, kind: 'defaulted' as const }] : [])),
      ];
    }
    return Object.keys(next).length > 0 ? next : null;
    // `ownShare` reads the modes and the rule's view, which are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, mode, saved, cap, whenShort, rule, ownForward, view.mortgages, view.pools, view.notes]);
  const decision = useDecision(patch, reset, { problem: capError });
  const offered = view.mortgages.filter((product) => product.offered || product.owed > 0);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set loan sales">
      <Panel title="Loans sold and held for sale">
        <div className={table.stack}>
          <Figures>
            <Figure label="Loans held for sale" value={formatMoney(totals.heldForSale)} title={formatMoneyFull(totals.heldForSale)} />
            <Figure label="Mortgages made for sale last month" value={formatMoney(totals.made)} />
            <Figure label="Mortgages sold last month" value={totals.sold > 0 ? `${formatMoney(totals.sold)} (${gainText(totals.gain)})` : formatMoney(0)} />
            <Figure label="Sold from the portfolio last month" value={totals.poolSold > 0 ? `${formatMoney(totals.poolSold)} (${gainText(totals.poolGain)})` : formatMoney(0)} />
            <Figure label="Loans in default sold last month" value={totals.noteSold > 0 ? `${formatMoney(totals.noteSold)} (${formatMoney(totals.noteChargedOff)} charged off)` : formatMoney(0)} />
            <Figure label="What buyers pay over what is owed on a 30-year mortgage" value={`${points(market.margin)} today, ${points(market.ordinaryMargin)} when rates are steady`} />
          </Figures>
          <p className={table.muted}>
            A mortgage made to be sold is held for a month and then sold with its servicing. The buyer pays what is owed and a margin on top, which runs from {points(market.lowestMargin)} when rates have risen to {points(market.highestMargin)} when they have fallen and lenders
            are busy. The loan officer’s commission is paid when a mortgage closes, whether it is kept or sold. A loan is priced a month or two before it is sold: if rates rise in between, it sells for less.
            {market.stress > 1.005 ? ` Credit markets are strained: buyers are taking ${share(market.stress - 1)} more off every loan than they ordinarily do.` : ''}
          </p>
        </div>
      </Panel>

      <ModeControl saved={who.saved} area="mortgage sales" value={mode} notes={modeNotes} onChange={(next) => setDraft((d) => ({ ...d, mode: next }))} onFocus={() => setTopic('mode')} />
      <PolicyPanel who={who} title="Your rule">
        <div className={table.stack} onFocus={() => setTopic('mortgageRule')}>
          <div className={table.fields}>
            <NumberField
              label="Hold no more than"
              hint="Of the bank’s assets, in mortgages it could have sold. Above this, every new one is made to be sold. 100% never sells for this reason."
              error={capError}
              suffix="% of assets"
              value={capText}
              onChange={(cap) => setDraft((d) => ({ ...d, cap }))}
            />
          </div>
          <Checkbox checked={whenShort} onCheckedChange={(checked) => setDraft((d) => ({ ...d, whenShort: checked }))} label={`Also sell every new mortgage while loans are more than ${formatShareSet(band.band.high)} of deposits and capital, the top of your band`} />
        </div>
      </PolicyPanel>
      <RuleStatus>{status}</RuleStatus>

      <Panel
        title="Mortgages made to be sold"
        flush
        actions={
          offered.length > 1 && mode !== 'delegated' ? (
            <div className={table.bulk}>
              <SetAll
                label="Set the share made to be sold for every mortgage type"
                placeholder="Set all mortgage types"
                options={MADE_FOR_SALE.map((value) => ({ value: String(value), label: madeLabel(value) }))}
                onSet={(value) => setDraft((d) => ({ ...d, made: Object.fromEntries(offered.map((product) => [product.id, Number(value)])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {offered.length === 0 ? (
          <p className={table.note}>The bank offers no mortgage that buyers take. Thirty-year and fifteen-year fixed mortgages, and FHA and VA mortgages, can be made to be sold: add them under Products.</p>
        ) : (
          <TableScroll>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loan type</th>
                  <th scope="col">{mode === 'policy' ? 'Of its new loans, while the rule is not selling' : 'Of its new loans'}</th>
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
                        {mode === 'delegated' ? (
                          <span>{who.inForce ? madeLabel(rule.inForce[product.id] ?? 0) : madeLabel(0)}</span>
                        ) : (
                          <Select
                            className={cx(table.select)}
                            aria-label={`${product.name}: share made to be sold`}
                            value={String(madeOf(product))}
                            onValueChange={(value) => setDraft((d) => ({ ...d, made: { ...d.made, [product.id]: Number(value) } }))}
                            options={choices(MADE_FOR_SALE, ownShare(product), madeLabel)}
                          />
                        )}
                        {mode === 'delegated' ? <span className={table.under}>Set by the head of mortgage lending</span> : mode === 'policy' && who.inForce && rule.selling !== 'none' ? <span className={table.under}>The rule is selling them all</span> : null}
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
                    <td className={cx(table.num, table.figure)} title={Math.abs(product.month.marked) >= 0.5 ? `Loans still held were written ${product.month.marked > 0 ? 'down' : 'up'} by ${formatMoney(Math.abs(product.month.marked))}.` : undefined}>
                      {formatMoney(product.month.sold)}
                      {product.month.sold > 0 || product.month.marked !== 0 ? <span className={table.under}>{gainText(product.month.gain - product.month.marked)}</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        <p className={table.note}>What a buyer pays is a share of what is owed on a loan made today at the bank’s rate. The fee the bank takes on the loan comes into the gain when it is sold. A change applies to loans that close from the coming month.</p>
        <div className={table.noteBlock} onFocus={() => setTopic('mortgageForward')}>
          {mode === 'delegated' ? (
            <p className={table.muted}>{`${forwardLabel(who.inForce ? rule.forwardShareInForce : rule.houseForwardShare)}: set by the head of mortgage lending.`}</p>
          ) : (
            <div className={table.inlineField}>
              <Field label="Of the mortgages made for sale" hint={`A mortgage sold forward is delivered the month after at the price of the day it was made, for ${points(view.forward.cost)} of the loan: a move in rates in between then neither costs the bank nor pays it.`}>
                {(control) => <Select {...control} className={cx(table.select)} value={String(forward)} onValueChange={(value) => setDraft((d) => ({ ...d, forward: Number(value) }))} options={choices(FORWARD_SHARES, ownForward, forwardLabel)} />}
              </Field>
            </div>
          )}
          <p className={table.muted}>
            {view.forward.sold > 0 ? `${formatMoney(view.forward.sold)} of the loans held for sale is sold forward, at ${price(view.forward.price)} of what is owed. ` : ''}
            {view.forward.month.delivered > 0 ? `Last month ${formatMoney(view.forward.month.delivered)} was delivered into forward sales, for ${Math.abs(view.forward.month.gain) < 0.5 ? 'what' : `${formatMoney(Math.abs(view.forward.month.gain))} ${view.forward.month.gain < 0 ? 'less' : 'more'} than`} the day’s price would have brought, their cost counted.` : 'Nothing was delivered into a forward sale last month.'}
          </p>
        </div>
      </Panel>

      <Panel
        title="Sell loans from the portfolio"
        flush
        actions={
          view.pools.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('poolSales')}>
              <SetAll
                label="Set how much is sold of every loan type"
                placeholder="Set all loan types"
                options={POOL_SHARES.map((value) => ({ value: String(value), label: sellLabel(value) }))}
                onSet={(value) => setDraft((d) => ({ ...d, pools: Object.fromEntries(view.pools.map((product) => [product.id, product.sellable > 0 ? Number(value) : (d.pools[product.id] ?? product.queued)])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {view.pools.length === 0 ? (
          <p className={table.note}>The bank has no paying loans to sell yet.</p>
        ) : (
          <TableScroll>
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
          </TableScroll>
        )}
        <p className={table.note}>
          A pool sells for what its loans are worth at the rate new loans like them pay today, less what a buyer takes off for the trouble and for losses he expects beyond the ordinary. A sale is made once, when the month is played, at that month’s prices. Loans kept one by
          one are sold from Material loans, and loans on modified terms are not sold.
        </p>
      </Panel>

      <Panel
        title="Sell loans in default"
        flush
        actions={
          view.notes.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('noteSales')}>
              <SetAll
                label="Set how much is sold of every loan type’s loans in default"
                placeholder="Set all loan types"
                options={NOTE_SHARES.map((value) => ({ value: String(value), label: sellLabel(value) }))}
                onSet={(value) => setDraft((d) => ({ ...d, notes: Object.fromEntries(view.notes.map((product) => [product.id, Number(value)])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {view.notes.length === 0 ? (
          <p className={table.note}>The bank has no loans 90 days late or written down. When it has, they can be sold here to a buyer of loans in default, for less than they should bring if the bank worked them out itself.</p>
        ) : (
          <TableScroll>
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
          </TableScroll>
        )}
        <p className={table.note}>A buyer of loans in default pays {share(1 - market.noteDiscount)} of what they should still bring. What was owed beyond that is charged off against the allowance when they are sold.</p>
      </Panel>
      <p className={table.muted}>Sales out of the portfolio and of loans in default are yours to order in every control mode: no rule and no department head sells a loan the bank has made.</p>
    </DecisionPage>
  );
}

export function LoanSalesScreen() {
  const view = useView((engine) => engine.loanSales(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
