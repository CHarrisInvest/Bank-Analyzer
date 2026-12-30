import { Button, Panel, Under, formatMoneyFull } from '@denovo/ui';
import { governanceConfig, ratings } from '@denovo/config';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { companyText } from '../../business-words';
import { useAsk, useKept } from '../../state/use-ask';
import { useGame } from '../../state/game';
import { awardTables, ballotTables, coded, coverageTables, methodTables, notes, noticeTables, planTables, pointsOf, quarterTables, ratingSays, scoreTables } from './record-tables';
import { Records } from './Records';
import {
  Await,
  cash,
  count,
  counterText,
  css,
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
  WHY,
} from './display';
import { Ticket } from './Ticket';
import { CapitalActions, Stock, Analysts } from './Equity';
import { Debt, Dividends } from './Income';
import { EntityChoice } from './EntityChoice';
import { filings, filingTexts } from '../../group-words';
import { minuteRow } from '../../home-words';
import { Chart, Group } from './Group';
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
  const fresh = useAsk((c) => c.organization(), 'org', 0), last = useKept(fresh);
  // Structure says what was signed or taken back on it, so it stays as the game changes and puts away its own forms. The other pages begin anew.
  const stays = tab === 'structure', answer = stays ? last : fresh;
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
                  {org.bankName}, {filings.structures[org.structure as keyof typeof filings.structures]}. {entityName(issuer)} common stock ({words(org.listing)}). Through{' '}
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
            <Under>
              <Page
                key={[stays ? 'stays' : revision, tab, entity, draft].join('-')}
                org={org}
                entity={entity}
                active={s.status === 'active'}
                month={s.month.period}
                mo={s.month.monthOfYear}
                year={s.month.year}
                reset={() => clear((x) => x + 1)}
              />
            </Under>
          </div>
        );
      }}
    </Await>
  );
}
export function Start({ active, children }: { active: boolean; children: ReactNode }) {
  return active ? <div className={css.actions}>{children}</div> : null;
}

/** That a signed contribution holds part of the support capacity: told while an answer can still be given, or changed, and has the rest. */
export function HeldByContribution({ org }: { readonly org: Pick<Context['org'], 'contribution' | 'responseLimit'> }) {
  return org.contribution > 0 && org.responseLimit !== null && org.responseLimit !== undefined ? (
    <p>A contribution of {cash(org.contribution)} is signed and not yet paid. An answer may have what that, the company’s own bills and whatever else it has signed for leave of the support capacity.</p>
  ) : null;
}
/** The answer signed for the month. A bill or an order that came after it takes nothing from it, but leaves less for another in its place. */
export function SignedAnswer({ amount, limit }: { readonly amount: number; readonly limit: number | null | undefined }) {
  return (
    <p>
      Support of {cash(amount)} for the bank is signed.
      {limit !== null && limit !== undefined && limit < amount ? ` It stands as it was signed. One signed in its place now could be ${cash(limit)} at most.` : ''}
    </p>
  );
}
function Structure({ org, active, reset }: Context) {
  const [action, set] = useState<'bhc' | 'fhc' | 'support' | 'withdraw' | null>(null), revision = useGame((x) => x.revision);
  useEffect(() => { set(null); }, [revision]);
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
          <Chart org={org} />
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
              ? 'The holding company’s cash and debts are its own, apart from the bank’s. It gives the bank capital under Debt & preferred, or by answering a dated request for support here.'
              : 'The bank issues common directly. A holding company exchanges one parent share for each bank share.'}
          </p>
          {support ? (
            <p>
              Support {support.status}. Requested {cash(support.need)} by {at(support.due)}. Settled {cash(group?.settled)}
            </p>
          ) : null}
          <HeldByContribution org={org} />
        </div>
      </Panel>
      <Group org={org} active={active} reset={reset} />
      <Panel title="Federal Reserve applications">
        <div className={css.stack}>
          {filingTexts(org, at).map((says) => (
            <p key={says}>{says}</p>
          ))}
          <Await answer={queued}>
            {(f) => (
              <>
                {/* Once the standing is given there is no application left to make. */}
                {org.since === null ? <p>{filings.queued[org.queued === 'bhc' || org.queued === 'fhc' ? org.queued : 'none']}</p> : null}
                {f.support !== undefined ? <SignedAnswer amount={f.support} limit={limit} /> : null}
                <Start active={active}>
                  {!hasParent ? (
                    <Button disabled={!org.bhc.canFile || !!org.queued} onClick={() => set('bhc')}>
                      Form BHC
                    </Button>
                  ) : org.since === null ? (
                    <Button disabled={!org.fhc.canFile || !!org.queued} onClick={() => set('fhc')}>
                      Become a financial holding company
                    </Button>
                  ) : null}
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
                : filings.kinds[action]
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
            Decision: action === 'bhc' || action === 'fhc' ? filings.kinds[action] : words(action),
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
            Application: filings.kinds[h.kind],
            'Asked for': h.filed,
            Decided: h.decides,
            Status: filings.cases[h.status],
            'In force from': h.effective,
            'To file': h.filingCents,
            'To form it': h.closingCents,
          }))}
          units={{ 'Asked for': 'date', Decided: 'date', 'In force from': 'date', 'To file': 'money', 'To form it': 'money' }}
          wide={{ Application: 320 }}
        />
      </Panel>
    </>
  );
}

const yesNo = (value: boolean) => (value ? 'Yes' : 'No');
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
            <Panel title={`${v.agency} on the ${entity === 1 ? 'bank' : 'holding company'}`}>
              <div className={css.stack}>
                <Facts
                  items={{
                    Published: r.pricing.issuer,
                    'Private comparison': r.privateComparison?.grade,
                    Through: at(r.current?.through ?? r.privateComparison?.through),
                    Outlook: r.current ? words(r.current.outlook) : null,
                    Watch: r.current ? yesNo(r.current.watch) : null,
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
                    Outlook: words(x.outlook),
                    Watch: yesNo(x.watch),
                    Score: pointsOf(x.card.score),
                    Drivers: x.card.reasons.map(companyText).join(' '),
                  }))}
                  units={{ Published: 'date', Through: 'date' }}
                  wide={{ Drivers: WHY }}
                />
                <Records title="Points, figures read and what changed" tables={() => scoreTables(r)} />
                <Records title="How the agency rates" note={ratingSays()} tables={methodTables} />
                <Records title="Ratings asked for and paid" tables={() => coverageTables(r.events)} />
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
                  {governanceConfig.remove} risk CEO dismissal. {g.prompts.map(companyText).join(' ')}
                </p>
                {g.boards.map((b) => (
                  <details key={b.entity}>
                    <summary>{entityName(b.entity)} directors, committees and duties</summary>
                    <p>
                      {b.duties.map(coded).join('; ')}. Cost {cash(b.fees)}
                    </p>
                    <Grid
                      title={entityName(b.entity) + ' seats'}
                      rows={b.directors.map((d) => ({
                        Seat: d.seat,
                        Role: coded(d.role),
                        Committees: Object.entries(b.committees)
                          .filter(([, members]) => members?.includes(d.seat))
                          .map(([name]) => words(name))
                          .join(', '),
                      }))}
                    />
                    <p>Full board: {b.fullBoard.map(coded).join(', ') || 'All committees constituted'}</p>
                  </details>
                ))}
                <Records title="Plans and targets" note={notes.appetite} tables={() => planTables(g)} />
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
                    'What was asked': minuteRow(x).asked,
                    Month: x.month,
                    Entity: entityName(x.entity),
                    'What came of it': minuteRow(x).outcome,
                    For: x.vote?.yes,
                    Eligible: x.vote?.eligible,
                    Expires: x.expires,
                    Effective: x.effective,
                  }))}
                  units={{ Month: 'date', Expires: 'date', Effective: 'date' }}
                  wide={{ 'What was asked': 560, 'What came of it': 260 }}
                />
                {m ? (
                  <>
                    <p>
                      {[minuteRow(m).says, counterText(m.counter), minuteRow(m).again].filter(Boolean).join(' ')}
                    </p>
                    <Records title="What the board weighed, and the votes" tables={() => ballotTables(m)} />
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
                    Basis: x.returnBasis === undefined ? null : coded(x.returnBasis + ' value'),
                    Sentiment: Math.round(x.sentiment * 10) / 10,
                    Breaches: x.breaches.map(coded).join(', '),
                  }))}
                  units={{ Quarter: 'date', Income: 'money', Target: 'money', Recurring: 'money', Return: 'percent' }}
                />
                <Records title="What the board’s confidence is made of" tables={() => quarterTables(g.quarters)} />
                <Records title="Your awards" tables={() => awardTables(g.evaluations)} />
                <Records title="What the board raised" tables={() => noticeTables(g.events)} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}
