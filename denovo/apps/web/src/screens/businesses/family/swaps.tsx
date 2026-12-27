/** Customers' swaps (12_business_lines.md §4.3; Stage 35, E9): the loans that can carry one with what the month would make of each, the swaps there are with both their sides, the collateral, the desk's limits and its figures. */
import { swapsUi, type SWAP_ORDERS, type SWAP_TOPICS } from '@denovo/config';
import type { MonthRef, SwapLoan, SwapPairRow, SwapsView } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, rate, share, termText } from '../../../figures';
import { limitName } from '../../../risk-lines';
import type { UndatedOrders } from '../../../state/signed';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FiguresPanel } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { nameOf, partnershipsPath } from '../partnership-words';
import { useFamily } from '../use-family';
import { count, short } from './rows';
import { same } from './same';
import { FEES, gradeName, claimsOf, HEAD, heldText, otherDealers, owedText, planSwaps, planTerms, replacement, shownFee, swapCosts, swapIncome, swapRows, swapsAhead, turnedDownText, verdictOf, type SignDraft, type TermsDraft } from './swaps-words';

const words = swapsUi, { orders: named, topics } = words;
type Kind = (typeof SWAP_ORDERS)[number];
type Topic = (typeof SWAP_TOPICS)[number];
const At = ({ topic, explain, children }: { readonly topic: Topic; readonly explain: (topic: Topic) => void; readonly children: ReactNode }) => <div onFocusCapture={() => explain(topic)}>{children}</div>;

/** The loans that can carry a swap. `chosen`: those with one drafted. */
export function SwapLoans({ loans, now, chosen, ahead, onChoose }: { readonly loans: readonly SwapLoan[]; readonly now: MonthRef; readonly chosen: readonly number[]; readonly ahead: ReturnType<typeof swapsAhead>; readonly onChoose: (loans: readonly number[]) => void }) {
  const all = loans.every((loan) => chosen.includes(loan.loan));
  return (
    <>
      <div className={table.noteBlock}>
        <div>
          <Button onClick={() => onChoose(all ? [] : loans.map((loan) => loan.loan))}>{all ? 'Choose none' : 'Choose all of them'}</Button>
        </div>
      </div>
      <TableScroll label="Loans that can carry a swap">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              {['Owed', 'Left to run', 'Fixed rate today'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
              <th scope="col">{`${monthNameAt(now, now.period)}, as things stand`}</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => {
              const on = chosen.includes(loan.loan), verdict = on && ahead ? verdictOf(loan.loan, ahead) : null;
              return (
                <tr key={loan.loan}>
                  <th scope="row" className={table.lead}>
                    <Checkbox checked={on} onCheckedChange={(next) => onChoose(next ? [...chosen, loan.loan] : chosen.filter((one) => one !== loan.loan))} label={loan.borrower} />
                    <span className={styles.what}>{`${loan.product}. ${gradeName(loan.grade)} credit`}</span>
                  </th>
                  <td className={table.num}>{short(loan.owed)}</td>
                  <td className={table.num}>{termText(loan.left)}</td>
                  <td className={table.num}>{rate(loan.fixed)}</td>
                  <td className={cx(table.prose, verdict && !verdict.signed ? table.outside : undefined)}>{!on ? 'Not chosen' : verdict ? verdict.says : 'Being worked out'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableScroll>
    </>
  );
}
const pairName = (pair: SwapPairRow) => `${pair.borrower}, ${short(pair.notional)}`;

export function SwapOrders({ business, now }: FamilyProps) {
  const view = useFamily('swaps', business.id), rows = useView((engine) => engine.deskTerms(), []), [picked, setKind] = useState<Kind>('sign'), [topic, setTopic] = useState<Topic>('loans'), [draft, setDraft] = useState<SignDraft>({}), [terms, setTerms] = useState<TermsDraft>({});
  const [ended, setEnded] = useState<string | null>(null), [dealer, setDealer] = useState<string | null>(null);
  const reset = () => { setDraft({}); setTerms({}); setEnded(null); };
  useEffect(reset, [now.period]);
  const open = view?.pairs.filter((pair) => pair.dealer === null) ?? [], kinds = !view || view.closed !== null ? [] : (['sign', 'terms', 'close', 'replace'] as const).filter((id) => ({ sign: view.signClosed === null, terms: view.termsClosed === null, close: view.pairs.length > 0, replace: open.length > 0 })[id]);
  const kind: Kind = kinds.includes(picked) ? picked : (kinds[0] ?? 'terms'), plan = view ? planSwaps(view, draft) : null, set = view ? planTerms(view.policy, terms) : null, changed = view !== null && set !== null && !same(set.policy, { ...view.policy, override: false });
  const bar = rows?.find((row) => row.id === business.id)?.takes.mode ?? null, from = kind === 'replace' ? open : (view?.pairs ?? []), pair = from.find((one) => String(one.loan) === ended) ?? from[0], others = view ? otherDealers(view.dealer) : [], to = dealer ?? others[0]?.value ?? '';
  const wrong = set ? (Object.values(set.problems)[0] ?? (view && set.policy.mode !== view.policy.mode ? bar : null)) : null;
  let order: UndatedOrders | null = null;
  if (view && plan && set) {
    if (kind === 'sign' && plan.order) order = { swaps: plan.order };
    if (kind === 'terms' && changed && !wrong) order = { swaps: { id: view.id, policy: set.policy } };
    if (kind === 'close' && pair && ended !== null) order = { swaps: { id: view.id, close: { loan: pair.loan, customerConsent: true, dealerConsent: true } } };
    if (kind === 'replace' && pair && to) order = { swaps: replacement(view, pair.loan, to, now) };
  }
  const { value } = useMonthAhead(business.id, kind === 'sign' || kind === 'replace' ? order : null), ahead = swapsAhead(value);
  if (!view || !plan || !set) return null;
  const { policy, problems } = set, about: Topic = kind === 'close' || kind === 'replace' ? kind : kind === 'terms' ? (['mode', 'fee', 'utilization', 'review'].includes(topic) ? topic : 'mode') : ['loans', 'part', 'alone'].includes(topic) ? topic : 'loans';
  return (
    <MonthOrder
      now={now} closed={kinds.length > 0 ? null : (view.closed ?? view.termsClosed)} kinds={kinds.map((id) => ({ id, name: named[id].name }))} kind={kind} topic={topics[about]} order={order} problem={kind === 'sign' ? plan.problem : kind === 'terms' ? wrong : null} apply={named[kind].apply}
      onKind={(next) => { setKind(next); setEnded(null); }} onReset={reset}
    >
      <p className={table.note}>{named[kind].says}</p>
      {kind !== 'sign' && view.signClosed !== null && !view.winding ? <p className={table.note}>{`No swap can be signed now. ${view.signClosed}`}</p> : null}
      {kind === 'sign' ? (
        <>
          <At topic="loans" explain={setTopic}>
            <SwapLoans loans={view.loans} now={now} chosen={draft.loans ?? []} ahead={ahead} onChoose={(loans) => setDraft((all) => ({ ...all, loans }))} />
          </At>
          <div className={table.noteBlock}>
            <At topic="part" explain={setTopic}>
              <NumberField label={topics.part.label} suffix="%" value={draft.part ?? '100'} onChange={(part) => setDraft((all) => ({ ...all, part }))} hint="Of what is owed on each loan chosen, less a dollar: a swap larger than its loan is refused." error={plan.problem ?? undefined} />
            </At>
            {view.policy.mode === 'manual' ? null : (
              <At topic="alone" explain={setTopic}>
                <Checkbox checked={draft.alone ?? false} onCheckedChange={(alone) => setDraft((all) => ({ ...all, alone }))} label="Use all of the room you set this month, whatever its rule keeps back" />
              </At>
            )}
            <p role="status">{plan.size === 0 ? 'No loans are chosen yet.' : `${short(plan.size)} of swaps. Carrying them out costs ${short(plan.costs)}, and the dealer holds ${short(plan.margin)} of the bank’s cash from the start.`}</p>
            <p className={table.muted}>The projection beside this shows no effect of new swaps: it holds the bank’s large loans together with all the others.</p>
            {ahead && plan.order ? <p>{`${monthNameAt(now, now.period)}, as things stand: ${short(ahead.signed)} would be signed, for ${short(ahead.fee)} of fees.`}</p> : null}
          </div>
        </>
      ) : kind === 'terms' ? (
        <div className={table.noteBlock}>
          <ModeControl area="on customers’ swaps" saved={view.policy.mode} value={policy.mode} onChange={(mode) => setTerms((all) => ({ ...all, mode }))} notes={words.modes} onFocus={() => setTopic('mode')} />
          {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
          <div className={styles.terms}>
            <At topic="fee" explain={setTopic}>
              <NumberField label={topics.fee.label} suffix="%" value={terms.fee ?? shownFee(policy.fee)} onChange={(fee) => setTerms((all) => ({ ...all, fee }))} hint={`Of each swap’s size. The usual fee is ${shownFee(FEES.most)}%, and none higher can be set.`} error={problems.fee} />
            </At>
            <At topic="utilization" explain={setTopic}>
              <NumberField label={topics.utilization.label} suffix="%" value={terms.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => setTerms((all) => ({ ...all, utilization }))} hint={`Of the ${short(view.carries)} its people can carry in a month.`} error={problems.utilization} />
            </At>
          </div>
          <At topic="review" explain={setTopic}>
            {policy.mode === 'delegated' ? <p className={table.muted}>Its head has the monthly review made, whatever is set.</p> : <Checkbox checked={policy.review} onCheckedChange={(review) => setTerms((all) => ({ ...all, review }))} label="Have its swaps looked at every month" />}
          </At>
        </div>
      ) : (
        <div className={table.noteBlock}>
          <div className={styles.terms}>
            <Field label="Swap">{(control) => <Select {...control} value={kind === 'close' && ended === null ? 'none' : String(pair?.loan)} onValueChange={(next) => setEnded(next === 'none' ? null : next)} options={[...(kind === 'close' ? [{ value: 'none', label: 'Choose a swap' }] : []), ...from.map((one) => ({ value: String(one.loan), label: pairName(one) }))]} />}</Field>
            {kind === 'replace' ? <Field label="Dealer">{(control) => <Select {...control} value={to} onValueChange={setDealer} options={others} />}</Field> : null}
          </div>
          {pair && (kind === 'replace' || ended !== null) ? <p>{`As the last month closed: ${owedText(pair).replace(/^./, (first) => first.toLowerCase())}`}</p> : null}
          {kind === 'replace' && ahead && pair ? <p>{ahead.refusals.length > 0 ? verdictOf(pair.loan, ahead).says : 'It would be signed as the month is played.'}</p> : null}
        </div>
      )}
    </MonthOrder>
  );
}

export function SwapPairs({ pairs, now }: { readonly pairs: readonly SwapPairRow[]; readonly now: MonthRef }) {
  return (
    <div className={styles.family}>
      <TableScroll label="Its swaps">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Customer</th>
              <th scope="col">Dealer</th>
              {['Size', 'Fixed rate', 'Ends', 'Cash at the dealer'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
              <th scope="col">If it ended today</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map((pair) => (
              <tr key={pair.loan}>
                <th scope="row" className={table.lead}>
                  {pair.borrower}
                  {pair.detached ? <span className={styles.what}>Its loan is gone or changed. The swap runs on.</span> : null}
                </th>
                <td className={pair.dealer === null ? table.outside : undefined}>{pair.dealer === null ? 'Failed. Open on one side' : nameOf(pair.dealer)}</td>
                <td className={table.num}>{short(pair.notional)}</td>
                <td className={table.num}>{rate(pair.fixed)}</td>
                <td className={table.num}>{monthNameAt(now, pair.end)}</td>
                <td className={table.num}>{short(pair.posted)}</td>
                <td className={table.prose}>{owedText(pair)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}
export function SwapLimits({ view, now, business }: { readonly view: Omit<SwapsView, 'months'>; readonly now: MonthRef; readonly business: number }) {
  const owes = Math.max(0, ...view.pairs.map((pair) => pair.customer)), atDealer = view.pairs.reduce((sum, pair) => sum + pair.posted, 0);
  return (
    <Panel title="Its agreement and limits">
      <Figures className={NOTED}>
        <Figure label="Swap dealer" value={nameOf(view.dealer)}>{view.dealerFailed ? 'Failed. It takes no swap any more.' : 'Takes the other side of every swap.'}</Figure>
        <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
          {view.winding || view.dealerFailed ? null : (
            <a className={styles.link} href={`#${partnershipsPath}?with=b${String(business)}.swapDealer`}>
              Renew it under Partnerships
            </a>
          )}
        </Figure>
        <Figure label="Room for new swaps" value={short(view.dealerFailed || view.winding ? 0 : view.room)}>{view.winding ? 'It is winding down.' : view.dealerFailed ? 'None, with its dealer gone.' : heldText(view) ?? `Last month. Its people can carry ${short(view.carries)}, and ${count(view.slots)} swaps at once.`}</Figure>
        <Figure label="Cash at the dealer" value={short(atDealer)}>It comes back as swaps end.</Figure>
        {view.dealerFailed ? null : <Figure label="Most the dealer may owe" value={short(Math.min(view.most, view.dealerLimit))}>With the bank’s cash there, and what rates may still move.</Figure>}
        <Figure label="Most a customer would owe today" value={short(owes)}>{`On swaps. With its loans beside them the bank’s capital allows ${short(view.most)}.`}</Figure>
        <Figure label={limitName({ kind: 'swapsYear', line: '' })} value={short(view.year)}>{`Over ${short(view.headroom)} more would make the bank register as a swap dealer.`}</Figure>
      </Figures>
      {view.gap > 0 ? <p className={table.outside}>{`The bank is ${short(view.gap)} short of the collateral the dealer asks for. It signs nothing until that is paid.`}</p> : null}
      {view.arrears > 0 ? <p className={table.outside}>{`${short(view.arrears)} it owes on its swaps is not paid.`}</p> : null}
      {view.dealerFailed && !view.winding ? <p className={table.outside}>{words.dealerFailed}</p> : null}
      {claimsOf(view.claims).map((claim, i) => (
        <p key={i}>{`${short(claim.amount)} is to come back from ${nameOf(claim.party)}, which failed, in ${monthNameAt(now, claim.due)}.`}</p>
      ))}
    </Panel>
  );
}
export function SwapPanels({ business, now }: FamilyProps) {
  const view = useFamily('swaps', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, pairs, shut, policy } = view;
  return (
    <>
      {over ? null : <SwapLimits view={view} now={now} business={business.id} />}
      {over ? null : (
        <Panel title="Its swaps" flush>
          <div className={table.noteBlock}>
            {pairs.length === 0 ? <p>It has no swaps.</p> : null}
            {view.winding || view.dealerFailed ? null : <p className={table.muted}>{`Its fee is ${shownFee(policy.fee)}% of each new swap, and it may use ${share(policy.mode === 'delegated' ? Math.min(policy.utilization, HEAD) : policy.utilization)} of its room${policy.mode === 'delegated' ? ', the most its head uses' : ''}.${shut > 0 ? ` ${count(shut)} more of the bank’s floating loans can carry none: they have one, are too weak or end too soon.` : ''}`}</p>}
            {view.turnedDown.map((one) => (
              <p key={one.loan}>{turnedDownText(one)}</p>
            ))}
          </div>
          {pairs.length > 0 ? <SwapPairs pairs={pairs} now={now} /> : null}
        </Panel>
      )}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(swapIncome)} costs={months.map(swapCosts)} rows={swapRows(months)} over={over} />
      {over ? null : (
        <Panel title="How it works">
          <dl className={cx(styles.facts, styles.agreed)}>
            {words.how.map(({ title, says }) => (
              <Fragment key={title}>
                <dt>{title}</dt>
                <dd>{says}</dd>
              </Fragment>
            ))}
          </dl>
        </Panel>
      )}
    </>
  );
}
