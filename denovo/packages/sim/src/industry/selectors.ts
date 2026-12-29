/**
 * Read models of the industry (01_architecture.md §5): totals, and the checks the seeded
 * industry must pass at the start of a game (22_calibration_and_validation.md §2).
 */
import { ratio } from '../accounting/period';
import { MONTHS_PER_YEAR } from '../core/time';
import type { IndustryModel } from './model';
import { LATE, LATE_SLOTS } from '../kernels/loan-grid';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, titledBooks, type IndustryState } from './state';

// Industry history holds monthly dollar flows and month-end assets, but only today's loans.
// Recoveries are already netted in the loss month. See 20 §2 for the comparable player basis.
export function bankYear(model: IndustryModel, state: IndustryState, bank: number) {
  const sum = { interest: 0, income: 0, expense: 0, earning: 0, net: 0, assets: 0, fees: 0, costs: 0, lost: 0 };
  for (let slot = 0; slot < RESULT_MONTHS; slot++) {
    const from = (slot * model.count + bank) * RESULT_LINES.length;
    const income = state.results[from + RESULT_AT.interestIncome] as number;
    const expense = state.results[from + RESULT_AT.interestExpense] as number;
    sum.income += income;
    sum.expense += expense;
    sum.interest += income - expense;
    sum.earning += state.results[from + RESULT_AT.earningAssets] as number;
    sum.net += state.results[from + RESULT_AT.netIncome] as number;
    sum.assets += state.results[from + RESULT_AT.assets] as number;
    sum.fees += state.results[from + RESULT_AT.noninterestIncome] as number;
    sum.costs += state.results[from + RESULT_AT.noninterestExpense] as number;
    sum.lost += state.results[from + RESULT_AT.chargeOffs] as number;
  }
  return sum;
}

export interface IndustryTotals {
  readonly banks: number;
  /** Dollars. */
  readonly assets: number;
  readonly loans: number;
  readonly debtSecurities: number;
  readonly deposits: number;
  readonly equity: number;
  readonly allowance: number;
}

/** Banks still open: those the FDIC has not closed (10 §10). */
export function openBanks(state: IndustryState): number {
  let open = 0;
  for (let b = 0; b < state.closed.length; b++) if ((state.closed[b] as number) < 0) open += 1;
  return open;
}

/** One bank's total assets: its asset lines less its contra-asset lines. */
export function bankAssets(model: IndustryModel, state: IndustryState, bank: number): number {
  const { sheet } = model;
  let assets = 0;
  for (let line = 0, at = bank * sheet.count; line < sheet.count; line++, at++) assets += (sheet.assetSign[line] as number) * (state.sheet[at] as number);
  return assets;
}

export function industryTotals(model: IndustryModel, state: IndustryState): IndustryTotals {
  const { count: n, sheet, books } = model;
  const L = sheet.count;
  const sumLines = (lines: readonly number[]): number => {
    let total = 0;
    for (let b = 0; b < n; b++) for (const line of lines) total += state.sheet[b * L + line] as number;
    return total;
  };
  let assets = 0;
  for (let b = 0; b < n; b++) assets += bankAssets(model, state, b);
  return {
    banks: openBanks(state),
    assets,
    loans: sumLines(books.map((book) => book.line)),
    debtSecurities: sumLines(sheet.debtSecurities),
    deposits: sumLines(sheet.deposits.map((entry) => entry.line)),
    equity: sumLines(sheet.equity),
    allowance: sumLines([sheet.allowance]),
  };
}

/** One bank's deposits as its filings and the game have them. Dollars. */
export interface BankDeposits {
  readonly total: number;
  /** In offices in the United States: what the shares below are of. */
  readonly domestic: number;
  /** In lines that pay nothing. */
  readonly noninterest: number;
  /** Over the insurance limit, and its share of domestic deposits. */
  readonly uninsured: number;
  readonly uninsuredShare: number;
  /** As its filings had them, at the share of domestic deposits they were: through brokers, a reciprocal network and listing services, and held by states and municipalities. */
  readonly brokered: number;
  readonly reciprocal: number;
  readonly listing: number;
  readonly publicFunds: number;
  /** The average balance of one of its accounts at the start; 0 where its filing gave no count. */
  readonly averageAccount: number;
}

export function bankDeposits(model: IndustryModel, state: IndustryState, bank: number): BankDeposits {
  const { sheet, depositFacts: facts } = model;
  const at = bank * sheet.count;
  let total = 0;
  let domestic = 0;
  let noninterest = 0;
  for (const entry of sheet.deposits) {
    const held = Math.max(0, state.sheet[at + entry.line] as number);
    total += held;
    if (entry.type !== 'foreign') domestic += held;
    if (entry.type === 'nib') noninterest += held;
  }
  const uninsured = Math.min(domestic, state.uninsured[bank] as number);
  // What came through brokers as the game has it: a bank short of capital renews none (10 §10).
  const brokered = domestic * (state.brokered[bank] as number);
  return {
    total,
    domestic,
    noninterest,
    uninsured,
    uninsuredShare: domestic > 0 ? uninsured / domestic : 0,
    brokered,
    reciprocal: domestic * (facts.reciprocal[bank] as number),
    listing: domestic * (facts.listing[bank] as number),
    publicFunds: domestic * (facts.publicFunds[bank] as number),
    averageAccount: facts.averageAccount[bank] as number,
  };
}

/** Every bank's deposits together: domestic, in lines that pay nothing, and over the insurance limit. Dollars. */
export function industryDeposits(model: IndustryModel, state: IndustryState): { readonly domestic: number; readonly noninterest: number; readonly uninsured: number; readonly brokered: number } {
  const sum = { domestic: 0, noninterest: 0, uninsured: 0, brokered: 0 };
  for (let b = 0; b < model.count; b++) {
    const own = bankDeposits(model, state, b);
    sum.domestic += own.domestic;
    sum.noninterest += own.noninterest;
    sum.uninsured += own.uninsured;
    sum.brokered += own.brokered;
  }
  return sum;
}

export interface StartCheck {
  readonly id: keyof IndustryModel['config']['startChecks'];
  readonly value: number;
  readonly target: number;
  readonly tolerance: number;
  readonly pass: boolean;
}

/**
 * The seeded industry against the published figures for the starting quarter. A margin is a year
 * of net interest income over the average assets that earn interest: the year's average assets,
 * times the share of assets that earn interest at the start (the seeds carry no average of
 * earning assets). Return on assets is a year of net income, without one-time items and the tax
 * on them, over average assets.
 */
export function industryStartChecks(model: IndustryModel, state: IndustryState): StartCheck[] {
  const { count: n, sheet, books, config } = model;
  const L = sheet.count;
  const earning = [...books.map((book) => book.line), ...sheet.debtSecurities, ...sheet.otherEarningAssets];
  const income = config.income.interestIncome.map(model.column);
  const expense = config.income.interestExpense.map(model.column);
  const netIncome = model.column(config.income.netIncome);
  const oneTime = model.column(config.income.oneTime);
  const taxes = model.column(config.income.taxes);
  const averageAssets = model.column(config.income.averageAssets);
  const all = { interest: 0, earning: 0, core: 0, average: 0 };
  const community = { interest: 0, earning: 0 };
  for (let b = 0; b < n; b++) {
    let interest = 0;
    for (const values of income) interest += values[b] as number;
    for (const values of expense) interest -= values[b] as number;
    let earningNow = 0;
    for (const line of earning) earningNow += state.sheet[b * L + line] as number;
    const assetsNow = bankAssets(model, state, b);
    const assets = assetsNow > 0 ? ((averageAssets[b] as number) * earningNow) / assetsNow : 0;
    all.interest += interest;
    all.earning += assets;
    if (model.banks[b]?.flags.communityBank) {
      community.interest += interest;
      community.earning += assets;
    }
    // One-time items leave with the tax the bank's own rate puts on them.
    const pretax = (netIncome[b] as number) + (taxes[b] as number);
    const taxRate = pretax > 0 ? Math.min(1, Math.max(0, (taxes[b] as number) / pretax)) : 0;
    all.core += (netIncome[b] as number) - (oneTime[b] as number) * (1 - taxRate);
    all.average += averageAssets[b] as number;
  }
  const check = (id: StartCheck['id'], value: number): StartCheck => {
    const { target, tolerance } = config.startChecks[id];
    return { id, value, target, tolerance, pass: Math.abs(value - target) <= tolerance };
  };
  return [
    check('institutions', n),
    check('netInterestMargin', all.earning > 0 ? all.interest / all.earning : 0),
    check('communityBankNetInterestMargin', community.earning > 0 ? community.interest / community.earning : 0),
    check('returnOnAssets', all.average > 0 ? all.core / all.average : 0),
  ];
}

export interface IndustryResults {
  /** Months the figures cover, ending with the latest month played. */
  readonly months: number;
  /** Over the months, at a yearly rate, all banks together. */
  readonly netInterestMargin: number;
  readonly communityBankNetInterestMargin: number;
  readonly returnOnAssets: number;
  /** Noninterest expense over net interest income plus noninterest income. */
  readonly efficiencyRatio: number;
  /** Net charge-offs over loans at the end of the months. */
  readonly chargeOffRate: number;
  /** Dollars over the months. */
  readonly netIncome: number;
  readonly dividends: number;
}

/**
 * What the banks earned over their latest months (1 to `RESULT_MONTHS`), all together: margins
 * over the average of their month-end earning assets, return over the average of their
 * month-end assets. Before a month has been played these are the year each bank reported.
 */
export function industryResults(model: IndustryModel, state: IndustryState, months: number = RESULT_MONTHS): IndustryResults {
  if (!Number.isInteger(months) || months < 1 || months > RESULT_MONTHS) throw new RangeError(`results cover 1 to ${RESULT_MONTHS} months, got ${months}`);
  const { count: n, sheet, books } = model;
  const R = RESULT_LINES.length;
  const L = sheet.count;
  const total = { interest: 0, earning: 0, net: 0, assets: 0, fees: 0, costs: 0, lost: 0, dividends: 0 };
  const community = { interest: 0, earning: 0 };
  for (let back = 1; back <= months; back++) {
    const slot = (((state.resultsAt - back) % RESULT_MONTHS) + RESULT_MONTHS) % RESULT_MONTHS;
    for (let b = 0; b < n; b++) {
      const at = (slot * n + b) * R;
      const interest = (state.results[at + RESULT_AT.interestIncome] as number) - (state.results[at + RESULT_AT.interestExpense] as number);
      total.interest += interest;
      total.earning += state.results[at + RESULT_AT.earningAssets] as number;
      total.net += state.results[at + RESULT_AT.netIncome] as number;
      total.assets += state.results[at + RESULT_AT.assets] as number;
      total.fees += state.results[at + RESULT_AT.noninterestIncome] as number;
      total.costs += state.results[at + RESULT_AT.noninterestExpense] as number;
      total.lost += state.results[at + RESULT_AT.chargeOffs] as number;
      total.dividends += state.results[at + RESULT_AT.dividends] as number;
      if (model.banks[b]?.flags.communityBank) {
        community.interest += interest;
        community.earning += state.results[at + RESULT_AT.earningAssets] as number;
      }
    }
  }
  let loans = 0;
  for (let b = 0; b < n; b++) for (const book of books) loans += state.sheet[b * L + book.line] as number;
  // Sums of month-end balances over the months: dividing a sum of monthly flows by them gives a monthly rate.
  const yearly = (flow: number, balances: number) => (balances > 0 ? (flow / balances) * MONTHS_PER_YEAR : 0);
  return {
    months,
    netInterestMargin: yearly(total.interest, total.earning),
    communityBankNetInterestMargin: yearly(community.interest, community.earning),
    returnOnAssets: yearly(total.net, total.assets),
    efficiencyRatio: total.interest + total.fees > 0 ? total.costs / (total.interest + total.fees) : 0,
    chargeOffRate: loans > 0 ? ((total.lost / months) * MONTHS_PER_YEAR) / loans : 0,
    netIncome: total.net,
    dividends: total.dividends,
  };
}

/** One bank's size and its latest twelve months, for the competitors list and peer comparisons (14_ai_banks_and_competition.md §7). Dollars and yearly rates. */
export interface BankFigures {
  readonly bank: number;
  readonly assets: number;
  readonly loans: number;
  readonly deposits: number;
  readonly equity: number;
  /** Net income of the latest twelve months. */
  readonly netIncome: number;
  readonly netInterestMargin: number | null;
  readonly returnOnAssets: number | null;
  /** Noninterest expense over net interest income plus noninterest income; null where there is no revenue to set it against. */
  readonly efficiencyRatio: number | null;
  readonly chargeOffRate: number | null;
  /** Shares of its loans: 30 to 89 days past due; and 90 days late, written down and waiting on collateral, or not accruing. */
  readonly pastDueShare: number | null;
  readonly noncurrentShare: number | null;
  /** Its credit standards level, from 1 (very loose) to the tightest. */
  readonly standards: number;
  readonly equityToAssets: number | null;
  /** Null for a bank with no deposits. */
  readonly loansToDeposits: number | null;
}

/** A bank's balance sheet today and its results over the latest year. Before a month is played the year is the one it reported. */
export function bankFigures(model: IndustryModel, state: IndustryState, bank: number): BankFigures {
  if (!Number.isInteger(bank) || bank < 0 || bank >= model.count) throw new RangeError(`no bank ${bank}`);
  const { sheet, books } = model;
  const at = bank * sheet.count;
  const sum = bankYear(model, state, bank);
  const lines = (list: readonly number[]) => list.reduce((total, line) => total + (state.sheet[at + line] as number), 0);
  const assets = bankAssets(model, state, bank);
  const loans = lines(books.map((book) => book.line));
  const deposits = lines(sheet.deposits.map((entry) => entry.line));
  const equity = lines(sheet.equity);
  const revenue = sum.interest + sum.fees;
  // Loans that are behind: by stage once the banks have been played a month, and as the bank reported them before that.
  let early = 0;
  let noncurrent = 0;
  const titled = titledBooks(model, state);
  books.forEach((book, p) => {
    const slot = (bank * books.length + p) * LATE_SLOTS;
    if (state.creditMonths > 0) {
      early += (state.late[slot + LATE.missed] as number) + (state.late[slot + LATE.troubled] as number) + (state.late[slot + LATE.days60] as number);
      noncurrent += (state.late[slot + LATE.days90] as number) + (state.late[slot + LATE.liquidation] as number);
      const title = titled[bank * books.length + p];
      early += (title?.early ?? 0) / 100;
      noncurrent += (title?.serious ?? 0) / 100;
    } else {
      const owed = Math.max(0, state.sheet[at + book.line] as number);
      early += owed * Math.max(0, book.pastDue30[bank] as number);
      noncurrent += owed * (Math.max(0, book.pastDue90[bank] as number) + Math.max(0, book.nonaccrual[bank] as number));
    }
  });
  return {
    bank,
    assets,
    loans,
    deposits,
    equity,
    netIncome: sum.net,
    netInterestMargin: ratio(sum.interest * MONTHS_PER_YEAR, sum.earning),
    returnOnAssets: ratio(sum.net * MONTHS_PER_YEAR, sum.assets),
    efficiencyRatio: revenue > 0 ? sum.costs / revenue : null,
    chargeOffRate: ratio(sum.lost, loans),
    pastDueShare: ratio(early, loans),
    noncurrentShare: ratio(noncurrent, loans),
    standards: state.standards[bank] as number,
    equityToAssets: ratio(equity, assets),
    loansToDeposits: deposits > 0 ? loans / deposits : null,
  };
}

/** Every bank still open, in the order of the starting data. */
export function competitorsTable(model: IndustryModel, state: IndustryState): BankFigures[] {
  const rows: BankFigures[] = [];
  for (let bank = 0; bank < model.count; bank++) if ((state.closed[bank] as number) < 0) rows.push(bankFigures(model, state, bank));
  return rows;
}

/** The figures a bank is set against its peers on. */
export const PEER_FIGURES = ['netInterestMargin', 'returnOnAssets', 'efficiencyRatio', 'chargeOffRate', 'noncurrentShare', 'equityToAssets', 'loansToDeposits'] as const;
export type PeerFigure = (typeof PEER_FIGURES)[number];

/** The banks of about the same size as a bank with `assets` dollars, and where the middle half of them stand on each figure. */
export interface PeerGroup {
  /** Position among the size groups of the starting data, with its label and lower bound in dollars. */
  readonly group: number;
  readonly label: string;
  readonly minAssets: number;
  /** Banks whose assets are in the group today. */
  readonly banks: number;
  /** Lower quartile, median and upper quartile of the group; null where no bank of the group has the figure. */
  readonly figures: Readonly<Record<PeerFigure, { readonly p25: number; readonly median: number; readonly p75: number } | null>>;
}

/** The size group a bank with `assets` dollars belongs to: the last whose lower bound it reaches. */
export function peerGroupOf(model: IndustryModel, assets: number): number {
  let group = 0;
  model.peerGroups.forEach((entry, i) => {
    if (assets >= entry.minAssets) group = i;
  });
  return group;
}

/** A bank's peers by size as the banks stand today (banks grow out of a group and into the next), with the quartiles of their figures. */
export function peerGroup(model: IndustryModel, state: IndustryState, assets: number): PeerGroup {
  const group = peerGroupOf(model, assets);
  const values = Object.fromEntries(PEER_FIGURES.map((figure) => [figure, [] as number[]])) as Record<PeerFigure, number[]>;
  let banks = 0;
  for (let bank = 0; bank < model.count; bank++) {
    if ((state.closed[bank] as number) >= 0 || peerGroupOf(model, bankAssets(model, state, bank)) !== group) continue;
    banks += 1;
    const figures = bankFigures(model, state, bank);
    for (const figure of PEER_FIGURES) {
      const value = figures[figure];
      if (value !== null && Number.isFinite(value)) values[figure].push(value);
    }
  }
  const at = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
  const entry = model.peerGroups[group];
  return {
    group,
    label: entry?.label ?? '',
    minAssets: entry?.minAssets ?? 0,
    banks,
    figures: Object.fromEntries(
      PEER_FIGURES.map((figure) => {
        const sorted = values[figure].sort((a, b) => a - b);
        return [figure, sorted.length > 0 ? { p25: at(sorted, 0.25), median: at(sorted, 0.5), p75: at(sorted, 0.75) } : null];
      }),
    ) as PeerGroup['figures'],
  };
}

/** One bank's debt securities beside their cost, and its equity with their marks (09 §3). Dollars. */
export interface BankSecurities {
  readonly cost: number;
  /** What they are worth over (below zero: under) their cost, and that as a share of it. */
  readonly unrealized: number;
  readonly unrealizedShare: number;
  /** The share of them held to maturity when the bank last reported: their marks are in no account. */
  readonly heldToMaturityShare: number;
  /** Equity as the balance sheet has it; and all in: with the marks, after tax, that it does not already hold. */
  readonly equity: number;
  readonly equityAllIn: number;
  /** Equity all in over assets marked the same way; 0 for a bank with no assets. */
  readonly equityAllInRatio: number;
}

/**
 * A bank's securities all in. Its balance sheet carries them at cost, with the marks on those for
 * sale as they stood when it last reported already in its equity: what is added is the rest of
 * today's mark, after tax at the rate the banks' own taxes are reckoned at.
 */
export function bankSecurities(model: IndustryModel, state: IndustryState, bank: number): BankSecurities {
  const { sheet, config } = model;
  const at = bank * sheet.count;
  let cost = 0;
  for (const line of sheet.debtSecurities) cost += state.sheet[at + line] as number;
  let equity = 0;
  for (const line of sheet.equity) equity += state.sheet[at + line] as number;
  const unrealized = state.securitiesGain[bank] as number;
  const heldToMaturityShare = model.securitiesFacts.heldToMaturityShare[bank] as number;
  const inEquity = (1 - heldToMaturityShare) * (model.securitiesFacts.unrealizedGain[bank] as number);
  const added = (unrealized - inEquity) * (1 - config.behavior.tax.defaultRate);
  const assets = bankAssets(model, state, bank) + added;
  return { cost, unrealized, unrealizedShare: cost > 0 ? unrealized / cost : 0, heldToMaturityShare, equity, equityAllIn: equity + added, equityAllInRatio: assets > 0 ? (equity + added) / assets : 0 };
}

/** The banks' securities taken together: their cost and their marks, and how many banks would have less than `thinRatio` of their assets in equity all in. */
export function industrySecurities(model: IndustryModel, state: IndustryState, thinRatio = 0): { readonly cost: number; readonly unrealized: number; readonly thinBanks: number } {
  let cost = 0;
  let unrealized = 0;
  let thinBanks = 0;
  for (let b = 0; b < model.count; b++) {
    if ((state.closed[b] as number) >= 0) continue;
    const held = bankSecurities(model, state, b);
    cost += held.cost;
    unrealized += held.unrealized;
    if (held.equityAllInRatio < thinRatio) thinBanks += 1;
  }
  return { cost, unrealized, thinBanks };
}

/** One bank being run on. Dollars. */
export interface BankRunView {
  readonly bank: number;
  readonly name: string;
  /** Its domestic deposits now, and the share of them over the insurance limit. */
  readonly deposits: number;
  readonly uninsuredShare: number;
  readonly score: number;
  /** Months the run has lasted, and what it took last month. */
  readonly months: number;
  readonly fled: number;
  /** What it has borrowed beyond what anyone would lend it. */
  readonly emergency: number;
}

/** Deposit runs among the other banks (08 §8). Dollars. */
export interface IndustryRunsView {
  readonly banks: number;
  /** Banks being run on, their domestic deposits, and what the runs took last month. */
  readonly running: number;
  readonly runningDeposits: number;
  readonly fled: number;
  /** Banks whose depositors are uneasy: a score at or over `watch`, and not yet run on. */
  readonly uneasy: number;
  /** Banks that have run out of liquidity and are kept open on emergency borrowing, and what they owe so. */
  readonly onEmergency: number;
  readonly emergencyOwed: number;
  /** The banks being run on or kept open on emergency borrowing, largest first, as many as asked for. */
  readonly largest: readonly BankRunView[];
}

export function industryRuns(model: IndustryModel, state: IndustryState, most = 10, watch = Number.POSITIVE_INFINITY): IndustryRunsView {
  const found: BankRunView[] = [];
  let running = 0;
  let runningDeposits = 0;
  let fled = 0;
  let uneasy = 0;
  let onEmergency = 0;
  let emergencyOwed = 0;
  for (let b = 0; b < model.count; b++) {
    const months = state.runMonths[b] as number;
    const emergency = state.emergency[b] as number;
    if (months === 0 && (state.runScore[b] as number) >= watch) uneasy += 1;
    if (months === 0 && !(emergency > 0)) continue;
    const held = bankDeposits(model, state, b);
    if (months > 0) {
      running += 1;
      runningDeposits += held.domestic;
      fled += state.runFled[b] as number;
    }
    if (emergency > 0) {
      onEmergency += 1;
      emergencyOwed += emergency;
    }
    found.push({ bank: b, name: model.banks[b]?.name ?? '', deposits: held.domestic, uninsuredShare: held.uninsuredShare, score: state.runScore[b] as number, months, fled: state.runFled[b] as number, emergency });
  }
  found.sort((a, b) => b.deposits + b.fled - (a.deposits + a.fled) || a.bank - b.bank);
  return { banks: openBanks(state), running, runningDeposits, fled, uneasy, onEmergency, emergencyOwed, largest: found.slice(0, most) };
}
