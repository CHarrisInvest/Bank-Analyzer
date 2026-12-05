/**
 * Double-entry ledger for one legal entity, in integer cents (06_entities_accounting_reporting.md §2).
 *
 * Balances are stored debit-positive, one per leaf account, so a sound ledger always sums to
 * zero. Postings go to the open period; `closePeriod` moves the period's income and other
 * comprehensive income into equity, records the period, and opens the next one. After a close
 * the income accounts are zero and assets equal liabilities plus equity exactly.
 */
import { cents, type Cents } from '../core/money';
import type { PhaseId } from '../core/tick';
import { isBalanceSheetClass, leafOf, type ChartOfAccounts } from './coa';

/** The period before the first month: the opening balance sheet (capital raise, pre-opening costs). */
export const OPENING_PERIOD = -1;

export type Dimensions = Readonly<Record<string, string | number>>;

export interface JournalLine {
  /** Leaf position of the account. */
  readonly account: number;
  /** Debit positive, credit negative. */
  readonly amount: Cents;
  /** Memo attributes: product, segment, county, cohort and so on. */
  readonly dims?: Dimensions;
}

export interface JournalEntry {
  readonly id: number;
  /** Month index, or OPENING_PERIOD. */
  readonly period: number;
  readonly phase: PhaseId | 'opening' | 'close';
  /** What produced the entry, e.g. "originations.loans". Groups direct equity entries in the roll-forward. */
  readonly source: string;
  readonly memo?: string;
  readonly lines: readonly JournalLine[];
}

export interface PeriodRecord {
  readonly period: number;
  /** Every leaf balance after the close, debit-positive. */
  readonly closing: Float64Array;
  /** Income and OCI leaf balances just before the close, debit-positive; zero for balance sheet accounts. */
  readonly activity: Float64Array;
  readonly netIncome: Cents;
  readonly otherComprehensiveIncome: Cents;
  /** Position in the journal of the period's first entry. */
  readonly journalStart: number;
}

export interface Ledger {
  balances: Float64Array;
  journal: JournalEntry[];
  /** Closed periods in order; the first is OPENING_PERIOD. */
  periods: PeriodRecord[];
}

export class LedgerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LedgerError';
  }
}

export interface PostingLine {
  /** Account code. */
  readonly account: string;
  readonly debit?: Cents;
  readonly credit?: Cents;
  readonly dims?: Dimensions;
}

export interface Posting {
  readonly period: number;
  readonly phase: PhaseId | 'opening';
  readonly source: string;
  readonly memo?: string;
  readonly lines: readonly PostingLine[];
}

export function debit(account: string, amount: Cents, dims?: Dimensions): PostingLine {
  return dims ? { account, debit: amount, dims } : { account, debit: amount };
}

export function credit(account: string, amount: Cents, dims?: Dimensions): PostingLine {
  return dims ? { account, credit: amount, dims } : { account, credit: amount };
}

export function createLedger(chart: ChartOfAccounts): Ledger {
  return { balances: new Float64Array(chart.leaves.length), journal: [], periods: [] };
}

/** The period that postings currently go to. */
export function openPeriod(ledger: Ledger): number {
  return OPENING_PERIOD + ledger.periods.length;
}

function append(ledger: Ledger, entry: JournalEntry): void {
  for (const line of entry.lines) {
    ledger.balances[line.account] = cents((ledger.balances[line.account] as number) + line.amount);
  }
  ledger.journal.push(entry);
}

/**
 * Records a balanced entry in the open period. Lines of zero are dropped, and an entry with
 * nothing left is not recorded (returns null). Throws if the entry does not balance, names an
 * account that cannot be posted to, carries a negative or fractional amount, or is dated to a
 * period that is not open.
 */
export function post(chart: ChartOfAccounts, ledger: Ledger, posting: Posting): JournalEntry | null {
  if (posting.period !== openPeriod(ledger)) {
    throw new LedgerError(`${posting.source}: posting to period ${posting.period}, but the open period is ${openPeriod(ledger)}`);
  }
  const lines: JournalLine[] = [];
  let total = 0;
  for (const line of posting.lines) {
    const hasDebit = line.debit !== undefined;
    if (hasDebit === (line.credit !== undefined)) {
      throw new LedgerError(`${posting.source}: a line on ${line.account} needs exactly one of debit and credit`);
    }
    const magnitude = (hasDebit ? line.debit : line.credit) as number;
    if (!Number.isSafeInteger(magnitude) || magnitude < 0) {
      throw new LedgerError(`${posting.source}: amount on ${line.account} must be a non-negative whole number of cents, got ${magnitude}`);
    }
    if (magnitude === 0) continue;
    const amount = cents(hasDebit ? magnitude : -magnitude);
    total += amount;
    const account = leafOf(chart, line.account);
    lines.push(line.dims ? { account, amount, dims: line.dims } : { account, amount });
  }
  if (total !== 0) {
    throw new LedgerError(`${posting.source}: entry does not balance; debits exceed credits by ${total} cents`);
  }
  if (lines.length === 0) return null;
  const entry: JournalEntry = {
    id: ledger.journal.length,
    period: posting.period,
    phase: posting.phase,
    source: posting.source,
    ...(posting.memo ? { memo: posting.memo } : {}),
    lines,
  };
  append(ledger, entry);
  return entry;
}

export const CLOSE_NET_INCOME = 'close.netIncome';
export const CLOSE_OCI = 'close.otherComprehensiveIncome';

/** True for the entries `closePeriod` writes, which statement drill-downs leave out. */
export function isClosingEntry(entry: JournalEntry): boolean {
  return entry.phase === 'close';
}

/**
 * Closes the open period: income accounts into retained earnings, other comprehensive income
 * into accumulated OCI. Returns the period's record.
 */
export function closePeriod(chart: ChartOfAccounts, ledger: Ledger): PeriodRecord {
  const period = openPeriod(ledger);
  const activity = new Float64Array(chart.leaves.length);
  const incomeLines: JournalLine[] = [];
  const ociLines: JournalLine[] = [];
  let incomeDebits = 0;
  let ociDebits = 0;
  for (const account of chart.leaves) {
    if (isBalanceSheetClass(account.class)) continue;
    const balance = ledger.balances[account.leaf] as number;
    if (balance === 0) continue;
    activity[account.leaf] = balance;
    const reversal: JournalLine = { account: account.leaf, amount: cents(-balance) };
    if (account.class === 'oci') {
      ociLines.push(reversal);
      ociDebits += balance;
    } else {
      incomeLines.push(reversal);
      incomeDebits += balance;
    }
  }
  // A net debit in the income accounts is a loss: it is debited to retained earnings.
  const journalStart = firstEntryOf(ledger, period);
  if (incomeLines.length > 0) {
    if (incomeDebits !== 0) incomeLines.push({ account: chart.retainedEarnings, amount: cents(incomeDebits) });
    append(ledger, { id: ledger.journal.length, period, phase: 'close', source: CLOSE_NET_INCOME, lines: incomeLines });
  }
  if (ociLines.length > 0) {
    if (ociDebits !== 0) ociLines.push({ account: chart.aoci, amount: cents(ociDebits) });
    append(ledger, { id: ledger.journal.length, period, phase: 'close', source: CLOSE_OCI, lines: ociLines });
  }
  const record: PeriodRecord = {
    period,
    closing: Float64Array.from(ledger.balances),
    activity,
    netIncome: cents(-incomeDebits),
    otherComprehensiveIncome: cents(-ociDebits),
    journalStart,
  };
  ledger.periods.push(record);
  return record;
}

/** Position in the journal of the first entry of `period` (the journal's length if there is none yet). */
function firstEntryOf(ledger: Ledger, period: number): number {
  // The journal is in period order, because postings only ever go to the open period.
  let lo = 0;
  let hi = ledger.journal.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if ((ledger.journal[mid] as JournalEntry).period < period) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The record of a closed period; throws if it has not been closed. */
export function periodRecord(ledger: Ledger, period: number): PeriodRecord {
  const record = ledger.periods[period - OPENING_PERIOD];
  if (!record) throw new LedgerError(`period ${period} has not been closed`);
  return record;
}

/** Journal entries of periods `from` to `to` inclusive, in posting order. */
export function entriesBetween(ledger: Ledger, from: number, to: number): readonly JournalEntry[] {
  return ledger.journal.slice(firstEntryOf(ledger, from), firstEntryOf(ledger, to + 1));
}
