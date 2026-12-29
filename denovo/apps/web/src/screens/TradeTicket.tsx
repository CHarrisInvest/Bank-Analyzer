import { TableScroll } from '../components/TableScroll';
import { securitiesConfig } from '@denovo/config';
import type { DecisionPatch, DecisionsView, SecuritiesView, SecurityOrder } from '@denovo/sim';
import { Button, Field, Figure, Figures, Panel, SegmentedControl, Select, cx, formatMoney, formatPercent } from '@denovo/ui';
import { useMemo, useState } from 'react';
import { DecisionPage } from '../components/DecisionPage';
import { NumberField } from '../components/NumberField';
import { gainOrLoss, monthNameAt, rate, readMillions, readWhole, share, termText } from '../figures';
import { SECURITY_SECTOR_NAMES } from '../labels';
import { useGame } from '../state/game';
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
  const fetches = taken.reduce((sum, lot) => sum + lot.marketValue, 0) * part;
  const realized = taken.reduce((sum, lot) => sum + lot.unrealized, 0) * part;
  const taints = ticket.kind === 'sell' && from === 'htm' && taken.some((lot) => lot.monthsLeft > view.heldToMaturity.nearMaturityMonths);

  const maturity = readWhole(ticket.maturity);
  const step = readWhole(ticket.step);
  const amount = readMillions(ticket.amount);
  /** What the queue as it stands would spend and raise, dollars: a sale's proceeds are an estimate at today's prices. */
  const spent = orders.reduce((sum, order) => sum + (order.kind === 'buy' || order.kind === 'ladder' ? order.amount / CENTS : 0), 0);
  const raised = orders.reduce((sum, order) => {
    if (order.kind !== 'sell') return sum;
    const id = securitiesConfig.classes[order.classIndex]?.id ?? '';
    const sold = heldOf(id, order.designation ?? 'afs').filter((lot) => lot.dueMonth >= (order.dueFrom ?? 0) && lot.dueMonth <= (order.dueTo ?? Number.MAX_SAFE_INTEGER));
    return sum + sold.reduce((total, lot) => total + lot.marketValue, 0) * order.share;
  }, 0);
  const free = decisions.cash + raised - spent;
  const buying = ticket.kind === 'buy' || ticket.kind === 'ladder';
  const maturityError = buying && chosen && !chosen.pool && (maturity === null || maturity < chosen.minMaturityMonths || maturity > chosen.maxMaturityMonths) ? `${chosen.name} come with ${chosen.minMaturityMonths} to ${chosen.maxMaturityMonths} months to maturity.` : undefined;
  const stepError = ticket.kind === 'ladder' && (step === null || step < 1 || step > 120) ? 'Enter the months between rungs, from 1 to 120.' : undefined;
  const amountError = !buying || ticket.amount.trim() === '' ? undefined : amount === null ? 'Enter an amount in millions of dollars.' : amount > free + 0.5 ? `Only ${formatMoney(Math.max(0, free))} of cash is free.` : undefined;
  const closed = buying && ticket.designation === 'htm' && !view.heldToMaturity.open;
  const closedText = `The bank may put nothing into held to maturity until ${view.heldToMaturity.opensMonth === null ? 'later' : month(view.heldToMaturity.opensMonth)}.`;
  const nearest = chosen && maturity !== null ? chosen.quotes.reduce((best, quote) => (Math.abs(quote.maturityMonths - maturity) < Math.abs(best.maturityMonths - maturity) ? quote : best), chosen.quotes[0] ?? { maturityMonths: 0, yield: 0, durationYears: 0 }) : null;

  const patch = useMemo<DecisionPatch | null>(() => (draft ? { orders: draft } : null), [draft]);
  const decision = useDecision(patch, reset);

  const add = (order: SecurityOrder) => setDraft((d) => [...(d ?? view.orders), order]);
  const range = (): { dueFrom?: number; dueTo?: number } => (dues.length > 0 && (dueFrom !== dues[0] || dueTo !== dues[dues.length - 1]) ? { dueFrom, dueTo } : {});
  let canAdd = false;
  let onAdd: () => void = () => undefined;
  if (ticket.kind === 'buy' && chosen && maturity !== null && amount !== null && !maturityError && !amountError && !closed) {
    canAdd = true;
    onAdd = () => {
      add({ kind: 'buy', classIndex: indexOf(chosen.id), designation: ticket.designation, maturityMonths: chosen.pool ? chosen.maxMaturityMonths : maturity, amount: Math.round(amount * CENTS) });
      setTicket((t) => ({ ...t, amount: '' }));
    };
  } else if (ticket.kind === 'ladder' && chosen && maturity !== null && step !== null && amount !== null && !maturityError && !stepError && !amountError && !closed) {
    canAdd = true;
    onAdd = () => {
      add({ kind: 'ladder', classIndex: indexOf(chosen.id), designation: ticket.designation, stepMonths: step, longestMonths: maturity, amount: Math.round(amount * CENTS) });
      setTicket((t) => ({ ...t, amount: '' }));
    };
  } else if (ticket.kind === 'sell' && chosen && taken.length > 0) {
    canAdd = true;
    onAdd = () => add({ kind: 'sell', classIndex: indexOf(chosen.id), share: part, ...(from === 'htm' ? { designation: 'htm' as const } : {}), ...range() });
  } else if (ticket.kind === 'hold' && chosen && taken.length > 0 && view.heldToMaturity.open) {
    canAdd = true;
    onAdd = () => add({ kind: 'transfer', to: 'htm', classIndex: indexOf(chosen.id), share: part, ...range() });
  } else if (ticket.kind === 'release' && view.totals.heldToMaturity.carried > 0 && !orders.some((order) => order.kind === 'transfer' && order.to === 'afs')) {
    canAdd = true;
    onAdd = () => add({ kind: 'transfer', to: 'afs' });
  }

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
            <span>{orders.length > 0 ? `${formatMoney(Math.max(0, free))} free once the orders below are filled, at today’s prices` : ''}</span>
          </Figure>
          <Figure label="Securities, at market value" value={formatMoney(view.totals.marketValue)} />
          <Figure label="Available for sale and not pledged" value={formatMoney(view.totals.freeToSell)} />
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
              {ticket.kind === 'sell' ? (
                <p className={taints ? table.error : table.muted} role={taints ? 'alert' : undefined}>
                  At today’s prices the sale fetches about {formatMoney(fetches)} and realizes a {gainOrLoss(realized)}, which comes into income and into regulatory capital when the month is played.
                  {taints
                    ? ` It sells securities held to maturity that are more than ${termText(view.heldToMaturity.nearMaturityMonths)} from coming due: everything the bank holds to maturity then becomes available for sale and is marked to market, and it may hold nothing to maturity for ${termText(view.heldToMaturity.taintMonths)}.`
                    : ''}{' '}
                  Securities pledged to depositors and lenders are not sold.
                </p>
              ) : (
                <p className={table.muted}>
                  {view.heldToMaturity.open
                    ? `About ${formatMoney(fetches)} moves at what it is worth today. What it had gained or lost against cost, a ${gainOrLoss(realized)}, stays in equity and is run off over the life of the securities with no effect on income; from then on rates no longer move what they are carried at. They cannot be sold again without giving up held to maturity altogether.`
                    : closedText}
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
          Orders are filled once, in the order listed, when the month is played, at that month’s prices: a purchase at par at the yield of the day, a sale at what the holding is then worth. They are yours to place whoever decides investments, and a rule goes on investing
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
