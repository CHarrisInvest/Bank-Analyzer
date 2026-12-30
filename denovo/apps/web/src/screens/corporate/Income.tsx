import { governanceConfig, instruments, type DividendCommand, type InstrumentCommand, type Issue } from '@denovo/config';
import { Panel } from '@denovo/ui';
import { useState } from 'react';
import { companyText } from '../../business-words';
import { useAsk } from '../../state/use-ask';
import { changeTables, coded, decisionTables, holderTables, holdingTables, issueTables, journalTables, limitTables, mandateTables, notes, payoutTables, serviceTables } from './record-tables';
import { Records } from './Records';
import {
  Await,
  cash,
  count,
  css,
  entityName,
  Facts,
  Grid,
  pct,
  Pick,
  useDate,
  useFields,
  words,
  type View,
  WHY,
} from './display';
import type { Context } from './Workspace';
import { Ticket } from './Ticket';

function Distribution({ ctx, action, v }: { ctx: Context; action: DividendCommand['action']; v: View<'distributions'> }) {
  const f = useFields();
  const { month, entity, reset } = ctx;
  const at = useDate();
  const base = { authorized: true as const, entity };
  const kind = f.choice('Ordinary formula', ['none', 'fixed', 'payout'] as const, 'payout');
  const mode = f.choice('Execution', ['manual', 'policy', 'delegated'] as const, 'manual');
  const rate = f.entry('Share of earnings (%)', 20, 0.01);
  const fixed = f.dollars('Quarterly per share', 0.01);
  const growth = f.choice('Annual increase', ['none', 'percentage', 'dollars'] as const, 'none');
  const byRate = f.entry('Annual growth (%)', 2, 0.01),
    byCash = f.dollars('Annual increase per share', 0.01);
  const amount = f.dollars(action === 'policy' ? 'Quarterly ceiling' : 'Total dividend', 100000);
  const lag = f.entry('Payment lag (months)', 1);
  const declare = f.entry('Months to declaration', 0);
  const seek = f.choice('Seek excess approval', ['no', 'yes'] as const, 'no');
  const terms = { ...base, lag: lag.value, seekExcess: seek.value === 'yes' };
  const orders = v.orders.filter((x) => x.entity === entity && ['scheduled', 'pending', 'approved'].includes(x.status));
  const id = f.choice(
    'Pending order',
    orders.map((x) => String(x.id)),
    String(orders[0]?.id ?? ''),
  );
  const cmd: DividendCommand =
    action === 'policy'
      ? {
          ...terms,
          action,
          mode: mode.value,
          limit: amount.value,
          policy:
            kind.value === 'fixed'
              ? {
                  kind: 'fixed',
                  cents: fixed.value,
                  ...(growth.value === 'none'
                    ? {}
                    : { growth: growth.value === 'percentage' ? { rate: byRate.value } : { cents: byCash.value } }),
                }
              : kind.value === 'payout'
                ? { kind: 'payout', rate: rate.value }
                : { kind: 'none' },
        }
      : action === 'special'
        ? { ...terms, action, amount: amount.value, declare: month + declare.value }
        : action === 'declare'
          ? { ...base, action }
          : { ...base, action, id: Number(id.value) };
  const policy = action === 'policy';
  const prior = v.mandates.find((x) => x.command.entity === entity)?.command;
  const blocked =
    action === 'cancel' && !orders.length
      ? 'No undeclared order to withdraw.'
      : action === 'declare' &&
          (!month || month % 3 || prior?.action !== 'policy' || prior.policy.kind === 'none' || prior.mode !== 'manual')
        ? 'Manual declarations require a live manual policy and a completed quarter.'
        : undefined;
  return (
    <Ticket
      title={words(action) + ', common dividends'}
      topic="Dividend"
      reset={reset}
      problem={blocked}
      patch={{ dividend: cmd }}
      terms={{
        From: entityName(entity),
        To: entity === ctx.org.issuer ? 'External shareholders' : 'Parent',
        Instruction: words(action),
        ...(prior?.action === 'policy'
          ? {
              'Current policy': words(prior.mode) + ', ' + words(prior.policy.kind).toLowerCase(),
              'Current ceiling': cash(prior.limit),
              'Current lag': prior.lag + (prior.lag === 1 ? ' month' : ' months'),
              ...(prior.policy.kind === 'fixed'
                ? { 'Current per share': cash(prior.policy.cents) }
                : prior.policy.kind === 'payout'
                  ? { 'Current payout': pct(prior.policy.rate) }
                  : {}),
            }
          : {}),
        ...(policy
          ? {
              Formula: kind.value,
              Execution: mode.value,
              Ceiling: cash(amount.value),
              ...(kind.value === 'fixed'
                ? {
                    'Per share': cash(fixed.value),
                    Increase:
                      growth.value === 'none'
                        ? 'None'
                        : growth.value === 'percentage'
                          ? pct(byRate.value)
                          : cash(byCash.value),
                  }
                : kind.value === 'payout'
                  ? { Payout: pct(rate.value) }
                  : {}),
            }
          : action === 'special'
            ? { Total: cash(amount.value), Declare: at(month + declare.value) }
            : action === 'cancel'
              ? { Order: id.value }
              : {}),
        ...('lag' in cmd
          ? { 'Payment lag': lag.value + (lag.value === 1 ? ' month' : ' months'), 'Seek excess': seek.value }
          : {}),
      }}
    >
      {policy ? (
        <>
          {kind.field}
          {mode.field}
          {kind.value === 'payout' ? (
            rate.field
          ) : kind.value === 'fixed' ? (
            <>
              {fixed.field}
              {growth.field}
              {growth.value === 'percentage' ? byRate.field : growth.value === 'dollars' ? byCash.field : null}
            </>
          ) : null}
        </>
      ) : null}
      {action === 'cancel' ? id.field : null}
      {action === 'special' ? declare.field : null}
      {policy || action === 'special' ? (
        <>
          {amount.field}
          {lag.field}
          {seek.field}
        </>
      ) : null}
    </Ticket>
  );
}

export function Dividends(ctx: Context) {
  const { entity, org } = ctx;
  const data = useAsk((c) => c.distributions(), 'distributions', 0);
  const [action, set] = useState<DividendCommand['action'] | ''>('');
  const at = useDate();
  return (
    <Await answer={data}>
      {(v) => {
        const h = entity === 1 ? v.bank : v.parent;
        const applied = v.mandates.find((m) => m.command.entity === entity);
        const cmd = applied?.command;
        const orders = v.orders.filter((o) => o.entity === entity);
        return (
          <>
            <Panel title={entity === org.issuer ? 'External distribution' : 'Upstream to parent'}>
              <div className={css.stack}>
                <Facts
                  items={{
                    'Applied policy': cmd?.action === 'policy' ? words(cmd.policy.kind) : 'None',
                    Execution: cmd?.action === 'policy' ? words(cmd.mode) : 'Manual',
                    Since: at(applied?.since),
                    Ceiling: cmd?.action === 'policy' ? cash(cmd.limit) : '—',
                    'Payment lag': cmd ? cmd.lag + (cmd.lag === 1 ? ' month' : ' months') : '—',
                  }}
                />
                <p>
                  Manual requires a declaration each quarter. Policy and Delegated follow the signed terms only. Replacing a
                  policy cancels outstanding ordinary requests before declaration. Payment lag may be 0–
                  {governanceConfig.distributions.maxLag} months.
                </p>
                <Records title="What is signed, and on which shares" tables={() => mandateTables(applied)} />
                {ctx.active ? (
                  <Pick
                    label="Dividend instruction"
                    value={action}
                    options={[
                      ['', 'Choose an instruction'],
                      ['policy', 'Change policy or execution mode'],
                      ['declare', 'Declare ordinary'],
                      ['special', 'Special dividend'],
                      ['cancel', 'Cancel request'],
                    ]}
                    onChange={set}
                  />
                ) : null}
              </div>
            </Panel>
            {action ? <Distribution key={action} ctx={ctx} action={action} v={v} /> : null}
            <Panel title="Capacity before a new request">
              <div className={css.stack}>
                <Grid
                  title="Distribution limits"
                  rows={v.limits.map((l) => ({
                    Entity: entityName(l.entity),
                    'Free cash': l.available,
                    Retained: l.retained,
                    Board: l.board,
                    Statutory: l.statutory,
                    Buffer: l.allowance,
                    Review: l.nonObjection ? 'Required' : '—',
                    Restrictions: l.reasons.map(companyText).join(' '),
                  }))}
                  units={{ 'Free cash': 'money', Retained: 'money', Board: 'money', Statutory: 'money', Buffer: 'money' }}
                  wide={{ Restrictions: WHY }}
                />
                {v.limits.map((l) => (
                  <p key={l.entity}>
                    {entityName(l.entity)}: {l.reasons.map(companyText).join(' ') || 'Amount and payment dates still subject to review.'}
                  </p>
                ))}
                <Records title="How each limit is reached" note={notes.limits} tables={() => limitTables(v.limits)} />
              </div>
            </Panel>
            <Panel title="Declaration and settlement history">
              <div className={css.stack}>
                <Grid
                  title="Distributions"
                  rows={orders.toReversed().map((o) => ({
                    Order: o.id,
                    Status: coded(o.status),
                    Amount: o.amount,
                    Requested: o.requested,
                    Review: o.review ? coded(o.review.result) : null,
                    Declared: o.declared,
                    Due: o.due,
                    Paid: o.paid,
                    Reason: companyText(o.reason),
                  }))}
                  units={{ Amount: 'money', Requested: 'date', Declared: 'date', Due: 'date', Paid: 'date' }}
                  wide={{ Reason: WHY }}
                />
                <Records title="Reviews and who was paid" tables={() => payoutTables(orders)} />
                <Grid
                  title="Annual distributions"
                  rows={h.years.map((y) => ({
                    Year: String(y.year) + (y.partial ? ' to date' : ''),
                    Ordinary: y.ordinary,
                    Special: y.special,
                    Paid: y.paid,
                    Retained: y.retained,
                    Payout: y.payout,
                    Streak: y.streak,
                  }))}
                  units={{ Ordinary: 'money', Special: 'money', Paid: 'money', Retained: 'money', Payout: 'percent' }}
                />
                <Records title="Changes of the quarterly dividend" tables={() => changeTables(h.events)} />
                <Records title="What shareholders were paid by year" tables={() => holderTables(v.company)} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}

function IssueForm({ entity, reset, month }: Context) {
  const f = useFields();
  const at = useDate();
  const bank = ['sub', 'perpetual', 'preferred'] as const;
  const { field, value: kind } = f.choice(
    'Instrument',
    entity === 1 ? bank : ([...bank, 'senior', 'term', 'line'] as const),
    'sub',
  );
  const facility = kind === 'term' || kind === 'line',
    preferred = kind === 'preferred',
    perpetual = preferred || kind === 'perpetual';
  const modes: Issue['rate'][] = preferred
    ? ['fixed', 'hybrid', 'reset']
    : kind === 'line'
      ? ['floating']
      : facility
        ? ['fixed', 'floating']
        : ['fixed', 'floating', 'hybrid'];
  const rate = f.choice('Rate basis', modes, kind === 'line' ? 'floating' : 'fixed');
  const term = f.entry(
    'Term (months)',
    facility ? instruments.loanMin : kind === 'senior' ? instruments.seniorMin : instruments.reset,
  );
  const price = f.entry('Issue price (% of par)', 100, 0.01);
  const amount = f.dollars('Face or facility limit', 1000000);
  const minimum = f.dollars('Minimum subscription', 100000);
  const callable = f.choice('Callable', ['yes', 'no'] as const, 'no');
  const retail = f.choice('Denomination', ['institutional', 'retail'] as const, 'institutional');
  const issue: Issue = {
    action: 'issue',
    authorized: true,
    entity,
    kind,
    rate: rate.value,
    amount: amount.value,
    minimum: minimum.value,
    months: perpetual ? 0 : term.value,
    price: perpetual || facility ? 1 : price.value,
    callable: preferred || (!facility && callable.value === 'yes'),
    retail: preferred && retail.value === 'retail',
  };
  return (
    <Ticket
      title="Issue or establish facility"
      topic="Debt"
      reset={reset}
      patch={{ instrument: issue }}
      terms={{
        Issuer: entityName(entity),
        Instrument: words(kind),
        Face: cash(issue.amount),
        Minimum: cash(issue.minimum),
        Rate: words(issue.rate),
        Price: pct(issue.price),
        Term: perpetual ? 'Perpetual' : issue.months + ' months',
        Callable: issue.callable ? 'Yes' : 'No',
        Denomination: issue.retail ? 'Retail' : 'Institutional',
        'Review due': at(month + instruments.review),
      }}
    >
      {field}
      {rate.field}
      {amount.field}
      {minimum.field}
      {perpetual ? null : term.field}
      {!facility && !perpetual ? price.field : null}
      {!facility && !preferred ? callable.field : null}
      {preferred ? retail.field : null}
    </Ticket>
  );
}

type Service = Exclude<InstrumentCommand['action'], 'issue'>;
function ServiceForm({ ctx, v, action }: { ctx: Context; v: View<'instruments'>; action: Service }) {
  const { entity, reset } = ctx;
  const at = useDate();
  const f = useFields();
  const notes = useAsk((c) => c.notes(), action === 'buyBond' ? 'notes' : '', 0);
  const [selected, choose] = useState(0);
  const note = notes.value?.[selected];
  const issues = v.issues.filter((x) => x.terms.entity === entity && x.retired === null);
  const choices = action === 'sellBond' ? v.holdings : issues;
  const id = f.choice(
    'Contract number',
    choices.map((x) => String(x.id)),
    String(choices[0]?.id ?? ''),
  );
  const number = Number(id.value);
  const contract =
    action === 'sellBond' || action === 'buyBond' || action === 'contribute'
      ? undefined
      : issues.find((x) => x.id === number);
  const amount = f.dollars(
    'Amount',
    action === 'dividend' ? (contract?.dividend ?? 0) / 100 : action === 'call' ? (contract?.par ?? 0) / 100 : 100000,
  );
  const base = { authorized: true as const, amount: amount.value };
  const cmd: InstrumentCommand =
    action === 'contribute'
      ? { ...base, action, entity: 2 }
      : action === 'buyBond'
        ? { ...base, action, entity: 1, issuer: note?.issuer ?? -1 }
        : action === 'sellBond'
          ? { ...base, action, entity: 1, id: number }
          : { ...base, action, entity, id: number };
  return (
    <>
      {action === 'buyBond' ? (
        <Panel title="Select a reported issuer">
          <Await answer={notes}>
            {(rows) => (
              <Grid
                title="Bank notes"
                selected={selected}
                select={choose}
                rows={rows.map((r) => ({
                  Name: r.name,
                  Rating: r.rating,
                  Supply: r.supply,
                  Room: r.room,
                  Price: r.price,
                  Yield: r.yield,
                }))}
                units={{ Supply: 'money', Room: 'money', Yield: 'percent', Price: 'percent' }}
                empty="No eligible reported notes in this market."
              />
            )}
          </Await>
        </Panel>
      ) : null}
      <Ticket
        title={words(action)}
        topic={action.endsWith('Bond') ? 'Bond' : 'Debt'}
        patch={{ instrument: cmd }}
        reset={reset}
        problem={
          action === 'buyBond' && !note
            ? 'Choose a note with available supply.'
            : 'id' in cmd && !number
              ? 'No outstanding contract.'
              : undefined
        }
        terms={{
          Entity: entityName(entity),
          Action: words(action),
          Amount: cash(cmd.amount),
          // What is free once the company's own bills are paid, and an answer to a request for support.
          ...(action === 'contribute' ? { Maximum: cash(ctx.org.contributionLimit) } : {}),
          Review: at(ctx.month + instruments.review),
          ...(contract
            ? {
                Instrument: words(contract.terms.kind),
                Face: cash(contract.par),
                Coupon: pct(contract.coupon),
                Maturity: at(contract.maturity),
              }
            : {}),
          ...('id' in cmd ? { Contract: cmd.id } : {}),
          ...(note ? { Issuer: note.name, Yield: pct(note.yield), Price: pct(note.price) } : {}),
        }}
      >
        {'id' in cmd ? id.field : null}
        {amount.field}
      </Ticket>
    </>
  );
}

export function Debt(ctx: Context) {
  const data = useAsk((c) => c.instruments(), 'instruments', 0);
  const { entity, active } = ctx;
  const [action, set] = useState<InstrumentCommand['action'] | ''>('');
  return (
    <Await answer={data}>
      {(v) => {
        const orders = v.orders.filter((o) => o.command.entity === entity);
        const issues = v.issues.filter((i) => i.terms.entity === entity);
        return (
          <>
            <Panel title={entityName(entity) + ' financing'}>
              <div className={css.stack}>
                <p>
                  {entity === 2
                    ? 'A correspondent facility pledges subsidiary stock. Funding the parent does not capitalize the bank.'
                    : 'Bank issuance includes subordinated debt and preferred. Senior notes and correspondent facilities require a parent.'}{' '}
                  Contractual service and resets continue automatically. Optional calls, purchases and dividends require
                  fresh authority.
                </p>
                <p className={css.muted}>
                  Institutional lots of ${count(instruments.institutional)} or retail preferred lots of ${instruments.retail}
                  . Subordinated terms {instruments.reset}–{instruments.longest} months. Hybrid terms must extend beyond
                  reset. Calls require full face after {instruments.reset} months. Preferred declarations must match the
                  quarterly coupon at settlement.
                </p>
                {orders
                  .filter((o) => o.status === 'pending')
                  .map((o) => (
                    <p key={o.id}>
                      Waiting: {coded(o.command.action).toLowerCase()}. {companyText(o.reason)}
                    </p>
                  ))}
                {active ? (
                  <Pick
                    label="Financing instruction"
                    value={action}
                    onChange={set}
                    options={[
                      ['', 'Choose an instruction'],
                      ['issue', 'Issue or establish facility'],
                      ...(entity === 2
                        ? ([
                            ['draw', 'Draw line'],
                            ['repay', 'Repay facility'],
                            ['contribute', 'Contribute to bank'],
                          ] as const)
                        : ([
                            ['buyBond', 'Buy bank note'],
                            ['sellBond', 'Sell bank note'],
                          ] as const)),
                      ['call', 'Call at par'],
                      ['tender', 'Tender'],
                      ['purchase', 'Purchase preferred'],
                      ['dividend', 'Declare preferred dividend'],
                    ]}
                  />
                ) : null}
              </div>
            </Panel>
            {action === 'issue' ? (
              <IssueForm {...ctx} />
            ) : action ? (
              <ServiceForm key={action} action={action} v={v} ctx={ctx} />
            ) : null}
            <Panel title="Contracts and service">
              <div className={css.stack}>
                <Grid
                  title="Contracts"
                  rows={issues.map((i) => ({
                    Contract: i.id,
                    Kind: coded(i.terms.kind),
                    Face: i.par,
                    Coupon: i.coupon,
                    Eligible: i.eligible,
                    Accrued: i.accrued,
                    Reset: i.nextReset,
                    Maturity: i.maturity,
                    Available: i.available,
                    Dividend: i.dividend,
                    Retired: i.retired,
                  }))}
                  units={{
                    Face: 'money',
                    Coupon: 'percent',
                    Eligible: 'money',
                    Accrued: 'money',
                    Reset: 'date',
                    Maturity: 'date',
                    Available: 'money',
                    Dividend: 'money',
                    Retired: 'date',
                  }}
                />
                <Records title="How each was priced, and what it owes" tables={() => issueTables(issues)} />
                {entity === 1 ? <Records title="Notes of other banks it holds" tables={() => holdingTables(v.holdings)} /> : null}
                <Grid
                  title="Financing decisions"
                  rows={orders.toReversed().map((o) => ({
                    Order: o.id,
                    Instruction: coded(o.command.action),
                    Filed: o.filed,
                    Due: o.due,
                    Amount: o.command.amount,
                    Status: coded(o.status),
                    Reason: companyText(o.reason),
                  }))}
                  units={{ Filed: 'date', Due: 'date', Amount: 'money' }}
                  wide={{ Reason: WHY }}
                />
                <Records title="Terms of each decision" tables={() => decisionTables(orders)} />
                <Records title="What happened to each contract" tables={() => serviceTables(v.events)} />
                <Records title="What each contract booked" note={notes.journal} tables={() => journalTables(v.postings.filter((x) => x.entity === entity))} />
              </div>
            </Panel>
          </>
        );
      }}
    </Await>
  );
}
