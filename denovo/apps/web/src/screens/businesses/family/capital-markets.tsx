/** The municipal dealers and the investment bank (12_business_lines.md §4.6; Stage 35, E10): the work clients offer and what is signed of it, what the desk holds, its terms, its figures and its limits; and what a team costs before a launch is signed. */
import { capitalMarketsUi, deskKind, type ControlMode, type UNDERWRITING_ORDERS, type UNDERWRITING_TOPICS, type UnderwriterOrder } from '@denovo/config';
import type { MonthRef, UnderwritingView } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, cx } from '@denovo/ui';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, rate, share } from '../../../figures';
import { monthName } from '../../../labels';
import { limitName } from '../../../risk-lines';
import type { UndatedOrders } from '../../../state/signed';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FamilyTrend, FigureTable } from '../FamilyFigures';
import { isCompany } from '../launch-words';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { partnershipsPath } from '../partnership-words';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { lineName } from '../words';
import {
  breakEvenText, chosenText, clientName, closeOf, countedText, draftTerms, feeRate, figureRows, heldFor, likelyText, limitRows, marketText, peopleTexts, short, soldText, teamTexts, termsNotes, verdictOf, workText, type Ahead, type TermsDraft,
} from './capital-markets-words';
import { same } from './same';

const words = capitalMarketsUi;
type Kind = (typeof UNDERWRITING_ORDERS)[number];
type Topic = (typeof UNDERWRITING_TOPICS)[number];
type Order = Omit<UnderwriterOrder, 'month'>;

const useDesk = (id: number): UnderwritingView | null => useFamily('underwriting', id);

/** What the player picks by a tick, with the line under its name. */
function Pick({ name, says, checked, disabled = false, onChange }: { readonly name: string; readonly says: string; readonly checked: boolean; readonly disabled?: boolean; readonly onChange: ((on: boolean) => void) | null }) {
  return (
    <>
      {onChange ? <Checkbox checked={checked} disabled={disabled} onCheckedChange={onChange} label={name} /> : <span>{name}</span>}
      <span className={styles.what}>{says}</span>
    </>
  );
}

/** What clients ask of the desk, and what the coming month would make of each. Without `onChoose` nothing can be picked. */
export function Offers({ view, now, chosen, ahead, onChoose }: { readonly view: Pick<UnderwritingView, 'line' | 'limits' | 'offers' | 'partner'>; readonly now: MonthRef; readonly chosen: readonly number[]; readonly ahead: Ahead | null; readonly onChoose: ((issuer: number, on: boolean) => void) | null }) {
  return (
    <TableScroll label="Work clients offer">
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Client and work</th>
            <th scope="col" className={table.num}>
              Size
            </th>
            <th scope="col" className={table.num}>
              Fee
            </th>
            <th scope="col" className={table.num}>
              Its costs
            </th>
            <th scope="col">What to expect</th>
            <th scope="col">{`${monthName(now)}, as things stand`}</th>
          </tr>
        </thead>
        <tbody>
          {view.offers.map((one) => {
            const picked = chosen.includes(one.issuer), verdict = ahead ? verdictOf(one, ahead, view.limits) : null;
            return (
              <tr key={one.issuer} data-client={one.issuer}>
                <th scope="row" className={table.lead}>
                  <Pick name={clientName(view.line, one.issuer)} says={workText(one)} checked={picked} disabled={one.why !== null} onChange={onChoose ? (on) => onChoose(one.issuer, on) : null} />
                </th>
                <td className={cx(table.num, table.figure)}>
                  {short(one.par)}
                  {view.partner ? <span className={table.under}>{`${short(one.part)} is the bank’s part`}</span> : null}
                </td>
                <td className={cx(table.num, table.figure)}>
                  {short(one.fee)}
                  <span className={table.under}>{feeRate(one.spread)}</span>
                </td>
                <td className={table.num}>{short(one.costs)}</td>
                <td className={table.prose}>{one.why === null ? likelyText(one) : 'It cannot be taken on'}</td>
                <td className={cx(table.prose, picked && verdict && !verdict.signed && table.outside)}>{verdict ? verdict.says : 'Being worked out'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}

/** What the desk holds of the issues it bought. */
export function Holdings({ view, now, chosen, ahead, onChoose }: { readonly view: Pick<UnderwritingView, 'line' | 'holdings'>; readonly now: MonthRef; readonly chosen: readonly number[]; readonly ahead: Ahead | null; readonly onChoose: ((issuer: number, on: boolean) => void) | null }) {
  return (
    <TableScroll label="What it holds">
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Client and holding</th>
            <th scope="col" className={table.num}>
              Face value
            </th>
            <th scope="col" className={table.num}>
              Worth now
            </th>
            <th scope="col">Held since</th>
            <th scope="col">Sold in full by</th>
            <th scope="col">{`${monthName(now)}, as things stand`}</th>
          </tr>
        </thead>
        <tbody>
          {view.holdings.map((one) => (
            <tr key={one.issuer}>
              <th scope="row" className={table.lead}>
                <Pick name={clientName(view.line, one.issuer)} says={`${words.kinds[one.security]}${one.coupon === null ? '' : ` at ${rate(one.coupon)}`}`} checked={chosen.includes(one.issuer)} onChange={onChoose ? (on) => onChoose(one.issuer, on) : null} />
              </th>
              <td className={table.num}>{short(one.par)}</td>
              <td className={cx(table.num, table.figure)}>
                {short(one.value)}
                <span className={table.under}>{`${share(one.value / one.par, 1)} of its face value`}</span>
              </td>
              <td>{monthNameAt(now, one.opened)}</td>
              <td>{monthNameAt(now, one.gone)}</td>
              <td className={table.prose}>{ahead ? soldText(one.issuer, ahead) : 'Being worked out'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

function Limits({ view, chosen, ahead }: { readonly view: UnderwritingView; readonly chosen: readonly number[]; readonly ahead: Ahead | null }) {
  return (
    <table className={table.table}>
      <caption className={styles.caption}>{view.limits.capital > 0 ? `Its limits, on ${view.limits.company ? 'the company’s own equity' : 'the bank’s total capital'} of ${short(view.limits.capital)}` : `Its limits: ${view.limits.company ? 'the company’s own equity' : 'the bank’s total capital'} is used up`}</caption>
      <thead>
        <tr>
          <th scope="col">Limit</th>
          <th scope="col" className={table.num}>
            At most
          </th>
          <th scope="col" className={table.num}>
            With what is chosen
          </th>
        </tr>
      </thead>
      <tbody>
        {limitRows(view, chosen, ahead).map((row) => (
          <tr key={row.name}>
            <th scope="row" className={table.wrap}>
              {row.name}
            </th>
            <td className={table.num}>{row.most}</td>
            <td className={cx(table.num, row.over && table.outside)}>{`${row.takes}${row.over && row.takes ? ', too much' : ''}`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The terms the desk works on by itself. */
function Terms({ view, draft, put, explain, bar }: { readonly view: UnderwritingView; readonly draft: TermsDraft; readonly put: (part: TermsDraft) => void; readonly explain: (topic: Topic) => void; /** Why a rule cannot decide this month. */ readonly bar: string | null }) {
  const { policy, problems } = draftTerms(view, draft), rule = policy.mode !== 'manual', { topics } = words;
  const wrap = (topic: Topic, field: ReactNode) => (
    <div key={topic} onFocusCapture={() => explain(topic)}>
      {field}
    </div>
  );
  const dollars = (cents: number) => (cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return (
    <>
      <div className={table.noteBlock}>
        <p>{words.orders.terms.says}</p>
        <ModeControl area={`on ${lineName(view.line)}`} saved={view.policy.mode} value={policy.mode} onChange={(mode: ControlMode) => put({ mode })} notes={words.modes} onFocus={() => explain('mode')} />
        {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
        {termsNotes(policy).map(({ says, bad }) => (
          <p key={says} className={bad ? table.outside : table.muted}>
            {says}
          </p>
        ))}
      </div>
      <div className={table.noteBlock}>
        <div className={styles.terms}>
          {rule ? (
            <>
              {wrap('commitment', <NumberField label={topics.commitment.label} prefix="$" value={draft.commitment ?? dollars(policy.commitment)} onChange={(commitment) => put({ commitment })} hint={`One issue may take ${short(view.limits.issue)} at most, whatever is set.`} error={problems.commitment} />)}
              {wrap('inventory', <NumberField label={topics.inventory.label} prefix="$" value={draft.inventory ?? dollars(policy.inventory)} onChange={(inventory) => put({ inventory })} hint={`It holds ${short(view.limits.held)}, and may take ${short(view.limits.total)} at most, whatever is set.`} error={problems.inventory} />)}
              {wrap('spread', <NumberField label={topics.spread.label} suffix="%" value={draft.spread ?? String(Math.round(policy.spread * 1e4) / 100)} onChange={(spread) => put({ spread })} hint="Of the size of the work." error={problems.spread} />)}
            </>
          ) : null}
          {wrap('utilization', <NumberField label={topics.utilization.label} suffix="%" value={draft.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => put({ utilization })} hint="Of what the team can carry." error={problems.utilization} />)}
        </div>
        {rule && !view.banking ? wrap('revenue', <Checkbox checked={policy.revenue} onCheckedChange={(revenue) => put({ revenue })} label="Its rule may sign for revenue bonds" />) : null}
        {rule && view.banking ? wrap('equity', <Checkbox checked={policy.equity ?? false} onCheckedChange={(equity) => put({ equity })} label="Its rule may sign for issues of shares" />) : null}
        {rule && view.banking ? wrap('services', <Checkbox checked={policy.services ?? false} onCheckedChange={(services) => put({ services })} label="Its rule may place debt and advise on sales" />) : null}
        {policy.mode === 'delegated' ? <p className={table.muted}>Its head has the monthly review made, whatever is set.</p> : wrap('review', <Checkbox checked={policy.review} onCheckedChange={(review) => put({ review })} label="Have its work reviewed every month" />)}
      </div>
    </>
  );
}

const NONE: readonly number[] = [];
const EMPTY: TermsDraft = {};
const toggled = (list: readonly number[], issuer: number, on: boolean) => (on ? [...list, issuer] : list.filter((one) => one !== issuer));

export function UnderwritingOrders({ business, now }: FamilyProps) {
  const view = useDesk(business.id), rows = useView((engine) => engine.deskTerms(), []);
  const [picked, setKind] = useState<Kind | null>(null);
  const [topic, setTopic] = useState<Topic>('take');
  const [takes, setTakes] = useState(NONE), [clears, setClears] = useState(NONE), [alone, setAlone] = useState(false), [hold, setHold] = useState(false), [draft, setDraft] = useState(EMPTY);
  const reset = () => { setTakes(NONE); setClears(NONE); setAlone(false); setHold(false); setDraft(EMPTY); };
  // A month's clients are gone with it, and so is what was drawn up for them.
  useEffect(reset, [now.period]);

  const rule = view !== null && view.policy.mode !== 'manual', offered = view?.offers.some((one) => one.why === null) ?? false;
  const kinds = !view ? [] : (['take', 'clear', 'terms', 'none'] as const).filter((id) => (id === 'take' ? !view.stopped && view.offers.length > 0 : id === 'clear' ? view.holdings.length > 0 : id === 'none' ? rule && !view.stopped : true));
  const kind = picked && kinds.includes(picked) ? picked : (kinds[0] ?? 'terms');
  const about = kind === 'none' ? 'alone' : kind === 'terms' && ['take', 'clear', 'alone'].includes(topic) ? 'mode' : (kind === 'take' || kind === 'clear') && topic !== 'alone' ? kind : topic;

  const mode = rows?.find((one) => one.id === business.id)?.takes.mode ?? null;
  const terms = view ? draftTerms(view, draft) : null, changed = view !== null && terms !== null && !same(terms.policy, { ...view.policy, override: false });
  const problem = kind !== 'terms' || !terms || !view ? null : (Object.values(terms.problems)[0] ?? (terms.policy.mode !== view.policy.mode ? mode : null));
  let asked: Order | null = null;
  if (view && terms) {
    const only = alone && rule ? { policy: heldFor(view.policy) } : {}, chosen = view.offers.filter((one) => takes.includes(one.issuer));
    if (kind === 'take' && chosen.length > 0) asked = { id: view.id, takes: chosen.map(({ issuer, kind: what, security, par, spread }) => ({ issuer, kind: what, security, par, spread, approved: true as const })), ...only };
    if (kind === 'clear' && clears.length > 0) asked = { id: view.id, clear: [...clears], ...only };
    if (kind === 'terms' && changed && !problem) asked = { id: view.id, policy: terms.policy };
    if (kind === 'none' && hold) asked = { id: view.id, policy: heldFor(view.policy) };
  }
  const order: UndatedOrders | null = asked ? { underwriting: asked } : null;
  const { value } = useMonthAhead(business.id, order), ahead = closeOf(value);
  if (!view) return null;
  const beside = (set: (on: boolean) => void, on: boolean) =>
    rule ? (
      <div onFocusCapture={() => setTopic('alone')}>
        <Checkbox checked={on} onCheckedChange={set} label={words.alone} />
      </div>
    ) : null;
  return (
    <MonthOrder
      now={now} closed={view.closed} kinds={kinds.map((id) => ({ id, name: words.orders[id].name }))} kind={kind} topic={words.topics[about]} order={order} problem={problem} apply={words.orders[kind].apply} onReset={reset}
      onKind={(next) => { setKind(next); setTopic(next === 'terms' ? 'mode' : next === 'none' ? 'alone' : next); }}
    >
      {view.stopped ? <p className={table.note}>It is stopped, and takes on nothing new until it is started again.</p> : view.offers.length === 0 ? <p className={table.note}>{`No client asks for anything for ${monthName(now)}. Others may ask for the month after.`}</p> : null}
      {kind === 'take' ? (
        <>
          <p className={table.note}>{offered ? words.orders.take.says : 'Nothing clients ask for this month is open to the desk.'}</p>
          <div onFocusCapture={() => setTopic('take')}>
            <Offers view={view} now={now} chosen={takes} ahead={ahead} onChoose={(issuer, on) => setTakes((all) => toggled(all, issuer, on))} />
          </div>
          <div className={table.noteBlock}>
            <p role="status">{chosenText(view.offers.filter((one) => takes.includes(one.issuer)))}</p>
            {beside(setAlone, alone)}
          </div>
          <Limits view={view} chosen={takes} ahead={ahead} />
        </>
      ) : kind === 'clear' ? (
        <>
          <p className={table.note}>{words.orders.clear.says}</p>
          <div onFocusCapture={() => setTopic('clear')}>
            <Holdings view={view} now={now} chosen={clears} ahead={ahead} onChoose={(issuer, on) => setClears((all) => toggled(all, issuer, on))} />
          </div>
          {rule ? <div className={table.noteBlock}>{beside(setAlone, alone)}</div> : null}
        </>
      ) : kind === 'terms' ? (
        <Terms view={view} draft={draft} put={(part) => setDraft((all) => ({ ...all, ...part }))} explain={setTopic} bar={mode} />
      ) : (
        <div className={table.noteBlock}>
          <p>{words.orders.none.says}</p>
          <div onFocusCapture={() => setTopic('alone')}>
            <Checkbox checked={hold} onCheckedChange={setHold} label={`Hold its rule for ${monthName(now)}`} />
          </div>
        </div>
      )}
    </MonthOrder>
  );
}

/** Sales of companies the desk advises on, until each closes or falls through. */
export function Sales({ view, now }: { readonly view: Pick<UnderwritingView, 'line' | 'sales'>; readonly now: MonthRef }) {
  return (
    <TableScroll label="Sales of companies in hand">
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Client</th>
            <th scope="col" className={table.num}>
              Price
            </th>
            <th scope="col" className={table.num}>
              Fee if it closes
            </th>
            <th scope="col">Decided in</th>
            <th scope="col" className={table.num}>
              Chance today
            </th>
          </tr>
        </thead>
        <tbody>
          {view.sales.map((one) => (
            <tr key={one.issuer}>
              <th scope="row">{clientName(view.line, one.issuer)}</th>
              <td className={table.num}>{short(one.price)}</td>
              <td className={table.num}>{short(one.fee)}</td>
              <td>{monthNameAt(now, one.due)}</td>
              <td className={table.num}>{share(one.chance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

export function UnderwritingPanels({ business, now }: FamilyProps) {
  const view = useDesk(business.id), over = business.standing.finished;
  const reach = useAsk((engine) => engine.breakEvens(), view && !over ? `${String(business.id)}.${String(now.period)}` : '', 0).value;
  // What stands signed, or its rule by itself, is told where no order can be drafted beside it.
  const { value } = useMonthAhead(business.id, null), ahead = closeOf(value);
  if (!view) return null;
  const last = view.months.at(-1), pays = breakEvenText(reach?.find((row) => row.id === business.id)), counted = reach?.find((row) => row.id === business.id)?.counted, year = view.months.slice(-12), { netCapital } = view;
  const trend = view.months;
  return (
    <>
      {view.closed !== null && view.offers.length > 0 && !over ? (
        <Panel title={`Work clients offer for ${monthName(now)}`} flush>
          <div className={styles.family}>
            <Offers view={view} now={now} chosen={NONE} ahead={ahead} onChoose={null} />
          </div>
        </Panel>
      ) : null}
      {view.holdings.length > 0 ? (
        <Panel title="What it holds" flush>
          <div className={styles.family}>
            <Holdings view={view} now={now} chosen={NONE} ahead={ahead} onChoose={null} />
          </div>
        </Panel>
      ) : null}
      {view.sales.length > 0 ? (
        <Panel title="Sales of companies in hand" flush>
          <div className={styles.family}>
            <Sales view={view} now={now} />
          </div>
          <p className={table.note}>Each is seen out whatever becomes of the desk. The chance moves with share prices and credit markets until it is decided.</p>
        </Panel>
      ) : null}
      {last ? (
        <Panel title="Its figures" flush>
          <div className={table.noteBlock}>
            {view.market !== null && !over && !view.winding ? <p>{marketText(view.market)}</p> : null}
            {pays ? <p>{[`Break-even: ${pays}.`, ...(counted ? [countedText(counted)] : [])].join(' ')}</p> : null}
            <FamilyTrend label="Fees, costs and what is left, month by month" now={now} months={trend.map((m) => m.month)} series={[{ label: 'Fees', values: trend.map((m) => m.fees) }, { label: 'Costs', values: trend.map((m) => m.office + m.work) }, { label: 'Left before tax', values: trend.map((m) => m.result) }]} />
          </div>
          <FigureTable label="Its figures" last={monthNameAt(now, last.month)} year={year.length === 12 ? 'Last 12 months' : `Its ${String(year.length)} ${year.length === 1 ? 'month' : 'months'}`} rows={figureRows(view.months, over ? 0 : view.limits.total)} />
        </Panel>
      ) : null}
      {over ? null : (
        <Panel title="Its people, limits and agreement">
          <Figures className={NOTED}>
            <Figure label="People" value={String(view.team.directors + view.team.associates + view.team.analysts)}>
              {peopleTexts(view, now)}
            </Figure>
            <Figure label="One issue" value={short(view.limits.issue)}>
              {view.limits.capital > 0 ? `At most, on ${short(view.limits.capital)} of ${view.limits.company ? 'the company’s own equity' : 'the bank’s total capital'}.` : `${view.limits.company ? 'The company’s own equity' : 'The bank’s total capital'} is used up.`}
              {view.limits.company && !view.winding && view.limits.least > view.limits.issue ? <>{' '}<a className={styles.link} href={`#/play/corporate/structure?with=${String(view.id)}`}>Pay in more capital</a></> : null}
            </Figure>
            <Figure label="All it may hold" value={short(view.limits.total)}>
              {`${limitName({ kind: 'issues', line: '' })}: ${short(view.limits.held)}.`}
            </Figure>
            {netCapital ? (
              <Figure label="Net capital to spare" value={short(netCapital.excess)}>
                {`Equity of ${short(netCapital.equity)}, less ${short(netCapital.haircut)} for what it holds and the ${short(netCapital.required)} it must keep.`}
              </Figure>
            ) : null}
            <Figure label="Its agreement runs until" value={monthNameAt(now, view.expires)}>
              {view.agreement !== null && !view.winding ? (
                <a className={styles.link} href={`#${partnershipsPath}?with=${view.agreement}`}>
                  Renew it under Partnerships
                </a>
              ) : null}
            </Figure>
          </Figures>
        </Panel>
      )}
      {over ? null : (
        <Panel title="How it works">
          <dl className={cx(styles.facts, styles.agreed)}>
            {words.how[deskKind(view.line)].map(({ title, says }) => (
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

/** The agreement of a launch, with what its team costs and can do on the terms as they are drafted. */
export function UnderwritingTerms(props: TermsProps) {
  const { terms } = props, { line, route } = terms, bankers = 'producers' in route ? route.producers : 1;
  const team = useFamilyTeam('underwriting', terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {teamTexts(line, team, bankers, route.mode === 'partner', isCompany(line)).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
