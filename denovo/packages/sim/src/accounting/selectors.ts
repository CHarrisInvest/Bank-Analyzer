/**
 * Read models over a ledger: the statements the UI shows (06_entities_accounting_reporting.md §3).
 * Amounts are cents in the sign a statement shows them; formatting is the UI's job.
 */
import type { AccountClass } from '@denovo/config';
import { cents, type Cents } from '../core/money';
import { isBalanceSheetClass, leafOf, naturalSign, type Account, type ChartOfAccounts } from './coa';
import { entriesBetween, isClosingEntry, OPENING_PERIOD, openPeriod, periodRecord, type Dimensions, type Ledger } from './ledger';

export interface StatementLine {
  readonly code: string;
  readonly name: string;
  /** 0 for a section heading, deeper for its sub-accounts. */
  readonly depth: number;
  readonly amount: Cents;
  /** False for a heading whose amount is the sum of the lines under it. */
  readonly leaf: boolean;
  readonly callReportLine?: string;
  readonly y9cLine?: string;
}

/** Statement lines of one class from leaf balances (debit-positive), in chart order. */
function linesOf(chart: ChartOfAccounts, accountClass: AccountClass, balances: ArrayLike<number>): StatementLine[] {
  const sign = naturalSign(accountClass);
  const amounts = new Array<number>(chart.accounts.length).fill(0);
  // Children follow their parents in the chart, so one backward pass rolls leaves up.
  for (let i = chart.accounts.length - 1; i >= 0; i--) {
    const account = chart.accounts[i] as Account;
    if (account.class !== accountClass) continue;
    if (account.leaf >= 0) amounts[i] = sign * (balances[account.leaf] as number);
    if (account.parent >= 0) amounts[account.parent] = (amounts[account.parent] as number) + (amounts[i] as number);
  }
  const lines: StatementLine[] = [];
  for (const account of chart.accounts) {
    if (account.class !== accountClass) continue;
    lines.push({
      code: account.code,
      name: account.name,
      depth: account.depth,
      amount: cents(amounts[account.index] as number),
      leaf: account.leaf >= 0,
      ...(account.callReport ? { callReportLine: account.callReport.line } : {}),
      ...(account.y9c ? { y9cLine: account.y9c.line } : {}),
    });
  }
  return lines;
}

// An outlook reads the same classes repeatedly over the last year. Resolve
// membership once per immutable chart, keeping the original summation order.
const members = new WeakMap<ChartOfAccounts, Map<AccountClass, number[]>>();
function classTotal(chart: ChartOfAccounts, accountClass: AccountClass, balances: ArrayLike<number>): Cents {
  const sign = naturalSign(accountClass);
  let total = 0;
  let classes = members.get(chart);
  if (!classes) {
    classes = new Map();
    for (const account of chart.leaves) {
      const indices = classes.get(account.class);
      if (indices) indices.push(account.leaf);
      else classes.set(account.class, [account.leaf]);
    }
    members.set(chart, classes);
  }
  for (const i of classes.get(accountClass) ?? []) total += sign * (balances[i] as number);
  return cents(total);
}

export interface BalanceSheet {
  /** The closed period shown, or the open period for a live view. */
  readonly period: number;
  readonly live: boolean;
  readonly assets: readonly StatementLine[];
  readonly liabilities: readonly StatementLine[];
  readonly equity: readonly StatementLine[];
  readonly totalAssets: Cents;
  readonly totalLiabilities: Cents;
  readonly totalEquity: Cents;
  /**
   * Income and OCI of the open period that have not been closed into equity yet. Zero for a
   * closed period. Total assets = total liabilities + total equity + this, always.
   */
  readonly unclosedEarnings: Cents;
}

/** Balance sheet at the end of a closed period, or of the ledger as it stands when `period` is omitted. */
export function balanceSheet(chart: ChartOfAccounts, ledger: Ledger, period?: number): BalanceSheet {
  const live = period === undefined;
  const balances = live ? ledger.balances : periodRecord(ledger, period).closing;
  let unclosed = 0;
  if (live) {
    for (const account of chart.leaves) if (!isBalanceSheetClass(account.class)) unclosed -= balances[account.leaf] as number;
  }
  return {
    period: live ? openPeriod(ledger) : period,
    live,
    assets: linesOf(chart, 'asset', balances),
    liabilities: linesOf(chart, 'liability', balances),
    equity: linesOf(chart, 'equity', balances),
    totalAssets: classTotal(chart, 'asset', balances),
    totalLiabilities: classTotal(chart, 'liability', balances),
    totalEquity: classTotal(chart, 'equity', balances),
    unclosedEarnings: cents(unclosed),
  };
}

/** Income and OCI leaf balances (debit-positive) summed over closed periods `from` to `to`. */
function activityBetween(chart: ChartOfAccounts, ledger: Ledger, from: number, to: number): Float64Array {
  if (from > to) throw new RangeError(`period range runs backwards: ${from} to ${to}`);
  const total = new Float64Array(chart.leaves.length);
  for (let period = from; period <= to; period++) {
    const activity = periodRecord(ledger, period).activity;
    for (let i = 0; i < total.length; i++) total[i] = (total[i] as number) + (activity[i] as number);
  }
  return total;
}

export interface IncomeStatement {
  readonly from: number;
  readonly to: number;
  readonly interestIncome: readonly StatementLine[];
  readonly interestExpense: readonly StatementLine[];
  readonly provision: readonly StatementLine[];
  readonly noninterestIncome: readonly StatementLine[];
  readonly securitiesGains: readonly StatementLine[];
  readonly noninterestExpense: readonly StatementLine[];
  readonly incomeTax: readonly StatementLine[];
  readonly otherComprehensiveIncome: readonly StatementLine[];
  readonly totals: {
    readonly interestIncome: Cents;
    readonly interestExpense: Cents;
    readonly netInterestIncome: Cents;
    readonly provision: Cents;
    readonly noninterestIncome: Cents;
    readonly securitiesGains: Cents;
    readonly noninterestExpense: Cents;
    readonly pretaxIncome: Cents;
    readonly incomeTax: Cents;
    readonly netIncome: Cents;
    readonly otherComprehensiveIncome: Cents;
    readonly comprehensiveIncome: Cents;
  };
}

/** The same signed totals for monthly reporting and statements, without building display rows. */
export function incomeTotals(chart: ChartOfAccounts, activity: ArrayLike<number>): IncomeStatement['totals'] {
  const total = (c: AccountClass) => classTotal(chart, c, activity);
  const interestIncome = total('interestIncome');
  const interestExpense = total('interestExpense');
  const netInterestIncome = cents(interestIncome - interestExpense);
  const provision = total('provision');
  const noninterestIncome = total('noninterestIncome');
  const securitiesGains = total('securitiesGains');
  const noninterestExpense = total('noninterestExpense');
  const pretaxIncome = cents(netInterestIncome - provision + noninterestIncome + securitiesGains - noninterestExpense);
  const incomeTax = total('incomeTax');
  const netIncome = cents(pretaxIncome - incomeTax);
  const otherComprehensiveIncome = total('oci');
  return {
    interestIncome,
    interestExpense,
    netInterestIncome,
    provision,
    noninterestIncome,
    securitiesGains,
    noninterestExpense,
    pretaxIncome,
    incomeTax,
    netIncome,
    otherComprehensiveIncome,
    comprehensiveIncome: cents(netIncome + otherComprehensiveIncome),
  };
}

/** Income statement for closed periods `from` to `to` inclusive (one month, a quarter, a year to date). */
export function incomeStatement(chart: ChartOfAccounts, ledger: Ledger, from: number, to: number): IncomeStatement {
  const activity = activityBetween(chart, ledger, from, to);
  return {
    from,
    to,
    interestIncome: linesOf(chart, 'interestIncome', activity),
    interestExpense: linesOf(chart, 'interestExpense', activity),
    provision: linesOf(chart, 'provision', activity),
    noninterestIncome: linesOf(chart, 'noninterestIncome', activity),
    securitiesGains: linesOf(chart, 'securitiesGains', activity),
    noninterestExpense: linesOf(chart, 'noninterestExpense', activity),
    incomeTax: linesOf(chart, 'incomeTax', activity),
    otherComprehensiveIncome: linesOf(chart, 'oci', activity),
    totals: incomeTotals(chart, activity),
  };
}

export interface EquityRollForwardRow {
  /** "begin", "netIncome", "otherComprehensiveIncome", "end", or the source of a direct equity entry such as "corporate.dividends". */
  readonly key: string;
  /** One amount per equity account, in the order of `accounts`. */
  readonly amounts: readonly Cents[];
  readonly total: Cents;
}

export interface EquityRollForward {
  readonly from: number;
  readonly to: number;
  /** The equity leaf accounts, as columns. */
  readonly accounts: readonly { readonly code: string; readonly name: string }[];
  /** Begin, net income, OCI, one row per source of direct equity entries (in order of first posting), end. */
  readonly rows: readonly EquityRollForwardRow[];
}

/**
 * Statement of changes in equity for closed periods `from` to `to` (`from` after the opening
 * period). Every row but the last adds up to the last, column by column.
 */
export function equityRollForward(chart: ChartOfAccounts, ledger: Ledger, from: number, to: number): EquityRollForward {
  if (from <= OPENING_PERIOD) throw new RangeError('the equity roll-forward starts after the opening period');
  if (from > to) throw new RangeError(`period range runs backwards: ${from} to ${to}`);
  const equity = chart.leaves.filter((a) => a.class === 'equity');
  const column = new Map(equity.map((a, i) => [a.leaf, i] as const));
  const begin = periodRecord(ledger, from - 1).closing;
  const end = periodRecord(ledger, to).closing;

  const row = () => new Array<number>(equity.length).fill(0);
  const netIncome = row();
  const oci = row();
  const direct: { key: string; amounts: number[] }[] = [];
  const retained = column.get(chart.retainedEarnings) as number;
  const accumulated = column.get(chart.aoci) as number;
  for (let period = from; period <= to; period++) {
    const record = periodRecord(ledger, period);
    netIncome[retained] = (netIncome[retained] as number) + record.netIncome;
    oci[accumulated] = (oci[accumulated] as number) + record.otherComprehensiveIncome;
    for (const move of record.equityMoves) {
      const c = column.get(move.account);
      if (c === undefined) continue;
      let found = direct.find((d) => d.key === move.source);
      if (!found) direct.push((found = { key: move.source, amounts: row() }));
      found.amounts[c] = (found.amounts[c] as number) + move.amount;
    }
  }
  const make = (key: string, amounts: number[]): EquityRollForwardRow => ({
    key,
    amounts: amounts.map((a) => cents(a)),
    total: cents(amounts.reduce((a, b) => a + b, 0)),
  });
  return {
    from,
    to,
    accounts: equity.map((a) => ({ code: a.code, name: a.name })),
    rows: [
      make('begin', equity.map((a) => -(begin[a.leaf] as number))),
      make('netIncome', netIncome),
      make('otherComprehensiveIncome', oci),
      ...direct.map((d) => make(d.key, d.amounts)),
      make('end', equity.map((a) => -(end[a.leaf] as number))),
    ],
  };
}

export interface ReportLineAmount {
  /** Schedule and line, e.g. "RC 4.b". */
  readonly line: string;
  readonly amount: Cents;
  readonly mdrm: readonly string[];
}

/**
 * Ledger amounts by call report or Y-9C line: balance sheet lines at the end of `to`, income
 * lines for `from` to `to` (a call report shows income year to date). Lines appear in chart order.
 */
export function reportLines(chart: ChartOfAccounts, ledger: Ledger, form: 'callReport' | 'y9c', from: number, to: number): ReportLineAmount[] {
  const closing = periodRecord(ledger, to).closing;
  const activity = activityBetween(chart, ledger, Math.max(from, OPENING_PERIOD), to);
  const lines: { line: string; amount: number; mdrm: string[] }[] = [];
  for (const account of chart.leaves) {
    const ref = account[form];
    if (!ref) continue;
    const source = isBalanceSheetClass(account.class) ? closing : activity;
    const amount = naturalSign(account.class) * (source[account.leaf] as number);
    let entry = lines.find((l) => l.line === ref.line);
    if (!entry) lines.push((entry = { line: ref.line, amount: 0, mdrm: [] }));
    entry.amount += amount;
    for (const code of ref.mdrm ?? []) if (!entry.mdrm.includes(code)) entry.mdrm.push(code);
  }
  return lines.map((l) => ({ line: l.line, amount: cents(l.amount), mdrm: l.mdrm }));
}

export interface PostingView {
  readonly entryId: number;
  readonly period: number;
  readonly phase: string;
  readonly source: string;
  readonly memo?: string;
  /** In the account's statement sign: an increase is positive. */
  readonly amount: Cents;
  readonly dims?: Dimensions;
}

/** The postings behind one account for periods `from` to `to`: the drill-down from a statement line. */
export function postingsOf(chart: ChartOfAccounts, ledger: Ledger, accountCode: string, from: number, to: number): PostingView[] {
  const leaf = leafOf(chart, accountCode);
  const sign = naturalSign((chart.leaves[leaf] as Account).class);
  const views: PostingView[] = [];
  for (const entry of entriesBetween(ledger, from, to)) {
    if (isClosingEntry(entry)) continue;
    for (const line of entry.lines) {
      if (line.account !== leaf) continue;
      views.push({
        entryId: entry.id,
        period: entry.period,
        phase: entry.phase,
        source: entry.source,
        ...(entry.memo ? { memo: entry.memo } : {}),
        amount: cents(sign * line.amount),
        ...(line.dims ? { dims: line.dims } : {}),
      });
    }
  }
  return views;
}
