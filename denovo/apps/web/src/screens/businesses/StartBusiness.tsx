/** Businesses > Catalog > starting one (12_business_lines.md §1): the way into the line, its terms, who must approve it and when, what it would come to, and signing it. */
import { beyondUsual, businessCatalogUi, businessesUi, endOf, factsOf, fieldsOf, launchForm, termAt, termsHold, usualAt, type BusinessTerms, type GuidanceTopic, type LaunchField, type TermValue } from '@denovo/config';
import type { CatalogLine, IssueRoom, LaunchProposal, LaunchReview, MonthRef, ServiceLane, WayStudy } from '@denovo/sim';
import { Button, Figure, Figures, Panel, cx, formatMoney } from '@denovo/ui';
import { useParams, useRouterState } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DecisionPage } from '../../components/DecisionPage';
import { LeaveDraft } from '../../components/LeaveDraft';
import { NumberField } from '../../components/NumberField';
import { SignedOrders } from '../../components/SignedOrders';
import { NOTED } from '../../components/noted';
import { monthNameAt, share } from '../../figures';
import { monthName } from '../../labels';
import { useGame } from '../../state/game';
import { useAsk } from '../../state/use-ask';
import { useLaunchImpact, type Impact } from '../../state/use-impact';
import { useView } from '../../state/use-view';
import { TableScroll } from '../../components/TableScroll';
import table from '../decision-table.module.css';
import styles from './Businesses.module.css';
import { NEVER, keepsText, measureText, monthsText, standingIn, stopsOf, teamText, volumeText, type Route } from './catalog-words';
import { FAMILY_TERMS } from './families';
import { countedText, issueTexts } from './family/capital-markets-words';
import { boardText, firstCapital, isCompany, laneText, onceText, payerOf, reachedText, readable, takenFor, type Launch } from './launch-words';
import { Closed, Stops } from './LineDetail';
import { Facts, TermFields, drawUp, type Changes, type TermsProps } from './TermFields';
import { useArrival } from './use-chosen';
import { catalogLink, catalogPath, dollars, hasText, isPurchase, lineName, pageLink, reviewName, stageOf, type Business, type BusinessesView, type Line } from './words';

const { routes } = businessesUi;
const { ways: likes, basis } = businessCatalogUi;

const STEPS = [
  { id: 'way', label: 'Way to start' },
  { id: 'terms', label: 'Terms' },
  { id: 'approvals', label: 'Approvals and dates' },
  { id: 'projection', label: 'Projection' },
  { id: 'sign', label: 'Review and sign' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

/** A step of the launch: its heading takes the focus as the player arrives. */
function StepBody({ title, arrived, children }: { readonly title: string; readonly arrived: boolean; readonly children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (arrived) heading.current?.focus();
  }, [arrived]);
  return (
    <section className={styles.stepBody} aria-label={title}>
      <h3 ref={heading} tabIndex={-1} className={styles.stepTitle}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Ways({ line, way, onChoose }: { readonly line: CatalogLine; readonly way: Route | null; readonly onChoose: (way: Route) => void }) {
  return (
    <fieldset className={styles.choices}>
      <legend className="sr-only">Way to start</legend>
      {line.ways.map((one) => (
        <label key={one.mode} className={cx(styles.choice, one.mode === way && styles.choiceCurrent, !one.open && styles.choiceClosed)}>
          <input type="radio" name="way" value={one.mode} aria-labelledby={`way-${one.mode}`} aria-describedby={`way-${one.mode}-says`} checked={one.mode === way} disabled={!one.open} onChange={() => onChoose(one.mode)} />
          <div className={styles.choiceBody}>
            <span id={`way-${one.mode}`} className={styles.choiceTitle}>
              {one.open ? routes[one.mode] : `${routes[one.mode]} (closed now)`}
            </span>
            <span id={`way-${one.mode}-says`} className={table.muted}>
              {likes[one.mode]}
            </span>
            <dl className={styles.facts}>
              <dt>To set it up</dt>
              <dd>{dollars(one.setup)}</dd>
              <dt>The bank keeps</dt>
              <dd>{keepsText(line.id, one)}</dd>
              <dt>People</dt>
              <dd>{teamText(one)}</dd>
              <dt>{one.proposal ? 'Completed' : 'May open in'}</dt>
              <dd>{one.proposal ? 'Not in this game' : monthsText(one.months)}</dd>
            </dl>
            {one.open ? null : <Stops stops={stopsOf(one.bars)} />}
          </div>
        </label>
      ))}
    </fieldset>
  );
}

/** Who must agree, by when, at what odds and for what. Pure, so that its words are tested on every line. */
export function Approvals({ review, terms, now }: { readonly review: LaunchReview | null; readonly terms: BusinessTerms; readonly now: MonthRef }) {
  if (!review) return <p role="status">Asking the board.</p>;
  const reviews = [...review.reviews].sort((a, b) => a.months - b.months);
  return (
    <>
      <Panel title="The board" className={styles.answered ?? ''}>
        <p>{boardText(review)}</p>
        {review.open ? null : (
          <>
            <p className={table.outside}>It would be refused as it stands.</p>
            <Stops stops={stopsOf(review.bars)} />
          </>
        )}
      </Panel>
      <Panel title="Regulators and others" flush>
        {reviews.length === 0 ? (
          <p className={table.note}>Nobody outside the bank has to approve it, so there are no odds to weigh.</p>
        ) : (
          <TableScroll plain label="Regulators and others, sideways">
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Approval</th>
                  <th scope="col">Answer due</th>
                  <th scope="col" className={table.num}>
                    Odds
                  </th>
                  <th scope="col" className={table.num}>
                    Filing costs
                  </th>
                </tr>
              </thead>
              <tbody>
                {reviews.map(({ kind, months, cost, odds }) => (
                  <tr key={kind}>
                    <th scope="row" className={table.wrap}>
                      {reviewName(terms.line, kind)}
                    </th>
                    <td>{monthNameAt(now, now.period + months)}</td>
                    <td className={cx(table.num, odds === 0 && table.outside)}>{odds === 0 ? 'Barred' : share(odds)}</td>
                    <td className={table.num}>{cost > 0 ? dollars(cost) : 'Nothing'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={table.note}>
              {`These are the odds as the bank stands today. Each review is decided by itself in the month its answer is due, on the bank as it stands then, and one refused ends the ${review.proposal ? 'proposal' : 'launch'}. The board has no odds: it answers as you sign.${review.proposal ? ' Nor has completing the purchase: no purchase is completed in this game.' : ''}`}
            </p>
          </TableScroll>
        )}
      </Panel>
      <Panel title="Dates and cost">
        <Figures className={NOTED}>
          <Figure label="Filed" value={monthName(now)}>
            As the month is played. Filing costs are paid then and do not come back.
          </Figure>
          <Figure label={review.proposal ? 'Approved' : 'Approved to open'} value={monthNameAt(now, now.period + review.months)}>
            {review.proposal ? 'It then stands as a proposal. No purchase is completed in this game.' : `If each review is granted: ${monthsText(review.build)} of setting up follow the last answer.`}
          </Figure>
          <Figure label="The board’s approval" value={monthsText(review.approval)}>
            {review.renewal && review.proposal ? `It runs out in ${monthNameAt(now, now.period + review.approval)}, before the last answer. Renewed or not, no purchase is completed in this game.` : review.renewal ? `It runs out before the opening, in ${monthNameAt(now, now.period + review.approval)}. You then renew it, and the board weighs it again.` : 'It outlasts the way to the opening.'}
          </Figure>
          <Figure label="Setting it up" value={dollars(review.setup)}>
            {review.proposal ? 'What it would cost. Nothing is paid.' : isCompany(terms.line) ? 'Signed for apart, once its company has its capital.' : 'Signed for apart, from the month after its approval.'}
          </Figure>
          {review.capital > 0 ? (
            <Figure label="Kept in the company" value={dollars(review.capital)}>
              The least the law asks it to hold.
            </Figure>
          ) : null}
        </Figures>
      </Panel>
    </>
  );
}

/** Of a desk that buys whole issues: which of those clients bring the capital it opens on carries. */
function IssuesCarried({ room, terms, held }: { readonly room: IssueRoom; readonly terms: BusinessTerms; readonly held: LaunchProposal['held'] }) {
  return (
    <Panel title="The issues it could take on">
      <ul className={table.plainText}>
        {issueTexts(room, terms.route.mode === 'partner' ? terms.route.bankShare : 1, held).map((says, i) => (
          <li key={says} {...(i === 1 && room.fits <= 0 ? { className: table.outside } : {})}>
            {says}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** What the business must reach on the terms as they are drafted. */
export function Reach({ studies, terms }: { readonly studies: readonly WayStudy[] | null; readonly terms: BusinessTerms }) {
  if (terms.route.mode === 'buy') return null;
  const study = studies?.[0], team = 'producers' in terms.route ? terms.route.producers : 0;
  const at = (which: 'usual' | 'adverse') => {
    const first = study?.[which].breakEven;
    return study && first ? volumeText(study.measure, first).join(' and ') : NEVER;
  };
  return (
    <section aria-label="What it must reach" className={styles.reach}>
      <h3>What it must reach</h3>
      {studies === null ? (
        <p role="status" className={table.muted}>
          Being worked out.
        </p>
      ) : !study ? (
        <p className={table.muted}>{basis.unknown}</p>
      ) : (
        <>
          <p className={table.muted}>{`Its size, in ${measureText(study.measure)}.`}</p>
          <dl className={styles.facts}>
            <dt>Covers its costs at</dt>
            <dd>{at('usual')}</dd>
            <dt>In a bad year, at</dt>
            <dd>{at('adverse')}</dd>
            <dt>The most it can carry</dt>
            <dd>{volumeText(study.measure, study.usual.most).join(' and ')}</dd>
            {study.usual.here ? (
              <>
                <dt>What this bank could bring it today</dt>
                <dd>{volumeText(study.measure, study.usual.here).join(' and ')}</dd>
              </>
            ) : null}
          </dl>
          {study.counted ? <p>{countedText(study.counted)}</p> : null}
          <p className={table.muted}>{`${basis.drafted}${team > launchForm.studiedTeam ? ` ${launchForm.studied.replace('{count}', String(launchForm.studiedTeam))}` : ''}`}</p>
        </>
      )}
    </section>
  );
}

function Projected({ launch, impact, line, now }: { readonly launch: Launch | null; readonly impact: Impact; readonly line: string; readonly now: MonthRef }) {
  if (impact.refused) return <p className={table.outside}>{`It would be refused as it stands, so there is nothing to project. ${impact.refused}`}</p>;
  if (impact.retry) return <p>The projection is not available. It can be tried again beside this.</p>;
  if (!launch) return <p role="status">{impact.pending ? 'Playing the months ahead.' : 'Nothing is projected.'}</p>;
  const steps = takenFor(launch, line), own = impact.businesses?.lines.find((one) => one.line === line), five = launch.months > 12;
  return (
    <>
      <Panel title="What it would earn">
        <div className={table.stack}>
          <p>{reachedText(launch, line, now)}</p>
          {own ? (
            <table className={table.table}>
              <caption className={styles.caption}>Its result after tax and its share of the bank’s common costs</caption>
              <thead>
                <tr>
                  <th scope="col">Months</th>
                  <th scope="col" className={table.num}>
                    Result
                  </th>
                </tr>
              </thead>
              <tbody>
                {own.years.map((net, year) => (
                  <tr key={year}>
                    <th scope="row">{`${monthNameAt(now, launch.from + 12 * year)} to ${monthNameAt(now, Math.min(launch.from + 12 * year + 11, launch.from + launch.months - 1))}`}</th>
                    <td className={table.num}>{formatMoney(net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {launch.purchase ? (
            <p className={table.muted}>What its filing does to the whole bank stands beside this.</p>
          ) : (
            <p className={table.muted}>
              {five ? '' : 'Five years ahead can be shown beside this: a new business seldom pays in its first. '}
              It is run at its usual pace and prices by whoever decides on staffing. What it does to the whole bank stands beside this.
            </p>
          )}
        </div>
      </Panel>
      <Panel title="What this takes for granted" flush>
        {steps.length === 0 ? (
          <p className={table.note}>Nothing beyond this order.</p>
        ) : (
          <>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">What</th>
                  <th scope="col">When</th>
                  <th scope="col">Whose it is</th>
                </tr>
              </thead>
              <tbody>
                {steps.map(({ what, month, whose }) => (
                  <tr key={`${what}${month}`}>
                    <th scope="row" className={table.lead}>
                      {what}
                    </th>
                    <td>{monthNameAt(now, month)}</td>
                    <td className={table.prose}>{whose === 'answer' ? 'An answer from outside' : 'Yours to sign, then'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={table.note}>{launch.purchase ? 'None of it is done, and no purchase is completed at the end of it.' : 'None of it is done. The projection has it happen so that the business opens.'} In the game a review may be refused, and each order waits for you.</p>
          </>
        )}
      </Panel>
    </>
  );
}

/** What is signed, and what signing does. Pure, so that its words are tested on every line. */
export function Review({ terms, proposed, now, review, launch, waits = null }: { readonly terms: BusinessTerms; readonly proposed: BusinessTerms; readonly now: MonthRef; readonly review: LaunchReview | null; readonly launch: Launch | null; /** What a service of the treasury desk lacks to do anything. */ readonly waits?: ServiceLane['waits'] }) {
  const end = endOf(terms), filing = (review?.reviews ?? []).reduce((sum, { cost }) => sum + cost, 0);
  return (
    <>
      <Panel title="What you sign" flush>
        <table className={table.table}>
          <thead className="sr-only">
            <tr>
              <th scope="col">Term</th>
              <th scope="col">As signed</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Business</th>
              <td className={table.prose}>{lineName(terms.line)}</td>
            </tr>
            <tr>
              <th scope="row">Way to start</th>
              <td className={table.prose}>{routes[terms.route.mode]}</td>
            </tr>
            {fieldsOf(terms, proposed).map((field) => {
              // A cost that only follows the team is the usual one still.
              const value = termAt(terms, field.path), was = usualAt(terms, proposed, field.path);
              return (
                <tr key={field.path}>
                  <th scope="row" className={table.wrap}>
                    {field.label}
                  </th>
                  <td className={table.prose}>
                    {readable(field, value, now)}
                    {value !== was ? <span className={styles.changed}>{was === undefined ? 'Yours' : `Yours, in place of ${readable(field, was, now)}`}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>
      <Stated terms={terms} now={now} given />
      <Stated terms={terms} now={now} />
      <Panel title="What signing does">
        <div className={table.stack}>
          {terms.route.mode === 'buy' ? (
            <p>
              <strong>No purchase is completed in this game.</strong>{' '}
              {`Signing this proposes one: nothing is bought, and nothing is ever earned from it. ${filing > 0 ? `Filing it costs ${dollars(filing)}, paid as ${monthName(now)} is played, and that does not come back.` : ''}`.trim()}
            </p>
          ) : null}
          {waits ? <p className={table.outside}>{launchForm.lane.waits[waits]}</p> : null}
          {/* An agreement whose end is the end of the line has said so above. */}
          {review?.once && end?.ending !== 'once' ? <p>{onceText(terms.line)}</p> : null}
          <p>{`The board weighs it as you sign. It is filed as ${monthName(now)} is played. Until then it can be withdrawn here, unless something else signed this month stands on it.`}</p>
          {review && !review.proposal ? (
            <p>
              {`No money is signed for here. It is approved to open in ${monthNameAt(now, now.period + review.months)} at the soonest. `}
              {isCompany(terms.line) ? `${payerOf(terms.line)} then pays the first capital into its company, and the company pays ${dollars(review.setup)} to set it up: two orders of their own, a month apart.` : `The bank then pays ${dollars(review.setup)} to set it up: an order of its own.`}
            </p>
          ) : null}
          {end?.ending === 'once' && terms.route.mode !== 'buy' ? (
            <p>
              <strong>{`The agreement runs until ${monthNameAt(now, Number(termAt(terms, end.path)))}.`}</strong> {launchForm.endings.once}
            </p>
          ) : null}
          {launch ? <p>{`As projected: ${reachedText(launch, terms.line, now)}`}</p> : null}
          <p>This decision is yours in every way of running the bank: no policy or department head signs it.</p>
          {review && !review.open ? (
            <>
              <p className={table.outside}>It would be refused as it stands.</p>
              <Stops stops={stopsOf(review.bars)} />
            </>
          ) : null}
        </div>
      </Panel>
    </>
  );
}

/** What goes with the terms beside the fields: `given`, what is not the player's to decide and follows from them; otherwise what signing states. */
function Stated({ terms, now, given = false }: { readonly terms: BusinessTerms; readonly now: MonthRef; readonly given?: boolean }) {
  const facts = factsOf(terms).filter((fact) => fact.given === given);
  if (facts.length === 0) return null;
  return (
    <Panel title={given ? 'What comes with these terms' : 'What signing states'}>
      <Facts facts={facts} now={now} given={given} />
    </Panel>
  );
}

interface LaunchProps {
  readonly view: BusinessesView;
  readonly profile: Line;
  readonly line: CatalogLine;
  readonly now: MonthRef;
  /** What the player has drawn up, kept while a signed proposal stands so that one taken back can be signed again. */
  readonly kept: Kept;
  readonly keep: (change: Partial<Kept>) => void;
  readonly onSigned: (id: number) => void;
}
interface Kept {
  readonly step: StepId;
  /** How many steps the player has been to, and whether the last move was the player's: its heading then takes the focus. */
  readonly reached: number;
  readonly moved: boolean;
  readonly picked: Route | null;
  readonly drafts: Readonly<Partial<Record<Route, Changes>>>;
  /** The first capital as typed: a figure of the projection and no term of the agreement. */
  readonly money: string | null;
}
const NOTHING: Changes = {};

function Launching({ view, profile, line, now, kept, keep, onSigned }: LaunchProps) {
  const id = line.id, company = profile.entity !== 'bank';
  const { revision, submit, advancing, switching, shell } = useGame();
  const { step, reached, moved, picked, drafts, money } = kept;
  // A way that has closed since it was chosen gives way to the first that is open.
  const way = line.ways.some((one) => one.mode === picked && one.open) ? picked : (line.ways.find((one) => one.open && !one.proposal)?.mode ?? line.ways.find((one) => one.open)?.mode ?? null);
  const [topic, setTopic] = useState<LaunchField | 'businessLaunch' | 'businessRoute' | 'businessCapital'>('businessLaunch');
  const [busy, setBusy] = useState(false);

  const answer = useView(async (engine) => (way ? { way, proposal: await engine.launchProposal(id, way) } : null), [id, way]);
  const proposal = answer?.way === way ? (answer?.proposal ?? null) : null;
  const changes = (way && drafts[way]) ?? NOTHING;
  const draft = useMemo(() => (proposal ? drawUp(proposal.terms, changes, now.period) : null), [proposal, changes, now.period]);
  const held = draft ? termsHold(draft.terms) : true;
  // Whatever form drew them up, terms better than the usual are not signed.
  const beyond = draft && proposal ? beyondUsual(draft.terms, proposal.terms).length > 0 : false;
  const sound = draft && held && !beyond && Object.keys(draft.problems).length === 0 ? draft.terms : null;
  const key = sound ? JSON.stringify(sound) : '';
  const review = useAsk((engine) => engine.launchReview(sound as BusinessTerms), key, 100).value;
  const least = company && review && !review.proposal ? review.setup + review.capital : 0;
  const usual = Math.max(proposal?.capital ?? 0, least), { cents: planned, problem: wrong } = firstCapital(money, usual, least);
  const impact = useLaunchImpact(sound && review && !wrong ? { terms: sound, capital: planned } : null);
  const launch = impact.launch ?? null;
  const formed = company && !wrong ? planned : undefined, studies = useAsk((engine) => engine.businessStudies(id, sound as BusinessTerms, formed), key && `${key} ${String(formed)}`, 200).value;
  const issues = studies?.[0]?.issues, carried = issues && sound ? <IssuesCarried room={issues} terms={sound} held={proposal?.held ?? null} /> : null;

  const change = (path: string, value: TermValue) => (way ? keep({ drafts: { ...drafts, [way]: { ...changes, [path]: value } } }) : undefined);
  const problem = !way ? 'No way into it is open.' : draft && !sound ? (!held ? launchForm.together : Object.keys(draft.problems).length > 0 ? 'A term is outside its bounds: it is marked in Terms.' : launchForm.beyond) : wrong ? 'The first capital is too small: it is marked in Projection.' : null;
  const at = STEPS.findIndex((one) => one.id === step), last = STEPS.length - 1;
  const bound = !way ? 0 : draft && !sound ? 1 : wrong ? 3 : last;
  const go = (to: number) => {
    const target = STEPS[to];
    if (!target) return;
    setTopic(target.id === 'way' ? 'businessRoute' : 'businessLaunch');
    keep({ step: target.id, reached: Math.max(reached, to), moved: true });
  };
  const sign = async () => {
    if (!sound || busy) return;
    setBusy(true);
    const result = await submit({ business: { action: 'launch', id: view.next, month: now.period, terms: sound } }, revision);
    setBusy(false);
    if (result.ok) onSigned(view.next);
  };
  const guidance: GuidanceTopic | undefined = typeof topic === 'string' ? undefined : { what: topic.what, affects: topic.affects, peers: launchForm.peers, ...(topic.risks ? { risks: topic.risks } : {}) };
  // Once it is reckoned, on the terms as drafted: a longer way to full pace serves fewer in the first month.
  const lane = review?.lane ?? proposal?.lane;
  const Family = FAMILY_TERMS[id] ?? TermFields;
  const form: Omit<TermsProps, 'fields'> | null = draft && { terms: draft.terms, changes, problems: draft.problems, now: now.period, set: change, explain: setTopic, ...(lane?.each && 'producers' in draft.terms.route ? { beside: { 'route.producers': laneText(lane, draft.terms.route.producers) } } : {}) };
  const fields = draft && proposal ? fieldsOf(draft.terms, proposal.terms) : [], drafted = Object.keys(changes).length > 0, unsaved = drafted || money !== null || reached > 0;
  const waiting = <p role="status">Drawing up the terms.</p>;
  return (
    <DecisionPage
      topic={typeof topic === 'string' ? topic : topic.path}
      topicLabel={typeof topic === 'string' ? { businessLaunch: 'Starting a business', businessRoute: 'Way to start', businessCapital: 'First capital' }[topic] : topic.label}
      guidance={guidance}
      impact={impact}
      dirty={way !== null}
      unsaved={unsaved}
      problem={problem}
      applyLabel="Sign the proposal"
      onApply={() => void sign()}
      onReset={() => undefined}
      preview={step === 'terms' && sound ? <Reach studies={studies} terms={sound} /> : null}
      bar={
        <>
          <p className={styles.barNote} role="status">
            {problem ?? (step === 'sign' ? (review && !review.open ? 'As it stands it would be refused, and the board’s answer kept in its minutes.' : `Not signed yet. Once signed, it is filed as ${monthName(now)} is played.`) : `Step ${String(at + 1)} of ${String(STEPS.length)}. Nothing is signed before the last.`)}
          </p>
          {at > 0 ? <Button onClick={() => go(at - 1)}>Back</Button> : null}
          {at < last ? (
            // The terms of a way just chosen may still be drawn up: the next step says so, and no press is lost.
            <Button variant="primary" disabled={at >= bound || (at > 0 && !draft)} onClick={() => go(at + 1)}>
              {`Next: ${STEPS[at + 1]?.label.toLowerCase() ?? ''}`}
            </Button>
          ) : (
            <Button variant="primary" disabled={!sound || problem !== null || busy || advancing || switching} onClick={() => void sign()}>
              Sign the proposal
            </Button>
          )}
        </>
      }
    >
      <ol className={styles.steps} aria-label="Steps">
        {STEPS.map((one, i) => (
          <li key={one.id}>
            <button type="button" className={cx(styles.step, one.id === step && styles.stepCurrent)} aria-current={one.id === step ? 'step' : undefined} disabled={i > reached || i > bound} onClick={() => go(i)}>
              <span className={styles.stepNumber}>{i + 1}</span>
              {one.label}
            </button>
          </li>
        ))}
      </ol>
      <LeaveDraft unsaved={unsaved && shell?.status === 'active'}>What you have drawn up here is kept only while you are on this screen. Leaving drops it, and nothing of it has been signed.</LeaveDraft>
      <StepBody key={step} title={STEPS[at]?.label ?? ''} arrived={moved}>
        {step === 'way' ? (
          <div onFocusCapture={() => setTopic('businessRoute')}>
            <Ways line={line} way={way} onChoose={(next) => keep({ picked: next })} />
          </div>
        ) : step === 'terms' ? (
          !form ? (
            waiting
          ) : (
            <>
              <p className={table.muted}>These are the terms the game proposes: outside companies that are invented, and costs that are usual for the line. Change any of them within its bounds: you may pay more than is usual, and nobody signs for less.</p>
              {lane?.waits ? <p className={table.outside}>{launchForm.lane.waits[lane.waits]}</p> : null}
              <Panel title={routes[form.terms.route.mode]}>
                <TermFields {...form} fields={fields.filter((field) => field.path.startsWith('route.'))} />
              </Panel>
              {fields.some((field) => !field.path.startsWith('route.')) || FAMILY_TERMS[id] ? (
                <Panel title="The agreement">
                  <Family {...form} fields={fields.filter((field) => !field.path.startsWith('route.'))} />
                </Panel>
              ) : null}
              {carried}
              <Stated terms={form.terms} now={now} given />
              <Stated terms={form.terms} now={now} />
              <p>
                <Button disabled={!drafted} onClick={() => (way ? keep({ drafts: { ...drafts, [way]: NOTHING } }) : undefined)}>
                  Go back to the terms proposed
                </Button>
              </p>
            </>
          )
        ) : step === 'approvals' ? (
          sound ? <Approvals review={review} terms={sound} now={now} /> : waiting
        ) : step === 'projection' ? (
          <>
            {company && sound?.route.mode !== 'buy' ? (
              <Panel title="The money it is given">
                <div className={cx(table.stack, table.inlineField)} onFocusCapture={() => setTopic('businessCapital')}>
                  <NumberField
                    label="First capital"
                    prefix="$"
                    hint={`${payerOf(id)} would put this into its company once it is approved. It is not signed here: change it to see what more or less would come to. At least ${dollars(least)}.`}
                    error={wrong}
                    value={money ?? (usual / 100).toLocaleString('en-US')}
                    onChange={(text) => keep({ money: text })}
                  />
                </div>
              </Panel>
            ) : null}
            {carried}
            <Projected launch={launch} impact={impact} line={id} now={now} />
            {sound && sound.route.mode !== 'buy' ? (
              <Panel title="What it must reach to pay" className={styles.reached ?? ''}>
                <Reach studies={studies} terms={sound} />
              </Panel>
            ) : null}
          </>
        ) : sound && proposal ? (
          <Review terms={sound} proposed={proposal.terms} now={now} review={review} launch={launch} waits={lane?.waits ?? null} />
        ) : (
          waiting
        )}
      </StepBody>
    </DecisionPage>
  );
}

/** What is told once it is signed, in place of the steps: what comes next, and its page. */
function Signed({ own, now, arrived }: { readonly own: Business; readonly now: MonthRef; readonly arrived: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (arrived) heading.current?.focus();
  }, [arrived]);
  const signed = own.status === 'queued';
  return (
    <div className={styles.stepBody}>
      <h3 ref={heading} tabIndex={-1} className={styles.stepTitle}>
        {signed ? 'The proposal is signed' : hasText(own)}
      </h3>
      <p>
        {signed ? `It is filed as ${monthName(now)} is played, and its answers come in the months after. What it waits for then is on its own page.` : stageOf(own).says}{' '}
        <a className={styles.link} href={pageLink(own.id)}>
          {isPurchase(own) && !signed ? businessesUi.purchase.leads : `Go to the page of ${lineName(own.terms.line)}`}
        </a>
      </p>
    </div>
  );
}

/** The page's heading takes the focus as a link leads here. A component of its own, so that it is there by the time the focus is moved. */
function Heading({ id }: { readonly id: string }) {
  const arrival = useArrival(id), name = lineName(id);
  return (
    <div className={styles.head}>
      <h2 ref={arrival} tabIndex={-1}>
        {`Start a business: ${name}`}
      </h2>
      <p className={table.muted}>{businessesUi.lines[id]?.what}</p>
      <p>
        <a className={styles.link} href={catalogLink(id)}>
          {`Go back to ${name} in the catalog`}
        </a>
      </p>
    </div>
  );
}

/** What stands on the launch page where the line cannot be proposed: the business the bank has or has proposed, or why it is closed, by the cause the engine gives. Pure but for the month, so that each cause is tested. */
export function InsteadOf({ own, line, now, arrived = false }: { readonly own: Business | undefined; readonly line: CatalogLine; readonly now: MonthRef; readonly arrived?: boolean }) {
  if (own) return <Signed own={own} now={now} arrived={arrived} />;
  if (line.ways.some((one) => one.open)) return null;
  return (
    <Panel title="Not open to the bank">
      <div className={table.stack}>
        <Closed line={line} />
      </div>
    </Panel>
  );
}

const isWay = (value: unknown): value is Route => ['partner', 'build', 'liftout', 'buy'].includes(value as string);

function Start({ id, asked }: { readonly id: string; readonly asked: Route | null }) {
  const view = useView((engine) => engine.businesses(), []);
  const catalog = useView((engine) => engine.businessCatalog(), []);
  const shell = useGame((s) => s.shell);
  const now = shell?.month, bank = shell?.bankName;
  const [kept, setKept] = useState<Kept>({ step: 'way', reached: 0, moved: false, picked: asked, drafts: {}, money: null });
  // What was signed here, so that taking it back is told where it was signed.
  const [signed, setSigned] = useState<number | null>(null);
  const profile = view?.profiles.find((one) => one.id === id), line = catalog?.lines.find((one) => one.id === id);
  const own = view ? standingIn(view.cases, id) : undefined;
  const name = lineName(id);
  useEffect(() => {
    if (bank && profile) document.title = `Start ${name}, Businesses – ${bank} – De Novo`;
  }, [name, bank, profile]);
  if (!view || !catalog || !now) return <p role="status">Reading the line of business.</p>;
  if (!profile || !line)
    return (
      <Panel title="No such line of business">
        <p className={table.muted}>
          The catalog has no line at this address.{' '}
          <a className={styles.link} href={`#${catalogPath}`}>
            Go to the catalog
          </a>
        </p>
      </Panel>
    );
  return (
    <div className={styles.page}>
      <Heading id={id} />
      <InsteadOf own={own} line={line} now={now} arrived={own !== undefined && own.id === signed} />
      {/* Beside the steps and not inside them: it stays, with its word and the focus, when the business it is about goes. */}
      <SignedOrders business={own?.id ?? signed ?? -1} />
      {own ? null : line.ways.some((one) => one.open) ? (
        <Launching
          view={view}
          profile={profile}
          line={line}
          now={now}
          kept={kept}
          keep={(change) => setKept((all) => ({ ...all, ...change }))}
          onSigned={(business) => {
            setSigned(business);
            setKept((all) => ({ ...all, moved: false }));
          }}
        />
      ) : null}
    </div>
  );
}

export function StartBusinessScreen() {
  const { line } = useParams({ from: '/play/businesses/start/$line' });
  const way = useRouterState({ select: (s) => (s.location.search as { readonly way?: unknown }).way });
  return <Start key={line} id={line} asked={isWay(way) ? way : null} />;
}
