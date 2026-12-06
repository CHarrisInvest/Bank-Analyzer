/**
 * The player bank's deposits, in integer cents: one balance per product, with certificates of
 * deposit also laid out on a ladder by the month they come due (08_deposits_funding_liquidity.md
 * §1, §4). Every change posts to the ledger in the same call.
 *
 * Month order: beginDepositMonth, applyDepositFlows, accrueDepositInterest.
 *
 * Interest is owed on the average of the balances at the start and end of the month. For
 * certificates the start is taken before those that come due are renewed or paid out, so a
 * certificate is paid half a month in the month it opens and half in the month it comes due: its
 * term in months, in all.
 */
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createLadderGrid, ladderTotals, matureLadders, placeOnLadder, type LadderGrid } from '../kernels/ladder-grid';
import { accrueOnAverage } from '../kernels/loan-kernels';
import type { Catalog } from './catalog';

export interface DepositBook {
  /** Balance by product, cents. For a time deposit this is the total of its ladder. */
  balance: Float64Array;
  /** The rate the bank offers on each product: paid on the whole balance, or locked in by new certificates. */
  rate: Float64Array;
  /** Certificates by month due; ladder products are the catalog's time deposits. */
  ladder: LadderGrid;
  /** Interest owed but not yet paid, by product, cents. */
  accrued: Float64Array;
  /** Balance × rate by product at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's figures by product, cents. */
  matured: Float64Array;
  renewed: Float64Array;
  inflow: Float64Array;
  outflow: Float64Array;
  interest: Float64Array;
  /** Working arrays. */
  weightedEnd: Float64Array;
  ladderBalance: Float64Array;
  ladderWeighted: Float64Array;
}

export function createDepositBook(catalog: Catalog): DepositBook {
  const perProduct = () => new Float64Array(catalog.deposits.length);
  const months = catalog.timeDeposits.map((i) => catalog.deposits[i]?.termMonths ?? 1);
  const perLadder = () => new Float64Array(Math.max(1, months.length));
  return {
    balance: perProduct(),
    rate: perProduct(),
    ladder: createLadderGrid(1, months.length > 0 ? months : [1], true),
    accrued: perProduct(),
    weightedBegin: perProduct(),
    matured: perProduct(),
    renewed: perProduct(),
    inflow: perProduct(),
    outflow: perProduct(),
    interest: perProduct(),
    weightedEnd: perProduct(),
    ladderBalance: perLadder(),
    ladderWeighted: perLadder(),
  };
}

/** Balance × rate by product: the offered rate for accounts without a term, each certificate's own rate for the rest. */
function weighted(catalog: Catalog, book: DepositBook, out: Float64Array): void {
  ladderTotals(book.ladder, book.ladderBalance, book.ladderWeighted);
  catalog.deposits.forEach((p, i) => {
    const ladder = catalog.ladderOf[i] as number;
    if (ladder >= 0) out[i] = book.ladderWeighted[ladder] as number;
    else out[i] = p.type === 'nib' ? 0 : (book.balance[i] as number) * (book.rate[i] as number);
  });
}

/**
 * Start of the month. Last month's interest is paid: credited to the account for deposits
 * without a term, paid out in cash on certificates. Certificates that come due either renew for
 * the same term at today's rate (`renewalShare`, by product) or are paid out.
 * Set `book.rate` for the month before calling.
 */
export function beginDepositMonth(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, renewalShare: Float64Array): void {
  catalog.deposits.forEach((p, i) => {
    const offered = book.rate[i] as number;
    if (!(offered >= 0 && offered <= 1)) throw new RangeError(`${p.id}: offered rate must be between 0 and 1, got ${offered}`);
  });
  const paid: PostingLine[] = [];
  let owed = 0;
  let paidInCash = 0;
  catalog.deposits.forEach((p, i) => {
    const interest = book.accrued[i] as number;
    if (interest === 0) return;
    owed += interest;
    if ((catalog.ladderOf[i] as number) >= 0) {
      paidInCash += interest;
    } else {
      book.balance[i] = (book.balance[i] as number) + interest;
      paid.push(credit(p.ledger.balance, cents(interest), { product: p.id, kind: 'interestCredited' }));
    }
  });
  paid.push(debit(catalog.roles.accruedInterestPayable, cents(owed)), credit(catalog.roles.cash, cents(paidInCash)));
  post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.interestPaid', lines: paid });
  book.accrued.fill(0);
  book.matured.fill(0);
  book.renewed.fill(0);
  book.inflow.fill(0);
  book.outflow.fill(0);
  book.interest.fill(0);

  // The month's opening balances: accounts without a term after their interest is credited,
  // certificates before those that come due are renewed or paid out.
  weighted(catalog, book, book.weightedBegin);

  if (catalog.timeDeposits.length > 0) {
    matureLadders(book.ladder, book.ladderBalance, book.ladderWeighted);
    const lines: PostingLine[] = [];
    let paidOut = 0;
    catalog.timeDeposits.forEach((i, ladder) => {
      const p = catalog.deposits[i];
      const due = book.ladderBalance[ladder] as number;
      if (!p || due === 0) return;
      const share = Math.min(1, Math.max(0, renewalShare[i] as number));
      const renewed = roundHalfAway(due * share);
      const leaving = due - renewed;
      placeOnLadder(book.ladder, 0, ladder, p.termMonths as number, renewed, book.rate[i] as number);
      book.matured[i] = due;
      book.renewed[i] = renewed;
      book.balance[i] = (book.balance[i] as number) - leaving;
      if (leaving > 0) lines.push(debit(p.ledger.balance, cents(leaving), { product: p.id, kind: 'matured' }));
      paidOut += leaving;
    });
    lines.push(credit(catalog.roles.cash, cents(paidOut)));
    post(catalog.chart, ledger, { period, phase: 'runoff', source: 'deposits.certificatesPaidOut', lines });
  }
}

/**
 * The month's new money and withdrawals by product, in cents. Withdrawals stop at the balance.
 * New certificate money starts a certificate at today's rate; certificates are not withdrawn
 * before they come due.
 */
export function applyDepositFlows(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number, inflow: Float64Array, outflow: Float64Array): void {
  const lines: PostingLine[] = [];
  let net = 0;
  catalog.deposits.forEach((p, i) => {
    const added = inflow[i] as number;
    const ladder = catalog.ladderOf[i] as number;
    const removed = ladder >= 0 ? 0 : Math.min(outflow[i] as number, book.balance[i] as number);
    if (!Number.isSafeInteger(added) || added < 0 || !Number.isSafeInteger(removed) || removed < 0) {
      throw new RangeError(`deposit flows for ${p.id} must be non-negative whole numbers of cents, got +${added} −${outflow[i]}`);
    }
    if (ladder >= 0) placeOnLadder(book.ladder, 0, ladder, p.termMonths as number, added, book.rate[i] as number);
    book.balance[i] = (book.balance[i] as number) + added - removed;
    book.inflow[i] = added;
    book.outflow[i] = removed;
    if (added > 0) lines.push(credit(p.ledger.balance, cents(added), { product: p.id, kind: 'opened' }));
    if (removed > 0) lines.push(debit(p.ledger.balance, cents(removed), { product: p.id, kind: 'withdrawn' }));
    net += added - removed;
  });
  lines.push(net >= 0 ? debit(catalog.roles.cash, cents(net)) : credit(catalog.roles.cash, cents(-net)));
  post(catalog.chart, ledger, { period, phase: 'clearing', source: 'deposits.flows', lines });
}

/** Interest for the month on the average of opening and closing balances. */
export function accrueDepositInterest(catalog: Catalog, book: DepositBook, ledger: Ledger, period: number): void {
  weighted(catalog, book, book.weightedEnd);
  accrueOnAverage(book.weightedBegin, book.weightedEnd, 1, MONTHS_PER_YEAR, true, book.interest);
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.deposits.forEach((p, i) => {
    const interest = book.interest[i] as number;
    if (interest === 0 || !p.ledger.interestExpense) return;
    book.accrued[i] = (book.accrued[i] as number) + interest;
    lines.push(debit(p.ledger.interestExpense, cents(interest), { product: p.id }));
    total += interest;
  });
  lines.push(credit(catalog.roles.accruedInterestPayable, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'accrual', source: 'deposits.interestAccrued', lines });
}
