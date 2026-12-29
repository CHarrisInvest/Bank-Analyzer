/** Loans led with other banks (12_business_lines.md §3; 07 §§10–11, 15; Stage 35, E9): the loans with each side's part, the desk's limits and why it stands still, the rule for buying parts of other banks' loans with what it proposes and what is signed, and its figures. */
import { syndicationsUi, tiersConfig, type SYNDICATION_ORDERS, type SYNDICATION_TOPICS } from '@denovo/config';
import type { LedCredit, MonthRef, SyndicationsView } from '@denovo/sim';
import { Checkbox, Field, Figure, Figures, Panel, Select, cx } from '@denovo/ui';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, share } from '../../../figures';
import { limitName } from '../../../risk-lines';
import type { UndatedOrders } from '../../../state/signed';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FiguresPanel } from '../FamilyFigures';
import { MonthOrder } from '../MonthOrder';
import { nameOf, partnershipsPath } from '../partnership-words';
import { useFamily } from '../use-family';
import { count, short } from './rows';
import { same } from './same';
import { BOUNDS, capital, FEES, gradeName, heldText, LOOKS, outsideText, ratingName, planRule, planTerms, ruleText, shownPercent, stageText, standstillText, syndicationCosts, syndicationIncome, syndicationRows, type RuleDraft, type TermsDraft } from './syndications-words';

const words = syndicationsUi, { orders: named, topics } = words;
type Kind = (typeof SYNDICATION_ORDERS)[number];
type Topic = (typeof SYNDICATION_TOPICS)[number];
const At = ({ topic, explain, children }: { readonly topic: Topic; readonly explain: (topic: Topic) => void; readonly children: ReactNode }) => <div onFocusCapture={() => explain(topic)}>{children}</div>;
const OF: Readonly<Record<Kind, readonly Topic[]>> = { terms: ['mode', 'lead', 'hold', 'fee'], rule: ['amount', 'grade', 'diligence', 'concentration'] };
export const participationsPath = '/play/lending/participations';

export function SyndicationOrders({ business, now }: FamilyProps) {
  const view = useFamily('syndications', business.id), rows = useView((engine) => engine.deskTerms(), []), [picked, setKind] = useState<Kind>('terms'), [topic, setTopic] = useState<Topic>('mode'), [terms, setTerms] = useState<TermsDraft>({}), [rule, setRule] = useState<RuleDraft>({});
  const reset = () => { setTerms({}); setRule({}); };
  useEffect(reset, [now.period]);
  if (!view) return null;
  const kinds = view.closed !== null ? [] : (['terms', 'rule'] as const).filter((id) => ({ terms: view.termsClosed, rule: view.ruleClosed })[id] === null), kind: Kind = kinds.includes(picked) ? picked : (kinds[0] ?? 'terms');
  const set = planTerms(view.policy, terms), buying = planRule(view.rule.own, rule), bar = rows?.find((row) => row.id === business.id)?.takes.mode ?? null, idle = standstillText(view), { policy } = set;
  const wrong = kind === 'terms' ? (Object.values(set.problems)[0] ?? (policy.mode !== view.policy.mode ? bar : null)) : (Object.values(buying.problems)[0] ?? null);
  let order: UndatedOrders | null = null;
  if (!wrong && kind === 'terms' && !same(policy, view.policy)) order = { syndications: { id: view.id, policy } };
  const { own } = view.rule;
  if (!wrong && kind === 'rule' && (['amount', 'grade', 'diligence', 'concentration'] as const).some((key) => buying.rule[key] !== own[key])) order = { syndications: { id: view.id, rule: buying.rule } };
  const about = OF[kind].includes(topic) ? topic : (OF[kind][0] ?? 'mode');
  return (
    <MonthOrder now={now} closed={kinds.length > 0 ? null : (view.closed ?? view.termsClosed)} kinds={kinds.map((id) => ({ id, name: named[id].name }))} kind={kind} topic={topics[about]} order={order} problem={wrong} apply={named[kind].apply} onKind={setKind} onReset={reset}>
      <p className={table.note}>{named[kind].says}</p>
      {idle && !view.winding ? <p className={cx(table.note, table.outside)}>{idle}</p> : null}
      {kind === 'terms' ? (
        <div className={table.noteBlock}>
          <ModeControl area="on loans led with other banks" saved={view.policy.mode} value={policy.mode} onChange={(mode) => setTerms((all) => ({ ...all, mode }))} notes={words.modes} onFocus={() => setTopic('mode')} />
          {bar ? <p className={policy.mode === view.policy.mode ? table.muted : table.outside}>{bar}</p> : null}
          <At topic="lead" explain={setTopic}>
            <Checkbox checked={policy.lead} onCheckedChange={(lead) => setTerms((all) => ({ ...all, lead }))} label="Lead new loans too large for the bank" />
          </At>
          <div className={styles.terms}>
            <At topic="hold" explain={setTopic}>
              <NumberField label={topics.hold.label} suffix="%" value={terms.hold ?? shownPercent(policy.hold)} onChange={(hold) => setTerms((all) => ({ ...all, hold }))} hint={`Of the ${short(view.legal)} the law lets it lend one borrower.`} error={set.problems.hold} />
            </At>
            <At topic="fee" explain={setTopic}>
              <NumberField label={topics.fee.label} suffix="%" value={terms.fee ?? shownPercent(policy.fee)} onChange={(fee) => setTerms((all) => ({ ...all, fee }))} hint={`The usual fee is ${shownPercent(FEES.most)}%, and none higher can be set.`} error={set.problems.fee} />
            </At>
          </div>
          {policy.mode === 'delegated' ? <p className={table.muted}>What you set here is kept for when you or a policy decide again. Whether it leads new loans holds now.</p> : null}
          <p className={table.muted}>The projection beside this leads no new loan, so it shows no fees from them.</p>
        </div>
      ) : (
        <div className={table.noteBlock}>
          <div className={styles.terms}>
            <At topic="amount" explain={setTopic}>
              <NumberField label={topics.amount.label} suffix="%" value={rule.amount ?? shownPercent(own.amount)} onChange={(amount) => setRule((all) => ({ ...all, amount }))} hint={`Of the legal limit on one borrower. A policy goes to ${shownPercent(BOUNDS.amount.most)}%.`} error={buying.problems.amount} />
            </At>
            <At topic="concentration" explain={setTopic}>
              <NumberField label={topics.concentration.label} suffix="%" value={rule.concentration ?? shownPercent(own.concentration)} onChange={(concentration) => setRule((all) => ({ ...all, concentration }))} hint={`Of the bank’s capital. A policy goes to ${shownPercent(BOUNDS.concentration.most)}%.`} error={buying.problems.concentration} />
            </At>
            <At topic="grade" explain={setTopic}>
              <Field label={topics.grade.label} hint={`A policy goes no weaker than ${gradeName(BOUNDS.grade.most).toLowerCase()}.`}>{(control) => <Select {...control} value={String(buying.rule.grade)} onValueChange={(grade) => setRule((all) => ({ ...all, grade: Number(grade) }))} options={tiersConfig.commercial.names.map((label, i) => ({ value: String(i), label }))} />}</Field>
            </At>
            <At topic="diligence" explain={setTopic}>
              <Field label={topics.diligence.label} hint={`A policy looks at least as hard as “${LOOKS.find((level) => level.id === BOUNDS.diligence.least)?.label ?? ''}”.`}>{(control) => <Select {...control} value={buying.rule.diligence} onValueChange={(diligence) => setRule((all) => ({ ...all, diligence }))} options={LOOKS.map((level) => ({ value: level.id, label: level.label }))} />}</Field>
            </At>
          </div>
          {view.policy.mode === 'delegated' ? <p className={table.muted}>Its head uses the house’s own rule. Yours is kept for when you or a policy decide again.</p> : null}
          {view.rule.governs ? null : <p className={table.muted}>The rule of the bank’s other syndications desk is the one in use now.</p>}
        </div>
      )}
    </MonthOrder>
  );
}

export function LedLoans({ credits, now }: { readonly credits: readonly LedCredit[]; readonly now: MonthRef }) {
  return (
    <div className={styles.family}>
      <TableScroll label="Loans it leads">
        <table className={cx(table.table, table.wrapHead)}>
          <thead>
            <tr>
              <th scope="col">Borrower</th>
              {['Lent', 'The bank’s piece', 'Held by others', 'Of the legal limit'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
              <th scope="col">How it stands</th>
            </tr>
          </thead>
          <tbody>
            {credits.map((loan) => (
              <tr key={loan.loan}>
                <th scope="row" className={table.lead}>
                  {loan.borrower}
                  <span className={styles.what}>{`${loan.product}. Graded ${ratingName(loan.grade).toLowerCase()} when last looked at`}</span>
                </th>
                <td className={cx(table.num, table.figure)}>
                  {short(loan.asked)}
                  <span className={styles.what}>{monthNameAt(now, loan.opened)}</span>
                </td>
                <td className={table.num}>{short(loan.kept)}</td>
                <td className={cx(table.num, table.figure)}>
                  {short(loan.held)}
                  <span className={styles.what}>{`${count(loan.banks)} ${loan.banks === 1 ? 'bank' : 'banks'}`}</span>
                </td>
                <td className={table.num}>{share(loan.use)}</td>
                <td className={cx(table.prose, loan.stage === 'paying' ? undefined : table.outside)}>{stageText(loan.stage)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
    </div>
  );
}

export function BuyingPanel({ view }: { readonly view: Pick<SyndicationsView, 'rule' | 'funds'> }) {
  const { rule, funds } = view, signed = new Map(rule.signed.map((order) => [order.offer, order])), proposed = rule.parts.filter((part) => part.amount > 0), lost = rule.signed.filter((order) => order.outside === 'Offer');
  return (
    <Panel title="Buying parts of other banks’ loans" flush>
      <div className={table.noteBlock}>
        <Figures className={NOTED}>
          <Figure label="Most of one part" value={short(rule.each)}>Under the rule and the bank’s own limit on one borrower.</Figure>
          <Figure label={limitName({ kind: 'boughtParts', line: '' })} value={short(rule.outstanding)}>{`The rule stops proposing at ${short(rule.most)}.`}</Figure>
          {funds ? <Figure label="Cash to pay for them" value={short(funds.cash)}>Left after what it must keep and has promised.</Figure> : null}
          {funds ? <Figure label="Room for them" value={short(funds.principal)}>What its cash and its capital leave.</Figure> : null}
        </Figures>
        <p>{`The rule: ${ruleText(rule.inForce).replace(/^./, (first) => first.toLowerCase())} It buys nothing by itself.`}</p>
        {rule.shut !== '' ? <p className={table.outside}>{outsideText(rule.shut)}</p> : null}
        <p>{rule.parts.length === 0 ? 'No bank has a part of a loan on offer now.' : `${count(rule.parts.length)} ${rule.parts.length === 1 ? 'part is' : 'parts are'} on offer. The rule would buy ${proposed.length === 0 ? 'none' : `${count(proposed.length)}, for ${short(proposed.reduce((sum, part) => sum + part.amount, 0))}`}.`} <a className={styles.link} href={`#${participationsPath}`}>Sign orders under Participations</a></p>
        {lost.map((order) => (
          <p key={order.offer} className={table.outside}>{`What you signed for, ${short(order.amount)}, is no longer on offer.`}</p>
        ))}
      </div>
      {rule.parts.length > 0 ? (
        <div className={styles.family}>
          <TableScroll label="Parts on offer">
            <table className={cx(table.table, table.wrapHead)}>
              <thead>
                <tr>
                  <th scope="col">Borrower</th>
                  <th scope="col" className={table.num}>On offer</th>
                  <th scope="col">The rule would buy</th>
                  <th scope="col">You signed for</th>
                </tr>
              </thead>
              <tbody>
                {rule.parts.map((part) => {
                  const order = signed.get(part.offer);
                  return (
                    <tr key={part.offer}>
                      <th scope="row" className={table.lead}>
                        {capital(part.borrower)}
                        <span className={styles.what}>{`${gradeName(part.grade)} credit`}</span>
                      </th>
                      <td className={table.num}>{short(part.offered)}</td>
                      <td className={table.prose}>{part.amount > 0 ? short(part.amount) : rule.shut !== '' ? 'Nothing' : `Nothing. ${outsideText(part.reason)}`}</td>
                      <td className={cx(table.prose, order && order.outside !== '' ? table.outside : undefined)}>{order ? `${short(order.amount)}. ${order.outside === '' ? 'Within the rule' : rule.shut !== '' ? 'The rule is stopped. Your order stands' : outsideText(order.outside)}` : 'Nothing'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        </div>
      ) : null}
    </Panel>
  );
}

export function SyndicationLimits({ view, now, business }: { readonly view: Omit<SyndicationsView, 'months'>; readonly now: MonthRef; readonly business: number }) {
  const idle = standstillText(view);
  return (
    <Panel title="Its agreement and limits">
      <Figures className={NOTED}>
        <Figure label="Banks that take part" value={nameOf(view.panel)}>They take what the bank does not keep.</Figure>
        <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
          {view.winding ? null : (
            <a className={styles.link} href={`#${partnershipsPath}?with=b${String(business)}.panel`}>
              Renew it under Partnerships
            </a>
          )}
        </Figure>
        <Figure label="Most the law lets it lend one borrower" value={short(view.legal)}>{`The bank’s own limit is ${short(view.house)}.`}</Figure>
        <Figure label="It keeps of each loan" value={`Up to ${short(view.keeps)}`}>{`For a fee of ${shownPercent(view.inForce.fee)}% on the rest.`}</Figure>
        <Figure label="Loans it could lead last month" value={count(view.slots)}>{view.slots > 0 ? `Other banks would have taken ${short(view.room)} in all.` : 'None.'}</Figure>
      </Figures>
      {idle && !view.winding ? <p className={table.outside}>{idle}</p> : null}
    </Panel>
  );
}
export function SyndicationPanels({ business, now }: FamilyProps) {
  const view = useFamily('syndications', business.id), over = business.standing.finished;
  if (!view) return null;
  const { credits, months } = view;
  return (
    <>
      {over ? null : <SyndicationLimits view={view} now={now} business={business.id} />}
      {over ? null : (
        <Panel title="Loans it leads" flush>
          {credits.length === 0 ? <div className={table.noteBlock}><p>It leads no loans. It takes one on when a borrower asks for more than the bank may keep.</p></div> : <LedLoans credits={credits} now={now} />}
          {heldText(credits).length > 0 ? (
            <div className={table.noteBlock}>
              {heldText(credits).map((says, i) => (
                <p key={i}>{says}</p>
              ))}
            </div>
          ) : null}
        </Panel>
      )}
      {over ? null : <BuyingPanel view={view} />}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(syndicationIncome)} costs={months.map(syndicationCosts)} rows={syndicationRows(months)} over={over} />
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
