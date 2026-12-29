import { TableScroll } from '../components/TableScroll';
import type { HedgeInstrument } from '@denovo/config';
import type { DecisionPatch, DecisionsView, HedgeOrder, HedgesView, RateRiskView } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, Select, cx, formatBps, formatMoney, formatMoneyFull } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { LimitsEffect } from '../components/LimitsEffect';
import { NumberField, readPercent } from '../components/NumberField';
import { RuleStatus } from '../components/PolicyPanel';
import { gainOrLoss, monthNameAt, rate, readMillions, readRate, share, termText } from '../figures';
import { HEDGED_ITEM_LABELS, HEDGE_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useAsk } from '../state/use-ask';
import { useDecision, useDraft, useTopics } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  hedgeSimple: 'Hedging a share of what is held at fixed rates',
  hedgeOrder: 'Ordering a hedge',
  hedgeClose: 'Closing a hedge early',
} as const;

const CENTS = 100;
/** What each instrument does, in a line under its name on the ticket. */
const WHAT: Record<HedgeInstrument, string> = {
  payFixedSwap: 'The bank pays a fixed rate and receives the overnight rate: it gains when rates rise. Set against loans at fixed rates and securities for sale.',
  receiveFixedSwap: 'The bank receives a fixed rate and pays the overnight rate: it gains when rates fall. Set against what the bank holds at floating rates.',
  cap: 'Pays the bank whatever the overnight rate stands over the strike, for a premium paid at the start. Set against funding whose cost follows the market.',
  floor: 'Pays the bank whatever the overnight rate stands under the strike, for a premium paid at the start. Set against what the bank holds at floating rates.',
};

/** The queue as drafted here; null while the one in force stands. */
type Draft = readonly HedgeOrder[] | null;
const EMPTY: Draft = null;

function Editor({ view, risk, decisions }: { readonly view: HedgesView; readonly risk: RateRiskView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft<Draft>(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'hedgeSimple');
  const [simple, setSimple] = useState({ share: '25', months: '36' });
  const [ticket, setTicket] = useState<{ instrument: HedgeInstrument; amount: string; months: string; strike: string }>({ instrument: 'payFixedSwap', amount: '', months: '36', strike: '' });
  const orders = draft ?? view.orders;
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const instrumentOf = new Map(view.instruments.map((entry) => [entry.id, entry]));
  const itemOf = new Map(view.items.map((entry) => [entry.id, entry]));
  const closing = new Set(orders.flatMap((order) => (order.kind === 'close' ? [order.hedge] : [])));
  /** What is already ordered against an item, dollars. */
  const ordered = (item: string) => orders.reduce((sum, order) => sum + (order.kind === 'open' && instrumentOf.get(order.instrument)?.item === item ? order.notional / CENTS : 0), 0);

  const patch = useMemo<DecisionPatch | null>(() => (draft ? { hedgeOrders: draft } : null), [draft]);
  const decision = useDecision(patch, reset);
  // What the orders would do to the measures the board limits, before they are placed (09 §6).
  const effect = useAsk((engine) => engine.rateRisk(orders), orders.length > 0 ? JSON.stringify(orders) : '');
  const add = (order: HedgeOrder) => setDraft((d) => [...(d ?? view.orders), order]);

  // The simple ticket: a pay-fixed swap on a share of what the bank holds at fixed rates.
  const fixed = itemOf.get('fixedAssets');
  const payFixed = instrumentOf.get('payFixedSwap');
  const wantedShare = readPercent(simple.share, { min: 0, max: 100 });
  const simpleQuote = payFixed?.quotes.find((quote) => String(quote.termMonths) === simple.months) ?? payFixed?.quotes[0];
  const already = (fixed?.hedged ?? 0) + ordered('fixedAssets');
  const wanted = wantedShare === null || !fixed ? null : Math.max(0, Math.floor((fixed.amount * wantedShare - already) / view.smallestNotional) * view.smallestNotional);
  const simpleError = wantedShare === null ? 'Enter a share from 0% to 100%.' : undefined;
  const carry = simpleQuote && wanted ? wanted * (view.index.rate - simpleQuote.rate) : 0;

  // The full ticket.
  const chosen = instrumentOf.get(ticket.instrument);
  const option = ticket.instrument === 'cap' || ticket.instrument === 'floor';
  const quote = chosen?.quotes.find((entry) => String(entry.termMonths) === ticket.months) ?? chosen?.quotes[0];
  const amount = readMillions(ticket.amount);
  const strike = ticket.strike.trim() === '' ? undefined : readRate(ticket.strike);
  const room = chosen ? Math.max(0, (itemOf.get(chosen.item)?.room ?? 0) - ordered(chosen.item)) : 0;
  const amountError = ticket.amount.trim() === '' ? undefined : amount === null ? 'Enter a notional in millions of dollars.' : amount < view.smallestNotional ? `A dealer writes no hedge under ${formatMoney(view.smallestNotional)}.` : amount > room + 0.5 ? `A dealer writes a hedge only against something to hedge: ${formatMoney(room)} is left.` : undefined;
  const strikeError = option && strike === null ? 'Enter a strike as a rate, such as 4.50, or leave it empty for the swap rate.' : undefined;
  const full = view.hedges.length - closing.size + orders.filter((order) => order.kind === 'open').length >= view.mostHedges;

  /** An order of the queue, in words. */
  const describe = (order: HedgeOrder): string => {
    if (order.kind === 'close') {
      const hedge = view.hedges.find((entry) => entry.id === order.hedge);
      return hedge ? `Close the ${hedge.name.toLowerCase()} on ${formatMoney(hedge.notional)} that ends in ${monthNameAt(now, hedge.endsMonth)}` : 'Close a hedge';
    }
    return `Strike a ${HEDGE_NAMES[order.instrument].toLowerCase()} on ${formatMoney(order.notional / CENTS)} for ${termText(order.termMonths)}${order.strike === undefined ? '' : `, struck at ${rate(order.strike)}`}`;
  };
  const mode = decisions.modes.rateRisk;
  const preview =
    orders.length > 0 && effect.value ? <LimitsEffect title="What the orders would do to the limits" note="The worse of a rise and a fall, as a share of each measure with rates unmoved: now, and with the orders filled today." before={risk.limits} after={effect.value.limits} pending={effect.pending} /> : undefined;

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Place hedge orders" preview={preview}>
      <Panel title="Hedges">
        <div className={table.stack}>
          <Figures className={NOTED}>
            <Figure label="Notional of the hedges held" value={formatMoney(view.totals.notional)} title={formatMoneyFull(view.totals.notional)}>
              <span>{`${view.hedges.length} of the ${view.mostHedges} a bank holds at most`}</span>
            </Figure>
            <Figure label="What they are worth" value={formatMoney(view.totals.value, { signed: true })}>
              <span>{`${formatMoney(view.totals.gains)} of gains, ${formatMoney(view.totals.losses)} of losses`}</span>
            </Figure>
            <Figure label="What they would pay over a year, with rates where they are" value={formatMoney(view.totals.yearAtTodaysRates, { signed: true })} />
            <Figure label="Cash posted with the dealer" value={formatMoney(view.totals.collateral)}>
              <span>{`It asks for ${formatMoney(view.totals.collateralRequired)}, and pays ${rate(view.totals.collateralRate)} on it`}</span>
            </Figure>
            <Figure label="The overnight rate every hedge settles against" value={rate(view.index.rate)}>
              <span>{`A dealer takes ${formatBps(view.dealerSpread)} a year from a bank of this size`}</span>
            </Figure>
          </Figures>
          {view.open ? null : (
            <p className={table.error} role="status">
              On its capital, no dealer will write the bank a new hedge. Those it holds can still be closed.
            </p>
          )}
        </div>
      </Panel>
      <RuleStatus>
        {mode === 'manual'
          ? 'Interest-rate risk is run by hand: no hedge is written or closed but those ordered here.'
          : `Interest-rate risk is ${mode === 'policy' ? 'run by your policy' : 'delegated'}: at each review the rule writes and closes plain swaps of its own to keep the bank inside the board’s limits, beside whatever is ordered here. What it would do now is on Interest-rate risk.`}
      </RuleStatus>

      <Panel title="What there is to hedge" flush>
        <TableScroll>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">The bank holds or owes</th>
                <th scope="col" className={table.num}>
                  Amount
                </th>
                <th scope="col" className={table.num}>
                  At
                </th>
                <th scope="col" className={table.num}>
                  Hedged
                </th>
                <th scope="col" className={table.num}>
                  Could still be
                </th>
              </tr>
            </thead>
            <tbody>
              {view.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row" className={table.lead}>
                    {HEDGED_ITEM_LABELS[item.id].name}
                    <div className={table.under}>{HEDGED_ITEM_LABELS[item.id].with}</div>
                  </th>
                  <td className={table.num}>{formatMoney(item.amount)}</td>
                  <td className={table.num}>{rate(item.rate)}</td>
                  <td className={cx(table.num, table.figure, item.beyond && table.outside)}>
                    {formatMoney(item.hedged)}
                    <span className={table.under}>{item.beyond ? 'More than there is to hedge' : item.amount > 0 ? share(item.hedged / item.amount) : ''}</span>
                  </td>
                  <td className={table.num}>{formatMoney(item.room)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className={table.note}>A hedge is written only against something to hedge. One that outlives what it hedges is a bet on rates: the bank is told, and nothing is unwound for it.</p>
      </Panel>

      <Panel title="Hedge a share of what is held at fixed rates">
        <div className={table.stack} onFocus={() => setTopic('hedgeSimple')}>
          <div className={table.fields}>
            <NumberField label="Have hedged" hint={fixed ? `Of the ${formatMoney(fixed.amount)} held at fixed rates. ${formatMoney(already)} is hedged or on order.` : undefined} error={simpleError} suffix="%" value={simple.share} onChange={(next) => setSimple((s) => ({ ...s, share: next }))} />
            <Field label="For">{(control) => <Select {...control} className={cx(table.fill)} value={String(simpleQuote?.termMonths ?? '')} onValueChange={(months) => setSimple((s) => ({ ...s, months }))} options={(payFixed?.quotes ?? []).map((entry) => ({ value: String(entry.termMonths), label: termText(entry.termMonths) }))} />}</Field>
          </div>
          <p className={table.muted}>
            {wanted && simpleQuote
              ? `That takes a pay-fixed swap on ${formatMoney(wanted)}. The bank would pay ${rate(simpleQuote.rate)} fixed and receive the overnight rate, ${rate(view.index.rate)} today: ${Math.abs(carry) < 500 ? 'about nothing a year' : `about ${formatMoney(Math.abs(carry))} a year ${carry < 0 ? 'paid' : 'received'}`} while rates stay where they are, more received for each point they rise. What it does to the board’s limits is shown beside the orders.`
              : wantedShare !== null && fixed && fixed.amount * wantedShare <= already
                ? 'That much is hedged or on order already.'
                : `What is left to reach that share is less than the ${formatMoney(view.smallestNotional)} a dealer writes at the least.`}
          </p>
          <div>
            <Button disabled={!view.open || !wanted || !simpleQuote || full} onClick={() => (wanted && simpleQuote ? add({ kind: 'open', instrument: 'payFixedSwap', notional: Math.round(wanted * CENTS), termMonths: simpleQuote.termMonths }) : undefined)}>
              Add the swap
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title="Order a hedge">
        <div className={table.stack} onFocus={() => setTopic('hedgeOrder')}>
          <div className={table.fields}>
            <Field label="Hedge" hint={WHAT[ticket.instrument]}>
              {(control) => <Select {...control} className={cx(table.fill)} value={ticket.instrument} onValueChange={(instrument) => setTicket((t) => ({ ...t, instrument, months: String(instrumentOf.get(instrument)?.quotes.find((entry) => String(entry.termMonths) === t.months)?.termMonths ?? instrumentOf.get(instrument)?.quotes[0]?.termMonths ?? 12) }))} options={view.instruments.map((entry) => ({ value: entry.id, label: entry.name }))} />}
            </Field>
            <NumberField label="Notional" hint={`From ${formatMoney(view.smallestNotional)}. ${formatMoney(room)} is left to hedge with it.`} error={amountError} prefix="$" suffix="M" value={ticket.amount} onChange={(next) => setTicket((t) => ({ ...t, amount: next }))} />
            <Field label="Term">
              {(control) => (
                <Select
                  {...control}
                  className={cx(table.fill)}
                  value={String(quote?.termMonths ?? '')}
                  onValueChange={(months) => setTicket((t) => ({ ...t, months }))}
                  options={(chosen?.quotes ?? []).map((entry) => ({ value: String(entry.termMonths), label: option ? `${termText(entry.termMonths)}: struck at ${rate(entry.rate)}, a premium of ${share(entry.premiumShare, 2)}` : `${termText(entry.termMonths)} at ${rate(entry.rate)}` }))}
                />
              )}
            </Field>
            {option ? <NumberField label="Strike" hint="Empty strikes it at the swap rate for its term. A strike further from today’s rates costs less and pays later." error={strikeError} suffix="%" value={ticket.strike} onChange={(next) => setTicket((t) => ({ ...t, strike: next }))} /> : null}
          </div>
          <p className={table.muted}>
            {quote && amount !== null && !amountError
              ? option
                ? `At the swap rate for its term the premium is about ${formatMoney(amount * quote.premiumShare)}, paid when it is struck and taken to income over its life: ${formatMoney(amount * quote.premiumPerYear)} a year.`
                : `Struck at ${rate(quote.rate)} against ${rate(view.index.rate)} overnight today. A swap costs nothing to strike; the dealer holds cash against it, more when rates move against the bank.`
              : 'A swap is struck where it is worth nothing, the dealer’s spread against the bank. An option’s premium is paid at once.'}
          </p>
          <div>
            <Button
              disabled={!view.open || amount === null || Boolean(amountError) || Boolean(strikeError) || !quote || full}
              onClick={() => {
                if (amount === null || !quote) return;
                add({ kind: 'open', instrument: ticket.instrument, notional: Math.round(amount * CENTS), termMonths: quote.termMonths, ...(option && typeof strike === 'number' ? { strike } : {}) });
                setTicket((t) => ({ ...t, amount: '' }));
              }}
            >
              Add to orders
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title="Orders for the coming month" flush>
        {orders.length === 0 ? (
          <p className={table.note}>No hedge is waiting to be struck or closed.</p>
        ) : (
          <TableScroll>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order, i) => (
                  <tr key={i}>
                    <th scope="row" className={table.prose}>
                      {describe(order)}
                    </th>
                    <td className={table.num}>
                      <Button variant="quiet" onClick={() => setDraft(orders.filter((_, j) => j !== i))} aria-label={`Remove the order: ${describe(order)}`}>
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        <p className={table.note}>Orders are filled when the month is played, at that month’s rates, and are yours to place whoever decides interest-rate risk. A swap ordered for more than there is then to hedge is written for what there is.</p>
      </Panel>

      <Panel title="The book" flush>
        {view.hedges.length === 0 ? (
          <p className={table.note}>The bank holds no hedge.</p>
        ) : (
          <TableScroll onFocus={() => setTopic('hedgeClose')}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Hedge</th>
                  <th scope="col" className={table.num}>
                    Notional
                  </th>
                  <th scope="col" className={table.num}>
                    Rate or strike
                  </th>
                  <th scope="col" className={table.num}>
                    Ends
                  </th>
                  <th scope="col" className={table.num}>
                    Worth
                  </th>
                  <th scope="col" className={table.num}>
                    Paid the bank last month
                  </th>
                  <th scope="col">Close early</th>
                </tr>
              </thead>
              <tbody>
                {view.hedges.map((hedge) => (
                  <tr key={hedge.id}>
                    <th scope="row" className={table.lead}>
                      {hedge.name}
                      <div className={table.under}>{`Against ${HEDGED_ITEM_LABELS[hedge.item].name.toLowerCase()}; ${hedge.accounting === 'fairValue' ? 'marked against what the hedged loans are carried at' : 'marked through other comprehensive income'}`}</div>
                    </th>
                    <td className={table.num}>{formatMoney(hedge.notional)}</td>
                    <td className={table.num}>{rate(hedge.rate)}</td>
                    <td className={table.num}>{monthNameAt(now, hedge.endsMonth)}</td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(hedge.value, { signed: true })}
                      <span className={table.under}>{`Closing brings ${formatMoney(hedge.closeValue, { signed: true })}`}</span>
                    </td>
                    <td className={cx(table.num, table.figure)}>
                      {formatMoney(hedge.settled, { signed: true })}
                      <span className={table.under}>{`${formatMoney(hedge.yearAtTodaysRates, { signed: true })} a year at today’s rates`}</span>
                    </td>
                    <td>
                      <Checkbox
                        checked={closing.has(hedge.id)}
                        onCheckedChange={(checked) => setDraft(checked ? [...orders, { kind: 'close', hedge: hedge.id }] : orders.filter((order) => !(order.kind === 'close' && order.hedge === hedge.id)))}
                        label={<span className="sr-only">{`Close the ${hedge.name.toLowerCase()} on ${formatMoney(hedge.notional)} that ends in ${monthNameAt(now, hedge.endsMonth)}`}</span>}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
        {view.deferred.length > 0 ? (
          <p className={table.note}>{`Hedges closed early left ${view.deferred.map((entry) => `a ${gainOrLoss(entry.amount)} on a ${HEDGE_NAMES[entry.instrument].toLowerCase()}, taken to income over ${termText(entry.monthsLeft)}`).join('; ')}.`}</p>
        ) : null}
        <p className={table.note}>
          Every hedge settles each month against the overnight rate, into interest income or expense. A hedge closed early brings what it is then worth, less the dealer’s spread; that gain or loss comes into income over the months it had left to run.
          {view.month.opened + view.month.closed + view.month.ended > 0
            ? ` Last month ${formatMoney(view.month.opened)} was struck, ${formatMoney(view.month.closed)} closed and ${formatMoney(view.month.ended)} ran out; the hedges put ${formatMoney(view.month.interest, { signed: true })} into interest.`
            : ''}
        </p>
      </Panel>
    </DecisionPage>
  );
}

export function HedgesScreen() {
  const view = useView((engine) => engine.hedges(), []);
  const risk = useView((engine) => engine.rateRisk(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && risk && decisions ? <Editor view={view} risk={risk} decisions={decisions} /> : null;
}
