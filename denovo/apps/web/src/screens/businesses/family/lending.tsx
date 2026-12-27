/** Mortgage banking, mortgage servicing and guaranteed lending (12_business_lines.md §4.3, 07_lending_and_credit.md §§13 and 17; Stage 35, E4): the order each takes a month, who decides on it, what became of its loans and its rights, its months, and what a launch costs. */
import { lendingUi, type GUARANTEED_TOPICS, type MORTGAGE_TOPICS, type SERVICING_TOPICS } from '@denovo/config';
import type { GuaranteedView, LendingDeskView, LendingMonth, MonthRef, ServicingView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import { AREA_NAMES, monthName } from '../../../labels';
import type { UndatedOrders } from '../../../state/signed';
import { useAsk } from '../../../state/use-ask';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FamilyTrend, FigureTable, type FamilyFigure } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { TermFields, type TermsProps } from '../TermFields';
import { MODE_NAMES } from '../terms-words';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { dollars } from '../words';
import { HowItWorks } from './clients';
import { breakEvenLine, short } from './clients-words';
import {
  advanceRows, advancesText, answersText, asDollars, channelHint, contractOf, contractText, draftGuaranteed, draftMortgage, draftServicing, fill, guaranteedAhead, guaranteedFigures, guaranteedHandover, guaranteedLoans, handoverUntold, issuerText, lendingTeamTexts, loansText, mortgageAhead, mortgageFigures,
  mortgageLoans, moveText, noServicedText, peopleText, purchaseOf, purchaseText, rateText, rightsRows, routeHint, salesText, servicedLoans, servicingAhead, servicingFigures, servicingHandover, soldRows, trustedText, type Drafted, type GuaranteedDraft, type MortgageDraft, type ServicingDraft, type Told,
} from './lending-words';

const words = lendingUi;
const SALES = '/play/lending/sales', PROGRAMS = '/play/lending/programs';
const Link = ({ to, children }: { readonly to: string; readonly children: ReactNode }) => (
  <a className={styles.link} href={`#${to}`}>
    {children}
  </a>
);

/** Whose mode decides on it: these lines have none of their own. */
function Decided({ view, kind }: { readonly view: Pick<LendingDeskView, 'follows' | 'mode'>; readonly kind: 'mortgage' | 'servicing' | 'guaranteed' }) {
  return (
    <Panel title="Who decides on it">
      <div className={table.stack}>
        <p>{`${MODE_NAMES[view.mode]}. ${words.modes[kind][view.mode]}`}</p>
        <p>
          {`${words.decides[view.follows]} `}
          <Link to="/play/delegation">{`Go to who decides ${AREA_NAMES[view.follows].toLowerCase()}`}</Link>
        </p>
      </div>
    </Panel>
  );
}
function Tolds({ told, waiting = false }: { readonly told: readonly (Told | null)[]; /** Whether the month is still being played on a copy. */ readonly waiting?: boolean }) {
  return (
    <div className={table.noteBlock} role="status">
      {told.map((one) => (one ? <p key={one.says} className={one.bad ? table.outside : table.muted}>{one.says}</p> : null))}
      {waiting ? <p className={table.muted}>Being worked out</p> : null}
    </div>
  );
}
/** One of the desk's orders, and why it is not open. */
interface Kind<K extends string> {
  readonly id: K;
  readonly why: string | null;
}
/** Those not open beside those that are, with the reason. */
function Shut<K extends string>({ kinds, names }: { readonly kinds: readonly Kind<K>[]; readonly names: Readonly<Record<K, { readonly name: string }>> }) {
  const shut = kinds.filter((one) => one.why !== null);
  return shut.length === 0 ? null : (
    <div className={table.noteBlock}>
      {shut.map((one) => (
        <p key={one.id} className={table.muted}>{`Not open now: ${names[one.id].name.replace(/^./, (first) => first.toLowerCase())}. ${one.why ?? ''}`}</p>
      ))}
    </div>
  );
}
/** The kinds open to a desk and the one chosen; a month's draft is gone with the month. */
function useKinds<K extends string>(kinds: readonly Kind<K>[], now: MonthRef, reset: () => void) {
  const [picked, setPicked] = useState<K | null>(null), open = kinds.filter((one) => one.why === null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reset, [now.period]);
  return { open, kind: open.find((one) => one.id === picked)?.id ?? open[0]?.id ?? null, pick: setPicked };
}
const firstOf = (problems: Readonly<Record<string, string>>): string | null => Object.values(problems)[0] ?? null;
const termsOf = <P,>(draft: Drafted<P>): P | null => (draft.changed && firstOf(draft.problems) === null ? draft.policy : null);

export function MortgageOrders({ business, now }: FamilyProps) {
  const view = useFamily('mortgage', business.id), mine = words.mortgage;
  const [draft, setDraft] = useState<MortgageDraft>({}), [amount, setAmount] = useState(''), [topic, setTopic] = useState<(typeof MORTGAGE_TOPICS)[number]>('channel');
  const reset = () => { setDraft({}); setAmount(''); };
  const kinds: Kind<'terms' | 'purchase'>[] = view ? [{ id: 'terms', why: view.closed }, { id: 'purchase', why: view.policy.limit < view.ticket ? view.closed ?? 'It may take on less than one loan a month. Raise that first.' : view.buying }] : [];
  const { open, kind, pick } = useKinds(kinds, now, reset);
  const drafted = view ? draftMortgage(view, draft) : null, bought = view ? purchaseOf(view, amount) : null, terms = drafted ? termsOf(drafted) : null;
  const order: UndatedOrders | null = !view ? null : kind === 'purchase' ? (bought?.order ?? null) : terms ? { mortgage: { id: view.id, policy: terms } } : null;
  const ahead = useMonthAhead(business.id, order).value;
  if (!view || !drafted || !bought) return null;
  const { policy, problems } = drafted, put = (part: MortgageDraft) => setDraft((all) => ({ ...all, ...part })), told = mortgageAhead(ahead, view, policy.processors, kind === 'purchase' ? bought.purchase : null, now);
  return (
    <>
      <Decided view={view} kind="mortgage" />
      <MonthOrder
        now={now} closed={kind === null ? view.closed : null} kinds={open.map(({ id }) => ({ id, name: mine.orders[id].name }))} kind={kind ?? 'terms'} onKind={(next) => { pick(next); setTopic(next === 'purchase' ? 'purchase' : 'channel'); }}
        topic={mine.topics[topic]} order={order} problem={kind === 'purchase' ? bought.problem : firstOf(problems)} apply={mine.orders[kind ?? 'terms'].sign} onReset={reset}
      >
        <p className={table.note}>{mine.orders[kind ?? 'terms'].says}</p>
        {kind === 'purchase' ? (
          <div className={table.noteBlock} onFocusCapture={() => setTopic('purchase')}>
            <div className={styles.terms}>
              <NumberField label={mine.purchase.amount} prefix="$" value={amount} onChange={setAmount} hint={`Up to ${short(view.policy.limit)}.`} error={bought.problem ?? undefined} />
            </div>
            {bought.purchase !== null ? <p>{purchaseText(bought.purchase, view)}</p> : null}
            {bought.sets ? <p>{mine.purchase.sets}</p> : null}
            {view.sold < 1 ? <p className={table.outside}>{fill(mine.partSold, { sold: view.sold > 0 ? share(view.sold) : 'None' })} <Link to={SALES}>Go to Loan sales</Link></p> : null}
          </div>
        ) : (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              <div onFocusCapture={() => setTopic('channel')}>
                <Field label={mine.topics.channel.label} hint={channelHint(view, policy.channel)}>{(control) => <Select {...control} value={policy.channel} onValueChange={(channel) => put({ channel })} options={view.channels.filter((one) => one.why === null).map(({ channel }) => ({ value: channel, label: mine.channels[channel].name }))} />}</Field>
              </div>
              <div onFocusCapture={() => setTopic('route')}>
                <Field label={mine.topics.route.label} hint={routeHint(view, policy.execution)}>{(control) => <Select {...control} value={policy.execution} onValueChange={(execution) => put({ execution })} options={view.routes.map(({ route }) => ({ value: route, label: mine.routes[route].name }))} />}</Field>
              </div>
              <div onFocusCapture={() => setTopic('hedge')}>
                <NumberField label={mine.topics.hedge.label} suffix="%" value={draft.hedge ?? asPercent(policy.hedge)} onChange={(hedge) => put({ hedge })} hint="Of the promised loans it expects to make and sell." error={problems.hedge} />
              </div>
              <div onFocusCapture={() => setTopic('limit')}>
                <NumberField label={mine.topics.limit.label} prefix="$" value={draft.limit ?? asDollars(policy.limit)} onChange={(limit) => put({ limit })} hint={`${view.partner ? 'The outside company’s people' : 'So many processors'} can see ${short(policy.processors * view.files * view.ticket)} through at full pace.`} error={problems.limit} />
              </div>
              {view.partner ? null : (
                <div onFocusCapture={() => setTopic('processors')}>
                  <NumberField label={mine.topics.processors.label} inputMode="numeric" value={draft.processors ?? String(policy.processors)} onChange={(processors) => put({ processors })} hint={`${String(view.seats)} at work now.`} error={problems.processors} />
                </div>
              )}
            </div>
          </div>
        )}
        {order ? <Tolds told={[told]} waiting={told === null} /> : null}
        <Shut kinds={kinds} names={mine.orders} />
      </MonthOrder>
    </>
  );
}

export function ServicingOrders({ business, now }: FamilyProps) {
  const view = useFamily('servicing', business.id), mine = words.servicing;
  const [draft, setDraft] = useState<ServicingDraft>({}), [amount, setAmount] = useState(''), [hands, setHands] = useState(false), [topic, setTopic] = useState<(typeof SERVICING_TOPICS)[number]>('limit');
  const reset = () => { setDraft({}); setAmount(''); setHands(false); };
  const kinds: Kind<'terms' | 'contract' | 'transfer'>[] = !view ? [] : view.winding ? [{ id: 'transfer', why: view.handing }] : [{ id: 'terms', why: view.closed }, { id: 'contract', why: view.contracts }, { id: 'transfer', why: view.handing }];
  const { open, kind, pick } = useKinds(kinds, now, reset);
  const drafted = view ? draftServicing(view, draft) : null, signed = view ? contractOf(view, amount) : null, terms = drafted ? termsOf(drafted) : null;
  const order: UndatedOrders | null = !view ? null : kind === 'contract' ? (signed?.order ?? null) : kind === 'transfer' ? (hands ? { servicing: { id: view.id, transfer: true } } : null) : terms ? { servicing: { id: view.id, policy: terms } } : null;
  const ahead = useMonthAhead(business.id, order).value;
  if (!view || !drafted || !signed) return null;
  const { policy, problems } = drafted, put = (part: ServicingDraft) => setDraft((all) => ({ ...all, ...part })), about = kind === 'terms' && (topic === 'contract' || topic === 'transfer') ? 'limit' : kind === 'contract' || kind === 'transfer' ? kind : topic;
  const told = kind === 'transfer' ? null : servicingAhead(ahead, kind === 'contract' ? signed.contract : null, now);
  return (
    <>
      <Decided view={view} kind="servicing" />
      <MonthOrder
        now={now} closed={kind === null ? (view.winding ? view.handing : view.closed) : null} kinds={open.map(({ id }) => ({ id, name: mine.orders[id].name }))} kind={kind ?? 'terms'} onKind={(next) => { pick(next); setTopic(next === 'terms' ? 'limit' : next); }}
        topic={mine.topics[about]} order={order} problem={kind === 'contract' ? signed.problem : kind === 'terms' ? firstOf(problems) : null} apply={mine.orders[kind ?? 'terms'].sign} onReset={reset}
      >
        <p className={table.note}>{mine.orders[kind ?? 'terms'].says}</p>
        {kind === 'contract' ? (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              <NumberField label={mine.contract.amount} prefix="$" value={amount} onChange={setAmount} hint={`Its people can carry ${short(view.carries * view.ticket)} in all.`} error={signed.problem ?? undefined} />
            </div>
            {signed.contract !== null ? <p>{contractText(signed.contract, view.ticket)}</p> : null}
            {signed.opens ? <p>{signed.opens}</p> : null}
          </div>
        ) : kind === 'transfer' ? (
          <div className={table.noteBlock}>
            <Checkbox checked={hands} onCheckedChange={setHands} label={`Hand all of them over in ${monthName(now)}`} />
          </div>
        ) : (
          <div className={table.noteBlock}>
            {view.office ? null : (
              <div onFocusCapture={() => setTopic('retain')}>
                <Checkbox checked={policy.retain} onCheckedChange={(retain) => put({ retain })} label={mine.topics.retain.label} />
              </div>
            )}
            <div className={styles.terms}>
              <div onFocusCapture={() => setTopic('limit')}>
                <NumberField label={mine.topics.limit.label} prefix="$" value={draft.limit ?? asDollars(policy.limit)} onChange={(limit) => put({ limit })} hint={`Its people can carry ${short(view.carries * view.ticket)} in all.`} error={problems.limit} />
              </div>
              <div onFocusCapture={() => setTopic('utilization')}>
                <NumberField label={mine.topics.utilization.label} suffix="%" value={draft.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => put({ utilization })} hint="Of what its people can carry." error={problems.utilization} />
              </div>
            </div>
          </div>
        )}
        {kind === 'transfer' ? <Tolds told={servicingHandover(view, ahead, now)} waiting={hands && !ahead} /> : order ? <Tolds told={[told]} waiting={told === null} /> : null}
        <Shut kinds={kinds} names={mine.orders} />
      </MonthOrder>
    </>
  );
}

export function GuaranteedOrders({ business, now }: FamilyProps) {
  const view = useFamily('guaranteed', business.id), mine = words.guaranteed;
  const [draft, setDraft] = useState<GuaranteedDraft>({}), [hands, setHands] = useState(false), [topic, setTopic] = useState<(typeof GUARANTEED_TOPICS)[number]>('share');
  const reset = () => { setDraft({}); setHands(false); };
  const kinds: Kind<'terms' | 'transfer'>[] = !view ? [] : view.winding ? [{ id: 'transfer', why: view.handing }] : [{ id: 'terms', why: view.closed }, { id: 'transfer', why: view.handing }];
  const { open, kind, pick } = useKinds(kinds, now, reset);
  const drafted = view ? draftGuaranteed(view, draft) : null, terms = drafted ? termsOf(drafted) : null;
  const order: UndatedOrders | null = !view ? null : kind === 'transfer' ? (hands ? { sba: { id: view.id, transfer: true } } : null) : terms ? { sba: { id: view.id, policy: terms } } : null;
  const ahead = useMonthAhead(business.id, order).value;
  if (!view || !drafted) return null;
  const { policy, problems } = drafted, put = (part: GuaranteedDraft) => setDraft((all) => ({ ...all, ...part })), told = guaranteedAhead(ahead, now);
  return (
    <>
      <Decided view={view} kind="guaranteed" />
      <MonthOrder
        now={now} closed={kind === null ? (view.winding ? view.handing : view.closed) : null} kinds={open.map(({ id }) => ({ id, name: mine.orders[id].name }))} kind={kind ?? 'terms'} onKind={(next) => { pick(next); setTopic(next === 'terms' ? 'share' : next); }}
        topic={mine.topics[kind === 'transfer' ? 'transfer' : topic]} order={order} problem={kind === 'transfer' ? null : firstOf(problems)} untold={kind === 'transfer' ? handoverUntold(view) : null} apply={mine.orders[kind ?? 'terms'].sign} onReset={reset}
      >
        <p className={table.note}>{mine.orders[kind ?? 'terms'].says}</p>
        {kind === 'transfer' ? (
          <div className={table.noteBlock}>
            <Checkbox checked={hands} onCheckedChange={setHands} label={`Hand all of it over in ${monthName(now)}`} />
          </div>
        ) : (
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              <div onFocusCapture={() => setTopic('share')}>
                <NumberField label={mine.topics.share.label} suffix="%" value={draft.share ?? asPercent(policy.share)} onChange={(part) => put({ share: part })} hint="Of the guaranteed part of each new loan." error={problems.share} />
              </div>
              <div onFocusCapture={() => setTopic('fee')}>
                <NumberField label={mine.topics.fee.label} suffix="%" value={draft.fee ?? String(Math.round(policy.fee * 1e4) / 100)} onChange={(fee) => put({ fee })} hint={`From ${share(view.leastFee, 2)} to ${share(view.mostFee, 2)} a year of the part sold.`} error={problems.fee} />
              </div>
              <div onFocusCapture={() => setTopic('utilization')}>
                <NumberField label={mine.topics.utilization.label} suffix="%" value={draft.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => put({ utilization })} hint="Of what its people can do." error={problems.utilization} />
              </div>
            </div>
            {view.trusted ? null : <p className={table.muted}>{trustedText(view)}</p>}
          </div>
        )}
        {kind === 'transfer' ? <Tolds told={guaranteedHandover(view, now)} /> : order ? <Tolds told={[told]} waiting={told === null} /> : null}
        <Shut kinds={kinds} names={mine.orders} />
      </MonthOrder>
    </>
  );
}

/* ---- panels ---- */

type Months = readonly LendingMonth<{ readonly month: number }>[];
const spanOf = (months: Months) => (months.length >= 12 ? 'Last 12 months' : `Its ${String(months.length)} ${months.length === 1 ? 'month' : 'months'}`);
function Moves({ title, months, now, rows, note }: { readonly title: string; readonly months: Months; readonly now: MonthRef; readonly rows: readonly FamilyFigure[]; readonly note?: string }) {
  const last = months.at(-1);
  return last && rows.length > 0 ? (
    <Panel title={title} flush>
      <FigureTable label={title} last={monthNameAt(now, last.record.month)} year={spanOf(months)} rows={rows} />
      {note ? <p className={table.note}>{note}</p> : null}
    </Panel>
  ) : null;
}
/** Its months as a trend and a table, with how far it is from covering its costs. */
function Results({ business, months, over, now, rows }: { readonly business: number; readonly months: Months; readonly over: boolean; readonly now: MonthRef; readonly rows: readonly FamilyFigure[] }) {
  const reach = useAsk((engine) => engine.breakEvens(), over || months.length === 0 ? '' : `${String(business)}.${String(now.period)}`, 0).value;
  const last = months.at(-1), pays = breakEvenLine(reach?.find((row) => row.id === business));
  if (!last) return null;
  return (
    <Panel title="Its figures" flush>
      <div className={table.noteBlock}>
        {pays ? <p>{pays}</p> : null}
        <FamilyTrend label="Income, costs and what is left, month by month" now={now} months={months.map((m) => m.record.month)} series={[{ label: 'Income', values: months.map((m) => m.income) }, { label: 'Costs', values: months.map((m) => m.costs) }, { label: 'Left before tax', values: months.map((m) => m.result) }]} />
      </div>
      <FigureTable label="Its figures" last={monthNameAt(now, last.record.month)} year={spanOf(months)} rows={rows} />
    </Panel>
  );
}

export function MortgagePanels({ business, now }: FamilyProps) {
  const view = useFamily('mortgage', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, answers, issuer } = view, mine = words.mortgage;
  return (
    <>
      <Moves title="What became of its loans" months={months} now={now} rows={mortgageLoans(months)} />
      <Results business={business.id} months={months} over={over} now={now} rows={mortgageFigures(months)} />
      {over ? null : (
        <Panel title="Its people, its market and what it answers for">
          <Figures className={NOTED}>
            <Figure label="It makes" value="Home loans">{`${mine.products[view.product as keyof typeof mine.products].replace(/^./, (first) => first.toUpperCase())}.`}</Figure>
            <Figure label="Processors" value={String(view.seats)}>
              {peopleText(view, now)}
            </Figure>
            <Figure label="Rate on 30-year mortgages" value={share(view.rate, 2)}>
              {rateText(view)}
            </Figure>
            {view.winding ? null : (
              <Figure label="Part of them sold" value={share(view.sold)}>
                <span>
                  {`${salesText(view)} `}
                  <Link to={SALES}>Go to Loan sales</Link>
                </span>
              </Figure>
            )}
            {answers ? (
              <Figure label="May have to buy back" value={short(answers.par)}>
                {answersText(answers, now)}
              </Figure>
            ) : null}
            {issuer ? (
              <Figure label="The bank’s net worth" value={short(issuer.has)}>
                {issuerText(issuer)}
              </Figure>
            ) : null}
          </Figures>
        </Panel>
      )}
      {over ? null : <HowItWorks points={mine.how} />}
    </>
  );
}

/** The loans it services by who owns them, with what the rights to them are worth. */
export function Serviced({ view }: { readonly view: Pick<ServicingView, 'groups' | 'office' | 'fairValue' | 'winding' | 'months'> }) {
  const mine = words.servicing, rights = view.groups.some((one) => one.right > 0 || one.worth > 0);
  return (
    <Panel title="The loans it services" flush>
      {view.groups.length === 0 ? (
        <p className={table.note}>{noServicedText(view)}</p>
      ) : (
        <div className={styles.family}>
          <TableScroll label="The loans it services">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Whose loans</th>
                  <th scope="col" className={table.num}>Loans</th>
                  <th scope="col" className={table.num}>Owed</th>
                  <th scope="col" className={table.num}>Behind</th>
                  <th scope="col" className={table.num}>Rate borrowers pay</th>
                  {rights ? <th scope="col" className={table.num}>Rights in the books</th> : null}
                  {rights ? <th scope="col" className={table.num}>Rights’ worth</th> : null}
                  {rights ? <th scope="col" className={table.num}>Of what is owed</th> : null}
                </tr>
              </thead>
              <tbody>
                {view.groups.map((row) => (
                  <tr key={row.kind}>
                    <th scope="row" className={table.wrap}>{mine.groups[row.kind]}</th>
                    <td className={table.num}>{loansText(row.loans)}</td>
                    <td className={table.num}>{short(row.owed)}</td>
                    <td className={table.num}>{share(row.late / row.owed, 1)}</td>
                    <td className={table.num}>{share(row.coupon, 2)}</td>
                    {rights ? <td className={table.num}>{row.kind === 'contract' ? 'None' : short(row.right)}</td> : null}
                    {rights ? <td className={table.num}>{row.kind === 'contract' ? 'None' : short(row.worth)}</td> : null}
                    {rights ? <td className={table.num}>{row.kind === 'contract' ? 'None' : share(row.worth / row.owed, 2)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}
      {rights ? <p className={table.note}>{mine.carried[view.fairValue ? 'fair' : 'cost']}</p> : null}
    </Panel>
  );
}
/** What the rights would be worth at other rates. */
export function RightsAtRates({ rates }: Pick<ServicingView, 'rates'>) {
  const mine = words.servicing.rates, base = rates.find((one) => one.move === 0)?.worth ?? 0;
  return rates.length === 0 || base === 0 ? null : (
    <Panel title={mine.title} flush>
      <p className={table.note}>{mine.says}</p>
      <div className={styles.family}>
        <TableScroll label={mine.title}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">Every interest rate</th>
                <th scope="col" className={table.num}>Rights’ worth</th>
                <th scope="col" className={table.num}>Against today</th>
              </tr>
            </thead>
            <tbody>
              {rates.map(({ move, worth }) => (
                <tr key={move}>
                  <th scope="row">{moveText(move)}</th>
                  <td className={table.num}>{short(worth)}</td>
                  <td className={cx(table.num, worth < base && table.outside)}>{move === 0 ? 'None' : short(worth - base)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}
export function ServicingPanels({ business, now }: FamilyProps) {
  const view = useFamily('servicing', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months } = view, last = months.at(-1)?.record, mine = words.servicing, rights = months.some((m) => m.record.right > 0 || m.record.initial > 0), advanced = months.some((m) => m.record.advanced > 0 || m.record.advances > 0);
  return (
    <>
      {over ? null : <Serviced view={view} />}
      <RightsAtRates rates={view.rates} />
      <Moves title="What moved the loans" months={months} now={now} rows={servicedLoans(months)} />
      {rights ? <Moves title="What moved the rights" months={months} now={now} rows={rightsRows(months)} /> : null}
      {advanced ? <Moves title="Advances for borrowers who are behind" months={months} now={now} rows={advanceRows(months)} note={advancesText(view, now)} /> : null}
      <Results business={business.id} months={months} over={over} now={now} rows={servicingFigures(months)} />
      {over ? null : (
        <Panel title="Its people and what it holds for others">
          <Figures className={NOTED}>
            <Figure label="People" value={String(view.seats)}>
              {peopleText(view, now)}
            </Figure>
            <Figure label="Loans they can carry" value={loansText(view.carries)}>
              {mine.carries}
            </Figure>
            {last && last.escrow > 0 ? (
              <Figure label="Escrow" value={short(last.escrow)}>
                {mine.escrow}
              </Figure>
            ) : null}
            {last && last.claim > 0 ? (
              <Figure label="Owed by the insurance" value={short(last.claim)}>
                {mine.claim}
              </Figure>
            ) : null}
          </Figures>
        </Panel>
      )}
      {over ? null : <HowItWorks points={mine.how[view.office ? 'office' : 'own']} />}
    </>
  );
}

/** The programs it may lend under. */
export function ProgramsHeld({ view }: { readonly view: Pick<GuaranteedView, 'programs' | 'trusted' | 'sells' | 'track'> }) {
  const mine = words.guaranteed;
  return (
    <Panel title="Its programs and its record" flush>
      <div className={styles.family}>
        <TableScroll label="Its programs and its record">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Program</th>
                <th scope="col">Approval</th>
                <th scope="col">On offer</th>
              </tr>
            </thead>
            <tbody>
              {view.programs.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={table.wrap}>{mine.programs[row.id as keyof typeof mine.programs]}</th>
                  <td className={table.prose}>{mine.approved[row.approved ?? 'free']}</td>
                  <td className={table.prose}>{mine.offered[row.offered ? 'yes' : 'no']}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      <p className={table.note}>
        {`${trustedText(view)} It made ${loansText(view.track.files)} in the last ${String(view.track.window)} months. `}
        <Link to={PROGRAMS}>Go to the bank’s programs</Link>
      </p>
    </Panel>
  );
}
export function BuyersPay({ view }: { readonly view: Pick<GuaranteedView, 'prices' | 'loan'> }) {
  const mine = words.guaranteed.prices;
  return (
    <Panel title={mine.title} flush>
      <p className={table.note}>{fill(mine.says, { size: dollars(view.loan.size), covered: dollars(view.loan.covered) })}</p>
      <div className={styles.family}>
        <TableScroll label={mine.title}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">{mine.fee}</th>
                <th scope="col" className={table.num}>{mine.over}</th>
                <th scope="col" className={table.num}>Of the part sold</th>
                <th scope="col" className={table.num}>{mine.right}</th>
              </tr>
            </thead>
            <tbody>
              {view.prices.map(({ fee, premium, right }) => (
                <tr key={fee}>
                  <th scope="row">{`${share(fee, 2)} a year`}</th>
                  <td className={table.num}>{dollars(Math.round(premium * view.loan.covered))}</td>
                  <td className={table.num}>{share(premium, 2)}</td>
                  <td className={table.num}>{dollars(Math.round(right * view.loan.covered))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}
export function GuaranteedPanels({ business, now }: FamilyProps) {
  const view = useFamily('guaranteed', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months } = view, last = months.at(-1)?.record, mine = words.guaranteed;
  return (
    <>
      {view.winding || over ? null : <ProgramsHeld view={view} />}
      <Moves title="The loans it made" months={months} now={now} rows={guaranteedLoans(months)} />
      {months.some((m) => m.record.sold > 0 || m.record.stock > 0) ? <Moves title="The parts it sold" months={months} now={now} rows={soldRows(months)} /> : null}
      {view.winding || over ? null : <BuyersPay view={view} />}
      <Results business={business.id} months={months} over={over} now={now} rows={guaranteedFigures(months)} />
      {over ? null : (
        <Panel title="Its people and what the bank keeps">
          <Figures className={NOTED}>
            <Figure label="People" value={String(view.seats)}>
              {peopleText(view, now)}
            </Figure>
            {last ? (
              <Figure label="Kept of these loans" value={short(last.held)}>
                {fill(mine.held, { insured: short(last.insured) })}
              </Figure>
            ) : null}
            {last && last.right > 0 ? (
              <Figure label="Right to fees" value={short(last.right)}>
                Worth of the fees kept over the least, on the bank’s books.
              </Figure>
            ) : null}
            {last && last.claim > 0 ? (
              <Figure label="Owed by the government" value={short(last.claim)}>
                {mine.claim}
              </Figure>
            ) : null}
          </Figures>
        </Panel>
      )}
      {over ? null : <HowItWorks points={mine.how} />}
    </>
  );
}

/** The agreement of a launch, with what its people cost and can do on the terms as they are drafted. */
export function LendingTerms(props: TermsProps) {
  const { terms } = props, team = useFamilyTeam('lending', terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {lendingTeamTexts(team, { partner: terms.route.mode === 'partner', line: terms.line }).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
