/** The card programs and merchant services (12_business_lines.md §4.2; Stage 35, E2): cards sold for an issuer, the bank's own with their credit terms, and the merchants whose sales it passes on, each with its orders, what it holds and its figures. */
import { AgreementEnd } from './agreement';
import { beyondUsual, cardsUi, companiesLike, companyKey, fieldsOf, launchForm, takeoverKey, termAt, termsHold, type BusinessTerms, type LaunchField } from '@denovo/config';
import type { CardsView, LaunchReview, MerchantView, MonthRef } from '@denovo/sim';
import { Checkbox, Figure, Figures, Panel, cx } from '@denovo/ui';
import { Fragment, useState } from 'react';
import { NOTED } from '../../../components/noted';
import { monthNameAt, share } from '../../../figures';
import { useAsk } from '../../../state/use-ask';
import { useView } from '../../../state/use-view';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import { stopsOf } from '../catalog-words';
import { DeskOrders, type DeskOrder } from '../DeskOrders';
import type { FamilyProps } from '../families';
import { FiguresPanel } from '../FamilyFigures';
import { HandoverForm } from '../HandoverForm';
import { boardText, readable } from '../launch-words';
import { Stops } from '../LineDetail';
import { SignOrder } from '../Orders';
import { partnershipsPath } from '../partnership-words';
import { drawUp, TermFields, type Changes, type TermsProps } from '../TermFields';
import { useFamily } from '../use-family';
import { dollars, reviewName } from '../words';
import { cardCosts, cardIncome, cardRows, merchantCosts, merchantIncome, merchantRows, nameOf, short, tierName, tierText, usualMove } from './cards-words';

const words = cardsUi;
const POLICY = 'issuing.policy.';

/** What the control in focus does, in the words of the launch form: the same terms are the same terms later. */
const topicOf = (field: LaunchField) => ({ label: field.label, what: field.what, affects: field.affects, risks: field.risks ?? 'It holds from the month it is signed in.', peers: launchForm.peers });

/** The credit terms of the bank's own cards, within what is usual, as at the launch. */
function PolicyForm({ view, id, now, explain, onSigned }: { readonly view: CardsView; readonly id: number; readonly now: MonthRef; readonly explain: (field: LaunchField) => void; readonly onSigned: () => void }) {
  const [changes, setChanges] = useState<Changes>({}), { terms: signed } = view;
  const usual = useView((engine) => engine.launchProposal('ownCards', signed.route.mode), [signed.route.mode])?.terms, desk = useView((engine) => engine.deskTerms(), [])?.find((row) => row.id === id)?.service?.policy;
  if (!usual || !desk) return <p role="status">Reading its terms.</p>;
  const { terms, problems } = drawUp(usual, changes, now.period, signed), fields = fieldsOf(terms, usual).filter((field) => field.path.startsWith(POLICY)), policy = terms.issuing?.policy;
  // What was signed at the launch stands; only what is set here is held to the usual.
  const wrong = !termsHold(terms) ? launchForm.together : beyondUsual(terms, usual).some((path) => path.startsWith(POLICY)) ? launchForm.beyond : null;
  const changed = JSON.stringify(policy) !== JSON.stringify(signed.issuing?.policy);
  return (
    <>
      <TermFields terms={terms} fields={fields} changes={changes} problems={problems} now={now.period} set={(path, value) => setChanges((all) => ({ ...all, [path]: value }))} explain={explain} />
      {wrong ? (
        <p role="alert" className={table.outside}>
          {wrong}
        </p>
      ) : null}
      <SignOrder order={policy && changed && !wrong && Object.keys(problems).length === 0 ? { service: { lines: [{ id, policy: desk, issuing: policy }] } } : null} sign={words.orders.policy.sign} onSigned={onSigned} />
    </>
  );
}

export function CardOrders({ business, now }: FamilyProps) {
  const view = useFamily('cards', business.id), signed = useView((engine) => engine.signedOrders(), []);
  const [field, setField] = useState<LaunchField | null>(null);
  if (!view) return null;
  const { handoverCards, policy } = words.orders, first = launchForm.fields.find((one) => one.path === 'issuing.policy.tier') as LaunchField;
  const orders: DeskOrder[] = [
    ...(view.own ? [{ id: 'policy', name: policy.name, says: policy.says, topic: topicOf(field ?? first), closed: view.termsClosed, body: (onSigned: () => void) => <PolicyForm view={view} id={business.id} now={now} explain={setField} onSigned={onSigned} /> }] : []),
    { id: 'handover', name: handoverCards.name, says: handoverCards.says.replace('{company}', nameOf(view.company)), topic: words.topics.cardHandover, closed: view.handoverClosed, body: (onSigned) => (
      <HandoverForm companies={[{ value: view.company, label: nameOf(view.company) }]} customers={view.customers} usual={usualMove(view.customers, 'card')} noun="cards" order={(counterparty, cost) => ({ cardTransfer: { action: 'transfer', id: business.id, counterparty, cost } })} sign={handoverCards.sign} onSigned={onSigned} />
    ) },
  ];
  return <DeskOrders title="Orders for its cards" now={now} signed={Boolean(signed?.some((order) => order.id === business.id && (order.key === 'cardTransfer' || order.key === 'service')))} orders={orders} />;
}

/** The terms in force, with what a rule ran the last month on where that is something else. */
export function CreditTerms({ view, now }: { readonly view: Pick<CardsView, 'terms' | 'ran' | 'tiers'>; readonly now: MonthRef }) {
  const { terms, ran, tiers } = view, was = ran && terms.issuing ? { ...terms, issuing: { ...terms.issuing, policy: ran } } : null;
  return (
    <Panel title="Its credit terms" flush>
      <div className={table.noteBlock}>
        <Figures className={NOTED}>
          {fieldsOf(terms, terms).filter((field) => field.path.startsWith(POLICY)).map((field) => {
            const value = termAt(terms, field.path), run = was ? termAt(was, field.path) : value;
            return (
              <Figure key={field.path} label={field.label} value={readable(field, value, now)}>
                {run !== undefined && run !== value ? `${readable(field, run, now)} in the last month: its rule moved it.` : ''}
              </Figure>
            );
          })}
        </Figures>
      </div>
      <table className={table.table}>
        <thead>
          <tr>
            <th scope="col">Credit tier</th>
            <th scope="col">Who gets a card</th>
            <th scope="col" className={table.num}>
              Lines given
            </th>
          </tr>
        </thead>
        <tbody>
          {tiers.map((row) => (
            <tr key={row.tier}>
              <th scope="row">{tierName(row.tier)}</th>
              <td>{tierText(row)}</td>
              <td className={table.num}>{short(row.limit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

const How = ({ points }: { readonly points: (typeof words.how)['agent'] }) => (
  <Panel title="How it works">
    <dl className={cx(styles.facts, styles.agreed)}>
      {points.map(({ title, says }) => (
        <Fragment key={title}>
          <dt>{title}</dt>
          <dd>{says}</dd>
        </Fragment>
      ))}
    </dl>
  </Panel>
);

export function CardPanels({ business, now }: FamilyProps) {
  const view = useFamily('cards', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, terms, own } = view, { cards, issuing } = terms;
  return (
    <>
      {over ? null : (
        <Panel title="Its agreement">
          {view.replaced && !view.winding ? <p className={table.outside}>{words.replaced}</p> : null}
          <Figures className={NOTED}>
            <Figure label={own ? 'Card processor' : 'Card issuer'} value={nameOf(view.company)}>
              {view.brand ? `The card carries the name of ${nameOf(view.brand)}.` : ''}
            </Figure>
            {cards ? <Figure label="Paid for card spending" value={`${String(cards.bps)} bps`} /> : null}
            {cards ? <Figure label="Paid for each card opened" value={dollars(cards.bounty)} /> : null}
            {issuing ? <Figure label="Merchants pay" value={share(issuing.interchange, 1)}>Of each purchase.</Figure> : null}
            {issuing ? <Figure label="The processor keeps" value={share(1 - (terms.route.mode === 'partner' ? terms.route.bankShare : 1))}>Of what merchants pay.</Figure> : null}
            <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
              <AgreementEnd business={business} />
            </Figure>
            <Figure label={own ? 'Owed by cardholders, with rewards due' : 'Owed by the issuer'} value={short(view.outstanding)}>
              {own ? 'Nothing may be left of it before the cards are handed over.' : 'Paid the month after.'}
            </Figure>
          </Figures>
        </Panel>
      )}
      {own && !over ? <CreditTerms view={view} now={now} /> : null}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(cardIncome)} costs={months.map(cardCosts)} rows={cardRows(months)} over={over} />
      {over ? null : <How points={words.how[own ? 'own' : 'agent']} />}
    </>
  );
}

/** The agreement of the bank's own cards as it is launched: the plain terms, a partner's name on the card, and the cards of the agent program. */
export function OwnCardTerms(props: TermsProps) {
  const { terms, fields, set, explain } = props, view = useView((engine) => engine.businesses(), []);
  const agent = view?.cases.findLast((one) => one.terms.cards && one.status === 'effective' && !one.pending && (one.desk?.history.at(-1)?.stock ?? 0) > 0), reward = terms.issuing?.policy.reward.kind !== 'none';
  // Any program not over or closing: one still being set up would win nobody either.
  const program = view?.cases.some((one) => one.terms.cards && !['cancelled', 'refused', 'expired', 'runoff'].includes(one.status));
  const part = (path: 'issuing.coBrand' | 'issuing.conversion') => launchForm.fields.find((field) => field.path === path) as LaunchField;
  return (
    <div className={table.stack}>
      <div onFocusCapture={() => explain(part('issuing.coBrand'))}>
        <Checkbox checked={terms.issuing?.coBrand !== undefined} disabled={!reward} onCheckedChange={(on) => set('issuing.coBrand', on ? companyKey('Card partner 1') : '')} label={words.launch.brand} />
        {reward ? null : <span className={styles.what}>{words.launch.brandReward}</span>}
      </div>
      <div onFocusCapture={() => explain(part('issuing.conversion'))}>
        <Checkbox checked={terms.issuing?.conversion !== undefined} disabled={!agent} onCheckedChange={(on) => set('issuing.conversion', on && agent?.terms.cards ? takeoverKey(agent.id, agent.terms.cards.issuer) : '')} label={words.launch.takeover} />
        {agent ? null : <span className={styles.what}>{words.launch.noTakeover}</span>}
      </div>
      {program ? <p className={table.outside}>{words.launch.replaces}</p> : null}
      <TermFields {...props} fields={fields.filter((field) => field.path !== 'issuing.conversion')} />
    </div>
  );
}

/** Who has to agree to the next step, by when and at what odds, and what it costs. */
export function StepReview({ review, line, now }: { readonly review: LaunchReview; readonly line: string; readonly now: MonthRef }) {
  return (
    <section aria-label="Who has to agree" className={table.stack}>
      <p>{boardText(review)}</p>
      <ul className={table.plainText}>
        {review.reviews.map(({ kind, months, cost, odds }) => (
          <li key={kind}>{`${reviewName(line, kind)}: answered in ${monthNameAt(now, now.period + months)}, granted at odds of ${share(odds)}${cost > 0 ? `, for ${dollars(cost)} to file` : ''}.`}</li>
        ))}
        <li>{`If all is granted it opens in ${monthNameAt(now, now.period + review.months)} at the soonest, once ${dollars(review.setup)} is paid to set it up.`}</li>
      </ul>
      {review.open ? null : <Stops stops={stopsOf(review.bars)} />}
    </section>
  );
}
/** The parts of the next step the player may change. The processor is the one the business has, and the share of a sales agent is what the game gives one. */
const FIXED = new Set(['route.counterparty', 'merchant.processor', 'route.bankShare']);
/** What is wrong with the next step as drafted: the same rule as at a launch, but for the share, which the step sets. Pure, so that it is tested. */
export function stepProblem(terms: BusinessTerms, proposed: BusinessTerms): string | null {
  const shares = [terms, proposed].map((one) => termAt(one, 'route.bankShare'));
  return !termsHold(terms) ? launchForm.together : shares[0] !== shares[1] || beyondUsual(terms, proposed).some((path) => path !== 'route.bankShare') ? launchForm.beyond : null;
}
function RaiseForm({ view, next, now, explain, onSigned }: { readonly view: NonNullable<MerchantView['raise']>; readonly next: number; readonly now: MonthRef; readonly explain: (field: LaunchField) => void; readonly onSigned: () => void }) {
  const [changes, setChanges] = useState<Changes>({}), { terms: proposed, model } = view;
  const { terms, problems } = drawUp(proposed, changes, now.period), wrong = stepProblem(terms, proposed), sound = !wrong && Object.keys(problems).length === 0;
  const review = useAsk((engine) => engine.launchReview(terms), sound ? JSON.stringify(terms) : '', 100).value, given = termAt(terms, 'route.bankShare');
  return (
    <>
      <p>
        <strong>{`${words.models[model].name}.`}</strong> {`${words.models[model].says} The bank keeps ${share(typeof given === 'number' ? given : 1)} of what is left of the charges.`}
      </p>
      <TermFields terms={terms} fields={fieldsOf(terms, proposed).filter((field) => !FIXED.has(field.path))} changes={changes} problems={problems} now={now.period} set={(path, value) => setChanges((all) => ({ ...all, [path]: value }))} explain={explain} />
      {wrong ? (
        <p role="alert" className={table.outside}>
          {wrong}
        </p>
      ) : null}
      {review ? <StepReview review={review} line={terms.line} now={now} /> : null}
      <SignOrder order={sound ? { business: { action: 'launch', id: next, terms } } : null} sign={words.orders.raise.sign} onSigned={onSigned} />
    </>
  );
}

export function MerchantOrders({ view: all, business, now }: FamilyProps) {
  const view = useFamily('merchant', business.id), signed = useView((engine) => engine.signedOrders(), []), policy = useView((engine) => engine.deskTerms(), [])?.find((row) => row.id === business.id)?.service?.policy;
  const [field, setField] = useState<LaunchField | null>(null), raise = view?.raise ?? null;
  const review = useAsk((engine) => engine.launchReview(raise?.terms as BusinessTerms), raise ? JSON.stringify(raise.terms) : '', 0).value;
  if (!view || !policy) return null;
  const { settle, raise: step, handoverMerchants } = words.orders, { sum } = view.statement;
  const orders: DeskOrder[] = [
    { id: 'settle', name: settle.name, says: settle.says.replace('{amount}', dollars(sum)), topic: words.topics.settle, closed: view.settleClosed, body: (onSigned) => (
      <SignOrder order={{ service: { lines: [{ id: business.id, policy, merchant: { action: 'reconcile', held: sum, processor: view.processor, verified: true } }] } }} sign={settle.sign} onSigned={onSigned} />
    ) },
    // What stands against a launch stands against the next step too.
    ...(raise ? [{ id: 'raise', name: step.name, says: step.says, topic: field ? topicOf(field) : words.topics.raise, closed: review && !review.open ? (review.bars[0] ?? null) : null, body: (onSigned: () => void) => <RaiseForm view={raise} next={all.next} now={now} explain={setField} onSigned={onSigned} /> }] : []),
    { id: 'handover', name: handoverMerchants.name, says: handoverMerchants.says, topic: words.topics.merchantHandover, closed: view.handoverClosed, body: (onSigned) => (
      <HandoverForm
        companies={companiesLike(companyKey(`${words.handover.processor} 1`)).filter((one) => one.value !== view.processor)} customers={view.merchants} usual={usualMove(view.merchants, 'merchant')} noun="merchants"
        order={(counterparty, cost) => ({ service: { lines: [{ id: business.id, policy, merchant: { action: 'transfer', counterparty, cost } }] } })} sign={handoverMerchants.sign} onSigned={onSigned}
      />
    ) },
  ];
  return <DeskOrders title="Orders for its merchants" now={now} signed={Boolean(signed?.some((order) => order.id === business.id || order.patch.business?.action === 'launch'))} orders={orders} />;
}

/** Merchants' money the business holds, and when what is kept back is given back or used. */
export function MerchantsMoney({ view, now }: { readonly view: Pick<MerchantView, 'reserve' | 'settlement' | 'due' | 'statement' | 'model'>; readonly now: MonthRef }) {
  if (view.model === 'referral') return null;
  return (
    <Panel title="Merchants’ money it holds" flush>
      <div className={table.noteBlock}>
        {view.statement.held ? <p className={table.outside}>The processor’s statement is held: nothing is passed on or paid out until it is settled.</p> : null}
        <Figures className={NOTED}>
          <Figure label="Sales not paid out yet" value={short(view.settlement)}>
            {view.model === 'own' ? 'Paid out as the next month is played.' : 'The processor pays the shops itself.'}
          </Figure>
          <Figure label="Kept back against disputes" value={short(view.reserve)} />
        </Figures>
      </div>
      {view.due.length === 0 ? null : (
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Settled in</th>
              <th scope="col" className={table.num}>
                Kept back
              </th>
              <th scope="col" className={table.num}>
                Disputed and upheld
              </th>
            </tr>
          </thead>
          <tbody>
            {view.due.map((lot, i) => (
              <tr key={i}>
                <th scope="row">{monthNameAt(now, Math.max(now.period, lot.month))}</th>
                <td className={table.num}>{short(lot.withheld)}</td>
                <td className={table.num}>{short(lot.disputed)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

export function MerchantPanels({ business, now }: FamilyProps) {
  const view = useFamily('merchant', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, model } = view;
  return (
    <>
      {over ? null : (
        <Panel title="Its agreement">
          <Figures className={NOTED}>
            <Figure label="Kind" value={words.models[model].name}>
              {words.models[model].says}
            </Figure>
            <Figure label="Card processor" value={nameOf(view.processor)}>
              {view.network ? `Sales are settled by ${nameOf(view.network)}.` : ''}
            </Figure>
            <Figure label="The business keeps" value={share(view.share)}>
              Of what is left of the charges.
            </Figure>
            <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
              {view.winding ? null : (
                <a className={styles.link} href={`#${partnershipsPath}?with=b${String(business.id)}.merchantProcessor`}>
                  Renew it under Partnerships
                </a>
              )}
            </Figure>
          </Figures>
        </Panel>
      )}
      <MerchantsMoney view={view} now={now} />
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(merchantIncome)} costs={months.map(merchantCosts)} rows={merchantRows(months)} over={over} />
      {over ? null : <How points={words.how.merchant} />}
    </>
  );
}
