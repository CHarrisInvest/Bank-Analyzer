import type { DecisionPatch, LoanAction, LoanMarketView, ParticipationOfferView, ParticipationsView, SellablePartView } from '@denovo/sim';
import { Figure, Figures, Panel, Select, cx, formatMoney, formatMoneyFull, formatPercent } from '@denovo/ui';
import { useMemo } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { SetAll } from '../components/SetAll';
import { useDecision, useDraft, useTopics } from '../state/use-decision';
import { useView } from '../state/use-view';
import { useGame } from '../state/game';
import { BoughtLoans, OrderResults } from './LoanTrades';
import { capital, outsideText } from './businesses/family/syndications-words';
import { TableScroll } from '../components/TableScroll';
import table from './decision-table.module.css';

const TOPICS = {
  participations: 'Parts of loans shared with other banks',
  participationSales: 'Selling part of a loan',
  participationPurchases: 'Buying part of another bank’s loan',
  loanResale: 'Selling a loan bought from another bank',
} as const;

/** How much of what the bank may buy of an offer it buys. */
const BUY_SHARES = [0, 0.25, 0.5, 1] as const;
const centsOf = (offer: ParticipationOfferView, part: number) => (offer.rule && offer.rule.amount > 0 && part === offer.rule.amount / offer.most ? Math.round(offer.rule.amount * 100) : Math.max(1, Math.round(offer.most * part * 100)));
/** The shares offered here, with what the bank's own rule proposes and what is signed for already, each once by the cents it comes to. */
function buyShares(offer: ParticipationOfferView): readonly number[] {
  if (offer.most < 0.01) return [0];
  const shares: number[] = [...(offer.rule && offer.rule.amount > 0 ? [offer.rule.amount / offer.most] : []), ...BUY_SHARES.slice(1), ...(offer.queued ? [offer.queued.amount / offer.most] : [])], seen = new Set<number>();
  return [0, ...shares.filter((part) => { const cents = centsOf(offer, part), fresh = !seen.has(cents); seen.add(cents); return fresh; }).sort((a, b) => a - b)];
}

const share = (value: number, decimals = 0) => formatPercent(value, { kind: 'ratio', decimals });
const months = (value: number) => (value === 1 ? '1 month' : `${String(value)} months`);

/** What the bank's own buying rule makes of an offer, or of what is signed for it. */
const ruleSays = (offer: ParticipationOfferView, signed: boolean) =>
  signed && offer.outside !== '' ? outsideText(offer.outside) : signed ? 'Within the rule' : offer.rule && offer.rule.amount > 0 ? `The rule would buy ${formatMoney(offer.rule.amount)}` : `The rule would buy none. ${outsideText(offer.rule?.reason ?? '')}`;

interface Draft {
  /** By loan: the share of what the bank holds that it is to sell; 0 for none. */
  readonly sell: Readonly<Record<number, number>>;
  /** By offer: how much of what the bank may buy it is to buy (a share), and how hard it looks first. */
  readonly buy: Readonly<Record<number, { readonly part: number; readonly diligence: string }>>;
  /** By loan bought of another bank: whether what the bank holds of it is to be sold. */
  readonly titles: Readonly<Record<string, boolean>>;
}
const EMPTY: Draft = { sell: {}, buy: {}, titles: {} };

function Editor({ view, market }: { readonly view: ParticipationsView; readonly market: LoanMarketView | null }) {
  const now = useGame((s) => s.shell?.month) ?? null;
  const [draft, setDraft, reset] = useDraft(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'participations');
  const { sold, bought, diligence } = view;
  const levelOf = (id: string) => diligence.levels.find((level) => level.id === id);
  const sellOf = (loan: SellablePartView) => draft.sell[loan.id] ?? loan.queued;
  /** What is queued for an offer as the game has it: the nearest of the shares offered here, and its level of diligence. */
  const queuedBuy = (offer: ParticipationOfferView) => {
    const { queued } = offer, wanted = queued ? Math.round(queued.amount * 100) : 0;
    return queued && offer.most > 0 ? { part: buyShares(offer).find((part) => part > 0 && centsOf(offer, part) === wanted) ?? 1, diligence: queued.diligence } : { part: 0, diligence: diligence.standard };
  };
  const buyOf = (offer: ParticipationOfferView) => draft.buy[offer.id] ?? queuedBuy(offer);

  const patch = useMemo<DecisionPatch | null>(() => {
    const next: { loanActions?: LoanAction[]; participationOrders?: { offer: number; amount: number; diligence: string }[] } = {};
    const held = market?.held ?? [], selling = held.filter((loan) => draft.titles[loan.id] ?? loan.selling);
    if (sold.sellable.some((loan) => (draft.sell[loan.id] ?? loan.queued) !== loan.queued) || held.some((loan) => (draft.titles[loan.id] ?? loan.selling) !== loan.selling)) {
      // The queue of actions on single loans is sent whole: what Material loans queued stays as it is.
      next.loanActions = [...view.loanActions.filter((entry) => entry.action !== 'participate' && !held.some((loan) => loan.id === entry.title)), ...selling.map((loan) => ({ loan: 0, action: 'sell' as const, title: loan.id })), ...sold.sellable.flatMap((loan) => ((draft.sell[loan.id] ?? loan.queued) > 0 ? [{ loan: loan.id, action: 'participate' as const, share: draft.sell[loan.id] ?? loan.queued }] : []))];
    }
    const wanted = view.offers.map((offer) => ({ offer, order: draft.buy[offer.id] ?? queuedBuy(offer) }));
    if (wanted.some(({ offer, order }) => order.part !== queuedBuy(offer).part || (order.part > 0 && order.diligence !== queuedBuy(offer).diligence))) {
      next.participationOrders = wanted.flatMap(({ offer, order }) => (order.part > 0 && offer.most >= 0.01 ? [{ offer: offer.id, amount: centsOf(offer, order.part), diligence: order.diligence }] : []));
    }
    return Object.keys(next).length > 0 ? next : null;
    // The helpers read only the draft and the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, view, market]);
  const decision = useDecision(patch, reset);
  const looking = view.offers.reduce((total, offer) => total + (buyOf(offer).part > 0 ? (levelOf(buyOf(offer).diligence)?.cost ?? 0) : 0), 0);
  const buying = view.offers.reduce((total, offer) => total + (buyOf(offer).part > 0 ? centsOf(offer, buyOf(offer).part) / 100 : 0), 0);

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Set participations">
      <Panel title="Parts of the bank’s loans held by other banks">
        <div className={table.stack}>
          <Figures>
            <Figure label="Other banks hold, of loans the bank services" value={formatMoney(sold.othersHold)} title={formatMoneyFull(sold.othersHold)} />
            <Figure label="The bank’s fee for servicing them" value={`${share(sold.feeRate, 2)} a year of what they hold`} />
            <Figure label="Servicing fees last month" value={formatMoney(sold.feesLastMonth)} />
            <Figure label="Sold to other banks last month" value={formatMoney(sold.soldLastMonth)} />
            <Figure label="The bank’s own limit on one borrower" value={`${formatMoney(view.houseLimit)} (the law allows ${formatMoney(view.legalLimit)})`} />
          </Figures>
          <p className={table.muted}>
            A loan too large for the bank to hold alone can be shared: other banks buy part of it, and the bank goes on dealing with the borrower and is paid for servicing their part. What a new loan asks for over the bank’s limit is sold this way the day it closes, if you
            have chosen so under Material loans. Here you can sell part of a loan the bank already holds.
          </p>
        </div>
      </Panel>

      <Panel
        title="Sell part of a loan"
        flush
        actions={
          sold.sellable.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('participationSales')}>
              <SetAll
                label="Set the part sold of every loan"
                placeholder="Set all loans"
                options={[0, ...sold.shares].map((value) => ({ value: String(value), label: value === 0 ? 'Keep it all' : `Sell ${share(value)}` }))}
                onSet={(value) => setDraft((d) => ({ ...d, sell: Object.fromEntries(sold.sellable.map((loan) => [loan.id, Number(value)])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {sold.sellable.length === 0 ? (
          <p className={table.note}>The bank has no loan kept one by one that is paying. Its larger business, farm and property loans appear here once they are made.</p>
        ) : (
          <TableScroll label="Sell part of a loan, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Borrower</th>
                  <th scope="col" className={table.num}>
                    Owed to the bank
                  </th>
                  <th scope="col">Grade on file</th>
                  <th scope="col" className={table.num}>
                    Banks pay about
                  </th>
                  <th scope="col">When the month is played</th>
                </tr>
              </thead>
              <tbody>
                {sold.sellable.map((loan) => {
                  const chosen = sellOf(loan);
                  const amount = loan.balance * chosen;
                  const options = [...new Set([0, ...sold.shares, loan.queued])].sort((a, b) => a - b).map((value) => ({ value: String(value), label: value === 0 ? 'Keep it all' : `Sell ${share(value)} of it` }));
                  return (
                    <tr key={loan.id} onFocus={() => setTopic('participationSales')}>
                      <th scope="row" className={table.lead}>
                        <div>{loan.borrower}</div>
                        <div className={table.under}>{`${loan.productName}, at ${formatPercent(loan.rate)}`}</div>
                      </th>
                      <td className={cx(table.num, table.figure)} title={formatMoneyFull(loan.balance)}>
                        {formatMoney(loan.balance)}
                        <span className={table.under}>{`${share(loan.ofLimit)} of the legal limit`}</span>
                      </td>
                      <td>{loan.rating}</td>
                      <td className={cx(table.num, table.figure)} title="Going by the grade on the loan’s file. Buyers look for themselves, and pay less for a loan that is weaker than its file says.">
                        {share(loan.price, 1)}
                        <span className={table.under}>of what is owed</span>
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Select className={cx(table.select)} aria-label={`${loan.borrower}: share to sell to other banks`} value={String(chosen)} onValueChange={(value) => setDraft((d) => ({ ...d, sell: { ...d.sell, [loan.id]: Number(value) } }))} options={options} />
                          <span className={table.under}>{chosen > 0 ? `${formatMoney(amount)} for about ${formatMoney(amount * loan.price)}, and ${formatMoney(amount * sold.feeRate)} a year for servicing it` : 'No part is sold'}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
        {sold.loans.length > 0 ? (
          <TableScroll label="Sell part of a loan, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Loans shared with other banks</th>
                  <th scope="col" className={table.num}>
                    The bank holds
                  </th>
                  <th scope="col" className={table.num}>
                    Its share of the loan
                  </th>
                  <th scope="col" className={table.num}>
                    Other banks hold
                  </th>
                </tr>
              </thead>
              <tbody>
                {sold.loans.map((loan) => (
                  <tr key={loan.id}>
                    <th scope="row" className={cx(table.prose, table.wrap)}>
                      <div>{loan.borrower}</div>
                      <div className={table.under}>{loan.productName}</div>
                    </th>
                    <td className={table.num}>{formatMoney(loan.balance)}</td>
                    <td className={table.num}>{share(loan.share)}</td>
                    <td className={table.num}>{formatMoney(loan.othersHold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        <p className={table.note}>Only a loan that is paying can be sold in part. To sell a loan whole, or one that is behind, use Material loans.</p>
      </Panel>

      <Panel
        title="Parts of other banks’ loans on offer"
        flush
        actions={
          view.offers.length > 1 ? (
            <div className={table.bulk} onFocus={() => setTopic('participationPurchases')}>
              <SetAll
                label="Set how hard the bank looks at every loan it buys part of"
                placeholder="Look at every loan"
                options={diligence.levels.map((level) => ({ value: level.id, label: level.label }))}
                onSet={(value) => setDraft((d) => ({ ...d, buy: Object.fromEntries(view.offers.map((offer) => [offer.id, { part: (d.buy[offer.id] ?? queuedBuy(offer)).part, diligence: value }])) }))}
              />
            </div>
          ) : undefined
        }
      >
        {view.offers.length === 0 ? (
          <p className={table.note}>No bank is offering part of a loan at present. Offers arrive most months and stand for a month or two.</p>
        ) : (
          <TableScroll plain label="Parts of other banks’ loans on offer, sideways">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Borrower</th>
                  <th scope="col">Selling bank</th>
                  <th scope="col" className={table.num}>
                    Offered
                  </th>
                  <th scope="col">When the month is played</th>
                </tr>
              </thead>
              <tbody>
                {view.offers.map((offer) => {
                  const order = buyOf(offer);
                  const level = levelOf(order.diligence);
                  const set = (change: Partial<typeof order>) => setDraft((d) => ({ ...d, buy: { ...d.buy, [offer.id]: { ...order, ...change } } }));
                  return (
                    <tr key={offer.id} onFocus={() => setTopic('participationPurchases')}>
                      <th scope="row" className={table.lead}>
                        <div>{capital(offer.borrower)}</div>
                        <div className={table.under}>{`${offer.business}. ${offer.kindLabel}.`}</div>
                      </th>
                      <td className={table.figure}>
                        {offer.lead}
                        <span className={table.under}>{offer.dealings === 0 ? 'No dealings with it yet' : `Bought from ${offer.dealings === 1 ? 'once' : `${String(offer.dealings)} times`} before`}</span>
                      </td>
                      <td className={cx(table.num, table.figure)} title={`${share(offer.shareOfLoan)} of the whole loan, at ${formatPercent(offer.spread)} over its index. ${offer.what}`}>
                        {`${formatMoney(offer.amount)} at ${formatPercent(offer.rate)}`}
                        <span className={table.under}>{`graded ${offer.grade.toLowerCase()}`}</span>
                      </td>
                      <td className={table.controls}>
                        <div className={table.stacked}>
                          <Select
                            className={cx(table.select)}
                            aria-label={`${offer.borrower}: how much to buy`}
                            value={String(order.part)}
                            onValueChange={(value) => set({ part: Number(value), ...(offer.rule && order.part === 0 ? { diligence: offer.rule.diligence } : {}) })}
                            options={buyShares(offer).map((value) => ({ value: String(value), label: value === 0 ? 'Buy none' : `Buy ${formatMoney(centsOf(offer, value) / 100)}${offer.rule && Math.round(offer.rule.amount * 100) === centsOf(offer, value) ? ', as the rule proposes' : ''}` }))}
                          />
                          {order.part > 0 ? <Select className={cx(table.select)} aria-label={`${offer.borrower}: how hard to look first`} value={order.diligence} onValueChange={(value) => set({ diligence: value })} options={diligence.levels.map((entry) => ({ value: entry.id, label: `Look first: ${entry.label.toLowerCase()}` }))} /> : null}
                          <span className={table.under}>
                            {order.part > 0 && level
                              ? level.cost > 0
                                ? `The look costs ${formatMoney(level.cost)} and finds about ${share(level.catches)} of the bad loans`
                                : 'No look: costs nothing and finds nothing'
                              : offer.most < offer.amount - 0.5
                                ? `The bank’s limit on one borrower allows ${formatMoney(offer.most)}`
                                : offer.expiresInMonths === 0
                                  ? 'Offered for the coming month only'
                                  : `Offered for ${months(offer.expiresInMonths + 1)} more`}
                          </span>
                          {offer.rule ? <span className={cx(table.under, order.part > 0 && draft.buy[offer.id] === undefined && offer.outside !== '' ? table.outside : undefined)}>{ruleSays(offer, order.part > 0 && draft.buy[offer.id] === undefined)}</span> : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
        {market ? <p className={table.note}>The bank pays the price of the offer and no more. Other banks may bid higher, and then nothing is bought: most orders end so.</p> : null}
        {buying > 0 ? (
          <p className={table.note} role="status">
            {`To buy when the month is played: ${formatMoney(buying)}, after ${looking > 0 ? `${formatMoney(looking)} spent looking into the loans` : 'no look into them'}. ${view.funds ? `The bank has ${formatMoney(view.funds.cash)} of cash for them, and room for ${formatMoney(view.funds.principal)} of loans.` : 'A purchase needs the cash to pay for it.'}`}
          </p>
        ) : null}
        <p className={table.note}>
          A bank that sells part of a loan keeps the loans it likes best, so some of what is offered is worse than its grade says. A look into a loan before buying finds some of those, and the bank then walks away from them, the cost of the look spent. A bank the bank has
          bought from before offers it fewer of them. The selling bank goes on managing the loan: what the bank buys it can later sell, and nothing else.
        </p>
      </Panel>

      <Panel title="How hard the bank looks" flush>
        <TableScroll plain label="How hard the bank looks, sideways">
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Look</th>
                <th scope="col">What is done</th>
                <th scope="col" className={table.num}>
                  Costs, a loan
                </th>
                <th scope="col" className={table.num}>
                  Of the bad loans, finds
                </th>
              </tr>
            </thead>
            <tbody>
              {diligence.levels.map((level) => (
                <tr key={level.id}>
                  <th scope="row">{level.label}</th>
                  <td className={table.prose}>{level.what}</td>
                  <td className={table.num}>{formatMoney(level.cost)}</td>
                  <td className={table.num}>{level.catches > 0 ? share(level.catches) : 'None'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Panel>

      {market && now && market.results.length > 0 ? <OrderResults results={market.results} month={market.month} now={now} /> : null}

      {market && now && market.held.length > 0 ? <BoughtLoans loans={market.held} now={now} sells={(loan) => draft.titles[loan.id] ?? loan.selling} onSell={(ids, on) => setDraft((d) => ({ ...d, titles: { ...d.titles, ...Object.fromEntries(ids.map((id) => [id, on])) } }))} onFocus={() => setTopic('loanResale')} /> : null}

      <Panel title="Parts of other banks’ loans the bank holds">
        <div className={table.stack}>
          <Figures>
            {bought.products.map((product) => (
              <Figure key={product.id} label={product.name} value={formatMoney(product.balance)} title={formatMoneyFull(product.balance)} />
            ))}
            <Figure label="Held one by one" value={bought.kept === 1 ? '1 loan' : `${String(bought.kept)} loans`} />
            <Figure label="Bought last month" value={formatMoney(bought.month.bought)} />
            <Figure label="Spent looking into loans last month" value={formatMoney(bought.month.diligence)} />
            <Figure label="Walked away from last month" value={formatMoney(bought.month.declined)} />
          </Figures>
          <p className={table.muted}>These loans are repaid over about five years. Those held one by one are listed above, or on Material loans, each with the bank it was bought from. Participations stay where you set them in every control mode.</p>
        </div>
      </Panel>
    </DecisionPage>
  );
}

export function ParticipationsScreen() {
  const view = useView((engine) => engine.participations(), []), market = useView((engine) => engine.loanMarket().then((value) => ({ value })), []);
  return view && market ? <Editor view={view} market={market.value} /> : null;
}
