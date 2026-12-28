/** Community development (12_business_lines.md §4.7, ID 37; Stage 35, E12): what funds and banks ask for and what is signed of it, the papers of tax credit funds, what is held and promised, the limit, the credits to come, its terms and its months; and what a launch costs. */
import { communityUi, type COMMUNITY_TOPICS, type ControlMode } from '@denovo/config';
import type { CommunityDeskView, MonthRef } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, cx } from '@denovo/ui';
import { useEffect, useState } from 'react';
import { stopOf } from '../../../business-words';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt } from '../../../figures';
import { monthName } from '../../../labels';
import type { UndatedOrders } from '../../../state/signed';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FamilyTrend, FigureTable } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { partnershipsPath } from '../partnership-words';
import { TermFields, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { useFamilyTeam } from '../use-family-team';
import { lineName } from '../words';
import { HowItWorks } from './clients';
import { short, spanText } from './clients-words';
import {
  aheadRows, carriedText, closeOf, draftTerms, evenText, figureRows, holdingText, limitRows, moveRows, nextText, noteTexts, offerName, offerText, paperText, peopleText, takeOf, teamText, teamTexts, termsNotes, verdictOf, type Ahead, type TermsDraft,
} from './community-words';
import { asDollars, fill } from './lending-words';

const words = communityUi;
type Topic = (typeof COMMUNITY_TOPICS)[number];

/** A name that may take a second line, the month it asked in: neither that nor its number stands apart from its word. */
const named = (name: string) => {
  const at = name.indexOf(' of ');
  return (
    <span>
      <span className={styles.whole}>{name.slice(0, at)}</span> <span className={styles.whole}>{name.slice(at + 1)}</span>
    </span>
  );
};
/** What is asked for, and what the coming month would make of each. Without `onChoose` nothing can be picked. */
export function Offers({ view, now, chosen, ahead, refused = false, onChoose }: { readonly view: Pick<CommunityDeskView, 'offers' | 'partner'>; /** The order as it is drafted would not be taken. */ readonly refused?: boolean; readonly now: MonthRef; readonly chosen: readonly number[]; readonly ahead: Ahead | null; readonly onChoose: ((offer: number, on: boolean) => void) | null }) {
  return (
    <TableScroll label="What is offered">
      <table className={cx(table.table, table.wrapHead)}>
        <thead>
          <tr>
            <th scope="col">Who asks, and for what</th>
            <th scope="col" className={table.num}>
              {view.partner ? 'The desk’s part' : 'Size'}
            </th>
            <th scope="col">What it brings</th>
            <th scope="col">{`${monthName(now)}, as things stand`}</th>
          </tr>
        </thead>
        <tbody>
          {view.offers.map((one) => {
            const picked = chosen.includes(one.offer), verdict = ahead ? verdictOf(one, ahead) : null, paper = paperText(one, now);
            return (
              <tr key={one.offer}>
                <th scope="row" className={table.lead}>
                  {onChoose ? <Checkbox checked={picked} onCheckedChange={(on) => onChoose(one.offer, on)} label={named(offerName(one))} /> : named(offerName(one))}
                  <span className={styles.what}>{words.kinds[one.kind]}</span>
                </th>
                <td className={table.num}>{short(one.part)}</td>
                <td className={table.prose}>
                  <span className={styles.said}>{offerText(one, now)}</span>
                  {paper ? <span className={cx(styles.said, paper.bad ? table.outside : table.muted)}>{paper.says}</span> : null}
                </td>
                <td className={cx(table.prose, picked && verdict && !verdict.taken && table.outside)}>{verdict ? verdict.says : refused ? words.refused : 'Being worked out'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}
function Limit({ view, chosen }: { readonly view: Pick<CommunityDeskView, 'limit' | 'holder'>; readonly chosen: number }) {
  const rows = limitRows(view, chosen);
  if (rows.length === 0) return <p className={table.note}>{words.limit.free}</p>;
  return (
    <>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">{words.limit.title}</th>
            <th scope="col" className={table.num}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} {...(row.sum ? { className: cx(table.sum) } : {})}>
              <th scope="row" className={table.lead}>
                {row.name}
                <span className={styles.what}>{row.how}</span>
              </th>
              <td className={cx(table.num, row.over && table.outside)}>{row.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.some((row) => row.over) && chosen > 0 ? <p className={cx(table.note, table.outside)}>{words.limit.over}</p> : null}
    </>
  );
}

const NONE: readonly number[] = [], EMPTY: TermsDraft = {};
export function CommunityOrders({ business, now }: FamilyProps) {
  const view = useFamily('community', business.id), rows = useView((engine) => engine.deskTerms(), []);
  const [picked, setKind] = useState<'take' | 'terms' | null>(null), [topic, setTopic] = useState<Topic>('take'), [takes, setTakes] = useState(NONE), [draft, setDraft] = useState(EMPTY);
  const reset = () => { setTakes(NONE); setDraft(EMPTY); };
  // A month's offers are gone with it, and so is what was drawn up for them.
  useEffect(reset, [now.period]);
  const open = view !== null && !view.stopped && view.offers.length > 0, kinds = (open ? ['take', 'terms'] : ['terms']) as ('take' | 'terms')[], kind = picked && kinds.includes(picked) ? picked : (kinds[0] ?? 'terms');
  const bar = rows?.find((one) => one.id === business.id)?.takes.mode ?? null, drafted = view ? draftTerms(view, draft) : null;
  const wrong = kind !== 'terms' || !drafted || !view ? null : (Object.values(drafted.problems)[0] ?? (drafted.policy.mode !== view.policy.mode ? bar : null)), chosen = view?.offers.filter((one) => takes.includes(one.offer)) ?? [];
  const order: UndatedOrders | null = !view || !drafted ? null : kind === 'take' ? (chosen.length > 0 ? { community: { id: view.id, takes: chosen.map(takeOf) } } : null) : drafted.changed && !wrong ? { community: { id: view.id, policy: drafted.policy } } : null;
  const { value } = useMonthAhead(business.id, order), ahead = closeOf(value), refused = order && value?.why ? stopOf(value.why).says : null, problem = wrong ?? refused;
  if (!view || !drafted) return null;
  const { policy, problems } = drafted, rule = policy.mode !== 'manual', put = (part: TermsDraft) => setDraft((all) => ({ ...all, ...part })), about = kind === 'take' ? 'take' : topic === 'take' ? 'mode' : topic;
  return (
    <MonthOrder
      now={now} closed={view.closed} kinds={kinds.map((id) => ({ id, name: words.orders[id].name }))} kind={kind} onKind={(next) => { setKind(next); setTopic(next === 'take' ? 'take' : 'mode'); }} topic={words.topics[about]} order={order} problem={problem} apply={words.orders[kind].sign} onReset={reset}
    >
      {view.stopped ? null : view.offers.length === 0 ? <p className={table.note}>{fill(words.notes.none, { month: monthName(now) })}</p> : null}
      {kind === 'take' ? (
        <>
          <p className={table.note}>{words.orders.take.says}</p>
          <div onFocusCapture={() => setTopic('take')}>
            <Offers view={view} now={now} chosen={takes} ahead={ahead} refused={refused !== null} onChoose={(offer, on) => setTakes((all) => (on ? [...all, offer] : all.filter((one) => one !== offer)))} />
          </div>
        </>
      ) : (
        <>
          <div className={table.noteBlock}>
            <p>{words.orders.terms.says}</p>
            <ModeControl area={`on ${lineName(view.line)}`} saved={view.policy.mode} value={policy.mode} onChange={(mode: ControlMode) => put({ mode })} notes={words.modes} onFocus={() => setTopic('mode')} />
            {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
            {termsNotes(policy).map(({ says, bad }) => (
              <p key={says} className={bad ? table.outside : table.muted}>
                {says}
              </p>
            ))}
          </div>
          <div className={table.noteBlock}>
            {rule ? (
              <>
                <div className={styles.terms}>
                  <div onFocusCapture={() => setTopic('total')}>
                    <NumberField label={words.topics.total.label} prefix="$" value={draft.total ?? asDollars(policy.total)} onChange={(total) => put({ total })} hint={words.terms.total} error={problems.total} />
                  </div>
                  <div onFocusCapture={() => setTopic('each')}>
                    <NumberField label={words.topics.each.label} prefix="$" value={draft.each ?? asDollars(policy.each)} onChange={(each) => put({ each })} hint={words.terms.each} error={problems.each} />
                  </div>
                  <div onFocusCapture={() => setTopic('spread')}>
                    <NumberField label={words.topics.spread.label} suffix="%" value={draft.spread ?? asPercent(policy.spread)} onChange={(spread) => put({ spread })} hint={words.terms.spread} error={problems.spread} />
                  </div>
                </div>
                <div onFocusCapture={() => setTopic('bounds')}>
                  <Checkbox checked={policy.loans} onCheckedChange={(loans) => put({ loans })} label={words.terms.loans} />
                  <Checkbox checked={policy.deposits} onCheckedChange={(deposits) => put({ deposits })} label={words.terms.deposits} />
                </div>
              </>
            ) : null}
            {policy.mode === 'delegated' ? <p className={table.muted}>Its head has the monthly review made, whatever is set.</p> : (
              <div onFocusCapture={() => setTopic('review')}>
                <Checkbox checked={policy.review} onCheckedChange={(review) => put({ review })} label={words.terms.review} />
              </div>
            )}
          </div>
        </>
      )}
      <Limit view={view} chosen={kind === 'take' ? chosen.reduce((n, one) => n + one.part, 0) : 0} />
    </MonthOrder>
  );
}

export function Holdings({ view, now }: { readonly view: Pick<CommunityDeskView, 'holdings'>; readonly now: MonthRef }) {
  return (
    <Panel title="What it holds and has promised" flush>
      <div className={styles.family}>
        <TableScroll label="What it holds and has promised">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Whom it is with</th>
                <th scope="col" className={table.num}>
                  On its books
                </th>
                <th scope="col" className={table.num}>
                  Still to be paid out
                </th>
                <th scope="col">Next payment</th>
                <th scope="col">How it stands</th>
              </tr>
            </thead>
            <tbody>
              {view.holdings.map((one) => {
                const { says, bad } = holdingText(one, now);
                return (
                  <tr key={one.id}>
                    <th scope="row" className={table.lead}>
                      {named(offerName({ kind: one.kind, offer: one.id }))}
                      <span className={styles.what}>{`${words.kinds[one.kind]}, since ${monthNameAt(now, one.opened)}`}</span>
                    </th>
                    <td className={table.num}>{short(one.balance)}</td>
                    <td className={table.num}>{short(one.unfunded)}</td>
                    <td className={table.prose}>{nextText(one, now)}</td>
                    <td className={cx(table.prose, bad && table.outside)}>{says}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}
export function CreditsAhead({ ahead, now }: { readonly ahead: CommunityDeskView['ahead']; readonly now: MonthRef }) {
  return (
    <Panel title={words.ahead.title} flush>
      <p className={table.note}>{words.ahead.says}</p>
      <div className={styles.family}>
        <TableScroll label={words.ahead.title}>
          <table className={table.table}>
            <thead>
              <tr>
                <th scope="col">{words.ahead.year}</th>
                <th scope="col" className={table.num}>
                  {words.ahead.credits}
                </th>
                <th scope="col" className={table.num}>
                  {words.ahead.losses}
                </th>
              </tr>
            </thead>
            <tbody>
              {aheadRows(ahead, now).map((row) => (
                <tr key={row.year}>
                  <th scope="row">{row.year}</th>
                  <td className={table.num}>{row.credits}</td>
                  <td className={table.num}>{row.losses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}
export function CommunityPanels({ business, now }: FamilyProps) {
  const view = useFamily('community', business.id), over = business.standing.finished, { value } = useMonthAhead(business.id, null), ahead = closeOf(value);
  if (!view) return null;
  const { months } = view, last = months.at(-1), notes = noteTexts(view), carried = carriedText(view), even = evenText(view), span = spanText(months);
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
      {view.offers.length > 0 && (view.closed !== null || view.stopped) && !over ? (
        <Panel title={`What is offered for ${monthName(now)}`} flush>
          <div className={styles.family}>
            <Offers view={view} now={now} chosen={NONE} ahead={ahead} onChoose={null} />
          </div>
        </Panel>
      ) : null}
      {view.holdings.length > 0 ? <Holdings view={view} now={now} /> : null}
      {view.ahead.length > 0 ? <CreditsAhead ahead={view.ahead} now={now} /> : null}
      {over || view.closed === null ? null : (
        <Panel title="How much it may hold" flush>
          <div className={styles.family}>
            <Limit view={view} chosen={0} />
          </div>
        </Panel>
      )}
      {last ? (
        <>
          <Panel title="Its figures" flush>
            <div className={table.noteBlock}>
              {over || even === null ? null : <p>{even}</p>}
              <FamilyTrend label="Interest, costs and what is left, month by month" now={now} months={months.map((m) => m.record.month)} series={[{ label: 'Interest', values: months.map((m) => m.interest) }, { label: 'Losses and costs', values: months.map((m) => m.losses + m.costs) }, { label: 'Left before tax', values: months.map((m) => m.result) }]} />
            </div>
            <FigureTable label="Its figures" last={monthNameAt(now, last.record.month)} year={span} rows={figureRows(months)} />
            {carried ? <p className={table.note}>{carried}</p> : null}
          </Panel>
          <Panel title="What moved its holdings" flush>
            <FigureTable label="What moved its holdings" last={monthNameAt(now, last.record.month)} year={span} rows={moveRows(months)} />
          </Panel>
        </>
      ) : null}
      {over ? null : (
        <Panel title="Its people and its agreement">
          <Figures className={NOTED}>
            <Figure label="People" value={teamText(view.team)}>
              {peopleText(view, now)}
            </Figure>
            {view.holder === 'parentSub' ? null : (
              <Figure label="Community development it counts as" value={short(view.development)}>
                {words.development}
              </Figure>
            )}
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
      {over ? null : <HowItWorks points={words.how[view.holder]} />}
    </>
  );
}

/** The agreement of a launch, with what its people cost and can do on the terms as they are drafted. */
export function CommunityTerms(props: TermsProps) {
  const { terms } = props, team = useFamilyTeam('community', terms);
  return (
    <div className={table.stack}>
      <TermFields {...props} />
      {team ? (
        <section aria-label="What the business takes on">
          <ul className={table.plainText}>
            {teamTexts(team, terms.route.mode === 'partner', terms.line === 'communityDesk' ? 'bank' : terms.line === 'cdc' ? 'bankSub' : 'parentSub').map((says) => (
              <li key={says}>{says}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
