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
import { affiliate, retirement, registeredSale, program, termsAt } from './programs';
import { adjustedShares, parAt, scale } from './register';
import { founding, ownershipTest, pool, table, type Register } from './register';
import { indication, subscriptions, transfer, type Subscription } from './subscriptions';
import type { Organization } from './organization';
import { debtDefault } from './terms';

type Status = 'pending' | 'settled' | 'cancelled' | 'failed' | 'expired';
export interface Offer {
  id: number;
  filed: number;
  previous?: number;
  illustrative?: true;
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
  const buy = retirement(t.action);
  const amount = t.shares * (registeredSale(t.action) ? Math.max(t.price, o.quote.price) : t.price);
  return {
    issuer: t.issuer,
    kind: buy
      ? 'repurchase'
      : publicAction(t.action) && !registeredSale(t.action) && t.action !== 'ipo'
        ? 'listing'
        : 'raise',
    amount,
    cost: buy
      ? amount
      : preparation(c.config.access, t.action) + (t.tier ? fromDollars(c.config.access[t.tier].entry) : 0),
    common: true,
    shareholderVote:
      t.action === 'takePrivate' ||
      t.action === 'split' ||
      (registeredSale(t.action) && t.shares >= o.opening) ||
      t.action === 'ipo' ||
      (t.action === 'placement' && t.shares / (t.shares + o.opening) >= c.config.common.controlVote),
    terms: JSON.stringify({
      id: o.id,
      filed: o.filed,
      opening: o.opening,
      terms: t,
      previous: o.previous,
      fee: o.quote.q.fee,
    }),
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
  const row = latest(s), buy = retirement(t.action);
  const q = indication(c, s, t.action, t.shares);
  if (
    prior?.status === 'pending' ||
    timing(c, t, m) ||
    (t.action === 'atm' && t.shares >= row.shares) ||
    (program(t.action) && t.action !== 'split' && !Number.isSafeInteger((row.shares + t.shares) * (q?.price ?? 0))) ||
    !q ||
    (!administrative(t.action) && !q.available) ||
    accessGate(c, s, t, row, m) ||
    s.organization.issuer !== t.issuer ||
    !Number.isSafeInteger(row.shares + t.shares) ||
    !Number.isSafeInteger((row.shares + t.shares) * t.price) ||
    (!administrative(t.action) &&
      t.action !== 'split' &&
      (buy ? t.shares >= row.shares || (!program(t.action) && t.price < q.price) : t.price < parAt(c, row))) ||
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
  const par = o.terms.action === 'split' ? 0 : (after.shares - before.shares) * parAt(c, before);
  const bankPreferred = s.bank.finance.issues.reduce(
    (n, i) =>
      n + (i.terms.entity === 1 && i.terms.kind === 'preferred' && i.retired === null ? i.par - i.adjustment : 0),
    0,
  );
  const price = b.price;
  const comparable = o.terms.action === 'split' ? after.shares : before.shares;
  return {
    par,
    surplus: b.net - par,
    net: b.net,
    shift,
    before: before.shares,
    after: after.shares,
    dilution: o.terms.action === 'split' ? 0 : 1 - before.shares / after.shares,
    impact: program(o.terms.action) ? termsAt(c, s, o.terms.action, b.filled, after.month).impact : 0,
    preMoney: price * before.shares,
    postMoney: price * after.shares,
    book,
    proFormaBook: book + b.net,
    tbvps: book / comparable,
    proFormaTbvps: (book + b.net) / after.shares,
    forwardEps: earnings / comparable,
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
    buy = retirement(t.action);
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
  if (m !== s.meta.monthIndex) return end('expired', 'Settlement phase passed');
  const b = subscriptions(c, s, t, o.id, m, before);
  if (
    !Number.isSafeInteger((before.shares + t.shares) * b.price) ||
    (t.action !== 'split' && !administrative(t.action) && b.price < parAt(c, before))
  )
    return end('failed', 'Invalid share price');
  o.final = b;
  if (registeredSale(t.action) && !vote.major && t.shares * b.price > vote.equity * c.config.governance.majorRaise)
    return end('expired', 'Closing price requires fresh major-raise consent');
  if (
    !b.filled ||
    (t.action === 'takePrivate'
      ? b.filled !== before.shares || b.gross < t.minimum
      : (buy ? b.gross : b.net) < t.minimum)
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
  const par = parAt(c, before) * b.filled;
  const cost = -b.net;
  if (buy) {
    const test = capacity(c, s, m, { entity: t.issuer, internal: false, amount: cost }, false, true, true);
    if (test.excess) test.reasons.push('Ordinary earnings room');
    if (cost - par > -ledgerBalance(chart, ledger, surplus)) test.reasons.push('Insufficient paid-in surplus');
    if (
      debtDefault(s.bank.finance, 1) ||
      s.bank.finance.issues.some((i) => i.retired === null && i.skipped !== null) ||
      cost + test.bills + Math.max(0, -ledgerBalance(chart, ledger, c.roles.accruedInterestPayable)) > test.cash
    )
      test.reasons.push('Prior claims');
    if (test.reasons.length) return end('failed', test.reasons.join(', '));
  }
  if (t.action !== 'takePrivate' && t.action !== 'split') {
    if (!parent && !buy) {
      if (b.net > hold.borrowRoom) return end('failed', 'Growth hold');
      hold.borrowRoom -= b.net;
    }
    const lines = buy
      ? [debit(commonStock, cents(par)), debit(surplus, cents(b.gross - par)), credit(cash, cents(b.gross))]
      : [debit(cash, cents(b.gross)), credit(commonStock, cents(par)), credit(surplus, cents(b.gross - par))];
    post(chart.chart, ledger, { period: m, phase: 'corporate', source: buy ? 'common.retire' : 'common.issue', lines });
    if (b.tax) {
      const tax = cents(Math.abs(b.tax));
      post(chart.chart, ledger, {
        period: m,
        phase: 'corporate',
        source: 'common.excise',
        lines: b.tax > 0 ? [debit(surplus, tax), credit(cash, tax)] : [debit(cash, tax), credit(surplus, tax)],
      });
    }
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
  // A dated installment is the only permitted successor. Keep its own
  // minute so withdrawal never unwinds a completed transfer.
  if (!o.illustrative && t.until && m < t.until && b.unfilled && b.unfilled * t.price >= t.minimum) {
    const terms = { ...t, shares: b.unfilled, settle: m + 1 };
    const next: Offer = {
      id: s.common.next,
      previous: o.id,
      filed: m,
      opening: after.shares,
      terms,
      quote: subscriptions(c, s, terms, s.common.next, m, after),
      final: null,
      closed: null,
      clearance: 'approved',
      status: 'pending',
      reason: 'Remaining signed quantity',
      review: { month: m, through: m - 1, denial: null },
      result: null,
    };
    const renewal = { ...deliberate(c, s, proposal(c, next), true), effective: null, withdrawn: false };
    s.governance.minutes.push(renewal);
    if (renewal.accepted) {
      s.common.next++;
      s.common.orders.push(next);
    } else o.reason += ' • board stopped remaining purchases or sales';
  }
}
export function commonFlow(s: GameState, m: number, issuer: number) {
  return s.common.orders.findLast((o) => o.terms.issuer === issuer && o.closed === m && o.result)?.result;
}
export function compactCommon(s: GameState) {
  const { registers, orders, next } = s.common;
  const start = s.meta.monthIndex - 36;
  const edge = registers.findLastIndex((x) => x.month <= start);
  return {
    next,
    registers: registers.filter(
      (r, i) =>
        i >= Math.max(0, edge) ||
        r.factor !== registers[i - 1]?.factor ||
        r.month === (s.organization.entities[1]?.since ?? Infinity) - 1,
    ),
    orders: orders.filter((o) => o.status === 'pending' || (o.result && o.terms.settle > start)),
  };
}
export function perShare(s: GameState) {
  const v = s.valuation.history.at(-1);
  if (!v) return null;
  const { shares, month } = v.claim;
  const weighted = s.valuation.window.reduce((n, w) => n + adjustedShares(s, w.month, month), 0) / v.claim.months;
  const event = s.common.orders.findLast((o) => o.closed === month);
  const cash = s.distributions.orders.reduce(
    (n, d) =>
      n +
      (!d.internal && d.paid === month
        ? d.amount / scale(s, d.mandate.since - 1, month) / d.mandate.holders.reduce((a, h) => a + h.shares, 0)
        : 0),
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
    const consideration = (shares - opening) * b.price;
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
      !v || v.result.price === null || retirement(o.terms.action) || !b.price ? null : v.result.price / b.price - 1,
  };
}
export function commonView(c: Catalog, s: GameState, size = 1) {
  const row = latest(s), register = table(row);
  return structuredClone({
    ...s.common,
    adjusted: s.trading.rows.map((x) => {
      const units = scale(s, x.month, s.meta.monthIndex - 1);
      return {
        month: x.month,
        price: x.price === null ? null : x.price / units,
        shares: x.shares * units,
        volume: x.volume * units,
        eps: x.consensus ? x.consensus.annual.eps / units : null,
        dividend: x.dividend.paid / units,
      };
    }),
    eligibility: eligibility(c, s, latest(s)),
    access: s.access,
    rules: c.config.access,
    ...register,
    holders: register.holders.map(p=>({...p,affiliate:affiliate(p,row,c.config.access.affiliate)})),
    current: perShare(s),
    prices: commonPrices(c, s, size),
    effects: s.common.orders.map((o) => holderEffects(s, o)),
    bankLimits: s.bank.tax.limits ?? [],
    parentLimits: s.organization.parent?.tax.limits ?? [],
  });
}

export function commonPrices(c: Catalog, s: GameState, size: number) {
  return (
      [
        'placement',
        'rights',
        'employee',
        'director',
        'repurchase',
        'ipo',
        'takePrivate',
        'followOn',
        'market',
        'atm',
        'tender',
        'accelerated',
        'split',
      ] as const
    ).map((action) => ({
      action,
      quote: indication(c, s, action, size),
    }));
}
export function accessReason(c: Catalog, s: GameState, command: CommonCommand) {
  const checked = commonCommand.safeParse(command);
  if (!checked.success) return checked.error.issues.map(x=>x.path.join('.')+' '+x.message).join(' · ');
  const t = checked.data;
  if (t.action === 'cancel') return null;
  return timing(c,t,s.meta.monthIndex) ?? accessGate(c, s, t, latest(s), s.meta.monthIndex);
}
function timing(c: Catalog, t: Offering, m: number) {
  const { governance, access } = c.config;
  const delay = publicAction(t.action) ? access.review : retirement(t.action) ? governance.distributions.extended : governance.distributions.review;
  if (t.settle < m + delay || t.settle > m + governance.expires) return 'Set settlement '+delay+' to '+governance.expires+' months from now.';
  if (t.until !== undefined && t.until >= m + governance.expires) return 'End the program before consent expires.';
  return null;
}
