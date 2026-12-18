import {
  access,
  governanceConfig,
  measures,
  tiers,
  trading,
  type DisclosureCommand,
  type Offering,
  type Ranges,
} from '@denovo/config';
import { Button, Panel, formatMoneyFull } from '@denovo/ui';
import { useState } from 'react';
import { useAsk } from '../../state/use-ask';
import {
  Await,
  cash,
  count,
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
  type View,
} from './display';
import type { Context } from './Workspace';
import { Ticket } from './Ticket';

type Action = Offering['action'];
const names: Record<Action, string> = {
  placement: 'Private placement',
  rights: 'Rights offering',
  employee: 'Employee purchase',
  director: 'Director purchase',
  ipo: 'IPO',
  list: 'List existing shares',
  uplist: 'Move to higher tier',
  followOn: 'Follow-on',
  atm: 'At the market',
  split: 'Two-for-one split',
  repurchase: 'Private repurchase',
  market: 'Open-market purchase',
  tender: 'Tender offer',
  accelerated: 'Accelerated purchase',
  delist: 'Delist',
  deregister: 'Deregister',
  takePrivate: 'Take private',
};

function Offer({ action, v, ctx }: { action: Action; v: View<'common'>; ctx: Context }) {
  const f = useFields();
  const at = useDate();
  const { month, entity, reset } = ctx;
  const admin = ['list', 'uplist', 'delist', 'deregister'].includes(action);
  const priced = !admin && action !== 'split';
  const buy = ['market', 'tender', 'accelerated', 'repurchase', 'takePrivate'].includes(action);
  const repeat = action === 'market' || action === 'atm';
  const venue = ['list', 'ipo', 'uplist', 'followOn'].includes(action);
  const tier = f.choice(
    'Venue',
    action === 'followOn' ? (['unchanged', ...tiers] as const) : tiers,
    action === 'followOn' ? 'unchanged' : 'otc',
  );
  const size = f.entry('Whole shares', 100000);
  const all = action === 'split' || action === 'takePrivate';
  const shares = all ? (v.current?.shares ?? 0) : admin ? 0 : size.value;
  const live = useAsk(
    (c) => c.prices(shares).then((x) => ({ q: x.find((y) => y.action === action)?.quote })),
    Number.isSafeInteger(shares) && shares > 0 ? String(shares) : '',
  );
  const q = live.value?.q;
  const price = f.dollars(
    action === 'market' || action === 'accelerated'
      ? 'Price ceiling'
      : action === 'atm' || action === 'followOn'
        ? 'Price floor'
        : 'Price per share',
    q ? q.price / 100 : '',
  );
  const minimum = f.dollars(buy ? 'Minimum gross per fill' : 'Minimum net per fill', 0.01);
  const settlement = f.entry('Months to settlement', access.review);
  const last = f.entry('Last month from now', settlement.value);
  const t: Offering = {
    action,
    issuer: entity,
    authorized: true,
    shares,
    price: priced ? price.value : 0,
    minimum: priced ? minimum.value : 0,
    settle: month + settlement.value,
    ...(repeat ? { until: month + last.value } : {}),
    ...(venue && tier.value !== 'unchanged' ? { tier: tier.value } : {}),
  };
  const level = v.eligibility.venues.find((x) => x.tier === t.tier);
  const problem = !v.current
    ? 'Play the first month for a closed equity base.'
    : level && !level.eligible
      ? 'Prior common equity falls short by ' + cash(level.shortfall) + '.'
      : priced && !q?.available
        ? live.pending
          ? 'Calculating price…'
          : live.failed
            ? 'Price unavailable. Retry the quote.'
            : 'No supported price or market capacity. Check prior equity, valuation, listing, independent volume and the trading window.'
        : undefined;
  return (
    <>
      <Ticket
        title={names[action]}
        topic={admin || action === 'ipo' ? 'Public' : buy ? 'Buy' : action === 'split' ? 'Split' : 'Issue'}
        patch={{ common: t }}
        problem={problem}
        reset={reset}
        terms={{
          Issuer: entityName(entity),
          Action: names[action],
          Settlement: at(t.settle),
          ...(t.until !== undefined ? { Through: at(t.until) } : {}),
          ...(level ? { Venue: level.name, Entry: formatMoneyFull(v.rules[level.tier].entry) } : {}),
          ...(!admin ? { Shares: count(shares) } : {}),
          ...(priced
            ? { Indication: cash(q?.price), Signed: cash(t.price), Minimum: cash(t.minimum), Fee: pct(q?.fee) }
            : {}),
          ...(q?.market ? { 'Prior ADV': count(q.market.adv), Capacity: count(q.market.capacity) } : {}),
        }}
      >
        {venue ? tier.field : null}
        {priced && !all ? size.field : null}
        {priced ? price.field : null}
        {priced ? minimum.field : null}
        {settlement.field}
        {repeat ? last.field : null}
        {live.failed ? <Button onClick={live.retry}>Retry quote</Button> : null}
      </Ticket>
      <p className={css.muted}>
        Consent lasts {governanceConfig.expires} months. Public review takes at least {access.review} months. Programs can
        repeat only through the signed deadline. Open-market execution uses one session capped at 25% of prior average daily
        volume. Tender premiums must be 10–20%.
      </p>
    </>
  );
}

export function CapitalActions(ctx: Context) {
  const data = useAsk((c) => c.common(), 'common', 0);
  const [action, set] = useState<Action | 'cancel' | ''>('');
  const at = useDate();
  return (
    <Await answer={data}>
      {(v) => {
        const e = v.eligibility;
        const pending = v.orders.find((x) => x.status === 'pending');
        const a = v.access.at(-1);
        return (
          <>
            <Panel title="Capital and market access">
              <div className={css.stack}>
                <Facts
                  items={{
                    'Tangible common equity': cash(e.equity),
                    Shares: count(v.current?.shares),
                    'Record holders': count(v.count),
                    Registered: e.registered ? 'Yes' : 'No',
                    Filer: a?.filer,
                    'Monthly cost': cash(a?.recurring),
                    Float: cash(a?.evidence.float),
                    'Float evidence': at(a?.evidence.quoted),
                  }}
                />
                <p>
                  {e.basis} Registration applies at {count(access.register)} records or a registered offering. A request to
                  exit requires fewer than {count(access.exit)}.
                </p>
                {ctx.active ? (
                  <Pick
                    label="Capital instruction"
                    value={action}
                    onChange={set}
                    options={
                      pending
                        ? [
                            ['', 'Pending · ' + names[pending.terms.action]],
                            ['cancel', 'Cancel remaining shares'],
                          ]
                        : [['', 'Choose an action'], ...Object.entries(names).map(([k, n]) => [k as Action, n] as const)]
                    }
                  />
                ) : null}
                {pending ? (
                  <p>
                    Pending #{pending.id} ({names[pending.terms.action]}) for {at(pending.terms.settle)}. {pending.reason}
                  </p>
                ) : null}
              </div>
            </Panel>
            {action === 'cancel' && pending ? (
              <Ticket
                title="Cancel common instruction"
                reset={ctx.reset}
                topic="Public"
                patch={{ common: { action: 'cancel', id: pending.id, authorized: true } }}
                terms={{ Order: pending.id, Action: names[pending.terms.action], Remaining: count(pending.terms.shares) }}
              />
            ) : action && action !== 'cancel' ? (
              <Offer key={action} action={action} v={v} ctx={ctx} />
            ) : null}
            <Panel title="Listing tiers">
              <div className={css.stack}>
                <Grid
                  title="Market access"
                  rows={e.venues.map((x) => ({
                    Tier: words(x.tier),
                    Venue: x.name,
                    Required: x.required,
                    Shortfall: x.shortfall,
                    Eligible: x.eligible ? 'Yes' : 'No',
                    Entry: v.rules[x.tier].entry * 100,
                    Annual: v.rules[x.tier].annual * 100,
                  }))}
                  units={{ Required: 'money', Shortfall: 'money', Entry: 'money', Annual: 'money' }}
                />
                <Detail title="Registration, attestation and charges" data={v.access} />
              </div>
            </Panel>
            <Panel title="Applications and settlements">
              <div className={css.stack}>
                <Grid
                  title="Common orders"
                  rows={v.orders.toReversed().map((o) => ({
                    Order: o.id,
                    Action: names[o.terms.action],
                    Filed: o.filed,
                    Settlement: o.terms.settle,
                    Status: o.status,
                    Clearance: o.clearance,
                    Filled: o.final?.filled,
                    Net: o.final?.net,
                    Reason: o.reason,
                  }))}
                  units={{ Filed: 'date', Settlement: 'date', Net: 'money' }}
                />
                <Detail
                  title="Signed terms, allocations and ownership effects"
                  data={{ orders: v.orders, effects: v.effects }}
                />
                <Detail title="Tax limits by issuer · §382" data={{ bank: v.bankLimits, parent: v.parentLimits }} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}

export function Stock() {
  const data = useAsk(async (c) => Promise.all([c.common(), c.valuation(), c.trading()]), 'stock', 0);
  const at = useDate();
  const [i, select] = useState(0);
  return (
    <Await answer={data}>
      {([v, f, t]) => {
        const x = t.latest;
        const r = f.current?.result;
        return (
          <>
            <Panel title="Value per common share">
              <div className={css.stack}>
                <Facts
                  items={{
                    Fundamental: cash(t.fundamental),
                    'Private appraisal': cash(f.last?.price),
                    Appraised: at(f.last?.month) + (f.stale ? ' · dated' : ''),
                    Traded: cash(x?.price),
                    'Trailing EPS': cash(v.current?.eps),
                    'Tangible book': cash(v.current?.tbvps),
                    'Market cap': cash(x?.cap),
                    'Annual yield': pct(t.yield),
                    'Price / earnings': count(t.pe),
                    'Price / book': count(t.book),
                  }}
                />
                <p>
                  {r?.reason ?? 'Values become available after the first close.'} {x?.stale ? 'Stale observation. ' : ''}
                  {!x?.price ? 'No independent market print. ' : ''}Annual appraisals and modeled values are not trades.
                </p>
                <Detail title="Earning power, capital, growth and valuation bridge" data={f.current} />
                <Detail title="Peer comparisons" data={f.reports} basis={f.comparison} />
                <Detail
                  title="Historical valuations and appraisals"
                  data={{ history: f.history, appraisals: f.appraisals }}
                />
              </div>
            </Panel>
            <Panel title="Ownership register">
              <div className={css.stack}>
                <Facts
                  items={{
                    'Record holders': count(v.count),
                    'Largest individual': pct(v.largest),
                    'Affiliate shares': count(v.access.at(-1)?.evidence.affiliates),
                    'Double leverage': pct(v.current?.doubleLeverage),
                  }}
                />
                <Grid
                  title="Voting interests"
                  rows={v.holders.map((h) => ({
                    Position: h.id,
                    Group: h.holder,
                    Records: h.records ?? 1,
                    Shares: h.shares,
                    Votes: h.votes,
                    Interest: h.ownership,
                    Affiliate: h.affiliate ? 'Yes' : 'No',
                  }))}
                  units={{ Interest: 'percent' }}
                  totals={['Records', 'Shares', 'Votes', 'Interest']}
                  select={select}
                  selected={i}
                />
                <p>
                  {v.holders[i]?.id} holds {count(v.holders[i]?.votes)} votes and {pct(v.holders[i]?.ownership)} of common
                </p>
                <Detail title="Dated registers and ownership changes" data={v.registers} />
              </div>
            </Panel>
            <Panel title="Returns, liquidity and voting">
              <div className={css.stack}>
                <Facts
                  items={{
                    'Total return · latest year': pct(t.year.total),
                    'Since listing': pct(t.sinceListing.total),
                    Sector: pct(t.year.sector),
                    Volatility: pct(t.year.volatility),
                    'Daily volume': count(t.dailyVolume),
                    'Index memberships': x?.index.members.join(', ') || 'None',
                  }}
                />
                <p>{t.basis}</p>
                <Grid
                  title="Split-adjusted history"
                  rows={v.adjusted.toReversed().map((h) => ({
                    Month: h.month,
                    Price: h.price,
                    Shares: h.shares,
                    Volume: h.volume,
                    'Consensus EPS': h.eps,
                    'Paid per share': h.dividend,
                  }))}
                  units={{ Month: 'date', Price: 'money', 'Consensus EPS': 'money', 'Paid per share': 'money' }}
                  empty="No public trading history."
                />
                <Detail title="Liquidity, index changes and original prints" data={t.rows} />
                <Detail
                  title="Electorate, activist campaigns and meetings"
                  data={{ votes: t.votes, campaigns: t.campaigns, meetings: t.meetings }}
                />
                <a href="#/play/corporate/guidance">Respond to a campaign</a>
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}

const metrics = {
  eps: 'EPS ($)',
  nii: 'Net interest income growth (%)',
  expense: 'Expense growth (%)',
  loans: 'Loan growth (%)',
  deposits: 'Deposit growth (%)',
};
function Disclosure({ ctx, t, action }: { ctx: Context; t: View<'trading'>; action: DisclosureCommand['action'] }) {
  const f = useFields();
  const at = useDate();
  const campaign = t.campaigns.at(-1);
  const response = f.choice('Response', ['engage', 'decline'] as const, 'engage');
  const ranges: Ranges = {};
  const terms: Record<string, string> = {};
  const fields = measures.flatMap((k) => {
    const a = f.entry(metrics[k] + ' low', '', k === 'eps' ? 100 : 0.01),
      b = f.entry(metrics[k] + ' high', '', k === 'eps' ? 100 : 0.01);
    if (a.text || b.text) {
      ranges[k] = [a.value, b.value];
      terms[metrics[k]] = a.text + ' to ' + b.text;
    }
    return [a.field, b.field];
  });
  const command: DisclosureCommand = {
    issuer: ctx.entity,
    authorized: true,
    ...(action === 'respond'
      ? { action, campaign: campaign?.month ?? -1, response: response.value }
      : action === 'withdraw'
        ? { action, year: ctx.year }
        : { action, year: ctx.year, ranges }),
  };
  return (
    <Ticket
      title={words(action) + (action === 'respond' ? ' to campaign' : ' guidance')}
      reset={ctx.reset}
      topic="Disclosure"
      patch={{ disclosure: command }}
      terms={{
        Issuer: entityName(ctx.entity),
        Year: ctx.year,
        ...(action === 'respond'
          ? { Response: response.value, Campaign: at(campaign?.month) }
          : action === 'withdraw'
            ? {}
            : terms),
      }}
    >
      {action === 'respond' ? response.field : action === 'withdraw' ? null : fields}
    </Ticket>
  );
}
export function Analysts(ctx: Context) {
  const data = useAsk((c) => c.trading(), 'analysts', 0);
  const [action, set] = useState<DisclosureCommand['action'] | ''>('');
  const at = useDate();
  return (
    <Await answer={data}>
      {(t) => {
        const x = t.latest;
        const r = trading.research;
        const campaign = t.campaigns.at(-1);
        const publicIssuer = !['private', 'takenPrivate'].includes(ctx.org.listing);
        return (
          <>
            <Panel title="Coverage and market expectations">
              <div className={css.stack}>
                <Facts
                  items={{
                    Analysts: x?.analysts ?? 0,
                    'Quarter EPS': cash(x?.consensus?.quarter.eps),
                    'Annual EPS': cash(x?.consensus?.annual.eps),
                    'Guidance reaction': pct(x?.guidanceEffect),
                    'Earnings reaction': pct(x?.earningsEffect),
                    'Last release': at(t.releases.at(-1)?.month),
                  }}
                />
                <p>
                  {publicIssuer
                    ? 'Use one or more ranges. Growth requires a prior year. Issue by month ' +
                      r.lastIssue +
                      ', revise the same measures by month ' +
                      r.lastRevision +
                      ' after ' +
                      r.cooldown +
                      ' months.'
                    : 'A private issuer cannot give public guidance. Coverage follows public access.'}{' '}
                  Quarterly results enter research in the month after close.
                </p>
                {campaign ? (
                  <p>
                    Campaign for {campaign.demand} through {at(campaign.until)}
                  </p>
                ) : null}
                <Detail
                  title="Current guidance, consensus and credibility"
                  data={{ guidance: t.guidance, consensus: x?.consensus, credibility: x?.credibility }}
                />
                {ctx.active && publicIssuer ? (
                  <Pick
                    label="Disclosure"
                    value={action}
                    options={[
                      ['', 'Choose an instruction'],
                      ['issue', 'Issue'],
                      ['revise', 'Revise'],
                      ['withdraw', 'Withdraw'],
                      ['respond', 'Respond to campaign'],
                    ]}
                    onChange={set}
                  />
                ) : null}
              </div>
            </Panel>
            {action ? <Disclosure key={action} ctx={ctx} t={t} action={action} /> : null}
            <Panel title="Results and surprises">
              <div className={css.stack}>
                <Grid
                  title="Releases in current share units"
                  rows={t.adjustedReleases.toReversed().map((x) => ({
                    Released: x.month,
                    Through: x.through,
                    EPS: x.eps,
                    Recurring: x.recurring,
                    Consensus: x.consensus,
                    Surprise: x.surprise,
                  }))}
                  units={{
                    Released: 'date',
                    Through: 'date',
                    EPS: 'money',
                    Recurring: 'money',
                    Consensus: 'money',
                    Surprise: 'money',
                  }}
                  empty="No public releases yet."
                />
                <Detail
                  title="Disclosure history and campaigns"
                  data={{ instructions: t.instructions, campaigns: t.campaigns }}
                />
                <Detail
                  title="Releases, surprises and market reactions"
                  data={{
                    releases: t.releases,
                    reactions: t.rows.map((x) => ({
                      month: x.month,
                      earnings: x.earningsEffect,
                      guide: x.guidanceEffect,
                      consensus: x.consensus,
                      credibility: x.credibility,
                    })),
                  }}
                />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}
