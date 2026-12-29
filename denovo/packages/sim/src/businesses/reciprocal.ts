import type { Respondent, Interbank } from './correspondent';
import type { ServiceClose } from './service';
import type { Catalog } from '../bank/catalog';
import { entriesBetween, journalFrom, type Ledger } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';

export interface Ticket {
  id: number;
  opening: Respondent;
  credit: number;
  requested: number;
  repayment: number;
  withdrawal: number;
  deposit: number;
  returned: number;
  placed: number;
  defaulted: boolean;
  receipt: number;
  placementReceipt: number;
  coupon: number;
  collected: number;
  receivedInterest: number;
  facility: number;
  discharge: number;
}

// Respondent perspective. Start with dated opening contracts and individual
// gross tickets, never the player's net cash, ending totals or RWA.
export function reciprocal(tape: Ticket[], rate: number, lending: number, placement: number,
  service: number, month: number, closing: Respondent[]) {
  let asset = 0, deposit = 0, borrowing = 0, commitment = 0, cash = 0, receivable = 0,
    pending = 0, interestPaid = 0, interestDue = 0, written = 0, charged = 0, recovered = 0,
    placementRecovered = 0, before = 0, after = 0, expense = 0, payable = 0, recall = 0, estate = 0;
  for (const f of tape) {
    const o = f.opening, end = closing.find(v => v.id === f.id);
    const balance = o.dueTo + f.deposit - f.withdrawal;
    const placed = o.dueFrom + f.placed - f.returned - (f.defaulted ? o.dueFrom : 0);
    const loan = o.drawn + f.credit - f.repayment - (f.defaulted ? o.drawn : 0);
    const wait = o.pending + f.requested - f.credit - f.discharge;
    const limit = f.facility || (f.defaulted || o.failed || month >= o.expires ? loan + wait : o.limit);
    before += o.dueTo; after += balance;
    const cumulative = Math.round((before * rate + after * rate) * (1 / 12 / 2));
    const accrual = o.accrued + cumulative - expense - f.coupon;
    expense = cumulative;
    const coming = Math.round(loan * lending / 12);
    // What it stopped paying is owed in full until it pays, and is due for as long as it has not failed.
    const missed = f.defaulted || o.failed ? 0 : (o.missed ?? 0) + (end?.nonaccrual ? o.loanDue + coming : 0);
    const caught = f.collected ? missed : 0;
    const due = (end?.nonaccrual || f.defaulted ? 0 : o.loanDue + coming) + caught - f.collected;
    const coupon = (f.defaulted ? 0 : o.placementDue + Math.round(placed * placement / 12)) - f.receivedInterest;
    if (f.id !== o.id || balance !== (end?.dueTo ?? 0) || placed !== (end?.dueFrom ?? 0) || loan !== (end?.drawn ?? 0) ||
      wait !== (end?.pending ?? 0) || limit !== (end?.limit ?? 0) || accrual !== (end?.accrued ?? 0) ||
      coupon !== (end?.placementDue ?? 0) || due !== (end?.loanDue ?? 0) || missed - caught !== (end?.missed ?? 0) ||
      (o.placementClaim + (f.defaulted ? o.dueFrom : 0) - f.placementReceipt) !== (end?.placementClaim ?? 0) ||
      (o.claim + (f.defaulted ? o.drawn : 0) - f.receipt) !== (end?.claim ?? 0) ||
      Math.min(wait, balance, placed, loan, limit - loan - wait, coupon, due, accrual) < 0)
      throw Error('Unreconciled respondent ' + f.id);
    asset += balance;
    deposit += placed;
    borrowing += loan;
    commitment += limit - loan;
    pending += wait;
    receivable += accrual;
    interestDue += due + coupon;
    interestPaid += f.coupon;
    if (!end?.active) payable += balance;
    if (end?.failed) estate += balance + accrual;
    if (end?.recall) recall += placed;
    if (f.defaulted) { written += o.dueFrom; charged += o.drawn; }
    recovered += f.receipt;
    placementRecovered += f.placementReceipt;
    cash += f.withdrawal + f.placed + f.credit - f.deposit - f.returned - f.repayment - f.collected - f.receivedInterest - f.receipt - f.placementReceipt;
  }
  return {
    asset, deposit, borrowing, commitment, pending, receivable, interestDue, expense,
    payable, estate, recall, written, charged, recovered, placementRecovered, cash, service, settled: cash + interestPaid - service
  };
}

export function mismatched(x: Interbank, month: number, prior?: Respondent[]) {
  // Test authorizations separately from the cash identity. Even a
  // balanced pair of statements cannot release an interrupted payment.
  const ids = new Set<number>();
  let sent = 0, unpaid = 0, accepted = 0, released = 0, availability = 0, restricted = 0;
  for (const f of x.tape) {
    const o = f.opening, end = x.banks.find(v => v.id === f.id);
    const notice = x.input.orders.notices.find(n => n.id === f.id);
    const failed = x.input.defaults.includes(f.id) || notice?.status === 'failed';
    const held = x.input.disrupted || notice?.status === 'blocked' ||
      (o.hold && notice?.status !== 'released' && notice?.status !== 'current');
    const call = !!o.dueFrom && (o.recall || x.input.orders.recall || !end?.active);
    if (prior) {
      const last = prior.find(r => r.id === f.id);
      if (last ? f.deposit || JSON.stringify(last) !== JSON.stringify(o) :
        !f.deposit || o.dueTo || o.dueFrom || o.drawn || o.limit || o.accrued || o.loanDue || o.placementDue || o.pending) return true;
    }
    if (end) {
      if (end.blocked !== held || end.recall !== (call && end.dueFrom > 0) ||
          end.failed !== (o.failed || failed)) return true;
      if (held) restricted += end.drawn + end.dueFrom;
      else if (!end.watch && !end.late && !end.nonaccrual) availability += end.dueFrom;
    }
    if (ids.has(f.id) || failed !== f.defaulted ||
      (held && (f.withdrawal || f.credit || f.collected || f.coupon || f.returned || f.repayment || f.receivedInterest)) ||
      (f.returned && (!call || failed || (end?.watch && notice?.returned !== f.returned))) ||
      (f.facility && (!x.input.renew || x.input.run || !end?.active)) ||
      (notice?.status === 'draw' && f.requested !== o.limit - o.drawn - o.pending) ||
      (f.discharge && (notice?.status !== 'discharge' || !notice.verified)) ||
      (f.placementReceipt && (notice?.status !== 'placementReceipt' || !notice.verified || f.placementReceipt !== notice.receipt)) ||
      (f.receipt && (notice?.status !== 'receipt' || !notice.verified || f.receipt !== notice.receipt))) return true;
    ids.add(f.id);
    sent += f.withdrawal + f.credit + f.coupon + f.placed;
    accepted += f.requested;
    released += f.discharge;
    if (!held) unpaid += o.accrued - f.coupon + (end?.active ? 0 : o.dueTo - f.withdrawal) + (end?.failed ? 0 : end?.pending ?? 0);
  }
  if (prior?.some(v => !ids.has(v.id)) || availability !== x.available || restricted !== x.blocked ||
    x.banks.some(v => !ids.has(v.id)) || sent > x.input.settlement || unpaid !== x.shortfall ||
    accepted !== x.accepted || released !== x.discharged || x.earmarked !== x.pending + x.accrued + x.payable) return true;
  const m = reciprocal(x.tape, x.rate, x.lending, x.placement, x.fees, month, x.banks);
  return JSON.stringify(m) !== JSON.stringify(x.mirror) || m.asset !== x.dueTo || m.deposit !== x.dueFrom ||
    m.borrowing !== x.drawn || m.commitment !== x.unused || m.pending !== x.pending ||
    m.expense !== x.expense || m.receivable !== x.accrued || m.interestDue !== x.loanDue + x.placementDue ||
    m.payable !== x.payable || m.estate !== x.estate || m.recall !== x.recalled || m.written !== x.written ||
    m.charged !== x.charged || m.recovered !== x.recovered || m.placementRecovered !== x.placementRecovered || m.cash + x.net !== 0 || m.settled + x.settled !== 0;
}

// Reconcile gross legs while journal evidence is retained. Historical
// closes also have the contract roll, activity and closing account tests.
export function journalMismatch(c: Catalog, ledger: Ledger, id: number, h: ServiceClose) {
  const x = h.interbank;
  if (!x || h.month < journalFrom(ledger)) return false;
  const lines = entriesBetween(ledger, h.month, h.month).flatMap(e => e.lines);
  const own = lines.filter(l => l.dims?.line === 'business.' + id);
  const sum = (code: string, sign = 0) => own.reduce((v, l) => v + (l.account === leafOf(c.chart, code) && (!sign || Math.sign(l.amount) === sign) ? l.amount : 0), 0);
  const flows = lines.filter(l => l.dims?.product === 'correspondent_due_to');
  const amount = (kind: string) => flows.reduce((n, l) => n + (l.dims?.kind === kind &&
    l.account === leafOf(c.chart, kind === 'opened' || kind === 'withdrawn' ? '2175' : c.roles.cash) ? l.amount : 0), 0);
  const cost = h.payroll + h.severance + h.payout + x.cost + h.termination + h.fixed + h.unitCost + h.step + h.shared;
  return sum(c.roles.provision) !== x.written - x.placementRecovered ||
    sum(c.roles.accruedInterestReceivable) !== x.earned + x.interest - x.loanCash - x.placementCash ||
    amount('incoming') !== x.received || amount('outgoing') !== -x.withdrawn || amount('coupon') !== -x.paidExpense ||
    lines.reduce((v, l) => v + (l.dims?.product === 'loans_to_depositories' && l.dims.kind === 'receipt' ? l.amount : 0), 0) !== x.recovered ||
    amount('opened') !== -x.received || amount('withdrawn') !== x.withdrawn ||
    sum('1475', 1) !== x.draw || sum('1475', -1) !== -x.paid || sum('1130', 1) !== x.placed ||
    sum('1130', -1) !== -x.returned - x.written || sum('4215') !== -x.earned || sum('4140') !== -x.interest ||
    sum(c.config.authority.books.pickup) !== -x.fees || sum(c.roles.cash, 1) !== x.paid + x.returned + x.placementRecovered + x.placementCash + x.loanCash + x.fees ||
    sum(c.roles.cash, -1) !== -x.draw - x.placed - cost ||
    lines.reduce((v, l) => v + (l.dims?.product === 'loans_to_depositories' && l.dims.kind === 'chargedOff' ? l.amount : 0), 0) !== -x.charged;
}
