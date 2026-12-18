import { Button, Panel, formatMoneyFull } from '@denovo/ui';
import { governanceConfig, ratings } from '@denovo/config';
import { useContext, useState, type ReactNode } from 'react';
import { useAsk } from '../../state/use-ask';
import { useGame } from '../../state/game';
import {
  Await,
  cash,
  count,
  counterText,
  css,
  Detail,
  entityName,
  Facts,
  Grid,
  pct,
  Pick,
  useDate,
  useFields,
  words,
  type Entity,
  type View,
} from './display';
import { Ticket } from './Ticket';
import { CapitalActions, Stock, Analysts } from './Equity';
import { Debt, Dividends } from './Income';
import { EntityChoice } from './EntityChoice';
import { tabs } from './tabs';
export type Org = View<'organization'>;
export type Context = {
  org: Org;
  entity: Entity;
  month: number;
  year: number;
  mo: number;
  active: boolean;
  reset: () => void;
};
type Tab = keyof typeof tabs;
const pages = {
  structure: Structure,
  ratings: Ratings,
  board: Board,
  capital: CapitalActions,
  stock: Stock,
  dividends: Dividends,
  debt: Debt,
  guidance: Analysts,
};
export function Workspace({ tab }: { tab: Tab }) {
  const s = useGame((x) => x.shell);
  const revision = useGame((x) => x.revision);
  const [bank, setBank] = useContext(EntityChoice);
  const [draft, clear] = useState(0);
  const answer = useAsk((c) => c.organization(), 'org', 0);
  const at = useDate();
  const Page = pages[tab];
  if (!s) return null;
  return (
    <Await answer={answer}>
      {(org) => {
        const issuer = org.issuer === 2 ? 2 : 1;
        const dual = ['ratings', 'debt', 'dividends'].includes(tab);
        const entity = bank && dual ? 1 : issuer;
        return (
          <div className={css.page}>
            <div className={css.line}>
              <div>
                <h2>{tabs[tab]}</h2>
                <p className={css.muted}>
                  {org.bankName} ({words(org.structure)}). {entityName(issuer)} common stock ({words(org.listing)}). Through{' '}
                  {at(s.month.period - 1)}
                </p>
              </div>
              {dual && issuer === 2 ? (
                <Pick
                  label="Legal entity"
                  value={String(entity)}
                  options={[
                    ['1', 'Bank'],
                    ['2', 'Parent'],
                  ]}
                  onChange={(v) => setBank(v === '1')}
                />
              ) : (
                <a href="#/play/plan/capital">Capital plan</a>
              )}
            </div>
            {s.status !== 'active' ? (
              <p role="status">
                {s.status === 'removed' ? 'CEO dismissed. The bank was not closed.' : 'Bank closed.'} Read-only history.
              </p>
            ) : null}
            <Page
              key={[revision, tab, entity, draft].join('-')}
              org={org}
              entity={entity}
              active={s.status === 'active'}
              month={s.month.period}
              mo={s.month.monthOfYear}
              year={s.month.year}
              reset={() => clear((x) => x + 1)}
            />
          </div>
        );
      }}
    </Await>
  );
}
export function Start({ active, children }: { active: boolean; children: ReactNode }) {
  return active ? <div className={css.actions}>{children}</div> : null;
}

function Structure({ org, active, reset }: Context) {
  const [action, set] = useState<'bhc' | 'fhc' | 'support' | 'withdraw' | null>(null);
  const queued = useAsk((c) => c.decisions().then((x) => x.filings), 'filings', 0);
  const at = useDate();
  const amount = useFields().dollars('Support authorized', 0);
  const group = org.supervision;
  const limit = org.responseLimit;
  const hasParent = org.issuer === 2;
  const q = queued.value;
  const fees = formatMoneyFull(org.bhc.application + org.bhc.formation);
  const support = group?.request;
  return (
    <>
      <Panel title="Ownership and control">
        <div className={css.stack}>
          <div className={css.chart} aria-label="Organization chart">
            <strong>Common shareholders</strong>
            <span>→</span>
            {hasParent ? (
              <>
                <strong>{words(org.structure)} · Parent</strong>
                <span>100% →</span>
              </>
            ) : null}
            <strong>
              {org.bankName} · #{org.charterNumber}
            </strong>
          </div>
          <Facts
            items={{
              Charter: words(org.charter),
              'Bank shares': count(org.entities[0]?.shares),
              'External shares': count(org.entities.at(-1)?.shares),
              Regulator: org.regulator,
              'Parent cash': cash(org.books?.parent.cash),
              'Support capacity': cash(group?.capacity),
            }}
          />
          <p>
            {hasParent
              ? 'Parent cash and obligations stay separate. Contribute funds under Debt & preferred or answer a dated support request here.'
              : 'The bank issues common directly. A holding company exchanges one parent share for each bank share.'}
          </p>
          {support ? (
            <p>
              Support {support.status}. Requested {cash(support.need)} by {at(support.due)}. Settled {cash(group?.settled)}
            </p>
          ) : null}
          <Detail title="Legal entities and voting blocks" data={org.entities} />
          {group ? (
            <Detail
              title="Parent supervision, affiliate limits and debt"
              data={{ group, liquidity: org.liquidity, books: org.books }}
            />
          ) : null}
        </div>
      </Panel>
      <Panel title="Federal Reserve applications">
        <div className={css.stack}>
          <Facts
            items={{
              'BHC filing': formatMoneyFull(org.bhc.application),
              'Formation cost': formatMoneyFull(org.bhc.formation),
              Review: org.bhc.months + ' months',
              'Estimated odds': pct(org.bhc.odds),
              'FHC notice': org.fhc.days + ' days',
              'Cure due': at(org.cureDue),
            }}
          />
          <p>
            {org.bhc.canFile
              ? 'Formation is open.'
              : hasParent
                ? 'Parent established.'
                : 'Formation unavailable during review, restriction or the reapplication period.'}{' '}
            {org.fhc.canFile
              ? 'Eligible for financial election.'
              : org.since !== null
                ? 'Election effective ' + at(org.since)
                : 'Election requires an eligible parent and satisfactory bank capital, management and CRA.'}
          </p>
          <Detail
            title="FHC tests and deficiencies"
            data={{ banks: org.banks, tests: org.eligibility, restricted: org.restrictedSince }}
          />
          <Await answer={queued}>
            {(f) => (
              <>
                <p>
                  Queued · {org.queued?.toUpperCase() ?? 'No election'}{' '}
                  {f.support !== undefined ? '. Support ' + cash(f.support) : ''}
                </p>
                <Start active={active}>
                  {!hasParent ? (
                    <Button disabled={!org.bhc.canFile || !!org.queued} onClick={() => set('bhc')}>
                      Form BHC
                    </Button>
                  ) : (
                    <Button disabled={!org.fhc.canFile || !!org.queued} onClick={() => set('fhc')}>
                      Elect FHC
                    </Button>
                  )}
                  {limit !== null && limit !== undefined && f.support === undefined ? (
                    <Button onClick={() => set('support')}>Respond to request</Button>
                  ) : null}
                  {org.queued || f.support !== undefined ? (
                    <Button onClick={() => set('withdraw')}>Withdraw queued corporate filings</Button>
                  ) : null}
                </Start>
              </>
            )}
          </Await>
        </div>
      </Panel>
      {action && q ? (
        <Ticket
          title={
            action === 'withdraw'
              ? 'Withdraw corporate filings'
              : action === 'support'
                ? 'Answer support request'
                : 'File ' + action.toUpperCase()
          }
          topic={action === 'support' ? 'Support' : 'Structure'}
          reset={reset}
          patch={{
            filings: {
              brokeredWaiver: q.brokeredWaiver,
              ...(q.charter ? { charter: q.charter } : {}),
              ...(q.planAmendment ? { planAmendment: q.planAmendment } : {}),
              ...(action === 'withdraw'
                ? {}
                : {
                    ...(q.bhc || action === 'bhc' ? { bhc: true } : {}),
                    ...(q.fhc || action === 'fhc' ? { fhc: true } : {}),
                    ...(action === 'support'
                      ? { support: amount.value }
                      : q.support !== undefined
                        ? { support: q.support }
                        : {}),
                  }),
            },
          }}
          terms={{
            Decision: words(action),
            Bank: org.bankName,
            ...(action === 'bhc'
              ? { 'Total if effective': fees }
              : action === 'support'
                ? { Amount: cash(amount.value), Maximum: cash(limit) }
                : {}),
            'Other applications': 'Kept',
          }}
        >
          {action === 'support' ? amount.field : null}
        </Ticket>
      ) : null}
      <Panel title="Application history">
        <Grid
          title="Federal Reserve cases"
          rows={org.history.map((h) => ({
            Application: h.kind.toUpperCase(),
            Filed: h.filed,
            Decision: h.decides,
            Status: h.status,
            'Effective if cleared': h.effective,
            Day: h.day,
            Filing: h.filingCents,
            Closing: h.closingCents,
          }))}
          units={{ Filed: 'date', Decision: 'date', 'Effective if cleared': 'date', Filing: 'money', Closing: 'money' }}
        />
      </Panel>
    </>
  );
}

function Ratings({ entity, active, reset, month }: Context) {
  const data = useAsk((c) => c.ratings(), 'ratings', 0);
  const [edit, set] = useState(false);
  const at = useDate();
  return (
    <Await answer={data}>
      {(v) => {
        const r = entity === 1 ? v.bank : v.parent;
        if (!r) return null;
        const action = r.since === null ? 'request' : 'withdraw';
        const blocked = r.withdrawal !== null || r.events.at(-1)?.month === month;
        return (
          <>
            <Panel title={entityName(entity) + ' · ' + v.agency}>
              <div className={css.stack}>
                <Facts
                  items={{
                    Published: r.pricing.issuer,
                    'Private comparison': r.privateComparison?.grade,
                    Through: at(r.current?.through ?? r.privateComparison?.through),
                    Outlook: r.current?.outlook,
                    Watch: String(r.current?.watch ?? '—'),
                    'Annual fee': cash(v.annualFee),
                    Since: at(r.since),
                    'Review through': at(r.pending),
                  }}
                />
                <p>
                  {blocked
                    ? 'Coverage instruction or fee recorded this month. Check again next month.'
                    : r.since === null
                      ? 'Unrated. A private comparison does not qualify for public pricing.'
                      : 'Coverage renews annually until withdrawal.'}
                </p>
                <Start active={active}>
                  <Button disabled={blocked} onClick={() => set(true)}>
                    {words(action)} coverage
                  </Button>
                </Start>
              </div>
            </Panel>
            {edit ? (
              <Ticket
                title={words(action) + ' coverage'}
                topic="Rating"
                reset={reset}
                patch={{ rating: { authorized: true, entity, action } }}
                terms={{
                  Issuer: entityName(entity),
                  Service: v.agency,
                  'Annual fee': cash(v.annualFee),
                  Decision: words(action),
                }}
              />
            ) : null}
            <Panel title="Funding indications">
              <Grid
                title="Rating spreads"
                rows={(['deposits', 'senior', 'subordinated', 'preferred'] as const).flatMap((k) => {
                  const p = r.pricing[k];
                  return p ? [{ Claim: words(k), Grade: p.grade, 'Spread (bp)': p.spread_bps }] : [];
                })}
              />
            </Panel>
            <Panel title="Assessment and surveillance">
              <div className={css.stack}>
                <Grid
                  title="Rating history"
                  rows={r.history.map((x) => ({
                    Published: x.month,
                    Through: x.through,
                    Rating: ratings.scale[x.grade]?.[0],
                    Outlook: x.outlook,
                    Watch: String(x.watch),
                    Score: x.card.score,
                    Drivers: x.card.reasons.join(', '),
                  }))}
                  units={{ Published: 'date', Through: 'date' }}
                />
                <Detail
                  title="Scorecard inputs, factors and movements"
                  data={{ current: r.current, movement: r.movement }}
                />
                <Detail title="Methodology and rating scale" data={ratings} basis={ratings.source} />
                <Detail title="Coverage and fees" data={r.events} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}

function Board({ active, reset, mo, year }: Context) {
  const data = useAsk((c) => c.governance(), 'board', 0);
  const [edit, set] = useState<'budget' | 'limit' | null>(null);
  const f = useFields();
  const at = useDate();
  const [minute, select] = useState(0);
  return (
    <Await answer={data}>
      {(g) => {
        const limit = f.entry('Nonperforming loans (%)', g.creditLimit * 100, 0.01);
        const prior = g.proposal ?? g.plans.at(-1)?.budget;
        const growth = f.entry('Growth (%)', (prior?.growth ?? governanceConfig.growth) * 100, 0.01);
        const roa = f.entry('ROA (%)', (prior?.roa ?? governanceConfig.roa) * 100, 0.01);
        const cost = f.entry('Expenses / assets (%)', (prior?.expenseRatio ?? governanceConfig.startingExpense) * 100, 0.01);
        const minutes = g.minutes.toReversed();
        const m = minutes[minute];
        return (
          <>
            <Panel title="Directors and mandate">
              <div className={css.stack}>
                <Facts
                  items={{
                    'Sentiment / 100': count(g.sentiment),
                    'Credit ceiling': pct(g.creditLimit),
                    Seats: g.seats,
                    'Bank fees': cash(g.fees),
                    Dismissal: at(g.removed),
                    'Latest award': cash(g.evaluations.at(-1)?.award),
                  }}
                />
                <p>
                  {g.near ? 'Confidence is near the removal threshold. ' : ''}Two consecutive quarters below{' '}
                  {governanceConfig.remove} risk CEO dismissal. {g.prompts.join(' ')}
                </p>
                {g.boards.map((b) => (
                  <details key={b.entity}>
                    <summary>{entityName(b.entity)} directors, committees and duties</summary>
                    <p>
                      {b.duties.join(', ')}. Cost {cash(b.fees)}
                    </p>
                    <Grid
                      title={entityName(b.entity) + ' seats'}
                      rows={b.directors.map((d) => ({
                        Seat: d.seat,
                        Role: d.role,
                        Committees: Object.entries(b.committees)
                          .filter(([, members]) => members?.includes(d.seat))
                          .map(([name]) => words(name))
                          .join(', '),
                      }))}
                    />
                    <p>Full board · {b.fullBoard.join(', ') || 'All committees constituted'}</p>
                  </details>
                ))}
                <Detail
                  title="Risk appetite and strategic targets"
                  data={{ limits: g.limits, plans: g.plans, proposal: g.proposal }}
                />
                <p>
                  Budget proposals open in December. <a href="#/play/risk/limits">Other risk limits</a>
                </p>
                <Start active={active}>
                  <Button onClick={() => set('limit')}>Change credit ceiling</Button>
                  <Button disabled={mo !== 12} onClick={() => set('budget')}>
                    Propose budget
                  </Button>
                </Start>
              </div>
            </Panel>
            {edit === 'limit' ? (
              <Ticket
                title="Credit ceiling"
                topic="Board"
                reset={reset}
                terms={{ Current: pct(g.creditLimit), Proposed: pct(limit.value) }}
                patch={{ creditLimit: limit.value }}
              >
                {limit.field}
              </Ticket>
            ) : edit === 'budget' ? (
              <Ticket
                title="Annual budget"
                topic="Board"
                reset={reset}
                terms={{ Year: year + 1, Growth: pct(growth.value), ROA: pct(roa.value), Expenses: pct(cost.value) }}
                patch={{ budget: { growth: growth.value, roa: roa.value, expenseRatio: cost.value } }}
              >
                {growth.field}
                {roa.field}
                {cost.field}
              </Ticket>
            ) : null}
            <Panel title="Consent and shareholder votes">
              <div className={css.stack}>
                <Grid
                  title="Minutes"
                  select={select}
                  selected={minute}
                  rows={minutes.map((x) => ({
                    Proposal: words(x.proposal.kind),
                    Month: x.month,
                    Entity: entityName(x.entity),
                    Decision: x.withdrawn ? 'Withdrawn' : x.decision,
                    Accepted: x.accepted ? 'Yes' : 'No',
                    For: x.vote?.yes,
                    Eligible: x.vote?.eligible,
                    Expires: x.expires,
                    Effective: x.effective,
                  }))}
                  units={{ Month: 'date', Expires: 'date', Effective: 'date' }}
                />
                {m ? (
                  <>
                    <p>
                      {m.reason}. {counterText(m.counter) ?? m.condition}
                    </p>
                    <Detail title="Selected terms and ballots" data={m} />
                  </>
                ) : null}
              </div>
            </Panel>
            <Panel title="Quarterly performance and compensation">
              <div className={css.stack}>
                <Grid
                  title="Performance"
                  rows={g.quarters.map((x) => ({
                    Quarter: x.month,
                    Income: x.income,
                    Target: x.target.income,
                    Recurring: x.recurring,
                    Return: x.shareholderReturn,
                    Basis: x.returnBasis,
                    Sentiment: x.sentiment,
                    Breaches: x.breaches.join(', '),
                  }))}
                  units={{ Quarter: 'date', Income: 'money', Target: 'money', Recurring: 'money', Return: 'percent' }}
                />
                <Detail title="Peer evidence and performance contributions" data={g.quarters} />
                <Detail title="CEO awards and payments" data={g.evaluations} />
                <Detail title="Escalations and events" data={g.events} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}
