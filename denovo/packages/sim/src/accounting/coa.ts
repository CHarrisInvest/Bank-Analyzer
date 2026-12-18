/**
 * The chart of accounts as the engine uses it: the config's flat list resolved into a tree, with
 * leaves numbered for the ledger's balance array (06_entities_accounting_reporting.md §2.1).
 */
import { parentCode, type AccountClass, type CoaConfig } from '@denovo/config';

export interface ReportLine {
  readonly line: string;
  readonly detail?: string | undefined;
  readonly mdrm?: readonly string[] | undefined;
}

export interface Account {
  /** Position in the chart, which is the order statements list accounts in. */
  readonly index: number;
  readonly code: string;
  readonly name: string;
  readonly class: AccountClass;
  /** Chart position of the parent, or -1 at the top of a statement section. */
  readonly parent: number;
  readonly depth: number;
  readonly children: readonly number[];
  /** Position in the ledger's balance array, or -1 for an account with sub-accounts. */
  readonly leaf: number;
  readonly callReport?: ReportLine;
  readonly y9c?: ReportLine;
}

export interface ChartOfAccounts {
  readonly accounts: readonly Account[];
  /** Leaf accounts, in ledger order. */
  readonly leaves: readonly Account[];
  /** Resolved once in chart order for both open and closed entity measures. */
  readonly members: ReadonlyMap<AccountClass, readonly number[]>;
  readonly pretax: readonly number[];
  /** Leaf position by account code. */
  readonly leafByCode: ReadonlyMap<string, number>;
  readonly retainedEarnings: number;
  readonly aoci: number;
}

/** Classes on the balance sheet; the rest close into equity at month end. */
export const BALANCE_SHEET_CLASSES: readonly AccountClass[] = ['asset', 'liability', 'equity'];

/** Classes that make up net income, in income statement order. */
export const INCOME_CLASSES: readonly AccountClass[] = [
  'interestIncome',
  'interestExpense',
  'provision',
  'noninterestIncome',
  'securitiesGains',
  'noninterestExpense',
  'incomeTax',
];

/**
 * Ledger balances are stored debit-positive. This is the factor that turns one into the sign a
 * statement shows: assets and expenses as they are, liabilities, equity and income reversed.
 * A contra-asset such as the allowance therefore shows as a negative asset.
 */
export function naturalSign(accountClass: AccountClass): 1 | -1 {
  switch (accountClass) {
    case 'asset':
    case 'interestExpense':
    case 'provision':
    case 'noninterestExpense':
    case 'incomeTax':
      return 1;
    case 'liability':
    case 'equity':
    case 'interestIncome':
    case 'noninterestIncome':
    case 'securitiesGains':
    case 'oci':
      return -1;
  }
}

export function isBalanceSheetClass(accountClass: AccountClass): boolean {
  return accountClass === 'asset' || accountClass === 'liability' || accountClass === 'equity';
}

/** `config` must already have passed `coaConfigSchema`, which checks the structure. */
export function buildChart(config: CoaConfig): ChartOfAccounts {
  const codes = new Set(config.accounts.map((a) => a.code));
  const indexByCode = new Map(config.accounts.map((a, i) => [a.code, i] as const));
  const parents = config.accounts.map((a) => {
    if (a.class) return -1;
    const parent = parentCode(codes, a.code);
    return parent === null ? -1 : (indexByCode.get(parent) as number);
  });
  const children: number[][] = config.accounts.map(() => []);
  parents.forEach((parent, i) => {
    if (parent >= 0) (children[parent] as number[]).push(i);
  });

  const accounts: Account[] = [];
  const leaves: Account[] = [];
  const leafByCode = new Map<string, number>();
  config.accounts.forEach((a, i) => {
    const parentIndex = parents[i] as number;
    const parent = parentIndex >= 0 ? accounts[parentIndex] : undefined;
    if (parentIndex >= 0 && !parent) throw new RangeError(`account ${a.code} is listed before its parent`);
    const accountClass = a.class ?? parent?.class;
    if (!accountClass) throw new RangeError(`account ${a.code} has no class`);
    const isLeaf = (children[i] as number[]).length === 0;
    const built: Account = {
      index: i,
      code: a.code,
      name: a.name,
      class: accountClass,
      parent: parentIndex,
      depth: parent ? parent.depth + 1 : 0,
      children: children[i] as number[],
      leaf: isLeaf ? leaves.length : -1,
      ...(a.callReport ? { callReport: a.callReport } : {}),
      ...(a.y9c ? { y9c: a.y9c } : {}),
    };
    accounts.push(built);
    if (isLeaf) {
      leafByCode.set(a.code, leaves.length);
      leaves.push(built);
    }
  });

  const members = new Map<AccountClass,number[]>();
  const pretax: number[] = [];
  for (const a of leaves) {
    const indices = members.get(a.class);
    if (indices) indices.push(a.leaf);
    else members.set(a.class,[a.leaf]);
    if (!isBalanceSheetClass(a.class) && a.class !== 'incomeTax' && a.class !== 'oci') pretax.push(a.leaf);
  }
  const closing = (accountCode: string): number => {
    const leaf = leafByCode.get(accountCode);
    if (leaf === undefined) throw new RangeError(`closing account ${accountCode} is not a leaf account`);
    return leaf;
  };
  return {
    accounts,
    leaves, members, pretax,
    leafByCode,
    retainedEarnings: closing(config.closing.retainedEarnings),
    aoci: closing(config.closing.accumulatedOtherComprehensiveIncome),
  };
}

/** Leaf position of an account code; throws for an unknown code or an account with sub-accounts. */
export function leafOf(chart: ChartOfAccounts, accountCode: string): number {
  const leaf = chart.leafByCode.get(accountCode);
  if (leaf === undefined) throw new RangeError(`"${accountCode}" is not a postable account`);
  return leaf;
}
