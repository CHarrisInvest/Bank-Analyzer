/** Equipment leasing and securitization (12_business_lines.md §4.3; Stage 35, E6): the leases with their ends and what they are counted on to bring then; and the loans that can be sold in an issue, the notes it is cut into, what the month would make of it, and how each issue has paid. */
import { bankConfig, companiesLike, companyKey, poolsUi, type POOL_TOPICS } from '@denovo/config';
import type { LeasesView, MonthRef, PoolDeal, PoolLot, PoolStock } from '@denovo/sim';
import { Button, Checkbox, Field, Figure, Figures, Panel, SegmentedControl, Select, cx, SubHeading } from '@denovo/ui';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { ModeControl } from '../../../components/ModeControl';
import { asPercent, NumberField } from '../../../components/NumberField';
import { NOTED } from '../../../components/noted';
import { TableScroll } from '../../../components/TableScroll';
import { monthNameAt, rate, share, termText } from '../../../figures';
import type { UndatedOrders } from '../../../state/signed';
import table from '../../decision-table.module.css';
import styles from '../Businesses.module.css';
import type { FamilyProps } from '../families';
import { FiguresPanel } from '../FamilyFigures';
import { MonthOrder, useMonthAhead } from '../MonthOrder';
import { nameOf, partnershipsPath } from '../partnership-words';
import { useFamily } from '../use-family';
import {
  closeAhead, dealName, failsText, forProduct, gradeText, heldText, leaseCosts, leaseIncome, leaseRows, lotKey, madeText, outcomeRows, planIssue, planLeaseTerms, planPoolTerms, poolCosts, poolIncome, poolRows, priceText, tierNameOf, type IssueDraft, type IssuePlan, type LeaseTerms, type PoolTerms,
} from './pools-words';
import { forOwner, ownTopic } from './lease-owner';
import { count, short } from './rows';
import { same } from './same';

const words = poolsUi, { orders: named, topics } = words, rules = bankConfig.securitization;
type Topic = (typeof POOL_TOPICS)[number];
const MODES = { manual: 'It sells up to the room you set.', policy: 'It keeps to the room you set, and to less once an issue has gone wrong.', delegated: 'Its head always keeps some of its room free, and has every issue looked at each month.' } as const;

/** The company that takes the work over, and whether it takes what is behind too: it has to, where anything is. */
function useSuccessor(kind: string, behind: number) {
  const companies = companiesLike(companyKey(`${kind} 1`)), [to, setTo] = useState(companies[0]?.value ?? '');
  const form = (
    <div className={table.noteBlock}>
      <div className={styles.terms}>
        <Field label="Company">{(control) => <Select {...control} value={to} onValueChange={setTo} options={companies} />}</Field>
      </div>
      {behind > 0 ? <p>{`${short(behind)} is behind now. The company takes that on too.`}</p> : null}
    </div>
  );
  return { to, form };
}
const At = ({ topic, explain, children }: { readonly topic: Topic; readonly explain: (topic: Topic) => void; readonly children: ReactNode }) => <div onFocusCapture={() => explain(topic)}>{children}</div>;
const How = ({ points }: { readonly points: (typeof words.how)['pools'] }) => (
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

export function LeaseOrders({ business, now }: FamilyProps) {
  const view = useFamily('leases', business.id), [kind, setKind] = useState<'leaseTerms' | 'leaseHandover'>('leaseTerms'), [topic, setTopic] = useState<Topic>('leasePace'), [draft, setDraft] = useState<LeaseTerms>({}), { to, form } = useSuccessor(words.companies.lease, view?.behind ?? 0);
  const reset = () => setDraft({});
  useEffect(reset, [now.period]);
  if (!view) return null;
  const kinds = (['leaseTerms', 'leaseHandover'] as const).filter((id) => (id === 'leaseTerms' ? view.termsClosed : view.handoverClosed) === null), chosen = kinds.includes(kind) ? kind : (kinds[0] ?? 'leaseTerms');
  const { policy, problem } = planLeaseTerms(view.policy, draft), changed = !same(policy, view.policy), put = (part: LeaseTerms) => setDraft((all) => ({ ...all, ...part }));
  const order: UndatedOrders | null = chosen === 'leaseHandover' ? { lease: { id: view.id, successor: { name: to, approved: true, acceptsArrears: view.behind > 0 } } } : changed && !problem ? { lease: { id: view.id, policy } } : null;
  return (
    <MonthOrder
      now={now} closed={kinds.length > 0 ? null : view.winding ? (view.handoverClosed ?? view.termsClosed) : view.termsClosed} kinds={kinds.map((id) => ({ id, name: named[id].name }))} kind={chosen} topic={ownTopic(business.terms.line, topics[chosen === 'leaseHandover' ? 'handLeases' : topic])} order={order} problem={chosen === 'leaseTerms' ? problem : null} apply={named[chosen].apply}
      onKind={setKind} onReset={reset}
    >
      <p className={table.note}>{forOwner(business.terms.line, named[chosen].says)}</p>
      {chosen === 'leaseHandover' ? form : (
        <div className={table.noteBlock}>
          <p className={table.muted}>Who decides on it is whoever decides loan pricing.</p>
          <At topic="leasePace" explain={setTopic}>
            <NumberField label={topics.leasePace.label} suffix="%" value={draft.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => put({ utilization })} hint="From 0%, no new leases, to 100%." error={problem ?? undefined} />
          </At>
          <At topic="leaseReview" explain={setTopic}>
            <Checkbox checked={policy.review} onCheckedChange={(review) => put({ review })} label={topics.leaseReview.label} />
          </At>
          <At topic="leaseModify" explain={setTopic}>
            <Checkbox checked={policy.modify} onCheckedChange={(modify) => put({ modify })} label={topics.leaseModify.label} />
          </At>
        </div>
      )}
    </MonthOrder>
  );
}
/** When leases end, and what the equipment is counted on to be worth then. */
export function LeaseEnds({ view, now }: { readonly view: Pick<LeasesView, 'ends' | 'waiting' | 'contract'>; readonly now: MonthRef }) {
  return (
    <Panel title="When its leases end" flush>
      <div className={table.noteBlock}>
        {view.ends.length === 0 ? <p>It has no leases yet.</p> : <p>{`At the end: ${words.options[view.contract.option].replace(/^./, (first) => first.toLowerCase())}. What the equipment is counted on to be worth is lost in part if it brings less.`}</p>}
        {view.waiting > 0 ? <p>{`Equipment counted at ${short(view.waiting)} was given back last month, and is sold in ${monthNameAt(now, now.period)}.`}</p> : null}
      </div>
      {view.ends.length === 0 ? null : (
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Leases that end</th>
              {['Leases', 'Left in them', 'Counted on at the end'].map((head) => (
                <th key={head} scope="col" className={table.num}>
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.ends.map((row) => (
              <tr key={row.from}>
                <th scope="row">{`${monthNameAt(now, row.from)} to ${monthNameAt(now, row.from + 11)}`}</th>
                <td className={table.num}>{count(row.leases)}</td>
                <td className={table.num}>{short(row.invested)}</td>
                <td className={table.num}>{short(row.residual)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
export function LeasePanels({ business, now }: FamilyProps) {
  const view = useFamily('leases', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, contract, policy } = view, held = heldText(view);
  return (
    <>
      {over ? null : (
        <Panel title={view.winding ? 'What it signed' : 'What it signs'}>
          <Figures className={NOTED}>
            <Figure label="Equipment in one lease" value={short(contract.ticket)} />
            <Figure label="Length of a lease" value={termText(contract.months)} />
            <Figure label="Counted on at the end" value={share(contract.residual)}>Of what the equipment cost.</Figure>
            <Figure label="At the end" value={words.options[contract.option]} />
            {contract.vendor ? <Figure label="Equipment dealer" value={nameOf(contract.vendor.name)}>{view.winding ? 'It brings no more.' : contract.vendor.expires <= now.period ? 'Its agreement has run out, and it brings no more.' : `Expected to bring ${share(contract.vendor.share)} of the leases, until ${monthNameAt(now, contract.vendor.expires)}.`}</Figure> : null}
            {view.winding ? null : <Figure label="Room for new leases" value={count(view.room)}>{held ?? 'Last month, by its people’s time.'}</Figure>}
            <Figure label="Its people" value={`${count(view.seats)} ${view.seats === 1 ? 'lender' : 'lenders'}`}>{`${count(view.support)} ${view.seats > 0 ? 'more ' : ''}to serve the leases.`}</Figure>
            {view.winding ? null : <Figure label="Large leases" value={policy.review ? 'Looked at twice' : 'Not signed'} />}
            <Figure label="Users who fall behind" value={policy.modify ? 'Given more time' : 'Given no more time'} />
            {view.successor === null ? null : <Figure label="Served by" value={nameOf(view.successor)}>The leases stay with their owner.</Figure>}
          </Figures>
        </Panel>
      )}
      {over ? null : <LeaseEnds view={view} now={now} />}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(leaseIncome)} costs={months.map(leaseCosts)} rows={leaseRows(months).map((row) => ({ ...row, how: forOwner(business.terms.line, row.how) }))} over={over} />
      {over ? null : <How points={words.how.leases.map((one) => ({ ...one, says: forOwner(business.terms.line, one.says) }))} />}
    </>
  );
}

/** The bank's loans of one kind, lot by lot: what may go into an issue, and why the rest may not. */
export function Lots({ stock, now, chosen, onChoose }: { readonly stock: PoolStock; readonly now: MonthRef; readonly chosen: readonly string[]; readonly onChoose: (keys: readonly string[]) => void }) {
  const open = stock.lots.filter((lot) => lot.eligible > 0).map(lotKey), all = open.length > 0 && open.every((key) => chosen.includes(key)), shut = new Map<PoolLot['excluded'], number>();
  for (const lot of stock.lots) if (lot.excluded) shut.set(lot.excluded, (shut.get(lot.excluded) ?? 0) + lot.owned);
  return (
    <>
      <div className={table.noteBlock}>
        <p>{`The bank has ${short(stock.owned)} of them. ${short(stock.lots.reduce((sum, lot) => sum + lot.eligible, 0))} may go in${stock.free < stock.owned ? `, and no more than ${short(stock.free)}, since the rest is pledged to its lenders` : ''}.`}</p>
        {[...shut].map(([reason, owned]) => (reason ? <p key={reason} className={table.muted}>{`${short(owned)} may not: ${words.excluded[reason].replace(/^./, (first) => first.toLowerCase())}.`}</p> : null))}
        {open.length > 0 ? <div><Button onClick={() => onChoose(all ? [] : open)}>{all ? 'Choose none' : 'Choose all that may go in'}</Button></div> : null}
      </div>
      {open.length === 0 ? null : (
        <TableScroll label="Loans that may go in">
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Loans</th>
                {['May go in', 'Interest', 'Left to run'].map((head) => (
                  <th key={head} scope="col" className={table.num}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stock.lots.filter((lot) => lot.eligible > 0).map((lot) => {
                const key = lotKey(lot);
                return (
                  <tr key={key}>
                    <th scope="row" className={table.lead}>
                      <Checkbox checked={chosen.includes(key)} onCheckedChange={(on) => onChoose(on ? [...chosen, key] : chosen.filter((one) => one !== key))} label={`${tierNameOf(stock.scale, lot.tier)}, ${madeText(lot, stock.kind, now)}`} />
                    </th>
                    <td className={table.num}>{short(lot.eligible)}</td>
                    <td className={table.num}>{rate(lot.rate)}</td>
                    <td className={table.num}>{termText(lot.left)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      )}
    </>
  );
}
function IssueForm({ plan, view, now, put, onProduct, explain, ahead }: { readonly plan: IssuePlan; readonly view: { readonly stock: readonly PoolStock[]; readonly collectsHomeLoans: boolean }; readonly now: MonthRef; readonly put: (part: IssueDraft) => void; readonly onProduct: (product: string) => void; readonly explain: (topic: Topic) => void; readonly ahead: ReturnType<typeof closeAhead> }) {
  const { stock, shown, problems } = plan, fails = ahead ? failsText(ahead) : null, home = stock.kind === 'mortgage' && !view.collectsHomeLoans;
  const field = (topic: 'senior' | 'mezzanine' | 'retain' | 'limit', hint: string) => (
    <At topic={topic} explain={explain}>
      <NumberField label={topics[topic].label} suffix="%" value={shown[topic]} onChange={(text) => put({ [topic]: text })} hint={hint} error={problems[topic]} />
    </At>
  );
  return (
    <>
      <At topic="loans" explain={explain}>
        <div className={cx(table.noteBlock, styles.terms)}>
          <Field label="Kind of loan">{(control) => <Select {...control} value={stock.product} onValueChange={onProduct} options={view.stock.map((one) => ({ value: one.product, label: one.name }))} />}</Field>
          <NumberField label="Of each lot chosen" suffix="%" value={shown.part} onChange={(part) => put({ part })} hint="Loans repaid in the meantime can undo an issue of all there is." error={problems.part} />
        </div>
        <Lots stock={stock} now={now} chosen={plan.lots} onChoose={(lots) => put({ lots })} />
      </At>
      <div className={table.noteBlock}>
        <p role="status">{plan.amount > 0 ? `${short(plan.amount)} of loans go in.` : 'No loans are chosen yet.'}</p>
        <div className={styles.terms}>
          {field('senior', 'Of the loans.')}
          {field('mezzanine', plan.rest === null ? 'Of the loans.' : `Of the loans. ${share(plan.rest, 1)} is left for the last notes.`)}
          {field('retain', `Of every kind of note. The law asks for ${share(rules.minimum)}.`)}
          {field('limit', `Investors ask for about ${rate(stock.asked)} now.`)}
        </div>
        <At topic="way" explain={explain}>
          <p>{topics.way.label}</p>
          <SegmentedControl label={topics.way.label} value={plan.way} onValueChange={(way) => put({ way })} options={(['sale', 'funding'] as const).map((value) => ({ value, label: words.ways[value].name }))} />
          <p className={table.muted}>{words.ways[plan.way].says}</p>
        </At>
        <At topic="rating" explain={explain}>
          <p>{topics.rating.label}</p>
          <SegmentedControl label={topics.rating.label} value={plan.rating} onValueChange={(rating) => put({ rating })} options={[{ value: 'AAA', label: 'AAA' }, { value: 'A', label: 'A' }]} />
        </At>
        {plan.way === 'funding' ? null : (
          <At topic="servicing" explain={explain}>
            {home ? <p>Another company collects these loans once they are sold: the bank has no mortgage servicing business that keeps loans it sells.</p> : <Checkbox checked={plan.servicing === 'retained'} onCheckedChange={(on) => put({ servicing: on ? 'retained' : 'released' })} label="The bank goes on collecting the loans" />}
          </At>
        )}
      </div>
      {!plan.issue ? null : (
        <section className={table.noteBlock} aria-label="What the month would make of it">
          <SubHeading className={styles.caption}>{`${monthNameAt(now, now.period)}, as things stand`}</SubHeading>
          {!ahead ? <p role="status">Being worked out</p> : fails ? (
            <p className={table.outside}>{`It would not go through. ${fails}${ahead.failed > 0 ? ` The lawyers and the rating would cost ${short(ahead.failed)} all the same.` : ''}`}</p>
          ) : (
            <Figures className={NOTED}>
              {outcomeRows(ahead).map((row) => (
                <Figure key={row.name} label={row.name} value={row.value}>
                  {row.note}
                </Figure>
              ))}
            </Figures>
          )}
        </section>
      )}
    </>
  );
}
export function PoolOrders({ business, now }: FamilyProps) {
  const view = useFamily('pools', business.id), [picked, setKind] = useState<'issue' | 'poolTerms' | 'poolHandover'>('issue'), [topic, setTopic] = useState<Topic>('loans'), [draft, setDraft] = useState<IssueDraft>({}), [terms, setTerms] = useState<PoolTerms>({}), { to, form } = useSuccessor(words.companies.pool, view?.late ?? 0);
  const reset = () => { setDraft({}); setTerms({}); };
  useEffect(reset, [now.period]);
  const kinds = view ? (['issue', 'poolTerms', 'poolHandover'] as const).filter((id) => ({ issue: view.issueClosed, poolTerms: view.termsClosed, poolHandover: view.handoverClosed })[id] === null) : [], kind = kinds.includes(picked) ? picked : (kinds[0] ?? 'issue');
  const plan = view ? planIssue(view, draft) : null, set = view ? planPoolTerms(view.policy, terms) : null, changed = view !== null && set !== null && !same(set.policy, { ...view.policy, override: false });
  const order: UndatedOrders | null = !view ? null : kind === 'poolHandover' ? { securitization: { id: view.id, successor: { name: to, verified: true, acceptsArrears: view.late > 0 } } } : kind === 'poolTerms' ? (changed && set && !set.problem ? { securitization: { id: view.id, policy: set.policy } } : null) : plan?.issue ? { securitization: { id: view.id, issue: plan.issue } } : null;
  const { value } = useMonthAhead(business.id, kind === 'issue' ? order : null);
  if (!view || !set) return null;
  const { policy } = set, own = (['mode', 'utilization', 'review'] as const).find((id) => id === topic) ?? 'mode';
  return (
    <MonthOrder
      now={now} closed={kinds.length > 0 ? null : view.winding ? (view.handoverClosed ?? view.termsClosed) : view.termsClosed} kinds={kinds.map((id) => ({ id, name: named[id].name }))} kind={kind} topic={topics[kind === 'poolHandover' ? 'handPool' : kind === 'poolTerms' ? own : own === topic ? 'loans' : topic]} order={order}
      problem={kind === 'issue' ? (Object.values(plan?.problems ?? {})[0] ?? null) : kind === 'poolTerms' ? set.problem : null} apply={named[kind].apply} onKind={setKind} onReset={reset}
    >
      <p className={table.note}>{named[kind].says}</p>
      {kind === 'issue' && view.issueClosed === null && plan ? <IssueForm plan={plan} view={view} now={now} put={(part) => setDraft((all) => ({ ...all, ...part }))} onProduct={(product) => setDraft((all) => forProduct(all, product))} explain={setTopic} ahead={closeAhead(value)} /> : null}
      {kind !== 'issue' && view.issueClosed !== null && !view.winding ? <p className={table.note}>{`No issue can be signed now. ${view.issueClosed}`}</p> : null}
      {kind === 'poolHandover' ? form : null}
      {kind === 'poolTerms' ? (
        <div className={table.noteBlock}>
          <ModeControl area="on selling loans in issues" saved={view.policy.mode} value={policy.mode} onChange={(mode) => setTerms((all) => ({ ...all, mode }))} notes={MODES} onFocus={() => setTopic('mode')} />
          <At topic="utilization" explain={setTopic}>
            <NumberField label={topics.utilization.label} suffix="%" value={terms.utilization ?? asPercent(policy.utilization)} onChange={(utilization) => setTerms((all) => ({ ...all, utilization }))} hint={`Of the ${short(view.carries)} its people can carry in a month.`} error={set.problem ?? undefined} />
            {policy.mode === 'manual' ? null : <Checkbox checked={policy.override} onCheckedChange={(override) => setTerms((all) => ({ ...all, override }))} label="Keep to your figure this month alone, whatever its rule" />}
          </At>
          <At topic="review" explain={setTopic}>
            {policy.mode === 'delegated' && !policy.override ? <p className={table.muted}>Its head has the monthly review made, whatever is set.</p> : <Checkbox checked={policy.review} onCheckedChange={(review) => setTerms((all) => ({ ...all, review }))} label="Have its issues looked at every month" />}
          </At>
        </div>
      ) : null}
    </MonthOrder>
  );
}

/** One issue: its notes, and how what the loans paid last month was passed down to them. */
export function DealPanel({ deal, now }: { readonly deal: PoolDeal; readonly now: MonthRef }) {
  const { paid } = deal;
  return (
    <Panel title={dealName(deal, now)} flush>
      <div className={table.noteBlock}>
        <Figures className={NOTED}>
          <Figure label="Loans" value={deal.sold ? 'Sold' : 'Borrowed on'}>{deal.sold ? 'They are off the bank’s books.' : 'They stay on the bank’s books.'}</Figure>
          <Figure label="Left of them" value={short(deal.left)}>{`Of ${short(deal.amount)}, with ${termText(deal.months)} to run.`}</Figure>
          <Figure label="Behind" value={short(deal.late)} />
          <Figure label="Rating of the safest notes" value={gradeText(deal.grade)} />
          <Figure label={deal.sold ? 'The bank’s own part is worth' : 'On the bank’s books'} value={short(deal.worth)}>{`It counts as ${short(deal.weighted)} of risk-weighted assets.`}</Figure>
          <Figure label="Capital" value={deal.relief ? 'Freed' : 'Not freed'} />
          {deal.sold ? <Figure label="Collected by" value={deal.collects ? 'The bank' : 'Another company'} /> : null}
        </Figures>
        {paid ? (
          <p>{`Last month the loans paid ${short(paid.interest)} of interest, ${short(paid.due)} as agreed and ${short(paid.early)} early. ${paid.lost > 0 ? `${short(paid.lost)} was lost on loans that failed. ` : ''}${paid.recovered > 0 ? `${short(paid.recovered)} came back on earlier ones. ` : ''}Collecting cost ${short(paid.fee)} of it, and the rest was passed down as below.`}</p>
        ) : (
          <p>It has not paid yet. Its first month is the one to be played.</p>
        )}
      </div>
      <div className={styles.family}>
        <TableScroll label={`Notes of ${dealName(deal, now)}`}>
          <table className={cx(table.table, table.wrapHead)}>
            <thead>
              <tr>
                <th scope="col">Notes, first paid first</th>
                {['Still owed', 'Kept by the bank', 'Interest rate', 'Price now', ...(paid ? ['Interest paid', 'Repaid', 'Lost', 'Interest missed'] : [])].map((head) => (
                  <th key={head} scope="col" className={table.num}>
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deal.notes.map((note, k) => (
                <tr key={note.rank}>
                  <th scope="row">{words.ranks[note.rank]}</th>
                  <td className={table.num}>{short(note.face)}</td>
                  <td className={table.num}>{short(note.kept)}</td>
                  <td className={table.num}>{note.rank === 'residual' ? 'What is left' : rate(note.rate)}</td>
                  <td className={table.num}>{note.face > 0 ? priceText(note.price) : deal.notes.slice(0, k).some((first) => first.face > 0) ? 'Written off' : deal.notes.slice(k).some((later) => later.face > 0) ? 'Repaid' : 'Nothing owed'}</td>
                  {paid ? [note.interest, note.principal, note.loss, note.short].map((cents, i) => (
                    <td key={i} className={table.num}>
                      {short(cents)}
                    </td>
                  )) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </div>
    </Panel>
  );
}
export function PoolPanels({ business, now }: FamilyProps) {
  const view = useFamily('pools', business.id), over = business.standing.finished;
  if (!view) return null;
  const { months, deals } = view, held = heldText(view);
  return (
    <>
      {over ? null : (
        <Panel title="Its agreement and room">
          <Figures className={NOTED}>
            <Figure label="Trustee" value={nameOf(view.trustee)}>Holds the loans for investors.</Figure>
            <Figure label="Rating agency" value={nameOf(view.rater)} />
            <Figure label="Backup servicer" value={nameOf(view.backup)}>Would collect the loans if the bank could not.</Figure>
            <Figure label="It runs until" value={monthNameAt(now, view.expires)}>
              {view.winding ? null : (
                <a className={styles.link} href={`#${partnershipsPath}?with=b${String(business.id)}.poolCompanies`}>
                  Renew it under Partnerships
                </a>
              )}
            </Figure>
            <Figure label="May sell in a month" value={short(view.room)}>{held ?? `Its people can carry ${short(view.carries)}.`}</Figure>
            {view.successor === null ? null : <Figure label="Loans collected by" value={nameOf(view.successor)}>What the bank keeps of the notes stays with it.</Figure>}
          </Figures>
          {deals.length === 0 ? <p>It has no issue that is still being paid.</p> : null}
        </Panel>
      )}
      {over ? null : deals.map((deal) => <DealPanel key={`${String(deal.issued)}.${deal.product}`} deal={deal} now={now} />)}
      <FiguresPanel business={business.id} now={now} months={months.map((m) => m.month)} income={months.map(poolIncome)} costs={months.map(poolCosts)} rows={poolRows(months)} over={over} />
      {over ? null : <How points={words.how.pools} />}
    </>
  );
}
