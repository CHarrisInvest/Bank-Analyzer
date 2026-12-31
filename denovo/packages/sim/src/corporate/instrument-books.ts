import { groupConfig } from '@denovo/config';
import { debit, credit, post } from '../accounting/ledger';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR as Y, MONTHS_PER_QUARTER as Q } from '../core/time';
import type { GameState } from '../game/state';
import { parentCatalog } from './books';
import { junior, resetRate, tierTwo, type Contract, type Ticket } from './terms';

export function entry(c: Catalog, s: GameState, month: number, entity: 1 | 2, id: number) {
  const catalog = entity === 1 ? c : parentCatalog(c);
  const ledger = entity === 1 ? s.bank.ledger : s.organization.parent?.ledger;
  if (!ledger) throw Error('Missing legal issuer');
  const balance = (code: string) => ledgerBalance(catalog, ledger, code);
  const book = (source: string, dr: string, cr: string, value: number) => {
    if (!value) return;
    const amount = cents(Math.abs(value));
    if (value < 0) [dr, cr] = [cr, dr];
    post(catalog.chart, ledger, {
      period: month,
      phase: 'corporate',
      source,
      lines: [debit(dr, amount), credit(cr, amount)],
    });
    s.bank.finance.postings.push({ month, entity, id, source, debit: dr, credit: cr, amount });
  };
  function event(detail: string, red = false, service?: 'missed' | 'cured', rate?: number) {
    s.bank.finance.events.push({
      month,
      id,
      detail,
      ...(rate !== undefined ? { rate } : {}),
      ...(service ? { service } : {}),
    });
    s.alerts.push({
      month,
      kind: 'organization',
      severity: red ? 'red' : 'amber',
      policy: 'Instrument ' + id + '. ' + detail,
    });
  }
  return { book, balance, cash: c.roles.cash, event };
}
export const retained = (c: Catalog) => c.config.coa.closing.retainedEarnings;
const faceCode = (i: Contract) => (junior(i.terms) ? '2245' : groupConfig.parentDebt.code);
export function recognize(c: Catalog, s: GameState, m: number, i: Contract) {
  if (!junior(i.terms)) return;
  const eligible =
    i.missed !== null
      ? 0
      : tierTwo(i.par, i.terms.months, i.maturity === null ? null : i.maturity - m, c.config.instruments);
  entry(c, s, m, i.terms.entity, i.id).book('note.reclass', '2245', '2240', eligible - i.eligible);
  i.eligible = eligible;
}
export function originate(c: Catalog, s: GameState, m: number, o: Ticket) {
  const t = o.command,
    q = o.quote;
  if (!q || t.action !== 'issue') throw Error('Missing approved quote');
  const { book, cash } = entry(c, s, m, t.entity, o.id);
  const pref = t.kind === 'preferred';
  const par = t.kind === 'line' ? 0 : q.subscribed;
  const fees = q.underwriting + q.legal;
  const i: Contract = {
    id: o.id,
    terms: t,
    quote: q,
    start: m,
    maturity: t.months ? m + t.months : null,
    par,
    adjustment: pref ? fees : par - q.net,
    accrued: 0,
    coupon: q.coupon,
    nextReset: t.rate === 'fixed' ? null : m + (t.rate === 'floating' ? Q : c.config.instruments.reset),
    purchased: 0,
    tendered: 0,
    missed: null,
    retired: null,
    skipped: null,
    declared: null,
    eligible: 0,
  };
  if (pref) {
    book('preferred.issue', cash, '3130', par);
    book('preferred.cost', '3130', cash, fees);
  } else {
    book('note.borrowed', cash, faceCode(i), par);
    book('note.borrowed', '2246', cash, par - q.proceeds);
    book('note.borrowed', '2246', cash, fees);
  }
  s.bank.finance.issues.push(i);
  recognize(c, s, m, i);
}
export function retire(
  c: Catalog,
  s: GameState,
  m: number,
  i: Contract,
  amount: number,
  premium: number,
  closeLine = false,
) {
  const { book, cash } = entry(c, s, m, i.terms.entity, i.id);
  const full = amount === i.par && (i.terms.kind !== 'line' || closeLine);
  const allocation = full
    ? i.adjustment
    : i.terms.kind === 'line'
      ? 0
      : roundHalfAway(i.adjustment * (amount / i.par));
  i.par -= amount;
  i.adjustment -= allocation;
  if (full) i.retired = m;
  if (i.terms.kind === 'preferred') {
    book('preferred.retire', '3130', cash, amount - allocation);
    book('preferred.premium', retained(c), cash, premium + allocation);
  } else {
    recognize(c, s, m, i);
    book('note.repaid', faceCode(i), cash, amount);
    book('note.repaid', '5240', cash, premium);
    book('note.extinguish', '5240', '2246', allocation);
  }
}

/** What a debt of the company's costs it for a month: interest on what is owed, and the fee on what a line has undrawn. */
export function monthInterest(c: Catalog, i: Contract) {
  const fee = i.terms.kind === 'line' ? (i.quote.subscribed - i.par) * c.config.instruments.commitment : 0;
  return roundHalfAway((i.par * i.coupon + fee) / Y);
}
/** Charge the month just completed at its locked rate. Fix the next period
 * only after this coupon. Unpaid claims stay outstanding on their issuer. */
export function service(c: Catalog, s: GameState, m: number, i: Contract) {
  if (i.start >= m || i.retired !== null) return;
  const t = i.terms;
  const { book, balance, cash, event } = entry(c, s, m, t.entity, i.id);
  const due = (m - i.start) % Q === 0;
  if (t.kind !== 'preferred') {
    const end = i.maturity ?? Infinity;
    const payable = c.roles.accruedInterestPayable;
    const interest = monthInterest(c, i);
    book('note.interest', '5240', payable, interest);
    i.accrued += interest;
    // Allocate perpetual placement costs to the first optional call
    // horizon. The principal and its Tier 2 eligibility do not run off.
    const amort = roundHalfAway(
      i.adjustment / Math.max(1, (i.maturity ?? i.start + c.config.instruments.reset) - m + 1),
    );
    book('note.amortize', '5240', '2246', amort);
    i.adjustment -= amort;
    if (due || m >= end || i.missed !== null) {
      const claim = i.accrued + (m >= end ? i.par : 0);
      // The IDI's mandatory service precedes its funding waterfall.
      // The parent has no overdraft or claim on that waterfall.
      if (t.entity === 2 && balance(cash) < claim) {
        if (i.missed === null)
          event('Mandatory service missed. Interest and principal remain due.', true, 'missed');
        i.missed ??= m;
      } else {
        book('note.interestPaid', payable, cash, i.accrued);
        i.accrued = 0;
        if (i.missed !== null) event('Service arrears cleared.', false, 'cured');
        i.missed = null;
        if (m >= end) {
          retire(c, s, m, i, i.par, 0, true);
          event('Maturity settled.');
        }
      }
    }
    recognize(c, s, m, i);
  }
}
export function reset(c: Catalog, s: GameState, m: number, i: Contract) {
  if (i.nextReset === m && i.retired === null) {
    const t = i.terms;
    const { event } = entry(c, s, m, t.entity, i.id);
    i.coupon = resetRate(i, s.rates, c.config.instruments);
    i.nextReset += t.rate === 'reset' ? c.config.instruments.reset : Q;
    event('Contract reset to ' + (100 * i.coupon).toFixed(3) + '%.', false, undefined, i.coupon);
  }
}
