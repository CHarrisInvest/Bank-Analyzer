import { eligibility, accessGate, administrative, preparation, publicAction } from './access';
import { commonCommand, type CommonCommand, type Offering } from '@denovo/config';
import { debit, credit, post } from '../accounting/ledger';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { restrict } from '../bank/limitations';
import { cents, fromDollars, roundHalfAway } from '../core/money';
import type { ValidationResult } from '../game/decisions';
import type { MonthHold } from '../game/enforcement';
import type { GameState } from '../game/state';
import { currentConsent, deliberate, type Proposal } from '../governance/consent';
import { parentCatalog } from './books';
import { capacity } from './payout';
import { founding, ownershipTest, pool, sharesAt, table, type Register } from './register';
import { indication, subscriptions, transfer, type Subscription } from './subscriptions';
import type { Organization } from './organization';
import { debtDefault } from './terms';

type Status = 'pending' | 'settled' | 'cancelled' | 'failed' | 'expired';
export interface Offer {
  id: number;
  filed: number;
  terms: Offering;
  opening: number;
  quote: Subscription;
  status: Status;
  reason: string;
  closed: number | null;
  final: Subscription | null;
  review?: { month: number; through: number; denial: string | null };
  clearance: 'pending' | 'approved' | 'denied' | null;
  result: ReturnType<typeof effect> | null;
}
export function openingCommon(c: Catalog, org: Organization) {
  const bank = org.entities[0];
  if (!bank) throw Error('Missing initial common');
  return { next: 1, orders: [] as Offer[], registers: [founding(c, bank.owners)] };
}
function latest(s: GameState) {
  const row = s.common.registers.at(-1);
  if (!row) throw Error('Empty common register');
  return row;
}
export function proposal(c: Catalog, o: Offer): Proposal {
  const t = o.terms;
  const buy = t.action === 'repurchase';
  const amount = t.shares * t.price;
  return {
    issuer: t.issuer,
    kind: buy ? 'repurchase' : publicAction(t.action) && t.action !== 'ipo' ? 'listing' : 'raise',
    amount,
    cost: buy
      ? amount
      : preparation(c.config.access, t.action) + (t.tier ? fromDollars(c.config.access[t.tier].entry) : 0),
    common: true,
    shareholderVote:
      t.action === 'takePrivate' ||
      t.action === 'ipo' ||
      (t.action === 'placement' && t.shares / (t.shares + o.opening) >= c.config.common.controlVote),
    terms: JSON.stringify({ id: o.id, filed: o.filed, opening: o.opening, terms: t, fee: o.quote.q.fee }),
  };
}
function minute(c: Catalog, s: GameState, o: Offer) {
  const terms = proposal(c, o).terms;
  return s.governance.minutes.findLast((v) => v.accepted && v.proposal.terms === terms);
}
export function requestCommon(c: Catalog, s: GameState, command: CommonCommand): ValidationResult | null {
  const no: ValidationResult = { ok: false, issues: [{ control: 'common', code: 'notAllowed' }] };
  const parsed = commonCommand.safeParse(command);
  if (!parsed.success || s.status !== 'active' || !s.bank.capital) return no;
  const t = parsed.data,
    b = s.common,
    m = s.meta.monthIndex;
  const prior = b.orders.at(-1);
  if (t.action === 'cancel') {
    if (!prior || prior.id !== t.id || prior.status !== 'pending') return no;
    const vote = minute(c, s, prior);
    if (!vote) return no;
    s.governance = {
      ...s.governance,
      minutes: s.governance.minutes.map((v) => (v === vote ? { ...v, withdrawn: true } : v)),
    };
    s.common = {
      ...b,
      orders: [
        ...b.orders.slice(0, -1),
        { ...prior, status: 'cancelled', closed: m, reason: 'Withdrawn by player', clearance: null },
      ],
    };
    return null;
  }
  const row = latest(s),
    buy = t.action === 'repurchase',
    rules = c.config.governance.distributions;
  const q = indication(c, s, t.action);
  if (
    prior?.status === 'pending' ||
    !q ||
    (!administrative(t.action) && !q.available) ||
    accessGate(c, s, t, row, m) ||
    s.organization.issuer !== t.issuer ||
    t.settle < m + (publicAction(t.action) ? c.config.access.review : buy ? rules.extended : rules.review) ||
    t.settle > m + c.config.governance.expires ||
    !Number.isSafeInteger(row.shares + t.shares) ||
    !Number.isSafeInteger((row.shares + t.shares) * t.price) ||
    (!administrative(t.action) &&
      (buy ? t.shares >= row.shares || t.price < q.price : t.price < fromDollars(c.config.newGame.share.par))) ||
    ((t.action === 'employee' || t.action === 'director') && t.shares > row.shares * c.config.common.staffLimit)
  )
    return no;
  // A private mandate cannot authorize a gift below the stressed price
  // or sell at a premium to the reference. Price competition affects demand.
  if (
    !buy &&
    !publicAction(t.action) &&
    (t.price < roundHalfAway((q.value * (1 - c.config.common.stressDiscount)) / row.shares) ||
      t.price >= q.value / row.shares)
  )
    return no;
  const quote = subscriptions(c, s, t, b.next, m, row);
  const order: Offer = {
    id: b.next,
    filed: m,
    terms: t,
    opening: row.shares,
    quote,
    status: 'pending',
    closed: null,
    final: null,
    clearance: buy || publicAction(t.action) ? 'pending' : null,
    result: null,
    reason: 'Subscriptions indicative until settlement',
  };
  const vote = { ...deliberate(c, s, proposal(c, order), true), effective: null, withdrawn: false };
  s.governance = { ...s.governance, minutes: [...s.governance.minutes, vote] };
  if (!vote.accepted) return no;
  s.common = { ...b, next: b.next + 1, orders: [...b.orders, order] };
  return null;
}
function effect(c: Catalog, s: GameState, o: Offer, b: Subscription, before: Register, after: Register) {
  const v = s.valuation.history.at(-1);
  if (!v) throw Error('No prior close');
  const { book, earnings } = v.claim;
  const shift = ownershipTest(s.common.registers, after, c.config.common);
  const par = (after.shares - before.shares) * fromDollars(c.config.newGame.share.par);
  const bankPreferred = s.bank.finance.issues.reduce(
    (n, i) =>
      n + (i.terms.entity === 1 && i.terms.kind === 'preferred' && i.retired === null ? i.par - i.adjustment : 0),
    0,
  );
  const price = o.terms.price;
  return {
    par,
    surplus: b.net - par,
    net: b.net,
    shift,
    before: before.shares,
    after: after.shares,
    dilution: 1 - before.shares / after.shares,
    preMoney: price * before.shares,
    postMoney: price * after.shares,
    book,
    proFormaBook: book + b.net,
    tbvps: book / before.shares,
    proFormaTbvps: (book + b.net) / after.shares,
    forwardEps: earnings / before.shares,
    proFormaEps: earnings / after.shares,
    bankCash: o.terms.issuer === 1 ? b.net : 0,
    parentCash: o.terms.issuer === 2 ? b.net : 0,
    bankLimit: shift.change
      ? restrict(c, s.bank.tax, after.month, Math.max(0, Math.min(b.q.value, v.capital.bankEquity - bankPreferred)))
      : null,
    parentLimit:
      shift.change && s.organization.parent ? restrict(c, s.organization.parent.tax, after.month, b.q.value) : null,
  };
}
export function settleCommon(c: Catalog, s: GameState, m: number, hold: MonthHold) {
  const o = s.common.orders.at(-1);
  if (!o || o.status !== 'pending') return;
  if (m < o.terms.settle) {
    if (publicAction(o.terms.action) && m === o.terms.settle - 1) {
      const denial = accessGate(c, s, o.terms, latest(s), m);
      o.review = { month: m, through: m - 1, denial };
      o.clearance = denial ? 'denied' : 'approved';
      o.reason = denial ?? 'Conditional approval subject to settlement checks';
      s.alerts.push({
        kind: 'organization',
        month: m,
        severity: denial ? 'red' : 'amber',
        policy: o.terms.action + ' • ' + o.reason,
      });
    }
    return;
  }
  const t = o.terms,
    buy = t.action === 'repurchase';
  const vote = minute(c, s, o);
  function end(status: Status, reason: string) {
    if (!o) return;
    o.closed = m;
    o.status = status;
    o.reason = reason;
    if (buy) o.clearance = status === 'settled' ? 'approved' : 'denied';
    s.alerts.push({
      kind: 'organization',
      month: m,
      severity: status === 'settled' ? 'amber' : 'red',
      policy: t.action + ' ' + status + '. ' + reason,
    });
  }
  if (
    s.status !== 'active' ||
    m !== t.settle ||
    !vote ||
    s.organization.issuer !== t.issuer ||
    !currentConsent(c, s, vote, proposal(c, o)) ||
    vote.major !== deliberate(c, s, proposal(c, o), true).major
  )
    return end('expired', 'Consent, issuer or mandate changed');
  const before = latest(s);
  const denial = accessGate(c, s, t, before, m);
  if (publicAction(t.action) && (denial || o.clearance !== 'approved')) {
    o.clearance = 'denied';
    return end('failed', o.review?.denial ?? denial ?? 'No regulatory clearance');
  }
  if (denial) return end('failed', denial);
  if (administrative(t.action)) {
    vote.effective = m;
    return end('settled', 'Effective at corporate settlement');
  }
  const b = subscriptions(c, s, t, o.id, m, before);
  o.final = b;
  if (
    !b.filled ||
    (t.action === 'takePrivate' ? b.filled !== before.shares || b.gross < t.minimum : Math.abs(b.net) < t.minimum)
  )
    return end('failed', 'Pricing or minimum net consideration not met');
  const parent = s.organization.parent;
  const entity = s.organization.entities[t.issuer - 1];
  const chart = parent ? parentCatalog(c) : c;
  const ledger = parent?.ledger ?? s.bank.ledger;
  const { cash, commonStock, surplus } = c.roles;
  if (!entity || entity.shares !== o.opening || !Number.isSafeInteger(ledgerBalance(chart, ledger, cash) + b.net))
    return end('failed', 'Invalid issuer balance');
  const after = transfer(before, m, buy, b);
  const par = fromDollars(c.config.newGame.share.par) * b.filled;
  if (buy) {
    const test = capacity(c, s, m, { entity: t.issuer, internal: false, amount: b.gross }, false, true, true);
    if (test.excess) test.reasons.push('Ordinary earnings room');
    if (b.gross - par > -ledgerBalance(chart, ledger, surplus)) test.reasons.push('Insufficient paid-in surplus');
    if (
      debtDefault(s.bank.finance, 1) ||
      s.bank.finance.issues.some((i) => i.retired === null && i.skipped !== null) ||
      b.gross + test.bills + Math.max(0, -ledgerBalance(chart, ledger, c.roles.accruedInterestPayable)) > test.cash
    )
      test.reasons.push('Prior claims');
    if (test.reasons.length) return end('failed', test.reasons.join(', '));
  }
  if (t.action !== 'takePrivate') {
    if (!parent && !buy) {
      if (b.net > hold.borrowRoom) return end('failed', 'Growth hold');
      hold.borrowRoom -= b.net;
    }
    const lines = buy
      ? [debit(commonStock, cents(par)), debit(surplus, cents(b.gross - par)), credit(cash, cents(b.gross))]
      : [debit(cash, cents(b.gross)), credit(commonStock, cents(par)), credit(surplus, cents(b.gross - par))];
    post(chart.chart, ledger, { period: m, phase: 'corporate', source: buy ? 'common.retire' : 'common.issue', lines });
    if (b.fees)
      post(chart.chart, ledger, {
        period: m,
        phase: 'corporate',
        source: 'common.cost',
        lines: [debit(surplus, b.fees), credit(cash, b.fees)],
      });
  }
  o.result = effect(c, s, o, b, before, after);
  after.change = o.result.shift.change;
  s.common.registers.push(after);
  entity.shares = after.shares;
  entity.owners = pool(after);
  if (parent) parent.shares = after.shares;
  vote.effective = m;
  end('settled', String(b.filled) + ' shares' + (after.change ? ' • ownership limitation applies' : ''));
}
export function commonFlow(s: GameState, m: number, issuer: number) {
  return s.common.orders.findLast((o) => o.terms.issuer === issuer && o.closed === m && o.result)?.result;
}
export function compactCommon(s: GameState) {
  const { registers, orders, next } = s.common;
  const start = s.meta.monthIndex - 36;
  return {
    next,
    registers: registers.slice(
      Math.max(
        0,
        registers.findLastIndex((r) => r.month <= start),
      ),
    ),
    orders: orders.filter((o) => o.status === 'pending' || (o.result && o.terms.settle > start)),
  };
}
export function perShare(s: GameState) {
  const v = s.valuation.history.at(-1);
  if (!v) return null;
  const { shares, month } = v.claim;
  const weighted = s.valuation.window.reduce((n, w) => n + sharesAt(s, w.month), 0) / v.claim.months;
  const event = s.common.orders.findLast((o) => o.closed === month);
  const cash = s.distributions.orders.reduce(
    (n, d) =>
      n + (!d.internal && d.paid === month ? d.amount / d.mandate.holders.reduce((a, h) => a + h.shares, 0) : 0),
    0,
  );
  const transaction = event
    ? { id: event.id, status: event.status, reason: event.reason, book: event.final, result: event.result }
    : null;
  const parent = s.organization.parent;
  return {
    month,
    shares,
    weighted,
    access: s.access.at(-1) ?? null,
    transaction,
    doubleLeverage:
      v.capital.investment !== null && v.capital.parentEquity !== null && v.capital.parentEquity > 0
        ? v.capital.investment / v.capital.parentEquity
        : null,
    downstream: parent?.review?.capacity ?? null,
    bankLimits: s.bank.tax.limits ? structuredClone(s.bank.tax.limits) : null,
    parentLimits: parent?.tax.limits ? structuredClone(parent.tax.limits) : null,
    parentLoss: parent?.tax.nol ?? null,
    parentAllowance: parent?.tax.valuationAllowance ?? null,
    eps: v.power.reportedCommon / weighted,
    endingEps: v.power.reportedCommon / shares,
    tbvps: v.result.tbvps,
    value: v.result.price,
    cash,
    forward: v.result.eps,
    bankCet1: s.bank.capital?.cet1,
    capital: v.capital,
    leverage: s.bank.capital?.leverageRatio,
    loss: s.bank.tax.nol,
    allowance: s.bank.tax.valuationAllowance,
    bankCash: s.summaries.at(-1)?.cash,
    failed: v.claim.failed,
  };
}
function holderEffects(s: GameState, o: Offer) {
  const b = o.final;
  if (!b || !o.result) return null;
  const month = o.terms.settle,
    after = s.common.registers.find((r) => r.month === month);
  const prior = s.common.registers.findLast((r) => r.month < month);
  if (!after || !prior) return null;
  const v = s.valuation.history.find((x) => x.claim.month === month);
  const positions = new Map(prior.positions.map((p) => [p.id, p.shares]));
  const closing = new Map(after.positions.map((p) => [p.id, p.shares]));
  const holders = Array.from(new Set([...positions.keys(), ...closing.keys()])).map((id) => {
    const opening = positions.get(id) ?? 0,
      shares = closing.get(id) ?? 0;
    const consideration = (shares - opening) * o.terms.price;
    const before = opening / prior.shares,
      ownership = shares / after.shares;
    const value = v?.result.price ?? null;
    return {
      id,
      opening,
      shares,
      before,
      ownership,
      change: ownership - before,
      consideration,
      indicatedGain:
        value === null || b.q.fundamental === null ? null : value * shares - b.q.fundamental * before - consideration,
    };
  });
  return {
    month,
    holders,
    entryReturn:
      !v || v.result.price === null || o.terms.action === 'repurchase' ? null : v.result.price / o.terms.price - 1,
  };
}
export function commonView(c: Catalog, s: GameState) {
  return structuredClone({
    ...s.common,
    eligibility: eligibility(c, s, latest(s)),
    access: s.access,
    rules: c.config.access,
    ...table(latest(s)),
    current: perShare(s),
    prices: (['placement', 'rights', 'employee', 'director', 'repurchase', 'ipo', 'takePrivate'] as const).map(
      (action) => ({
        action,
        quote: indication(c, s, action),
      }),
    ),
    effects: s.common.orders.map((o) => holderEffects(s, o)),
    bankLimits: s.bank.tax.limits ?? [],
    parentLimits: s.organization.parent?.tax.limits ?? [],
  });
}
