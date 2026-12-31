import { TableScroll } from '../components/TableScroll';
import { securitiesConfig } from '@denovo/config';
import type { DecisionPatch, DecisionsView, SecuritiesView, SecurityOrder } from '@denovo/sim';
import { Button, Field, Figure, Figures, Panel, SegmentedControl, Select, cx, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { NumberField } from '../components/NumberField';
import { gainOrLoss, monthNameAt, rate, readMillions, readWhole, share, termText } from '../figures';
import { couldBeSold, SECURITY_SECTOR_NAMES } from '../labels';
import { useGame } from '../state/game';
import { useAsk } from '../state/use-ask';
import { useDecision, useDraft, useTopics } from '../state/use-decision';
import { useView } from '../state/use-view';
import table from './decision-table.module.css';
import { NOTED } from '../components/noted';

const TOPICS = {
  securityOrder: 'Buying securities',
  securityLadder: 'Buying a ladder',
  securitySale: 'Selling securities',
  heldToMaturityTransfer: 'Moving securities to held to maturity',
  heldToMaturityRelease: 'Giving up held to maturity',
} as const;

type Kind = 'buy' | 'ladder' | 'sell' | 'hold' | 'release';
const KINDS = [
  { value: 'buy', label: 'Buy' },
  { value: 'ladder', label: 'Buy a ladder' },
  { value: 'sell', label: 'Sell' },
  { value: 'hold', label: 'Move to held to maturity' },
  { value: 'release', label: 'Give up held to maturity' },
] as const;
const TOPIC_OF: Record<Kind, keyof typeof TOPICS> = { buy: 'securityOrder', ladder: 'securityLadder', sell: 'securitySale', hold: 'heldToMaturityTransfer', release: 'heldToMaturityRelease' };

type Designation = 'afs' | 'htm';
const DESIGNATIONS = [
  { value: 'afs', label: 'Available for sale' },
  { value: 'htm', label: 'Held to maturity' },
] as const;
const DESIGNATION_NAMES: Record<Designation, string> = { afs: 'available for sale', htm: 'held to maturity' };
const SHARES = [0.25, 0.5, 0.75, 1] as const;
const CENTS = 100;

const className = (index: number) => securitiesConfig.classes[index]?.name ?? '';
const indexOf = (id: string) => securitiesConfig.classes.findIndex((c) => c.id === id);

interface Ticket {
  readonly kind: Kind;
  readonly classId: string;
  readonly designation: Designation;
  readonly maturity: string;
  readonly step: string;
  readonly amount: string;
  readonly share: string;
  /** The first and last month due of the holdings a sale or a transfer takes; null for the earliest and the latest held. */
  readonly from: number | null;
  readonly to: number | null;
}

/** The queue as drafted here; null while the one in force stands. */
type Draft = readonly SecurityOrder[] | null;
const EMPTY: Draft = null;

function Editor({ view, decisions }: { readonly view: SecuritiesView; readonly decisions: DecisionsView }) {
  const shell = useGame((s) => s.shell);
  const [draft, setDraft, reset] = useDraft<Draft>(EMPTY);
  const [guide, setTopic] = useTopics(TOPICS, 'securityOrder');
  // The ticket opens on what the investing rule buys most of, which is what the bank is used to holding.
  const first = view.classes.find((c) => c.id === decisions.securitiesPolicy.classId) ?? view.classes.find((c) => c.allowed) ?? view.classes[0];
  const [ticket, setTicket] = useState<Ticket>({ kind: 'buy', classId: first?.id ?? '', designation: 'afs', maturity: String(Math.min(first?.maxMaturityMonths ?? 12, Math.max(first?.minMaturityMonths ?? 12, 36))), step: '12', amount: '', share: '1', from: null, to: null });
  const orders = draft ?? view.orders;
  const now = shell?.month ?? { period: 0, year: 2026, monthOfYear: 7 };
  const month = (period: number) => monthNameAt(now, period);

  const selling = ticket.kind === 'sell' || ticket.kind === 'hold';
  const from: Designation = ticket.kind === 'hold' ? 'afs' : ticket.designation;
  const heldOf = (id: string, designation: Designation) => view.lots.filter((lot) => lot.classId === id && lot.designation === designation);
  const heldClasses = view.classes.filter((c) => heldOf(c.id, from).length > 0);
  const choices = selling ? heldClasses : ticket.kind === 'ladder' ? view.classes.filter((c) => !c.pool) : view.classes;
  const chosen = choices.find((c) => c.id === ticket.classId) ?? choices[0];
  const lots = chosen ? heldOf(chosen.id, from) : [];
  const dues = [...new Set(lots.map((lot) => lot.dueMonth))].sort((a, b) => a - b);
  const dueFrom = ticket.from !== null && dues.includes(ticket.from) ? ticket.from : (dues[0] ?? 0);
  const dueTo = ticket.to !== null && dues.includes(ticket.to) ? ticket.to : (dues[dues.length - 1] ?? 0);
  const taken = lots.filter((lot) => lot.dueMonth >= dueFrom && lot.dueMonth <= dueTo);
  const part = Number(ticket.share);

  const maturity = readWhole(ticket.maturity);
  const step = readWhole(ticket.step);
  const amount = readMillions(ticket.amount);
  const buying = ticket.kind === 'buy' || ticket.kind === 'ladder';
  const maturityError = buying && chosen && !chosen.pool && (maturity === null || maturity < chosen.minMaturityMonths || maturity > chosen.maxMaturityMonths) ? `${chosen.name} come with ${chosen.minMaturityMonths} to ${chosen.maxMaturityMonths} months to maturity.` : undefined;
  const stepError = ticket.kind === 'ladder' && (step === null || step < 1 || step > 120) ? 'Enter the months between rungs, from 1 to 120.' : undefined;
  const amountError = !buying || ticket.amount.trim() === '' ? undefined : amount === null ? 'Enter an amount in millions of dollars.' : undefined;
  const closed = buying && ticket.designation === 'htm' && !view.heldToMaturity.open;
  const closedText = `The bank may put nothing into held to maturity until ${view.heldToMaturity.opensMonth === null ? 'later' : month(view.heldToMaturity.opensMonth)}.`;
  const nearest = chosen && maturity !== null ? chosen.quotes.reduce((best, quote) => (Math.abs(quote.maturityMonths - maturity) < Math.abs(best.maturityMonths - maturity) ? quote : best), chosen.quotes[0] ?? { maturityMonths: 0, yield: 0, durationYears: 0 }) : null;

  const patch = useMemo<DecisionPatch | null>(() => (draft ? { orders: draft } : null), [draft]);
  const decision = useDecision(patch, reset);

  const add = (order: SecurityOrder) => setDraft((d) => [...(d ?? view.orders), order]);
  const range = (): { dueFrom?: number; dueTo?: number } => (dues.length > 0 && (dueFrom !== dues[0] || dueTo !== dues[dues.length - 1]) ? { dueFrom, dueTo } : {});
  /** The order the ticket makes as it is filled in; null while it makes none. */
  const drawn = ((): SecurityOrder | null => {
    if (ticket.kind === 'release') return view.totals.heldToMaturity.carried > 0 && !orders.some((order) => order.kind === 'transfer' && order.to === 'afs') ? { kind: 'transfer', to: 'afs' } : null;
    if (!chosen) return null;
    const classIndex = indexOf(chosen.id);
    if (ticket.kind === 'sell') return taken.length > 0 ? { kind: 'sell', classIndex, share: part, ...(from === 'htm' ? { designation: 'htm' as const } : {}), ...range() } : null;
    if (ticket.kind === 'hold') return taken.length > 0 && view.heldToMaturity.open ? { kind: 'transfer', to: 'htm', classIndex, share: part, ...range() } : null;
    if (maturity === null || amount === null || !(amount > 0) || maturityError || amountError || closed) return null;
    const cents = Math.round(amount * CENTS);
    if (ticket.kind === 'buy') return { kind: 'buy', classIndex, designation: ticket.designation, maturityMonths: chosen.pool ? chosen.maxMaturityMonths : maturity, amount: cents };
    return step === null || stepError ? null : { kind: 'ladder', classIndex, designation: ticket.designation, stepMonths: step, longestMonths: maturity, amount: cents };
  })();
  /** The queue and the order on the ticket, filled one after another by the rule the month fills them by, at today's prices. */
  const asked = drawn ? [...orders, drawn] : orders;
  const queue = useAsk((engine) => engine.securityQueue(asked), JSON.stringify(asked), 0).value;
  const free = queue ? Math.max(0, orders.length > 0 ? (queue.fills[orders.length - 1]?.free ?? 0) : queue.free) : null;
  const overnight = queue ? Math.min(free ?? 0, orders.length > 0 ? (queue.fills[orders.length - 1]?.lentOvernight ?? 0) : queue.lentOvernight) : 0;
  const outcome = drawn && queue ? queue.fills[orders.length] : undefined;
  const nothing = outcome !== undefined && ((ticket.kind === 'sell' && outcome.raised === 0) || (ticket.kind === 'hold' && outcome.moved === 0));
  const canAdd = drawn !== null && !nothing;
  const onAdd = () => {
    if (!drawn) return;
    add(drawn);
    if (buying) setTicket((t) => ({ ...t, amount: '' }));
  };
  /** True where an order of the queue before the `i`th gives up held to maturity: nothing is moved into it, or bought to hold, after that. */
  const gaveUpBefore = (i: number) => queue !== null && queue.fills.slice(0, i).some((fill) => fill.gaveUp);
  /** What was ordered in Funding for the same month is not in the reckoning: the month raises it first, as far as its lenders and limits go. */
  const leftOut = queue && queue.ordered > 0 ? `The ${formatMoney(queue.ordered)} ordered in Funding is not counted here: what is raised of it comes in first.` : null;
  /** What stands in the way of an order of the queue, or null: the orders before it take the cash or the securities it needs, or give up held to maturity. */
  const shortOf = (i: number): string | null => {
    const order = orders[i];
    const fill = queue?.fills[i];
    if (!order || !fill) return null;
    if (order.kind === 'buy' || order.kind === 'ladder') {
      const sale = order.designation === 'htm' && gaveUpBefore(i) ? 'It is bought for sale: an order before it gives up held to maturity.' : null;
      const cash = fill.cut > 0 ? (fill.bought > 0 ? `There is cash today for ${formatMoney(fill.bought)} of it.` : 'There is no cash for it today.') : null;
      return [cash, cash && leftOut, sale].filter(Boolean).join(' ') || null;
    }
    if (order.kind === 'sell') return fill.raised === 0 ? 'Nothing is left to sell: the orders before it, or pledges, take it all.' : null;
    return order.to === 'htm' && fill.moved === 0 ? (gaveUpBefore(i) ? 'Nothing is moved: an order before it gives up held to maturity.' : 'Nothing is left to move.') : null;
  };

  /** True where what an order is short of could be paid for by what is ordered in Funding: a remark, then, and no fault. */
  const mayBePaid = (i: number) => queue !== null && (queue.fills[i]?.cut ?? 0) > 0 && queue.fills.slice(0, i + 1).reduce((sum, fill) => sum + fill.cut, 0) <= queue.ordered;

  /** An order of the queue, in words. */
  const describe = (order: SecurityOrder): string => {
    const lotsOf = (o: { dueFrom?: number; dueTo?: number }) => (o.dueFrom === undefined && o.dueTo === undefined ? '' : `, those coming due ${o.dueFrom === o.dueTo ? `in ${month(o.dueFrom ?? 0)}` : `from ${month(o.dueFrom ?? 0)} to ${month(o.dueTo ?? 0)}`}`);
    const of = (value: number) => (value === 1 ? 'all' : formatPercent(value, { kind: 'ratio', decimals: 0 }));
    switch (order.kind) {
      case 'buy':
        return `Buy ${formatMoney(order.amount / CENTS)} of ${className(order.classIndex).toLowerCase()}, ${termText(order.maturityMonths)}, ${DESIGNATION_NAMES[order.designation]}`;
      case 'ladder':
        return `Buy ${formatMoney(order.amount / CENTS)} of ${className(order.classIndex).toLowerCase()} on a ladder: a rung every ${termText(order.stepMonths)} out to ${termText(order.longestMonths)}, ${DESIGNATION_NAMES[order.designation]}`;
      case 'sell':
        return `Sell ${of(order.share)} of the ${className(order.classIndex).toLowerCase()} ${DESIGNATION_NAMES[order.designation ?? 'afs']}${lotsOf(order)}`;
      case 'transfer':
        return order.to === 'afs' ? 'Make everything held to maturity available for sale' : `Move ${of(order.share)} of the ${className(order.classIndex).toLowerCase()} available for sale to held to maturity${lotsOf(order)}`;
    }
  };
  /** Another security: a maturity typed for the last one is brought inside what this one comes in. */
  const pick = (classId: string) =>
    setTicket((t) => {
      const next = view.classes.find((c) => c.id === classId);
      const typed = readWhole(t.maturity);
      return { ...t, classId, from: null, to: null, maturity: next && typed !== null ? String(Math.min(next.maxMaturityMonths, Math.max(next.minMaturityMonths, typed))) : t.maturity };
    });
  const classField = (
    <Field label="Security" hint={chosen ? `${SECURITY_SECTOR_NAMES[chosen.sector]}. Risk weight ${share(chosen.riskWeight)}.${chosen.allowed ? '' : ' The investment policy does not allow it.'}` : undefined}>
      {(control) => <Select {...control} className={cx(table.fill)} value={chosen?.id ?? ''} onValueChange={pick} options={choices.map((c) => ({ value: c.id, label: c.name }))} />}
    </Field>
  );
  const designationField = (label: string) => (
    <Field label={label} error={closed ? closedText : undefined}>
      {(control) => <Select {...control} className={cx(table.fill)} value={ticket.designation} onValueChange={(designation) => setTicket((t) => ({ ...t, designation, from: null, to: null }))} options={DESIGNATIONS} />}
    </Field>
  );
  const dueOptions = dues.map((period) => ({ value: String(period), label: month(period) }));

  return (
    <DecisionPage {...guide} {...decision} applyLabel="Place orders">
      <Panel title="Cash and securities">
        <Figures className={NOTED}>
          <Figure label="Cash on hand" value={formatMoney(decisions.cash)}>
            <span>{free !== null && queue ? `${formatMoney(free)} free for purchases${orders.length > 0 ? ' once the orders below are filled, at today’s prices' : ''}: what is over the ${formatMoney(queue.minimumCash)} the bank keeps in cash, with what its securities pay as the month opens${overnight >= 0.5 ? `. Of it ${formatMoney(overnight)} is lent to other banks overnight, and is called back as a purchase needs it` : ''}` : ''}</span>
          </Figure>
          <Figure label="Securities, at market value" value={formatMoney(view.totals.marketValue)} />
          <Figure label="Available for sale" value={formatMoney(view.totals.availableForSale.marketValue)}>
            <span>{couldBeSold(view.totals.freeToSell, view.totals.pledged > 0)}</span>
          </Figure>
          <Figure label="Held to maturity" value={formatMoney(view.totals.heldToMaturity.carried)}>
            <span>{view.heldToMaturity.open ? '' : closedText}</span>
          </Figure>
        </Figures>
      </Panel>

      <Panel title="Trade ticket">
        <div className={table.stack} onFocus={() => setTopic(TOPIC_OF[ticket.kind])}>
          <SegmentedControl label="Kind of trade" value={ticket.kind} onValueChange={(kind) => (setTopic(TOPIC_OF[kind]), setTicket((t) => ({ ...t, kind, from: null, to: null })))} options={KINDS} wraps />
          {ticket.kind === 'release' ? (
            <p className={table.muted}>
              Makes everything the bank holds to maturity available for sale, {formatMoney(view.totals.heldToMaturity.carried)} today, marked to market from then on: the {gainOrLoss(view.totals.heldToMaturity.unrealized)} not yet in any account comes into equity. The bank may
              then hold nothing to maturity for {termText(view.heldToMaturity.taintMonths)}.
            </p>
          ) : choices.length === 0 ? (
            <p className={table.muted}>{from === 'htm' ? 'The bank holds nothing to maturity.' : 'The bank holds nothing available for sale.'}</p>
          ) : buying ? (
            <>
              <div className={table.fields}>
                {classField}
                {designationField('Held as')}
                {chosen?.pool ? (
                  <Field label="Term">{() => <span>{`${termText(chosen.maxMaturityMonths)}: a pool comes at its full term and repays month by month`}</span>}</Field>
                ) : (
                  <NumberField label={ticket.kind === 'ladder' ? 'Longest rung' : 'Maturity'} hint={chosen ? `${chosen.minMaturityMonths} to ${chosen.maxMaturityMonths} months.` : undefined} error={maturityError} suffix="months" inputMode="numeric" value={ticket.maturity} onChange={(maturity) => setTicket((t) => ({ ...t, maturity }))} />
                )}
                {ticket.kind === 'ladder' ? <NumberField label="Months between rungs" error={stepError} suffix="months" inputMode="numeric" value={ticket.step} onChange={(step) => setTicket((t) => ({ ...t, step }))} /> : null}
                <NumberField label="Amount" error={amountError} prefix="$" suffix="M" value={ticket.amount} onChange={(amount) => setTicket((t) => ({ ...t, amount }))} />
              </div>
              {nearest ? (
                <p className={table.muted}>
                  A new issue of {termText(nearest.maturityMonths)} yields {rate(nearest.yield)} today, with a duration of {nearest.durationYears.toFixed(1)} years
                  {amount !== null ? `: about ${formatMoney(amount * nearest.yield)} of interest a year on ${formatMoney(amount)}` : ''}. {ticket.kind === 'ladder' ? 'A ladder spreads the amount evenly over its rungs, so that the same sum comes due at every step.' : ''}
                </p>
              ) : null}
              {outcome && outcome.cut > 0 ? (
                <p className={table.muted} role="status">
                  {outcome.bought > 0 ? `There is cash today for ${formatMoney(outcome.bought)} of it${leftOut ? '' : ', and no more is bought'}.` : `There is no cash for it today${leftOut ? '' : ', and nothing is bought'}.`} {leftOut ?? 'An advance or certificates ordered in Funding come in before the month’s purchases.'}
                </p>
              ) : null}
            </>
          ) : (
            <>
              <div className={table.fields}>
                {ticket.kind === 'sell' ? designationField('Held as') : null}
                {classField}
                <Field label={ticket.kind === 'sell' ? 'How much of them' : 'How much of them to move'}>
                  {(control) => <Select {...control} className={cx(table.fill)} value={ticket.share} onValueChange={(next) => setTicket((t) => ({ ...t, share: next }))} options={SHARES.map((value) => ({ value: String(value), label: value === 1 ? 'All' : formatPercent(value, { kind: 'ratio', decimals: 0 }) }))} />}
                </Field>
                {dues.length > 1 ? (
                  <>
                    <Field label="Holdings coming due from">{(control) => <Select {...control} className={cx(table.fill)} value={String(dueFrom)} onValueChange={(value) => setTicket((t) => ({ ...t, from: Number(value), to: Math.max(Number(value), dueTo) }))} options={dueOptions} />}</Field>
                    <Field label="To">{(control) => <Select {...control} className={cx(table.fill)} value={String(dueTo)} onValueChange={(value) => setTicket((t) => ({ ...t, to: Number(value), from: Math.min(Number(value), dueFrom) }))} options={dueOptions} />}</Field>
                  </>
                ) : null}
              </div>
              {!outcome ? (
                ticket.kind === 'hold' && !view.heldToMaturity.open ? <p className={table.muted}>{closedText}</p> : null
              ) : nothing ? (
                <p className={table.muted}>{ticket.kind === 'sell' ? 'Nothing of them is left to sell: the orders below, or what is pledged to depositors and lenders, take it all.' : gaveUpBefore(orders.length) ? 'None of them can be moved: an order below gives up held to maturity.' : 'Nothing of them is left to move: the orders below take it all.'}</p>
              ) : ticket.kind === 'sell' ? (
                <p className={outcome.gaveUp ? table.error : table.muted} role={outcome.gaveUp ? 'alert' : undefined}>
                  At today’s prices the sale fetches about {formatMoney(outcome.raised)} and realizes a {gainOrLoss(outcome.gain)}, which comes into income and into regulatory capital when the month is played.
                  {outcome.gaveUp
                    ? ` It sells securities held to maturity that are more than ${termText(view.heldToMaturity.nearMaturityMonths)} from coming due: everything left in held to maturity then becomes available for sale and is marked to market, and the bank may hold nothing to maturity for ${termText(view.heldToMaturity.taintMonths)}.`
                    : ''}{' '}
                  Securities pledged to depositors and lenders are not sold.
                </p>
              ) : (
                <p className={table.muted}>
                  {`About ${formatMoney(outcome.moved + outcome.gain)} moves at what it is worth today. What it had gained or lost against cost, a ${gainOrLoss(outcome.gain)}, stays in equity and is run off over the life of the securities with no effect on income; from then on rates no longer move what they are carried at. They cannot be sold again without giving up held to maturity altogether.`}
                </p>
              )}
            </>
          )}
          <div>
            <Button onClick={onAdd} disabled={!canAdd}>
              Add to orders
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title="Orders for the coming month" flush>
        {orders.length === 0 ? (
          <p className={table.note}>No trades are waiting.</p>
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
                      {shortOf(i) ? <span className={mayBePaid(i) ? table.muted : table.error}> {shortOf(i)}</span> : null}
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
        <p className={table.note}>
          Orders are filled once, in the order listed, when the month is played, at that month’s prices, each on what the ones before it left: a purchase at par at the yield of the day and as far as there is cash above what the bank keeps, money lent overnight included, a sale at what the holding is then worth. They are yours to place whoever decides investments, and a rule goes on investing
          spare cash around them.
        </p>
      </Panel>

      {chosen && buying ? (
        <Panel title={`What a new issue of ${chosen.name.toLowerCase()} yields today`} flush>
          <TableScroll>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Maturity</th>
                  <th scope="col" className={table.num}>
                    Yield
                  </th>
                  <th scope="col" className={table.num}>
                    Duration, years
                  </th>
                </tr>
              </thead>
              <tbody>
                {chosen.quotes.map((quote) => (
                  <tr key={quote.maturityMonths}>
                    <th scope="row">{termText(quote.maturityMonths)}</th>
                    <td className={table.num}>{rate(quote.yield)}</td>
                    <td className={table.num}>{quote.durationYears.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </Panel>
      ) : null}
    </DecisionPage>
  );
}

export function TradeTicketScreen() {
  const view = useView((engine) => engine.securities(), []);
  const decisions = useView((engine) => engine.decisions(), []);
  return view && decisions ? <Editor view={view} decisions={decisions} /> : null;
}
