import { groupConfig, instrumentCommand, type InstrumentCommand } from '@denovo/config';
import { openPeriod } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { roundHalfAway } from '../core/money';
import { MONTHS_PER_QUARTER as Q } from '../core/time';
import type { GameState } from '../game/state';
import type { ValidationResult } from '../game/decisions';
import { restrictionsOf, type MonthHold } from '../game/enforcement';
import { currentConsent, deliberate, promised, supportShort, type Proposal } from '../governance/consent';
import type { IndustryModel } from '../industry/model';
import { feeDue } from './ratings';
import { capacity } from './payout';
import { parentCosts } from './operations';
import { entry, originate, retained, retire, reset, service } from './instrument-books';
import { offered, revalue, trade } from './bank-notes';
import { debtDefault, marketShift, quote, secured, type Contract, type Ticket } from './terms';

export function proposal(o: Ticket): Proposal {
  const t = o.command;
  return {
    issuer: t.entity,
    kind: t.action === 'contribute' ? 'support' : 'raise',
    terms: JSON.stringify({ id: o.id, command: t, quote: o.quote, bond: o.bond }),
    amount: t.amount,
    cost: 0,
  };
}
export function authorize(
  c: Catalog,
  s: GameState,
  model: IndustryModel | null,
  command: InstrumentCommand,
): ValidationResult | null {
  const r = c.config.instruments;
  const parsed = instrumentCommand.safeParse(command);
  const no: ValidationResult = { ok: false, issues: [{ control: 'instrument', code: 'notAllowed' }] };
  if (!parsed.success || !s.bank.capital || s.status !== 'active') return no;
  const t = parsed.data;
  const f = s.bank.finance,
    filed = s.meta.monthIndex;
  if (
    (t.entity === 2 && !s.organization.parent) ||
    f.orders.some(
      (o) =>
        o.status === 'pending' &&
        o.command.entity === t.entity &&
        !(o.command.action === 'dividend' && t.action === 'dividend' && o.command.id !== t.id),
    )
  )
    return no;
  const q = t.action === 'issue' ? quote(c, s, t) : null;
  const bond = t.action === 'buyBond' ? offered(model, s, t.issuer, r) : null;
  if (
    (t.action === 'issue' && !q?.available) ||
    (t.action === 'buyBond' && !bond) ||
    ('id' in t &&
      !(t.action === 'sellBond'
        ? f.holdings.some((h) => h.id === t.id)
        : f.issues.some((i) => i.id === t.id && i.retired === null && i.terms.entity === t.entity)))
  )
    return no;
  const o: Ticket = {
    id: f.next,
    command: t,
    quote: q,
    filed,
    due: filed + r.review,
    status: 'pending',
    reason: 'Awaiting non-objection and closing conditions',
    ...(bond ? { bond } : {}),
  };
  const minute = { ...deliberate(c, s, proposal(o), true), effective: null, withdrawn: false };
  s.governance = { ...s.governance, minutes: [...s.governance.minutes, minute] };
  if (!minute.accepted) return no;
  s.bank = { ...s.bank, finance: { ...f, next: f.next + 1, orders: [...f.orders, o] } };
  return null;
}
export function dividendDue(i: Contract) {
  return roundHalfAway((i.par * i.coupon) / 4);
}
const SHORT = 'Support cash committed or unavailable';
function execute(c: Catalog, s: GameState, m: number, o: Ticket, hold: MonthHold, model: IndustryModel | null) {
  const r = c.config.instruments;
  const t = o.command,
    a = t.amount,
    f = s.bank.finance;
  const parent = s.organization.parent,
    review = parent?.review;
  const { book, balance, cash } = entry(c, s, m, t.entity, o.id);
  const cap = s.bank.capital;
  const action = restrictionsOf(c, s, m).action;
  const pledge = f.issues.find((i) => secured(i.terms) && i.retired === null);
  const free =
    balance(cash) -
    feeDue(s, t.entity, m) +
    balance(groupConfig.dividendPayable) +
    (t.entity === 2
      ? balance(c.roles.accruedExpenses) +
        balance(c.roles.accruedInterestPayable) +
        balance(groupConfig.affiliatePayable.code) -
        parentCosts(c, m, false).reduce((v, p) => v + p.amount, 0) - (s.access.at(-1)?.recurring??0)
      : 0);
  if (!cap || s.status !== 'active') return 'Inactive issuer';
  if (t.action === 'contribute') {
    // Beside an answer to a request for support, if there is money for both: the answer's share is kept until the month it is due in, when it has just been paid, or has lapsed.
    const answer = review?.request?.status === 'approved' ? 0 : promised(s).answer;
    if (!parent || !review || a > Math.min(free - answer, review.capacity) || debtDefault(f, 2))
      return SHORT;
    book('parent.invest', groupConfig.investment.code, cash, a);
    entry(c, s, m, 1, o.id).book('bank.contribution', cash, c.roles.surplus, a);
    return null;
  }
  if (
    action === 'formal' ||
    action === 'consent' ||
    s.enforcement.restoration >= 0 ||
    review?.order ||
    debtDefault(f, t.entity)
  )
    return 'Regulatory restriction or default';
  if (t.action === 'buyBond' || t.action === 'sellBond')
    return trade(c, s, m, o, model, free) ? null : 'Issuer, market, cash or concentration';
  if (t.action === 'issue') {
    const q = o.quote;
    const closing = quote(c, s, t);
    if (
      !q ||
      !q.available ||
      !closing ||
      closing.subscribed < q.subscribed ||
      closing.spread - q.spread > r.slippage ||
      marketShift(s.rates, r) - q.market > r.slippage
    )
      return 'Placement withdrawn';
    if (t.entity === 1 && q.net > hold.borrowRoom) return 'Growth hold';
    if (t.entity === 1 && t.kind !== 'preferred') {
      if (q.subscribed > Math.min(hold.borrowRoom, hold.termRoom)) return 'Growth or term funding hold';
      hold.termRoom -= q.subscribed;
    }
    if (t.entity === 2) {
      if (
        !review ||
        review.debt.late ||
        review.insolvent ||
        (t.kind !== 'preferred' && q.subscribed > (review.debt.headroom ?? Infinity))
      )
        return 'Debt plan';
      if (
        secured(t) &&
        (pledge || !review.size.small || !cap.wellCapitalized || q.subscribed > cap.tangibleEquity * r.advance)
      )
        return 'Stock collateral or covenant';
      if (q.net < 0 && -q.net > free) return 'Commitment costs not covered';
    }
    // Common stock settles next against the same growth ceiling. Preferred
    // uses net cash only. Notes must fit both face and net (including premium).
    if (t.entity === 1) hold.borrowRoom -= t.kind === 'preferred' ? q.net : Math.max(q.net, q.subscribed);
    originate(c, s, m, o);
    return null;
  }
  const i = f.issues.find((i) => i.id === t.id && i.retired === null && i.terms.entity === t.entity);
  if (!i) return 'No outstanding contract';
  const terms = i.terms,
    pref = terms.kind === 'preferred';
  if (t.action === 'draw') {
    if (
      terms.kind !== 'line' ||
      !review?.size.small ||
      review.debt.late ||
      !cap.wellCapitalized ||
      a + i.par > Math.min(i.quote.subscribed, cap.tangibleEquity * r.advance) ||
      a > (review.debt.headroom ?? 0)
    )
      return 'Line unavailable';
    book('note.borrowed', cash, groupConfig.parentDebt.code, a);
    i.par += a;
    return null;
  }
  const age = m - i.start;
  if (t.action === 'dividend') {
    if (!pref || age % Q !== 0 || a !== dividendDue(i)) return 'Outside preferred record date or wrong coupon';
    const test = capacity(c, s, m, { entity: t.entity, amount: a, internal: false }, false, true, true, true);
    if (test.excess || test.reasons.length) return test.reasons.join(', ') || 'Statutory earnings';
    book('preferred.dividend', retained(c), groupConfig.dividendPayable, a);
    book('preferred.payment', groupConfig.dividendPayable, cash, a);
    i.declared = m;
    i.skipped = null;
    return null;
  }
  const original = i.quote.subscribed;
  if (a > i.par || (!secured(terms) && a % (100 * (terms.retail ? r.retail : r.institutional))))
    return 'Face or denomination';
  if (t.action === 'repay' && !secured(terms)) return 'Not a correspondent facility';
  if (t.action === 'call' && (!(terms.callable ?? pref) || age < r.reset || a !== i.par))
    return 'Not callable at par';
  if (
    t.action === 'tender' &&
    (secured(terms) || a < original * r.tenderMin || i.tendered + a > original * r.tenderMax)
  )
    return 'Tender range';
  if (t.action === 'purchase' && (!pref || i.purchased + a > original * r.marketLimit))
    return 'Cumulative market purchase limit';
  const tender = t.action === 'tender',
    market = t.action === 'purchase';
  const premium =
    tender || market ? roundHalfAway(a * (r.premium + (r.step * (i.purchased + i.tendered + a)) / original)) : 0;
  const accrued = roundHalfAway(i.accrued * (a / i.par));
  if (free < a + premium + accrued) return 'Independent cash insufficient';
  if (!secured(terms)) {
    const test = capacity(
      c,
      s,
      m,
      { entity: t.entity, amount: a + premium, internal: false },
      false,
      true,
      true,
      true,
    );
    // Redemption returns principal. The trial charges the full price to
    // common capital as a conservative floor for every capital ratio.
    const blocked = test.reasons.filter(
      (reason) => reason !== 'Accumulated deficit or insufficient retained earnings',
    );
    if (blocked.length || !cap.wellCapitalized || review?.payoutRestricted || !test.after)
      return 'Capital reduction denied';
  }
  book('note.interestPaid', c.roles.accruedInterestPayable, cash, accrued);
  i.accrued -= accrued;
  retire(c, s, m, i, a, premium);
  if (tender) i.tendered += a;
  if (market) i.purchased += a;
  return null;
}

export function settleInstruments(
  c: Catalog,
  s: GameState,
  m: number,
  hold: MonthHold,
  model: IndustryModel | null,
) {
  const f = s.bank.finance;
  if (openPeriod(s.bank.ledger) !== m || s.status !== 'active') throw Error('Outside instrument settlement');
  revalue(c, s, m);
  for (const i of f.issues) {
    service(c, s, m, i);
    if (i.retired !== null) continue;
    const { event } = entry(c, s, m, i.terms.entity, i.id);
    if (i.maturity === m + Q) event('Principal due in three months. No automatic refinancing.');
    if (
      secured(i.terms) &&
      (!s.bank.capital?.wellCapitalized ||
        !s.organization.parent?.review?.size.small ||
        i.par > s.bank.capital.tangibleEquity * c.config.instruments.advance)
    ) {
      event('Stock collateral or capital covenant impaired. Further draws unavailable.', true);
    }
  }
  for (const o of f.orders) {
    if (o.status !== 'pending') continue;
    if (o.filed === m)
      s.changes.push({
        month: m,
        area: 'corporate',
        mode: 'manual',
        kind: 'action',
        control: 'instrument',
        to: o.command.action,
        unit: 'text',
      });
    if (o.due !== m) continue;
    const p = proposal(o);
    const minute = s.governance.minutes.find(
      (v) => v.accepted && v.month === o.filed && v.proposal.terms === p.terms,
    );
    const error =
      minute && currentConsent(c, s, minute, p) ? execute(c, s, m, o, hold, model) : minute && supportShort(s, p) ? SHORT : 'Authority lapsed';
    o.status = error ? 'denied' : 'settled';
    o.reason = error ?? 'Non-objection and settlement';
    if (!error && minute) minute.effective = m;
    entry(c, s, m, o.command.entity, o.id).event(o.command.action + ' ' + o.status + '. ' + o.reason, !!error);
  }
  for (const i of f.issues)
    if (
      i.terms.kind === 'preferred' &&
      i.start < m &&
      i.retired === null &&
      (m - i.start) % Q === 0 &&
      i.declared !== m
    ) {
      i.skipped = m;
      entry(c, s, m, i.terms.entity, i.id).event('Preferred dividend skipped. Common declarations suspended.');
    }
  // A preferred distribution due on a reset date earns the OLD rate.
  for (const i of f.issues) reset(c, s, m, i);
}
export function financeView(c: Catalog, s: GameState) {
  const review = s.organization.parent?.review;
  const f = s.bank.finance;
  return structuredClone({
    ...f,
    issues: f.issues.map((i) => ({
      ...i,
      dividend: i.terms.kind === 'preferred' ? dividendDue(i) : null,
      available:
        i.terms.kind === 'line' &&
        i.retired === null &&
        s.status === 'active' &&
        s.bank.capital?.wellCapitalized &&
        review?.size.small &&
        !review.order &&
        !review.debt.late &&
        !debtDefault(f, 2)
          ? Math.max(
              0,
              Math.floor(
                Math.min(
                  i.quote.subscribed - i.par,
                  s.bank.capital.tangibleEquity * c.config.instruments.advance - i.par,
                  review.debt.headroom ?? 0,
                ),
              ),
            )
          : 0,
    })),
  });
}
export function projectedFinance(s: GameState) {
  const f = s.bank.finance;
  const month = openPeriod(s.bank.ledger) - 1;
  return {
    month,
    issues: f.issues
      .filter((i) => i.retired === null)
      .map(({ id, par, accrued, coupon, eligible, missed, skipped, nextReset, maturity }) => ({
        id,
        par,
        accrued,
        coupon,
        eligible,
        missed,
        skipped,
        nextReset,
        maturity,
      })),
    holdings: f.holdings.map(({ id, issuer, par, cost, mark, accrued }) => ({
      id,
      issuer,
      par,
      cost,
      mark,
      accrued,
    })),
    orders: f.orders.filter((o) => o.due === month).map(({ id, status, reason }) => ({ id, status, reason })),
    postings: f.postings.filter((p) => p.month === month),
    events: f.events.filter((e) => e.month === month),
  };
}
