/**
 * Read models of the industry (01_architecture.md §5): totals, and the checks the seeded
 * industry must pass at the start of a game (22_calibration_and_validation.md §2).
 */
import type { IndustryModel } from './model';
import { RESULT_AT, RESULT_LINES, RESULT_MONTHS, type IndustryState } from './state';

const MONTHS_IN_YEAR = 12;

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
    banks: n,
    assets,
    loans: sumLines(books.map((book) => book.line)),
    debtSecurities: sumLines(sheet.debtSecurities),
    deposits: sumLines(sheet.deposits.map((entry) => entry.line)),
    equity: sumLines(sheet.equity),
    allowance: sumLines([sheet.allowance]),
  };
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
  const yearly = (flow: number, balances: number) => (balances > 0 ? (flow / balances) * MONTHS_IN_YEAR : 0);
  return {
    months,
    netInterestMargin: yearly(total.interest, total.earning),
    communityBankNetInterestMargin: yearly(community.interest, community.earning),
    returnOnAssets: yearly(total.net, total.assets),
    efficiencyRatio: total.interest + total.fees > 0 ? total.costs / (total.interest + total.fees) : 0,
    chargeOffRate: loans > 0 ? ((total.lost / months) * MONTHS_IN_YEAR) / loans : 0,
    netIncome: total.net,
    dividends: total.dividends,
  };
}
