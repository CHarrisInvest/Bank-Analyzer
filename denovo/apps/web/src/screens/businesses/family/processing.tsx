/** Processing for other banks (12_business_lines.md §3, ID 40; Stage 35, E12): the contracts other banks ask for and what is signed of them, those it serves, its platform and people, outages, what the bank charges it beside what clients pay, its terms and its months; and what a launch costs. */
import { processingUi, type ControlMode, type PROCESSING_ORDERS, type PROCESSING_TOPICS } from '@denovo/config';
import type { MonthRef, ProcessingView } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, cx } from '@denovo/ui';
import { useEffect, useState } from 'react';
import { stopOf } from '../../../business-words';
import { ModeControl } from '../../../components/ModeControl';
import { NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import { monthName } from '../../../labels';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FamilyTrend, FigureTable } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { lineName } from '../words';
import { HowItWorks } from './clients';
import { breakEvenLine, headsText, short, spanText } from './clients-words';
import { fill } from './lending-words';
import {
  aheadTexts, chargeNotes, chargeRows, clientName, clientText, countText, draftTerms, figureRows, largestText, nobodyText, NOTHING, noteTexts, orderOf, outageText, peopleText, priceText, requestTexts, roomText, shortTexts, signingText, stepText, teamTexts, termsNotes, volumeRows, type OrderDraft,
} from './processing-words';

const words = processingUi;
type Kind = (typeof PROCESSING_ORDERS)[number];
type Topic = (typeof PROCESSING_TOPICS)[number];
const KINDS: readonly Kind[] = ['sign', 'room', 'stop', 'terms'];

/** What each bank asks for, term by term. Without `onChoose` nothing can be picked. */
export function Requests({ view, chosen, onChoose }: { readonly view: Pick<ProcessingView, 'requests'>; readonly chosen: readonly number[]; readonly onChoose: ((client: number, on: boolean) => void) | null }) {
  return (
    <TableScroll label={words.requests.title}>
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Who asks</th>
            <th scope="col" className={table.num}>
              First month’s bill
            </th>
            <th scope="col">Its contract</th>
            <th scope="col">Room for it</th>
          </tr>
        </thead>
        <tbody>
          {view.requests.map((one) => {
            const { client, accounts } = one.paper;
            return (
              <tr key={client}>
                <th scope="row" className={table.lead}>
                  {onChoose ? <Checkbox checked={chosen.includes(client)} onCheckedChange={(on) => onChoose(client, on)} label={clientName(client)} /> : <span>{clientName(client)}</span>}
                  <span className={styles.what}>{fill(words.requests.size, { assets: short(one.assets), accounts: countText(accounts) })}</span>
                  {one.follows ? <span className={styles.what}>{words.requests.follows}</span> : null}
                </th>
                <td className={table.num}>{short(one.bill)}</td>
                <td className={table.prose}>
                  {requestTexts(one).map((says) => (
                    <span key={says} className={styles.said}>
                      {says}
                    </span>
                  ))}
                </td>
                <td className={cx(table.prose, !one.fits && table.outside)}>{words.requests[one.fits ? 'fits' : 'full']}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}
const toggled = (list: readonly number[], one: number, on: boolean) => (on ? [...list, one] : list.filter((x) => x !== one));

export function ProcessingOrders({ business, now }: FamilyProps) {
  const view = useFamily('processing', business.id), rows = useView((engine) => engine.deskTerms(), []);
  const [picked, setKind] = useState<Kind | null>(null), [topic, setTopic] = useState<Topic>('sign'), [draft, setDraft] = useState<OrderDraft>(NOTHING), reset = () => setDraft(NOTHING);
  // A month's requests are gone with it, and so is what was drawn up for them.
  useEffect(reset, [now.period]);
  const stoppable = view?.clients.filter((one) => one.stands === 'live' || one.stands === 'converting') ?? [];
  const kinds = !view ? [] : KINDS.filter((id) => (id === 'sign' ? !view.stopped && view.requests.length > 0 : id === 'room' ? !view.stopped : id === 'stop' ? stoppable.length > 0 : true)), kind = picked && kinds.includes(picked) ? picked : (kinds[0] ?? 'terms');
  const drafted = view ? orderOf(view, draft) : null, terms = view ? draftTerms(view, draft.terms) : null, bar = rows?.find((one) => one.id === business.id)?.takes.mode ?? null, order = drafted?.order ?? null;
  const { value } = useMonthAhead(business.id, order);
  if (!view || !drafted || !terms) return null;
  const { policy, problems } = terms, put = (part: Partial<OrderDraft>) => setDraft((all) => ({ ...all, ...part })), set = (part: OrderDraft['terms']) => put({ terms: { ...draft.terms, ...part } }), rule = policy.mode !== 'manual';
  const signing = signingText(view, policy, view.requests.filter((one) => draft.signs.includes(one.paper.client)));
  const wrong = drafted.problem ?? (policy.mode !== view.policy.mode ? bar : null), problem = wrong ?? (order && value?.why ? stopOf(value.why).says : null), about: Topic = kind === 'terms' ? (['sign', 'room', 'stop'].includes(topic) ? 'mode' : topic) : kind;
  return (
    <MonthOrder
      now={now} closed={view.closed} kinds={kinds.map((id) => ({ id, name: words.orders[id].name }))} kind={kind} onKind={(next) => { setKind(next); setTopic(next === 'terms' ? 'mode' : next); }} topic={words.topics[about]} order={wrong ? null : order} problem={problem} apply={words.orders[kind].sign} onReset={reset}
    >
      {!view.stopped && view.requests.length === 0 ? <p className={table.note}>{fill(words.requests.none, { month: monthName(now) })}</p> : null}
      {kind === 'sign' ? (
        <>
          <p className={table.note}>{words.orders.sign.says}</p>
          <Requests view={view} chosen={draft.signs} onChoose={(client, on) => put({ signs: toggled(draft.signs, client, on) })} />
        </>
      ) : kind === 'room' ? (
        <div className={table.noteBlock}>
          <p>{stepText(view.platform, now)}</p>
          <Checkbox checked={draft.step} onCheckedChange={(step) => put({ step })} label={`Order it in ${monthName(now)}`} />
        </div>
      ) : kind === 'stop' ? (
        <div className={table.noteBlock}>
          <p>{words.orders.stop.says}</p>
          {stoppable.map((one) => (
            <Checkbox key={one.client} checked={draft.stops.includes(one.client)} onCheckedChange={(on) => put({ stops: toggled(draft.stops, one.client, on) })} label={`${clientName(one.client)}, ${one.stands === 'live' ? 'served' : 'not served yet'}`} />
          ))}
        </div>
      ) : (
        <>
          <div className={table.noteBlock}>
            <p>{words.orders.terms.says}</p>
            <ModeControl area={`on ${lineName(view.line)}`} saved={view.policy.mode} value={policy.mode} onChange={(mode: ControlMode) => set({ mode })} notes={words.modes} onFocus={() => setTopic('mode')} />
            {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
            {(terms.changed ? [] : shortTexts(view, now)).map((says) => (
              <p key={says} className={table.outside}>
                {says}
              </p>
            ))}
            {termsNotes(policy, view).filter((one) => terms.changed || !view.short || !one.bad).map(({ says, bad }) => (
              <p key={says} className={bad ? table.outside : table.muted}>
                {says}
              </p>
            ))}
          </div>
          <div className={table.noteBlock}>
            <div className={styles.terms}>
              {rule ? (
                <>
                  <div onFocusCapture={() => setTopic('most')}>
                    <NumberField label={words.topics.most.label} inputMode="numeric" value={draft.terms.most ?? String(policy.most)} onChange={(most) => set({ most })} hint={words.terms.most} error={problems.most} />
                  </div>
                  <div onFocusCapture={() => setTopic('steps')}>
                    <NumberField label={words.topics.steps.label} inputMode="numeric" value={draft.terms.steps ?? String(policy.steps)} onChange={(steps) => set({ steps })} hint={words.terms.steps} error={problems.steps} />
                  </div>
                </>
              ) : (
                <div onFocusCapture={() => setTopic('people')}>
                  <NumberField label={words.topics.people.label} inputMode="numeric" value={draft.terms.people ?? String(policy.people)} onChange={(people) => set({ people })} hint={fill(words.terms.people, { now: String(view.team.people), needs: headsText(view.team.needs, 'person', 'people') })} error={problems.people} />
                </div>
              )}
            </div>
          </div>
        </>
      )}
      <div className={table.noteBlock} role="status">
        <p className={table.muted}>{drafted.holds ?? words.together}</p>
        {order ? aheadTexts(value, view, draft, terms.changed, now, (reason) => stopOf(reason).says).map((one) => <p key={one.says} className={one.bad ? table.outside : table.muted}>{one.says}</p>) : null}
        {signing ? <p className={table.outside}>{signing}</p> : null}
        {order && !value ? <p className={table.muted}>Being worked out</p> : null}
      </div>
    </MonthOrder>
  );
}

export function Clients({ view, now }: { readonly view: Pick<ProcessingView, 'clients' | 'winding' | 'months'>; readonly now: MonthRef }) {
  const { clients: say } = words;
  return (
    <Panel title={say.title} flush>
      {view.clients.length === 0 ? (
        <p className={table.note}>{nobodyText(view)}</p>
      ) : (
        <div className={styles.family}>
          <TableScroll label={say.title}>
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Client</th>
                  <th scope="col" className={table.num}>
                    Accounts
                  </th>
                  <th scope="col" className={table.num}>
                    An account a month
                  </th>
                  <th scope="col" className={table.num}>
                    Billed last month
                  </th>
                  <th scope="col" className={table.num}>
                    Not paid yet
                  </th>
                  <th scope="col">How it stands</th>
                </tr>
              </thead>
              <tbody>
                {view.clients.map((one) => {
                  const { says, bad } = clientText(one, now);
                  return (
                    <tr key={one.client}>
                      <th scope="row">{clientName(one.client)}</th>
                      <td className={table.num}>{countText(one.accounts)}</td>
                      <td className={table.num}>{priceText(one.price)}</td>
                      <td className={table.num}>{short(one.billed)}</td>
                      <td className={table.num}>{short(one.owes)}</td>
                      <td className={cx(table.prose, bad && table.outside)}>{says}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </div>
      )}
    </Panel>
  );
}
/** What the bank charges it, by the prices a person's month is held to: apart from what clients pay. */
export function Charge({ view }: { readonly view: Pick<ProcessingView, 'affiliate' | 'owes'> }) {
  const { charge: say } = words;
  return (
    <Panel title={say.title} flush>
      <p className={table.note}>{say.says}</p>
      <div className={styles.family}>
        <TableScroll label={say.title}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">A month</th>
                <th scope="col" className={table.num}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {chargeRows(view).map((row) => (
                <tr key={row.name} {...(row.sum ? { className: cx(table.sum) } : {})}>
                  <th scope="row" className={table.lead}>
                    {row.name}
                    <span className={styles.what}>{row.how}</span>
                  </th>
                  <td className={table.num}>{row.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
      {chargeNotes(view).map((says) => (
        <p key={says} className={cx(table.note, table.outside)}>
          {says}
        </p>
      ))}
    </Panel>
  );
}
export function ProcessingPanels({ business, now }: FamilyProps) {
  const view = useFamily('processing', business.id), over = business.standing.finished;
  const reach = useAsk((engine) => engine.breakEvens(), view && !over ? `${String(business.id)}.${String(now.period)}` : '', 0).value;
  if (!view) return null;
  const { months, platform, team } = view, last = months.at(-1), notes = noteTexts(view, now), pays = breakEvenLine(reach?.find((row) => row.id === business.id)), span = spanText(months), { platform: say } = words;
  return (
    <>
      {notes.length > 0 && !over ? (
        <Panel title="What stands in its way">
          <ul className={table.plainText}>
            {notes.map((says) => (
              <li key={says} className={table.outside}>
                {says}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {view.requests.length > 0 && (view.closed !== null || view.stopped) && !over ? (
        <Panel title={words.requests.title} flush>
          <div className={styles.family}>
            <Requests view={view} chosen={[]} onChoose={null} />
          </div>
        </Panel>
      ) : null}
      {over && view.clients.length === 0 ? null : <Clients view={view} now={now} />}
      {over ? null : (
        <Panel title="Its platform and its people">
          <Figures className={NOTED}>
            <Figure label={say.room.name} value={countText(platform.accounts)}>
              {roomText(platform, now)}
            </Figure>
            <Figure label={say.spoken.name} value={platform.accounts > 0 ? `${countText(platform.spoken)}, ${share(platform.spoken / platform.accounts)}` : countText(platform.spoken)}>
              {say.spoken.how}
            </Figure>
            <Figure label={say.people.name} value={String(team.people)}>
              {peopleText(team, now)}
            </Figure>
            <Figure label={say.carry.name} value={countText(team.carry)}>
              {say.carry.how}
            </Figure>
            <Figure label={say.largest.name} value={largestText(view.largest)}>
              {say.largest.how}
            </Figure>
            <Figure label={say.outage.name} value={view.outage ? monthNameAt(now, view.outage.month) : 'None'}>
              {outageText(view.outage)}
            </Figure>
            <Figure label={say.held.name} value={short(last?.record.held ?? 0)}>
              {say.held.how}
            </Figure>
            {view.owes > 0 ? (
              <Figure label={say.owes.name} value={short(view.owes)}>
                {say.owes.how}
              </Figure>
            ) : null}
          </Figures>
        </Panel>
      )}
      {last ? (
        <>
          <Panel title="Its figures" flush>
            <div className={table.noteBlock}>
              {pays ? <p>{pays}</p> : null}
              <FamilyTrend label="What clients pay, costs and what is left, month by month" now={now} months={months.map((m) => m.record.month)} series={[{ label: 'Paid by clients', values: months.map((m) => m.clients) }, { label: 'Costs and the bank’s charge', values: months.map((m) => m.costs + m.charge) }, { label: 'Left before tax', values: months.map((m) => m.result) }]} />
            </div>
            <FigureTable label="Its figures" last={monthNameAt(now, last.record.month)} year={span} rows={figureRows(months)} />
          </Panel>
          <Panel title="What moved its accounts" flush>
            <FigureTable label="What moved its accounts" last={monthNameAt(now, last.record.month)} year={span} rows={volumeRows(months)} />
          </Panel>
        </>
      ) : null}
      {over ? null : <Charge view={view} />}
      {over ? null : <HowItWorks points={words.how} />}
    </>
  );
}

/** The agreement of a launch, with what its people and its platform cost on the terms as they are drafted. */
export function ProcessingTerms(props: TermsProps) {
  const team = useFamilyTeam('processing', props.terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {teamTexts(team).map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
