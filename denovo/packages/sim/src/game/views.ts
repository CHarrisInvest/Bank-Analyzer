import { issuingDesk } from '../businesses/card-desks';
import { linesForecast, type LinesForecast } from '../businesses/forecast-lines';
import { heldApart } from '../businesses/held-apart';
import {brokerAvailable} from '../businesses/brokerage-books';
/**
 * Read models for the screens (01_architecture.md §5): compact, already aggregated, with money
 * in dollars. The UI never reads the game state itself; it asks for these.
 */
import { monthChanges } from './kept';
import { financialPeriod, reportingMonth, type ReportingMonth } from './reporting';
import { calendarSpans } from '../accounting/period';
import type { BenchmarkId, BusinessModel, Charter, ControlMode, DecisionArea, LoanFamily, LoanProduct, PcaCategory } from '@denovo/config';
import { OPENING_PERIOD, journalFrom } from '../accounting/ledger';
import { balanceSheet, incomeStatement, postingsOf, type StatementLine } from '../accounting/selectors';
import { cashBalance } from '../bank/bank';
import { CAPITAL_TARGETS, type CapitalTarget, type CblrStatus } from '../bank/capital';
import type { Catalog } from '../bank/catalog';
import { allowanceRuleOf, bandOf, decideAllowance, decideDepositRates, decideForwardShare, decideFunding, decideHedges, decideLoanPricing, decideLoanStandards, decideMaterial, decideMortgageShare, approvedTierLimits, decideWorkouts, decideWholesale, depositPositionsOf, fundingRatio, fundingRuleOf, fundingTermsOf, newMoneyOnlyOf, rateRiskRuleOf, spareCashOf, stepAutomation, waterfallOf, type PolicySignals } from '../agents/assemble';
import { rateAtPosition } from '../agents/deposit-policy';
import type { FundingCalls, FundingRule, FundingSignals } from '../agents/funding-policy';
import type { HedgeCall, RateRiskRule } from '../agents/rate-risk-policy';
import { COMPLIANCE_CALLS, type ComplianceRule } from '../agents/compliance-policy';
import { familyStanding, type FeeRule } from '../agents/fee-policy';
import { marginalPayback, type MarketingRule } from '../agents/marketing-policy';
import { officesToRemodel, type NetworkRule } from '../agents/network-policy';
import type { StaffingRule } from '../agents/staffing-policy';
import type { TechnologyRule } from '../agents/technology-policy';
import { BACK_OFFICE_FUNCTIONS, MARKETING_TARGETS, PLATFORM_TIERS, PLATFORMS, SATISFACTION_SCORES, SOURCINGS, STAFF_FUNCTIONS, STAFF_POSTURES, type BackOfficeFunction, type MarketingEmphasis, type MarketingTarget, type Platform, type PlatformTier, type SatisfactionScore, type Sourcing, type StaffFunction, type StaffPosture } from '@denovo/config';
import { presetOf } from '../bank/fees';
import { decideOperations } from './decisions';
import { networkRuleOf } from './decisions/premises';
import { technologyRuleOf } from './decisions/technology';
import { COMPLIANCE_PROGRAMS, type ComplianceProgram } from '@denovo/config';
import { decideCompliancePrograms } from './decisions/compliance';
import { capitalRoom } from '../bank/capital';
import { bankConcentration } from './credit';
import { complianceSignals, yearIncome } from './policy';
import { FINDING } from './findings';
import type { GrowthGate } from './decisions/lending';
import type { WaterfallStep } from '../bank/funding';
import { MORTGAGE_TRIGGER } from '../agents/credit-policy';
import { surveyedDepositRate } from '../bank/demand';
import { benchmarkRate } from '../bank/market-rates';
import { netAssets, totalAssets } from '../bank/measures';
import { monthIndex } from '../core/ids';
import { MONTHS_PER_QUARTER, MONTHS_PER_YEAR, type Calendar } from '../core/time';
import { leadClass } from '../bank/investing';
import type { AllowanceSettings, HeadOfficeOrder, MarketingLine, OfficeActionOrder, SecuritiesPolicy } from './decisions';
import { costOfAdding } from './products';
import { APPROVAL } from './programs';
import { FAN_FIGURES, type Fan, type FanFigure, type Forecast, type ForecastOutcome, outcomeThrough } from './loop';
import type { Alert, ChangeEntry, GameState, MonthSummary } from './state';

const CENTS = 100;
const dollars = (cents: number) => cents / CENTS;

/** A calendar month, for the UI to label. */
export interface MonthRef {
  /** MonthIndex; −1 is the opening balance sheet. */
  readonly period: number;
  readonly year: number;
  /** 1 = January. */
  readonly monthOfYear: number;
}

function monthRef(calendar: Calendar, period: number): MonthRef {
  // The opening balance sheet is dated the day before the first month.
  if (period < 0) {
    const first = monthIndex(0);
    const month = calendar.monthOfYear(first);
    return { period, year: month === 1 ? calendar.year(first) - 1 : calendar.year(first), monthOfYear: month === 1 ? MONTHS_PER_YEAR : month - 1 };
  }
  const m = monthIndex(period);
  return { period, year: calendar.year(m), monthOfYear: calendar.monthOfYear(m) };
}

/** The last closed month, or −1 when only the opening balance sheet exists. */
function lastClosed(state: GameState): number {
  return OPENING_PERIOD + state.bank.ledger.periods.length - 1;
}

export interface ShellView {
  readonly bankName: string;
  readonly charter: Charter;
  readonly charterNumber: number;
  readonly countyName: string;
  readonly homeState: string;
  readonly businessModel: BusinessModel | null;
  readonly seed: string;
  /** The month about to be played. */
  readonly month: MonthRef;
  readonly monthsPlayed: number;
  readonly status: 'active' | 'failed' | 'removed';
  readonly failure: { readonly month: MonthRef; readonly reason: 'liquidity' | 'capital' } | null;
  readonly cash: number;
  readonly totalAssets: number;
  readonly equity: number;
  /** Null until the first month has closed. */
  readonly leverageRatio: number | null;
  readonly wellCapitalized: boolean | null;
  readonly lastMonth: { readonly month: MonthRef; readonly netIncome: number } | null;
  readonly modes: Readonly<Record<DecisionArea, ControlMode>>;
  readonly alerts: readonly Alert[];
  readonly changes: readonly ChangeEntry[];
  /** Examiners' findings reported and not yet met, and how many of them are past their deadline: what the rail's Risk badge counts. */
  readonly findings: { readonly open: number; readonly pastDue: number };
}

export function shellView(catalog: Catalog, calendar: Calendar, state: GameState): ShellView {
  const { bank, setup } = state;
  const last = state.summaries[state.summaries.length - 1];
  return {
    bankName: setup.bankName,
    charter: setup.charter,
    charterNumber: setup.charterNumber,
    countyName: setup.countyName,
    homeState: setup.homeState,
    businessModel: setup.businessModel,
    seed: state.meta.seed,
    month: monthRef(calendar, state.meta.monthIndex),
    monthsPlayed: state.meta.monthIndex,
    status: state.status,
    failure: state.failure ? { month: monthRef(calendar, state.failure.month), reason: state.failure.reason } : null,
    cash: dollars(cashBalance(catalog, bank)),
    totalAssets: dollars(totalAssets(catalog, bank.ledger.balances)),
    equity: dollars(netAssets(catalog, bank.ledger.balances)),
    leverageRatio: bank.capital ? bank.capital.leverageRatio : null,
    wellCapitalized: bank.capital ? bank.capital.wellCapitalized : null,
    lastMonth: last ? { month: monthRef(calendar, last.month), netIncome: dollars(last.netIncome) } : null,
    modes: { ...state.settings.modes },
    alerts: state.alerts.map((a) => ({ ...a, ...(a.amount === undefined ? {} : { amount: dollars(a.amount) }) })),
    changes: monthChanges(state).map((c) => ({
      ...c,
      ...(c.unit === 'cents' ? { to: dollars(c.to as number), ...(c.from === undefined ? {} : { from: dollars(c.from as number) }) } : {}),
      ...(c.effect?.kind === 'annualInterestCost' ? { effect: { ...c.effect, amount: dollars(c.effect.amount) } } : {}),
    })),
    findings: {
      open: state.supervision.findings.filter((finding) => finding.status === FINDING.open || finding.status === FINDING.pastDue).length,
      pastDue: state.supervision.findings.filter((finding) => finding.status === FINDING.pastDue).length,
    },
  };
}

/** One month end, in dollars, with the ratios the Home screen draws. */
export interface MonthPoint {
  readonly month: MonthRef;
  readonly totalAssets: number;
  readonly cash: number;
  readonly loans: number;
  readonly securities: number;
  readonly deposits: number;
  readonly borrowed: number;
  readonly equity: number;
  readonly netInterestIncome: number;
  readonly provision: number;
  readonly noninterestExpense: number;
  readonly pretaxIncome: number;
  readonly netIncome: number;
  readonly leverageRatio: number;
  /** Tax-equivalent NII, annualized, over month-end earning assets. Null when there are none. */
  readonly netInterestMargin: number | null;
  /** Noninterest expense over tax-equivalent NII plus noninterest income. Null when revenue is not positive. */
  readonly efficiencyRatio: number | null;
  readonly loansToDeposits: number | null;
  readonly category: PcaCategory;
  readonly wellCapitalized: boolean;
  /** The risk-based ratios beside the leverage ratio: nothing where nothing is at risk. */
  readonly cet1Ratio: number;
  readonly totalRatio: number;
}

export interface HomeView {
  /** Month ends, oldest first; empty before the first Continue. */
  readonly history: readonly MonthPoint[];
  /** Net income of the calendar year of the last closed month. */
  readonly netIncomeYearToDate: number;
  readonly opening: { readonly totalAssets: number; readonly cash: number; readonly equity: number; readonly capitalRaised: number; readonly preOpeningCosts: number };
  readonly capital: {
    readonly leverageRatio: number | null;
    /** The leverage ratio the bank must hold: its de novo condition while that applies, otherwise the well-capitalized line. */
    readonly leverageMinimum: number;
    readonly deNovoMonthsLeft: number;
    readonly cblr: CblrStatus | null;
    readonly totalRatio: number | null;
    readonly totalMinimum: number;
  };
  readonly credit: { readonly allowance: number; readonly allowanceToLoans: number | null; readonly chargeOffsLastMonth: number; readonly recovered: number; readonly netChargeOffs: number };
  readonly liquidity: { readonly cashToDeposits: number | null; readonly minimumCashToDeposits: number };
}

function point(calendar: Calendar, s: ReportingMonth): MonthPoint {
  const { netInterestMargin, efficiencyRatio } = financialPeriod([s]);
  return {
    month: monthRef(calendar, s.month),
    totalAssets: dollars(s.totalAssets),
    cash: dollars(s.cash),
    loans: dollars(s.loans),
    securities: dollars(s.securities),
    deposits: dollars(s.deposits),
    borrowed: dollars(s.borrowed),
    equity: dollars(s.equity),
    netInterestIncome: dollars(s.netInterestIncome),
    provision: dollars(s.provision),
    noninterestExpense: dollars(s.noninterestExpense),
    pretaxIncome: dollars(s.pretaxIncome),
    netIncome: dollars(s.netIncome),
    leverageRatio: s.leverageRatio,
    netInterestMargin,
    efficiencyRatio,
    loansToDeposits: s.deposits > 0 ? s.loans / s.deposits : null,
    category: s.category,
    wellCapitalized: s.wellCapitalized,
    cet1Ratio: s.cet1Ratio,
    totalRatio: s.totalRatio,
  };
}

export function homeView(catalog: Catalog, calendar: Calendar, state: GameState): HomeView {
  const { bank } = state;
  const { chart, roles, config } = catalog;
  const leaf = (code: string) => bank.ledger.balances[chart.leafByCode.get(code) as number] as number;
  const history = state.summaries.map(s => point(calendar, reportingMonth(catalog, bank.ledger, s)));
  const last = state.summaries[state.summaries.length - 1];
  let yearToDate = 0;
  if (last) {
    const year = calendar.year(monthIndex(last.month));
    for (const s of state.summaries) if (calendar.year(monthIndex(s.month)) === year) yearToDate += s.netIncome;
  }
  const opening = bank.ledger.periods[0];
  const openingBalance = (code: string) => (opening ? (opening.closing[chart.leafByCode.get(code) as number] as number) : 0);
  const openingActivity = (code: string) => (opening ? (opening.activity[chart.leafByCode.get(code) as number] as number) : 0);
  const deNovoMonthsLeft = Math.max(0, config.capital.deNovo.months - state.meta.monthIndex);
  const wellCapitalized = config.capital.pca.find((row) => row.category === 'wellCapitalized');
  const loans = last ? last.loans : 0;
  const deposits = last ? last.deposits : 0;
  const allowance = -leaf(roles.allowance);
  const recovered = last ? bank.loans.recovered.reduce((sum, value) => sum + value, 0) + (bank.community?.recovered ?? 0) + heldApart(catalog, state, state.meta.monthIndex - 1).reduce((sum, x) => sum + x.recovered, 0) : 0;
  const net = last?.netChargeOffs ?? 0;
  return {
    history,
    netIncomeYearToDate: dollars(yearToDate),
    opening: {
      totalAssets: dollars(opening ? totalAssets(catalog, opening.closing) : 0),
      cash: dollars(openingBalance(roles.cash)),
      equity: dollars(opening ? netAssets(catalog, opening.closing) : 0),
      capitalRaised: dollars(-(openingBalance(roles.commonStock) + openingBalance(roles.surplus))),
      preOpeningCosts: dollars(openingActivity(roles.preOpeningCosts)),
    },
    capital: {
      leverageRatio: bank.capital ? bank.capital.leverageRatio : null,
      leverageMinimum: deNovoMonthsLeft > 0 ? config.capital.deNovo.minLeverage : (wellCapitalized?.leverage ?? 0),
      deNovoMonthsLeft,
      cblr: bank.capital ? bank.capital.cblr : null,
      totalRatio: bank.capital && bank.capital.riskWeightedAssets > 0 ? bank.capital.totalRatio : null,
      totalMinimum: wellCapitalized?.total ?? 0,
    },
    credit: { allowance: dollars(allowance), allowanceToLoans: loans > 0 ? allowance / loans : null, chargeOffsLastMonth: dollars(net + recovered), recovered: dollars(recovered), netChargeOffs: dollars(net) },
    liquidity: { cashToDeposits: deposits > 0 && last ? last.cash / deposits : null, minimumCashToDeposits: state.settings.minimumCashShareOfDeposits },
  };
}

export type StatementKind = 'balanceSheet' | 'incomeStatement';
export type StatementGrouping = 'month' | 'quarter' | 'year';

export interface StatementColumn {
  /** Months covered; equal for a balance sheet date. */
  readonly from: MonthRef;
  readonly to: MonthRef;
  /** The opening balance sheet, or the costs before opening. */
  readonly opening: boolean;
  /** A quarter or year that has not finished. */
  readonly partial: boolean;
}

export interface StatementRow {
  readonly key: string;
  /** Account code, when the row is one account or a group of accounts. */
  readonly code: string | null;
  readonly name: string;
  readonly depth: number;
  /** `section` rows carry no amounts; `total` rows are sums or results. */
  readonly kind: 'section' | 'group' | 'line' | 'total' | 'result';
  /** Dollars, one per column; empty for a section. */
  readonly amounts: readonly number[];
  /** True when every amount is zero. */
  readonly empty: boolean;
  /** A single account, whose postings can be listed. */
  readonly drillable: boolean;
  readonly callReportLine: string | null;
}

export interface StatementView {
  readonly kind: StatementKind;
  readonly grouping: StatementGrouping;
  readonly columns: readonly StatementColumn[];
  readonly rows: readonly StatementRow[];
}

function statementColumns(calendar: Calendar, state: GameState, kind: StatementKind, grouping: StatementGrouping, count: number): { from: number; to: number; partial: boolean }[] {
  const last = lastClosed(state);
  const columns = [{ from: OPENING_PERIOD, to: OPENING_PERIOD, partial: false }, ...calendarSpans(calendar, 0, last, grouping)];
  const window = columns.slice(-Math.max(1, count));
  // A balance sheet is a date, not a span.
  return kind === 'balanceSheet' ? window.map((c) => ({ ...c, from: c.to })) : window;
}

/** A balance sheet or income statement across recent months, quarters or years, newest last. */
export function statementView(catalog: Catalog, calendar: Calendar, state: GameState, kind: StatementKind, grouping: StatementGrouping, count: number): StatementView {
  const { chart } = catalog;
  const { ledger } = state.bank;
  const spans = statementColumns(calendar, state, kind, grouping, count);
  const columns: StatementColumn[] = spans.map((c) => ({ from: monthRef(calendar, c.from), to: monthRef(calendar, c.to), opening: c.to === OPENING_PERIOD, partial: c.partial }));
  const rows: StatementRow[] = [];
  const amountsOf = (pick: (index: number) => number) => spans.map((_, i) => dollars(pick(i)));
  const push = (row: Omit<StatementRow, 'empty'>) => rows.push({ ...row, empty: row.amounts.every((a) => a === 0) });
  const result = (key: string, name: string, kind: 'total' | 'result', pick: (index: number) => number) => push({ key, code: null, name, depth: 0, kind, amounts: amountsOf(pick), drillable: false, callReportLine: null });
  /** A class of accounts: its heading, its lines, and (unless it is a single line) its total. */
  const section = (lists: readonly (readonly StatementLine[])[], totalName: string | null) => {
    const first = lists[0] as readonly StatementLine[];
    first.forEach((line, i) => {
      const amounts = amountsOf((c) => (lists[c] as readonly StatementLine[])[i]?.amount ?? 0);
      if (line.depth === 0) {
        if (totalName !== null) push({ key: `section-${line.code}`, code: null, name: line.name, depth: 0, kind: 'section', amounts: [], drillable: false, callReportLine: null });
        return;
      }
      push({ key: line.code, code: line.code, name: line.name, depth: line.depth - (totalName === null ? 1 : 0), kind: line.leaf ? 'line' : 'group', amounts, drillable: line.leaf, callReportLine: line.callReportLine ?? null });
    });
    if (totalName !== null) result(`total-${first[0]?.code ?? totalName}`, totalName, 'total', (c) => (lists[c] as readonly StatementLine[])[0]?.amount ?? 0);
  };

  if (kind === 'balanceSheet') {
    const sheets = spans.map((c) => balanceSheet(chart, ledger, c.to));
    section(sheets.map((s) => s.assets), 'Total assets');
    section(sheets.map((s) => s.liabilities), 'Total liabilities');
    section(sheets.map((s) => s.equity), 'Total equity');
    result('total-liabilities-equity', 'Total liabilities and equity', 'result', (c) => (sheets[c]?.totalLiabilities ?? 0) + (sheets[c]?.totalEquity ?? 0));
  } else {
    const statements = spans.map((c) => incomeStatement(chart, ledger, c.from, c.to));
    const totals = (c: number) => (statements[c] as (typeof statements)[number]).totals;
    section(statements.map((s) => s.interestIncome), 'Total interest income');
    section(statements.map((s) => s.interestExpense), 'Total interest expense');
    result('net-interest-income', 'Net interest income', 'result', (c) => totals(c).netInterestIncome);
    section(statements.map((s) => s.provision), null);
    section(statements.map((s) => s.noninterestIncome), 'Total noninterest income');
    section(statements.map((s) => s.securitiesGains), null);
    section(statements.map((s) => s.noninterestExpense), 'Total noninterest expense');
    result('pretax-income', 'Income before income taxes', 'result', (c) => totals(c).pretaxIncome);
    section(statements.map((s) => s.incomeTax), 'Total income tax');
    result('net-income', 'Net income', 'result', (c) => totals(c).netIncome);
    section(statements.map((s) => s.otherComprehensiveIncome), 'Other comprehensive income');
    result('comprehensive-income', 'Comprehensive income', 'result', (c) => totals(c).comprehensiveIncome);
  }
  return { kind, grouping, columns, rows };
}

export interface PostingRow {
  readonly entryId: number;
  readonly month: MonthRef;
  /** What produced the entry, e.g. "securities.interestCollected". */
  readonly source: string;
  /** Dollars; an increase in the account is positive. */
  readonly amount: number;
  /** Product, class and similar attributes of the posting. */
  readonly detail: readonly { readonly key: string; readonly value: string }[];
}

export interface PostingsView {
  readonly code: string;
  readonly name: string;
  readonly from: MonthRef;
  readonly to: MonthRef;
  readonly postings: readonly PostingRow[];
  /** Months of the range older than the postings kept; their detail is no longer held. */
  readonly monthsNotKept: number;
}

/** The postings to one account over a span of months: the drill-down behind a statement figure. */
export function postingsView(catalog: Catalog, calendar: Calendar, state: GameState, code: string, from: number, to: number): PostingsView {
  const { chart } = catalog;
  const { ledger } = state.bank;
  const account = chart.leaves[chart.leafByCode.get(code) ?? -1];
  if (!account) throw new RangeError(`no account ${code} to list postings for`);
  const kept = journalFrom(ledger);
  const start = Math.max(from, kept);
  const postings = to < start ? [] : postingsOf(chart, ledger, code, start, to);
  return {
    code,
    name: account.name,
    from: monthRef(calendar, from),
    to: monthRef(calendar, to),
    postings: postings.map((p) => ({
      entryId: p.entryId,
      month: monthRef(calendar, p.period),
      source: p.source,
      amount: dollars(p.amount),
      detail: Object.keys(p.dims ?? {})
        .sort()
        .map((key) => ({ key, value: String((p.dims as Record<string, string | number>)[key]) })),
    })),
    monthsNotKept: Math.max(0, Math.min(to + 1, kept) - from),
  };
}

export interface DepositProductView {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly offered: boolean;
  /** False for accounts that pay no interest. */
  readonly priced: boolean;
  /** The rate the coming month will pay: the player's own in Manual, the one their policy or department head would set otherwise. */
  readonly rate: number;
  readonly marketRate: number;
  readonly balance: number;
  /** True for a product the player prices by hand while the rest of deposit pricing is automated. */
  readonly takenOver: boolean;
}

export interface LoanProductView {
  readonly id: string;
  readonly name: string;
  readonly offered: boolean;
  /** One sentence on what the product is. */
  readonly description: string;
  readonly family: LoanFamily;
  /**
   * Where the product stands for this bank: offered; being added (`opensInMonths` to go);
   * available to add; or not open to it yet, with what it waits for in `waitsFor` (a business
   * line, a partner program, an approval, or the market its loans are bought on).
   */
  readonly status: 'offered' | 'opening' | 'available' | 'business' | 'program' | 'approval' | 'purchase';
  /** For a product that needs an approval (07 §13): the approval's name, where it stands, and for one applied for the months until it is decided. Null for every other product. */
  readonly approval: { readonly label: string; readonly standing: 'none' | 'applied' | 'held'; readonly decidedInMonths: number | null } | null;
  readonly opensInMonths: number | null;
  readonly waitsFor: string | null;
  /** Adding it now: months until it is offered, and what its family of loans would add to a year's costs (nothing where the bank lends in the family already). */
  readonly toAdd: { readonly leadMonths: number; readonly annualCost: number };
  /** How its rate is set, for the middle credit tier at market pricing. */
  readonly rate: { readonly type: LoanProduct['rate']['type']; readonly benchmark: BenchmarkId; readonly spread: number; readonly fixedMonths: number | null; readonly floor: number | null };
  readonly term: { readonly months: number; readonly amortMonths: number; readonly interestOnlyMonths: number; readonly balloon: boolean };
  /** Share of the amount lent taken as a fee at closing. */
  readonly fee: number;
  /** The level the player set: the one in force in Manual, where a policy starts from otherwise. */
  readonly pricingLevel: number;
  /** The level the coming month will price at: the player's own in Manual, the one their policy or department head would set otherwise. */
  readonly decidedLevel: number;
  /** True for a product the player prices by hand while the rest of loan pricing is automated. */
  readonly takenOver: boolean;
  readonly standardsLevel: number;
  /** The standards level the coming month lends at: the level set, tightened where a policy or a department head has tightened it. */
  readonly decidedStandards: number;
  /** By credit tier, strongest first: the most of its approvable applications the coming month books. */
  readonly tierLimitsInForce: readonly number[];
  /** The rate a middle-tier borrower is quoted at the level the coming month will price at. */
  readonly quotedRate: number;
  /** The same quote at each pricing level, lowest level first. */
  readonly quotedRateByLevel: readonly number[];
  readonly marketRate: number;
  readonly balance: number;
}

/** Loans against the bank's funding, the bands automated pricing steers between, and what that adds to its pricing in the coming month. */
export interface FundingView {
  /** Loans as a share of deposits and capital; null before the bank has any funding. */
  readonly ratio: number | null;
  /** The player's own band and moves, used in Policy. */
  readonly band: { readonly low: number; readonly high: number };
  readonly loanPricingMoves: { readonly down: number; readonly up: number };
  /** The house band and moves a department head uses. */
  readonly house: { readonly band: { readonly low: number; readonly high: number }; readonly loanPricingMoves: { readonly down: number; readonly up: number } };
  /** The bands in force for each area in its present mode. */
  readonly depositBand: { readonly low: number; readonly high: number };
  readonly loanBand: { readonly low: number; readonly high: number };
  /** Added to what the market pays on deposits in the coming month, decimal; nothing in Manual. */
  readonly depositPremium: number;
  /** Dispersions the coming month prices loans above (below zero: under) the starting level; nothing in Manual. */
  readonly loanPosture: number;
  /** The most the premium and the posture move either way. */
  readonly maxDepositPremium: number;
  readonly maxLoanPosture: number;
}

export interface DecisionsView {
  readonly modes: Readonly<Record<DecisionArea, ControlMode>>;
  readonly deposits: readonly DepositProductView[];
  readonly depositOffsetVsMarket: number;
  readonly maxDepositRate: number;
  /** What automated pricing steers by, as the coming month will see it. */
  readonly funding: FundingView;
  readonly loans: readonly LoanProductView[];
  readonly pricingLevels: readonly { readonly level: number; readonly name: string }[];
  readonly standardsLevels: readonly { readonly level: number; readonly name: string }[];
  /** The rule spare cash is invested by. `classId` is the class it buys most of; `mix` every class it buys, with its share. */
  readonly securitiesPolicy: Omit<SecuritiesPolicy, 'mix'> & { readonly classId: string; readonly className: string; readonly mix: readonly { readonly classId: string; readonly share: number }[] };
  readonly securityClasses: readonly { readonly id: string; readonly name: string; readonly minMaturityMonths: number; readonly maxMaturityMonths: number }[];
  /** Purchases queued for the coming month, dollars. */
  readonly orders: readonly { readonly classId: string; readonly className: string; readonly designation: 'afs' | 'htm'; readonly maturityMonths: number; readonly amount: number }[];
  /** Cash on hand, dollars. */
  readonly cash: number;
  readonly minimumCashShareOfDeposits: number;
  readonly cblrElected: boolean;
  /** Applications the player has queued to file in the coming month (Risk > Applications), as a patch names them. */
  readonly filings: { readonly bhc?: boolean; readonly fhc?: boolean; readonly support?: number; readonly brokeredWaiver: boolean; readonly charter: Charter | null; readonly planAmendment: { readonly assets: number; readonly wholesale: number; readonly loans: readonly string[]; readonly partners: boolean } | null };
  /** The policies of every area (26 §2): the player's, the department head's, and what is in force for the coming month. */
  readonly policies: PoliciesView;
}

/** A choice a policy offers, with what it means. */
export interface PolicyChoice {
  readonly id: string;
  readonly label: string;
  readonly what: string;
}

export interface PoliciesView {
  readonly depositPricing: {
    /** By kind of account that pays interest: the posture chosen, by id. */
    readonly posture: Readonly<Record<string, string>>;
    readonly postures: readonly (PolicyChoice & { readonly position: number })[];
    /** By deposit product id: the most the policy pays on it. */
    readonly maxRate: Readonly<Record<string, number>>;
    /** Whether what the need for funding adds is paid on new money alone, and the months new money keeps its rate. */
    readonly newMoneyOnly: boolean;
    readonly newMoneyMonths: number;
    readonly house: { readonly posture: string; readonly newMoneyOnly: boolean };
    /** By kind of account: what the survey of the bank's counties has (a tenth, half and nine tenths of the banks pay no more than; and the figure that counts every bank by its balances), and the rate the posture in force puts the kind at before the policy's offset and what funding adds. Empty where the bank is in no county market. */
    readonly market: Readonly<Record<string, { readonly p10: number; readonly median: number; readonly p90: number; readonly surveyed: number; readonly atPosture: number; /** The rate each of `postures` puts the kind at, in their order. */ readonly byPosture: readonly number[] }>>;
  };
  readonly funding: {
    /** What the rule may do: the player's, the house's, and what the coming month runs on (the house's under a department head). */
    readonly rule: FundingRule;
    readonly house: FundingRule;
    readonly inForce: { readonly rule: FundingRule; readonly waterfall: readonly WaterfallStep[]; readonly fundingTerms: { readonly advanceMonths: number; readonly brokeredMonths: number }; readonly spareCash: string; readonly limitsBind: boolean; readonly publicFundsBid: boolean; readonly reciprocal: boolean };
    /** What the rule reads and calls for if the coming month were decided now; null where funding is run by hand or the signals were not read. Cents. */
    readonly signals: FundingSignals | null;
    readonly calls: FundingCalls | null;
  };
  readonly securities: {
    /** The most of the bank's assets the rule holds in securities, and the share of the portfolio it holds to maturity: the house's. The player's are in `securitiesPolicy`. */
    readonly house: { readonly targetShareOfAssets: number; readonly heldToMaturityShare: number };
    /** True where the rule invests, and is then held to the investment policy. */
    readonly heldToPolicy: boolean;
  };
  readonly rateRisk: {
    readonly rule: RateRiskRule;
    readonly house: RateRiskRule;
    readonly inForce: RateRiskRule;
    /** The position is reviewed every so many months; and the months until the next review (0: the coming month). */
    readonly everyMonths: number;
    readonly nextReviewInMonths: number;
    /** What the rule would order if the coming month were decided now; null where interest-rate risk is run by hand or the coming month is no month of review. Cents. */
    readonly call: HedgeCall | null;
  };
  readonly lending: {
    /** The risk appetite by id, and the least a new loan must return a year on its capital (0: no floor). */
    readonly appetite: string;
    readonly appetites: readonly PolicyChoice[];
    readonly returnFloor: number;
    readonly highestReturnFloor: number;
    readonly house: { readonly appetite: string; readonly returnFloor: number; readonly concentrationCap: number };
    /** The policy's cap on construction and commercial real estate, as a multiple of the supervisors' guidance, and the least and most it may be set to. */
    readonly concentrationCap: number;
    readonly concentrationCapRange: { readonly lowest: number; readonly highest: number };
    /**
     * The growth gate (10 §4.5): what new lending is held to in the coming month (null by hand); where the bank's construction and
     * commercial real estate stand, as multiples of the guidance, on its capital as last measured; and how far it could grow before
     * each of its own capital targets binds, cents (below zero: how far it stands under), null before it is first measured.
     */
    readonly gate: { readonly inForce: GrowthGate | null; readonly construction: number; readonly commercialRealEstate: number; readonly capitalRoom: Readonly<Record<CapitalTarget, number>> | null };
  };
  readonly compliance: {
    /** The player's rule, the department head's, and what the coming month runs on (null by hand). */
    readonly rule: ComplianceRule;
    readonly house: ComplianceRule;
    readonly inForce: ComplianceRule | null;
    /** The level a program standing under the standard is run at until it stands there again, and the standard. */
    readonly restoreLevel: number;
    readonly standard: number;
    /** By program: the player's own level, the level for the coming month, why the rule raised it, and where the program stands. */
    readonly programs: Readonly<Record<ComplianceProgram, { readonly own: number; readonly inForce: number; readonly call: (typeof COMPLIANCE_CALLS)[number]; readonly strength: number }>>;
    /** Outreach and community development under the Community Reinvestment Act: the player's own levels, kept when the area is delegated. */
    readonly reinvestment: { readonly outreach: number; readonly development: number };
  };
  readonly creditAdministration: {
    readonly stance: string;
    /** Each stance, with the modification program and the way of disposing of property it means for each loan product, by id. */
    readonly stances: readonly (PolicyChoice & { readonly program: Readonly<Record<string, string>>; readonly disposition: Readonly<Record<string, string>> })[];
    /** One way of disposing of property for every loan type it can be used for, by id; null where each loan type takes the stance's. */
    readonly disposition: string | null;
    readonly dispositions: readonly { readonly id: string; readonly label: string }[];
    readonly house: { readonly stance: string };
    /** By loan product id: the program and the way of disposing of property in force for the coming month, by id. */
    readonly inForce: { readonly program: Readonly<Record<string, string>>; readonly disposition: Readonly<Record<string, string>> };
  };
  readonly materialLoans: {
    /** The grade from which each thing is done to a loan: a position among `grades`, or -1 for never. */
    readonly rule: { readonly watchAt: number; readonly secureAt: number; readonly exitAt: number };
    readonly grades: readonly { readonly grade: number; readonly label: string }[];
    readonly house: { readonly rule: { readonly watchAt: number; readonly secureAt: number; readonly exitAt: number }; readonly program: string; readonly houseLimitShare: number; readonly participate: boolean };
    /** The review program (by id), the bank's own limit and whether what is over it is sold, in force for the coming month. */
    readonly inForce: { readonly program: string; readonly houseLimitShare: number; readonly participate: boolean };
  };
  readonly mortgageSales: {
    readonly holdCap: number;
    readonly sellWhenFundingShort: boolean;
    readonly house: { readonly holdCap: number; readonly sellWhenFundingShort: boolean };
    /** Saleable mortgages held as a share of assets, and why new ones are all being made to be sold, if they are. */
    readonly held: number;
    readonly selling: 'none' | 'overCap' | 'fundingShort';
    /** By loan product id: the share made to be sold in the coming month. */
    readonly inForce: Readonly<Record<string, number>>;
    /** The share of the mortgages made for sale that is sold forward: the player's, the house's and what is in force. */
    readonly forwardShare: number;
    readonly houseForwardShare: number;
    readonly forwardShareInForce: number;
  };
  readonly allowance: {
    readonly rule: string;
    readonly rules: readonly (PolicyChoice & { readonly adverseWeight: number; readonly severelyAdverseWeight: number; readonly mostOverlay: number })[];
    readonly house: { readonly rule: string };
    /** Months between one application of the rule and the next. */
    readonly everyMonths: number;
    /** The overlay and scenario weights in force for the coming month. */
    readonly inForce: AllowanceSettings;
  };
  /** Staffing (26 §2): the player's rule, the department head's, and what the coming month runs on (null by hand). */
  readonly staffing: {
    readonly rule: StaffingRule;
    readonly house: StaffingRule;
    readonly inForce: StaffingRule | null;
    /** By function: the player's posture and the posture in force for the coming month. */
    readonly postures: Readonly<Record<StaffFunction, { readonly own: StaffPosture; readonly inForce: StaffPosture }>>;
    /** Whether the coming month runs every function but lending lean, the bank having lost money; its net income over the last twelve months (cents; null before it has had twelve); whether the de novo period is over. */
    readonly lean: boolean;
    readonly yearIncome: number | null;
    readonly pastPlan: boolean;
  };
  /** Fees and features (26 §2). */
  readonly fees: {
    readonly rule: FeeRule;
    /** The department head's floor and the preset it keeps for the bank's business model. */
    readonly house: FeeRule & { readonly preset: string };
    readonly inForce: FeeRule | null;
    readonly floorRange: { readonly lowest: number; readonly highest: number };
    /** A department head flags a score this many points over the floor or under it; a policy gives fees back once a score stands this many over it. */
    readonly atRisk: number;
    readonly recover: number;
    /** Fees are reviewed every so many months; the months until the next review (0: the coming month). */
    readonly everyMonths: number;
    readonly nextReviewInMonths: number;
    /** By family id: the player's preset ("custom" for a schedule set control by control), the preset in force for the coming month, the lowest of the scores its customers are counted in and where it stands, and how many presets the policy has cut it. */
    readonly families: Readonly<Record<string, { readonly own: string; readonly inForce: string; readonly score: SatisfactionScore; readonly standing: number; readonly cut: number }>>;
  };
  /** Marketing (26 §2). */
  readonly marketing: {
    readonly rule: MarketingRule;
    readonly house: MarketingRule & { readonly budget: number; readonly emphasis: MarketingEmphasis };
    readonly inForce: MarketingRule | null;
    readonly ceilingRange: { readonly lowest: number; readonly highest: number };
    /** The budget a year over assets: the player's own, and what the coming month spends; the share of the budget set it spends (1 by hand). */
    readonly budget: { readonly own: number; readonly inForce: number; readonly share: number };
    /** The months a customer won at the margin took to pay back what it cost, last month; null where nothing was spent, or marketing is run by hand. */
    readonly payback: number | null;
    /** By target: a department head's weight on it against the emphasis's for the coming month (1 but when delegated). */
    readonly weights: Readonly<Record<MarketingTarget, number>>;
    /** Channels whose creative a department head would refresh in the coming month. */
    readonly refreshes: readonly string[];
    /** The player's own settings for the coming month (simple or advanced, the budget, the emphasis, the counties named, the lines, the creative to refresh), and the emphasis in force. */
    readonly own: { readonly mode: string; readonly budget: number; readonly emphasis: MarketingEmphasis; readonly focus: readonly number[]; readonly lines: readonly MarketingLine[]; readonly creativeRefresh: readonly string[] };
    readonly emphasisInForce: MarketingEmphasis;
  };
  /** The branch network (26 §2). Opening, closing, selling and moving offices and buying or building premises are the player's in every mode. */
  readonly branchNetwork: {
    readonly rule: NetworkRule;
    readonly house: NetworkRule & { readonly headOffice: string };
    readonly inForce: NetworkRule | null;
    readonly contributionRange: { readonly lowest: number; readonly highest: number };
    /** How the head office grows: the player's, and in force. */
    readonly headOffice: { readonly own: string; readonly inForce: string };
    /** The offices the rule would remodel in the coming month, by id. */
    readonly remodels: readonly number[];
    /** What the player has queued for the coming month: things to do with offices open, and space ordered for the head office. */
    readonly queued: readonly OfficeActionOrder[];
    readonly headOfficeOrders: readonly HeadOfficeOrder[];
    /** Branches are judged each so many months, once open so many. */
    readonly everyMonths: number;
    readonly openMonths: number;
  };
  /** Technology and the back office (26 §2). The core's tier is the player's in every mode. */
  readonly technology: {
    readonly rule: TechnologyRule;
    readonly house: TechnologyRule;
    readonly inForce: TechnologyRule | null;
    readonly refreshPolicies: readonly (PolicyChoice & { readonly months: number | null })[];
    readonly sourcings: readonly PolicyChoice[];
    /** The platforms the rule would refresh in the coming month; what a department head would order now as the bank has grown, if anything. */
    readonly refreshes: readonly Platform[];
    /** The platforms the player has named to refresh in the coming month. */
    readonly queuedRefresh: readonly Platform[];
    readonly order: { readonly kind: 'tier'; readonly platform: Platform; readonly tier: PlatformTier; readonly size: number } | { readonly kind: 'upgrade'; readonly upgrade: string; readonly size: number } | null;
    /** The bank's assets in dollars of its opening, and the sizes a department head moves a platform up a tier and buys each upgrade at. */
    readonly assets: number;
    readonly sizes: { readonly tiers: Readonly<Record<'digital' | 'origination', { readonly standard: number; readonly premium: number }>>; readonly upgrades: Readonly<Record<string, number>> };
    /** By back-office function: the player's sourcing, the sourcing in force for the coming month, and how well the bank would do it in-house at its size against a vendor. */
    readonly backOffice: Readonly<Record<BackOfficeFunction, { readonly own: Sourcing; readonly inForce: Sourcing; readonly inHouse: number; readonly vendor: number }>>;
  };
}

/** The applications queued for the coming month, as `DecisionPatch.filings` names them. */
function filingsOf(catalog: Catalog, filings: GameState['settings']['filings']): DecisionsView['filings'] {
  let charter: Charter | null = null;
  let planAmendment: DecisionsView['filings']['planAmendment'] = null;
  let brokeredWaiver = false;
  for (const filing of filings) {
    if (filing.kind === 'brokeredWaiver') brokeredWaiver = true;
    else if (filing.kind === 'charter') charter = filing.charter;
    else if (filing.kind === 'planAmendment') planAmendment = { assets: filing.plan.assets, wholesale: filing.plan.wholesale, loans: filing.plan.loans.map((i) => catalog.loans[i]?.id ?? ''), partners: filing.plan.partners };
  }
  const support = filings.find(f=>f.kind==='support');
  return { brokeredWaiver, charter, planAmendment,
    ...(filings.some(f=>f.kind==='bhc')?{bhc:true}:{}),
    ...(filings.some(f=>f.kind==='fhc')?{fhc:true}:{}),
    ...(support?{support:support.amount}:{}) };
}

/** The player's controls as they stand for the coming month. With `signals`, the policies of lending and credit are stepped as the month will step them; without, they stand where last month left them. */
export function decisionsView(catalog: Catalog, state: GameState, signals?: PolicySignals): DecisionsView {
  const { settings, bank, rates } = state;
  const { tiers, standin } = catalog.config;
  const middle = Math.floor(catalog.tiers / 2);
  const securities = catalog.securities[leadClass(settings.securitiesPolicy)];
  // What the coming month will pay: the player's own rates in Manual, today's market with the offset otherwise.
  const survey = state.franchise?.survey ?? null;
  // Automated pricing as the coming month will set it: one more month's move from where it stands.
  const ratio = fundingRatio(catalog, bank);
  const automation = stepAutomation(catalog, settings, state.automation, ratio, signals);
  const range = state.franchise?.surveyRange ?? null;
  const depositRates = decideDepositRates(catalog, settings.modes.depositPricing, settings, rates, survey, automation.depositPremium, range);
  const positions = depositPositionsOf(catalog, settings.modes.depositPricing === 'manual' ? 'policy' : settings.modes.depositPricing, settings);
  const fundingCalls = settings.modes.funding !== 'manual' && signals?.funding ? decideFunding(catalog, settings.modes.funding, settings, signals.funding) : null;
  const raised = decideWholesale(catalog, settings.modes.funding, settings, fundingCalls ?? decideFunding(catalog, 'manual', settings, null), ratio);
  const everyMonths = catalog.config.policies.rateRisk.everyMonths;
  const loanLevels = decideLoanPricing(catalog, settings.modes.loanPricing, settings, automation.loanPosture, automation.floorMoves);
  const standardsLevels = decideLoanStandards(catalog, settings.modes.loanPricing, settings, automation.standardsHeld);
  const tierLimits = approvedTierLimits(catalog, settings.modes.loanPricing, settings, automation.tierSqueeze);
  const workouts = decideWorkouts(catalog, settings.modes.creditAdministration, settings);
  const material = decideMaterial(catalog, settings.modes.materialLoans, settings);
  const mortgageShare = decideMortgageShare(catalog, settings.modes.mortgageSales, settings, automation.mortgageTrigger);
  const { policies } = catalog.config;
  const concentration = bankConcentration(catalog, state);
  // What the compliance rule makes of the programs for the coming month: the player's own by hand.
  const compliance = decideCompliancePrograms(catalog, settings, settings.modes.compliance === 'manual' ? null : (signals?.compliance ?? complianceSignals(catalog, state)));
  const choice = (entry: { readonly id: string; readonly label: string; readonly what: string }): PolicyChoice => ({ id: entry.id, label: entry.label, what: entry.what });
  const gradeLabels = [...catalog.config.tiers.labels, ...catalog.config.material.rating.criticized];
  const player = catalog.config.player;
  return {
    modes: { ...settings.modes },
    deposits: catalog.deposits.map((p, i) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      offered: settings.depositOffered[i] === true||(p.source==='correspondent'&&!!state.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.interbank?.input.renew))||(p.id==='sweep_brokerage'&&brokerAvailable(state,'sweep')),
      priced: p.type !== 'nib',
      rate:(p.source==='correspondent'&&bank.loans.grid.interbank)||p.id==='sweep_brokerage'&&brokerAvailable(state,'sweep')?Number(bank.deposits.rate[i]):depositRates[i] as number,
      marketRate: surveyedDepositRate(catalog, rates, i, survey),
      balance: dollars(bank.deposits.balance[i] as number),
      takenOver: settings.takenOver.deposits[i] === true,
    })),
    depositOffsetVsMarket: settings.depositOffsetVsMarket,
    maxDepositRate: catalog.config.player.maxDepositRate,
    funding: {
      ratio,
      band: { ...settings.fundingBand },
      loanPricingMoves: { ...settings.loanPricingMoves },
      house: { band: { ...player.fundingBand }, loanPricingMoves: { ...player.loanPricingMoves } },
      depositBand: { ...bandOf(catalog, settings.modes.depositPricing, settings) },
      loanBand: { ...bandOf(catalog, settings.modes.loanPricing, settings) },
      depositPremium: automation.depositPremium,
      loanPosture: automation.loanPosture,
      maxDepositPremium: catalog.config.marketDynamics.deposits.fundingNeed.maxPremium,
      maxLoanPosture: catalog.config.marketDynamics.loans.fundingNeed.maxPosture,
    },
    loans: catalog.loans.map((p, i) => {
      const level = tiers.pricingLevels[(loanLevels[i] as number) - 1];
      const tierAdd = tiers[p.credit.tiers].rateAdd[middle] as number;
      // A guarantee program may cap what a loan charges over its benchmark.
      const cap = catalog.loanSpreadCap[i] as number;
      const index = benchmarkRate(rates, p.rate.benchmark);
      const market = index + Math.min(cap, p.rate.spread + tierAdd);
      const quote = (dispersions: number) => Math.max(p.rate.floor ?? 0, index + Math.min(cap, p.rate.spread + tierAdd + dispersions * standin.loans.rateDispersion));
      const issued=p.id.startsWith('credit_card_')?issuingDesk(state.entityBooks?.services?.desks)?.history.at(-1):undefined;
      const statement=issued?.issuing?.books.find(b=>b.id===p.id);
      const offered = settings.loanOffered[i] === true||(p.id==='ndfi_fund_finance'&&!!state.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.ndfi?.input.eligible))||(p.id==='abl'&&!!state.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.abl?.input.eligible))||(p.id==='ndfi_warehouse'&&!!state.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.warehouse?.input.eligible))||(p.id==='loans_to_depositories'&&!!state.entityBooks?.services?.desks.some(d=>d.history.at(-1)?.interbank?.input.renew))||(p.id==='securities_based'&&brokerAvailable(state,'credit'))||!!(issued?.authority&&statement&&state.businesses.cases.some(b=>b.status==='effective'&&b.terms.issuing&&(p.id==='credit_card_business'?b.terms.issuing.businessShare>0:b.terms.issuing.businessShare<1)));
      const opens = settings.loanOpens[i] as number;
      const gate = (p.gates ?? [])[0];
      const needs = catalog.loanApproval[i] as number;
      const standing = needs >= 0 ? state.programs.approvals.status[needs] : undefined;
      const held = standing === APPROVAL.held;
      return {
        id: p.id,
        name: p.name,
        offered,
        description: p.description,
        family: p.family,
        status: offered ? 'offered' : opens >= 0 ? 'opening' : p.offered.through === 'business' ? 'business' : p.offered.through === 'program' ? 'program' : p.offered.through === 'purchase' ? 'purchase' : gate && !held ? 'approval' : 'available',
        approval: needs >= 0 ? { label: catalog.config.programs.approvals[needs]?.label ?? '', standing: held ? 'held' : standing === APPROVAL.applied ? 'applied' : 'none', decidedInMonths: standing === APPROVAL.applied ? Math.max(0, (state.programs.approvals.decides[needs] as number) - state.meta.monthIndex) : null } : null,
        opensInMonths: !offered && opens >= 0 ? Math.max(0, opens - state.meta.monthIndex) : null,
        waitsFor: offered ? null : p.offered.through === 'lending' ? (held ? null : (gate?.message ?? null)) : p.offered.name,
        toAdd: { leadMonths: player.loanProductLaunch.leadMonths, annualCost: costOfAdding(catalog, state, i) },
        rate: { type: p.rate.type, benchmark: p.rate.benchmark, spread: p.rate.spread, fixedMonths: p.rate.fixedMonths ?? null, floor: p.rate.floor ?? null },
        term: { months: p.term.months, amortMonths: p.term.amortMonths, interestOnlyMonths: p.term.ioMonths ?? 0, balloon: p.term.balloon },
        fee: p.fees.upfront,
        pricingLevel: settings.loanPricingLevel[i] as number,
        decidedLevel: loanLevels[i] as number,
        takenOver: settings.takenOver.loans[i] === true,
        standardsLevel: settings.loanStandardsLevel[i] as number,
        decidedStandards: standardsLevels[i] as number,
        tierLimitsInForce: Array.from({ length: catalog.tiers }, (_, t) => tierLimits[i * catalog.tiers + t] as number),
        quotedRate: bank.loans.grid.ndfi?.product===i?bank.loans.grid.ndfi.rate:bank.loans.grid.abl?.product===i?bank.loans.grid.abl.rate:bank.loans.grid.warehouse?.product===i?bank.loans.grid.warehouse.rate:bank.loans.grid.interbank?.product===i?bank.loans.grid.interbank.rate:statement?.apr??quote(level?.dispersions ?? 0),
        quotedRateByLevel: tiers.pricingLevels.map((l) => quote(l.dispersions)),
        marketRate: market,
        balance: dollars(bank.ledger.balances[catalog.chart.leafByCode.get(p.ledger.balance) as number] as number),
      };
    }),
    pricingLevels: tiers.pricingLevels.map((l) => ({ level: l.level, name: l.name })),
    standardsLevels: tiers.standards.map((l) => ({ level: l.level, name: l.name })),
    securitiesPolicy: {
      targetCashShareOfAssets: settings.securitiesPolicy.targetCashShareOfAssets,
      method: settings.securitiesPolicy.method,
      maturityMonths: settings.securitiesPolicy.maturityMonths,
      ladderStepMonths: settings.securitiesPolicy.ladderStepMonths,
      durationYears: settings.securitiesPolicy.durationYears,
      targetShareOfAssets: settings.securitiesPolicy.targetShareOfAssets,
      heldToMaturityShare: settings.securitiesPolicy.heldToMaturityShare,
      classId: securities?.id ?? '',
      className: securities?.name ?? '',
      mix: settings.securitiesPolicy.mix.flatMap((share, c) => (share > 0 ? [{ classId: catalog.securities[c]?.id ?? '', share }] : [])),
    },
    securityClasses: catalog.securities.map((c) => ({ id: c.id, name: c.name, minMaturityMonths: c.minMaturityMonths, maxMaturityMonths: c.maxMaturityMonths })),
    orders: settings.orders.flatMap((o) => {
      const c = o.kind === 'buy' ? catalog.securities[o.classIndex] : undefined;
      return o.kind === 'buy' && c ? [{ classId: c.id, className: c.name, designation: o.designation, maturityMonths: o.maturityMonths, amount: dollars(o.amount) }] : [];
    }),
    cash: dollars(cashBalance(catalog, bank)),
    minimumCashShareOfDeposits: settings.minimumCashShareOfDeposits,
    cblrElected: settings.cblrElected,
    filings: filingsOf(catalog, settings.filings),
    policies: {
      depositPricing: {
        posture: Object.fromEntries(catalog.depositKinds.flatMap((kind, k) => (kind === 'nib' ? [] : [[kind, policies.depositPricing.postures[settings.depositPolicy.posture[k] ?? -1]?.id ?? policies.depositPricing.housePosture]]))),
        postures: policies.depositPricing.postures.map((entry) => ({ ...choice(entry), position: entry.position })),
        maxRate: Object.fromEntries(catalog.deposits.flatMap((p, i) => (p.type === 'nib' || catalog.depositFunding[i] ? [] : [[p.id, settings.depositPolicy.maxRate[i] ?? player.maxDepositRate]]))),
        newMoneyOnly: settings.depositPolicy.newMoneyOnly,
        newMoneyMonths: policies.depositPricing.newMoney.months,
        house: { posture: policies.depositPricing.housePosture, newMoneyOnly: newMoneyOnlyOf(catalog, 'delegated', settings) },
        market: Object.fromEntries(catalog.depositKinds.flatMap((kind, k) => {
          const spread = range?.[kind];
          const surveyed = survey?.[kind];
          return spread && surveyed !== undefined ? [[kind, { p10: spread.p10, median: spread.median, p90: spread.p90, surveyed, atPosture: rateAtPosition(spread, positions[k] as number), byPosture: policies.depositPricing.postures.map((entry) => rateAtPosition(spread, entry.position)) }]] : [];
        })),
      },
      funding: {
        rule: { ...settings.fundingPolicy },
        house: { ...policies.funding.house },
        inForce: { rule: { ...fundingRuleOf(catalog, settings.modes.funding, settings) }, waterfall: waterfallOf(catalog, settings.modes.funding, settings), fundingTerms: fundingTermsOf(catalog, settings.modes.funding, settings), spareCash: spareCashOf(catalog, settings.modes.funding, settings), limitsBind: settings.modes.funding !== 'manual', publicFundsBid: raised.wholesale.publicFunds.bid, reciprocal: raised.wholesale.reciprocal },
        signals: settings.modes.funding !== 'manual' ? (signals?.funding ?? null) : null,
        calls: fundingCalls,
      },
      securities: {
        house: { targetShareOfAssets: player.securitiesPolicy.targetShareOfAssets, heldToMaturityShare: player.securitiesPolicy.heldToMaturityShare },
        heldToPolicy: settings.modes.securities !== 'manual',
      },
      rateRisk: {
        rule: { hedgeBand: { ...settings.rateRiskPolicy.hedgeBand }, swapMonths: settings.rateRiskPolicy.swapMonths },
        house: { hedgeBand: { ...policies.rateRisk.house.hedgeBand }, swapMonths: policies.rateRisk.house.swapMonths },
        inForce: { ...rateRiskRuleOf(catalog, settings.modes.rateRisk, settings) },
        everyMonths,
        nextReviewInMonths: (everyMonths - (state.meta.monthIndex % everyMonths)) % everyMonths,
        call: settings.modes.rateRisk !== 'manual' && signals?.rateRisk ? decideHedges(catalog, settings.modes.rateRisk, settings, signals.rateRisk) : null,
      },
      lending: {
        appetite: policies.lending.appetites[settings.lendingPolicy.appetite]?.id ?? '',
        appetites: policies.lending.appetites.map(choice),
        returnFloor: settings.lendingPolicy.returnFloor,
        highestReturnFloor: policies.lending.returnFloor.highest,
        house: { appetite: policies.lending.houseAppetite, returnFloor: policies.lending.returnFloor.house, concentrationCap: policies.lending.concentrationCap.house },
        concentrationCap: settings.lendingPolicy.concentrationCap,
        concentrationCapRange: { lowest: policies.lending.concentrationCap.lowest, highest: policies.lending.concentrationCap.highest },
        gate: {
          inForce: settings.modes.loanPricing === 'manual' ? null : { concentrationCap: settings.modes.loanPricing === 'policy' ? settings.lendingPolicy.concentrationCap : policies.lending.concentrationCap.house },
          construction: concentration.construction / catalog.config.credit.concentration.construction.ofCapital,
          commercialRealEstate: concentration.commercialRealEstate / catalog.config.credit.concentration.commercialRealEstate.ofCapital,
          capitalRoom: bank.capital ? capitalRoom(bank.capital, settings.capitalTargets).byTarget : null,
        },
      },
      compliance: {
        rule: { ...settings.compliancePolicy },
        house: { ...policies.compliance.house },
        inForce: settings.modes.compliance === 'manual' ? null : settings.modes.compliance === 'policy' ? { ...settings.compliancePolicy } : { ...policies.compliance.house },
        restoreLevel: policies.compliance.restoreLevel,
        standard: catalog.config.compliance.level.standard,
        programs: Object.fromEntries(COMPLIANCE_PROGRAMS.map((id, i) => [id, { own: settings.compliancePrograms[id], inForce: compliance.levels[id], call: COMPLIANCE_CALLS[compliance.calls[i] ?? 0] ?? 'none', strength: state.compliance.strength[i] as number }])) as PoliciesView['compliance']['programs'],
        reinvestment: { ...settings.communityReinvestment },
      },
      creditAdministration: {
        stance: policies.creditAdministration.stances[settings.workoutPolicy.stance]?.id ?? '',
        stances: policies.creditAdministration.stances.map((entry, at) => ({
          ...choice(entry),
          program: Object.fromEntries(catalog.loans.map((p, i) => [p.id, catalog.config.workouts.programs[catalog.policy.stancePrograms[at]?.[i] ?? -1]?.id ?? ''])),
          disposition: Object.fromEntries(catalog.loans.map((p, i) => [p.id, catalog.config.workouts.dispositions[catalog.policy.stanceDisposition[at]?.[i] ?? -1]?.id ?? ''])),
        })),
        disposition: catalog.config.workouts.dispositions[settings.workoutPolicy.disposition]?.id ?? null,
        dispositions: catalog.config.workouts.dispositions.map((entry) => ({ id: entry.id, label: entry.label })),
        house: { stance: policies.creditAdministration.houseStance },
        inForce: {
          program: Object.fromEntries(catalog.loans.map((p, i) => [p.id, catalog.config.workouts.programs[workouts.program[i] as number]?.id ?? ''])),
          disposition: Object.fromEntries(catalog.loans.map((p, i) => [p.id, catalog.config.workouts.dispositions[workouts.disposition[i] as number]?.id ?? ''])),
        },
      },
      materialLoans: {
        rule: { ...settings.materialPolicy },
        grades: gradeLabels.map((label, grade) => ({ grade, label })),
        house: { rule: { ...catalog.policy.material.houseRule }, program: policies.materialLoans.house.program, houseLimitShare: policies.materialLoans.house.houseLimitShare, participate: policies.materialLoans.house.participate },
        inForce: { program: catalog.config.material.review.programs[material.program]?.id ?? '', houseLimitShare: material.houseLimitShare, participate: material.participate },
      },
      mortgageSales: {
        holdCap: settings.mortgagePolicy.holdCap,
        sellWhenFundingShort: settings.mortgagePolicy.sellWhenFundingShort,
        house: { holdCap: policies.mortgageSales.house.holdCap, sellWhenFundingShort: policies.mortgageSales.house.sellWhenFundingShort },
        held: signals?.mortgagesHeld ?? 0,
        selling: automation.mortgageTrigger === MORTGAGE_TRIGGER.overCap ? 'overCap' : automation.mortgageTrigger === MORTGAGE_TRIGGER.fundingShort ? 'fundingShort' : 'none',
        inForce: Object.fromEntries(catalog.loans.flatMap((p, i) => (catalog.loanSale[i] ? [[p.id, mortgageShare[i] as number]] : []))),
        forwardShare: settings.mortgageForwardShare,
        houseForwardShare: policies.mortgageSales.house.forwardShare,
        forwardShareInForce: decideForwardShare(catalog, settings.modes.mortgageSales, settings),
      },
      allowance: {
        rule: policies.allowance.rules[settings.allowancePolicy.rule]?.id ?? '',
        rules: policies.allowance.rules.map((entry) => ({ ...choice(entry), adverseWeight: entry.adverseWeight, severelyAdverseWeight: entry.severelyAdverseWeight, mostOverlay: entry.mostOverlay })),
        house: { rule: allowanceRuleOf(catalog, 'delegated', settings).id },
        everyMonths: policies.allowance.everyMonths,
        inForce: decideAllowance(catalog, settings.modes.allowance, settings, automation.allowanceOverlay),
      },
      ...operationsPolicies(catalog, state, automation, signals),
    },
  };
}

/** The read models of Phase 7's areas (26 §2): each rule, the house's, and what the coming month runs on. */
function operationsPolicies(catalog: Catalog, state: GameState, automation: ReturnType<typeof stepAutomation>, signals: PolicySignals | undefined): Pick<PoliciesView, 'staffing' | 'fees' | 'marketing' | 'branchNetwork' | 'technology'> {
  const { settings } = state;
  const { modes } = settings;
  const policies = catalog.config.policies;
  const month = state.meta.monthIndex;
  const decided = decideOperations(catalog, settings, state.rates, month, automation, { model: state.setup.businessModel, staffing: signals?.staffing ?? null, fees: signals?.fees ?? null, marketing: signals?.marketing ?? null, network: signals?.network ?? null, technology: signals?.technology ?? null });
  const choice = (entry: { readonly id: string; readonly label: string; readonly what: string }): PolicyChoice => ({ id: entry.id, label: entry.label, what: entry.what });
  const posture = (at: number | undefined): StaffPosture => STAFF_POSTURES[at ?? 1] ?? 'standard';
  const presetName = (family: number, schedule: Parameters<typeof presetOf>[2] | undefined) => (schedule ? (catalog.config.fees.presets[presetOf(catalog, family, schedule)]?.id ?? 'custom') : 'custom');
  const feeEvery = policies.fees.everyMonths;
  const houseMarketing = catalog.config.marketing.budget;
  const model = state.setup.businessModel ?? 'default';
  const networkMode = modes.branchNetwork;
  const order = decided.ruledTechnology;
  const tech = signals?.technology ?? null;
  return {
    staffing: {
      rule: { ...settings.staffingPolicy },
      house: { ...policies.staffing.house },
      inForce: modes.staffing === 'manual' ? null : modes.staffing === 'policy' ? { ...settings.staffingPolicy } : { ...policies.staffing.house },
      postures: Object.fromEntries(STAFF_FUNCTIONS.map((id, at) => [id, { own: posture(settings.staffing.postures[at]), inForce: posture(decided.staffing.postures[at]) }])) as PoliciesView['staffing']['postures'],
      lean: decided.staffingLean,
      yearIncome: yearIncome(state),
      pastPlan: month >= catalog.config.newGame.planMonths,
    },
    fees: {
      rule: { ...settings.feePolicy },
      house: { ...policies.fees.house, preset: catalog.config.fees.opening[model] },
      inForce: modes.fees === 'manual' ? null : modes.fees === 'policy' ? { ...settings.feePolicy } : { ...policies.fees.house },
      floorRange: { lowest: policies.fees.lowestFloor, highest: policies.fees.highestFloor },
      atRisk: policies.fees.atRisk,
      recover: policies.fees.recover,
      everyMonths: feeEvery,
      nextReviewInMonths: (feeEvery - (month % feeEvery)) % feeEvery,
      families: Object.fromEntries(
        catalog.config.fees.families.map((family, f) => {
          const standing = familyStanding(catalog, f, Array.from(state.satisfaction.score));
          return [family.id, { own: presetName(f, settings.feeSchedules[f]), inForce: presetName(f, decided.feeSchedules[f]), score: SATISFACTION_SCORES[standing?.score ?? 0] ?? 'retail', standing: standing?.value ?? 0, cut: decided.feeCuts[f] ?? 0 }];
        }),
      ),
    },
    marketing: {
      rule: { ...settings.marketingPolicy },
      house: { ...policies.marketing.house, budget: houseMarketing.opening[model], emphasis: houseMarketing.emphasis[model] },
      inForce: modes.marketing === 'manual' ? null : modes.marketing === 'policy' ? { ...settings.marketingPolicy } : { ...policies.marketing.house },
      ceilingRange: { lowest: policies.marketing.lowestCeiling, highest: policies.marketing.highestCeiling },
      budget: { own: settings.marketing.budget, inForce: decided.marketing.budget, share: decided.marketingShare },
      payback: (() => {
        const payback = marginalPayback(signals?.marketing ?? null);
        return payback !== null && Number.isFinite(payback) ? payback : null;
      })(),
      weights: Object.fromEntries(MARKETING_TARGETS.map((target, t) => [target, decided.marketingTilt[t] ?? 1])) as PoliciesView['marketing']['weights'],
      refreshes: [...decided.ruledCreative],
      own: { mode: settings.marketing.mode, budget: settings.marketing.budget, emphasis: settings.marketing.emphasis, focus: [...settings.marketing.focus], lines: settings.marketing.lines.map((line) => ({ ...line })), creativeRefresh: [...settings.creativeRefresh] },
      emphasisInForce: decided.marketing.emphasis,
    },
    branchNetwork: {
      rule: { ...settings.networkPolicy },
      house: { ...policies.branchNetwork.house },
      inForce: networkMode === 'manual' ? null : networkRuleOf(catalog, networkMode, settings),
      contributionRange: { lowest: policies.branchNetwork.lowestContribution, highest: policies.branchNetwork.highestContribution },
      headOffice: { own: settings.headOffice, inForce: decided.headOffice },
      queued: settings.officeActions.map((entry) => ({ ...entry })),
      headOfficeOrders: settings.headOfficeOrders.map((entry) => ({ ...entry })),
      remodels: networkMode === 'manual' ? [] : officesToRemodel(networkRuleOf(catalog, networkMode, settings), signals?.network ?? null, settings.officeActions.map((entry) => entry.office)),
      everyMonths: policies.branchNetwork.everyMonths,
      openMonths: policies.branchNetwork.openMonths,
    },
    technology: {
      rule: { ...settings.technologyPolicy },
      house: { ...policies.technology.house },
      inForce: modes.technology === 'manual' ? null : technologyRuleOf(catalog, modes.technology, settings),
      refreshPolicies: policies.technology.refresh.map((entry) => ({ ...choice(entry), months: entry.months })),
      sourcings: policies.technology.sourcing.map(choice),
      refreshes: decided.ruledRefresh.map((p) => PLATFORMS[p] ?? 'core'),
      queuedRefresh: settings.platformRefresh.map((p) => PLATFORMS[p] ?? 'core'),
      order: order === null ? null : order.kind === 'tier' ? { kind: 'tier', platform: PLATFORMS[order.at] ?? 'digital', tier: PLATFORM_TIERS[order.tier] ?? 'standard', size: order.size } : { kind: 'upgrade', upgrade: catalog.config.technology.upgrades[order.at]?.id ?? '', size: order.size },
      assets: tech?.assets ?? totalAssets(catalog, state.bank.ledger.balances) / 100 / Math.max(1e-9, state.staff.prices),
      sizes: { tiers: { digital: { ...policies.technology.tiers.digital }, origination: { ...policies.technology.tiers.origination } }, upgrades: { ...policies.technology.upgrades } },
      backOffice: Object.fromEntries(BACK_OFFICE_FUNCTIONS.map((fn, f) => [fn, { own: SOURCINGS[settings.backOffice[f] ?? 0] ?? 'outsourced', inForce: SOURCINGS[decided.backOffice[f] ?? 0] ?? 'outsourced', inHouse: tech?.inHouse[f] ?? 0, vendor: tech?.vendor[f] ?? catalog.config.operations.backOffice[fn].outsourced.quality }])) as PoliciesView['technology']['backOffice'],
    },
  };
}


/** Year-end figures of a projection, in dollars: the business plan, and the yardstick for impact previews. */
export interface PlanYear {
  readonly month: MonthRef;
  readonly totalAssets: number;
  readonly loans: number;
  readonly deposits: number;
  readonly equity: number;
  /** Net income of the twelve months ending here. */
  readonly netIncome: number;
  readonly leverageRatio: number;
}

/** Every twelfth month of a projection, with the net income of the year it ends. */
export function planYears(calendar: Calendar, projection: readonly MonthSummary[]): PlanYear[] {
  const years: PlanYear[] = [];
  let income = 0;
  projection.forEach((s, i) => {
    income += s.netIncome;
    if ((i + 1) % MONTHS_PER_YEAR !== 0) return;
    years.push({ month: monthRef(calendar, s.month), totalAssets: dollars(s.totalAssets), loans: dollars(s.loans), deposits: dollars(s.deposits), equity: dollars(s.equity), netIncome: dollars(income), leverageRatio: s.leverageRatio });
    income = 0;
  });
  return years;
}

/** The change a decision makes to the next twelve months, against leaving things as they are. */
export interface ImpactView {
  readonly trading?: {baseline:NonNullable<Forecast["trading"]>[number];changed:NonNullable<Forecast["trading"]>[number]};
  readonly valuation?: {baseline:NonNullable<Forecast["valuation"]>[number]|null; changed:NonNullable<Forecast["valuation"]>[number]|null};
  /** Last common month, so a later exchange never appears in a shorter comparison. */
  readonly organization: { baseline: Forecast['organization'][number] | null; changed: Forecast['organization'][number] | null };
  /** Months compared: fewer than asked for when either path ends with the bank closed. */
  readonly months: number;
  readonly baseline: ForecastOutcome;
  readonly changed: ForecastOutcome;
  /** True for any closure on the changed path, including an existing risk. */
  readonly closesBank: boolean;
  readonly netIncome: number;
  readonly netInterestIncome: number;
  readonly provision: number;
  readonly loans: number;
  readonly deposits: number;
  readonly leverageRatio: number;
  /** Change in the net interest margin over the months, and in cash to deposits at their end. */
  readonly netInterestMargin: number | null;
  readonly cashToDeposits: number;
  readonly hasDepositBase: boolean;
  /** Memo changes already included in RI 5 and (as a credit) income tax, in dollars. */
  readonly depositFees: number;
  readonly releaseBenefit: number;
  /** What accounts for most of the change in net income. */
  readonly driver: 'netInterestIncome' | 'provision' | 'noninterestIncome' | 'securitiesGains' | 'noninterestExpense' | 'incomeTax' | 'none';
  readonly noninterestIncome: number;
  readonly securitiesGains: number;
  readonly noninterestExpense: number;
  readonly incomeTax: number;
}

export function impactBetween(before: Forecast, after: Forecast, horizon = before.requestedMonths): ImpactView {
  const baseline = outcomeThrough(before, horizon);
  const changed = outcomeThrough(after, horizon);
  // Include the last common operating month, never savings from closing early.
  const months = Math.min(baseline.simulatedMonths, changed.simulatedMonths);
  if (!months || before.months[0]?.month !== after.months[0]?.month) throw new RangeError('no common forecast origin');
  const base = financialPeriod(before.reports.slice(0, months));
  const proposed = financialPeriod(after.reports.slice(0, months));
  const a = before.months[months - 1];
  const b = after.months[months - 1];
  const liquidity = (s: MonthSummary | undefined): number => (s && s.deposits > 0 ? s.cash / s.deposits : 0);
  const income = proposed.netIncome - base.netIncome;
  // Signed changes in statement amounts. Provision, expenses and tax subtract from earnings.
  const change = {
    netInterestIncome: proposed.interest - base.interest,
    provision: proposed.provision - base.provision,
    noninterestIncome: proposed.other - base.other,
    securitiesGains: proposed.gains - base.gains,
    noninterestExpense: proposed.expense - base.expense,
    incomeTax: proposed.tax - base.tax,
  };
  const parts = (Object.keys(change) as (keyof typeof change)[]).map(key => [key, Math.abs(change[key])] as const);
  const largest = parts.reduce((best, part) => (part[1] > best[1] ? part : best));
  return {
    months,
    baseline,
    changed,
    trading: {baseline:before.trading?.[months-1]??null,changed:after.trading?.[months-1]??null},
    valuation: {baseline:before.valuation?.[months-1]??null,changed:after.valuation?.[months-1]??null},
    organization: { baseline: before.organization[months - 1] ?? null, changed: after.organization[months - 1] ?? null },
    closesBank: changed.failure !== null,
    netInterestMargin: proposed.netInterestMargin === null || base.netInterestMargin === null ? null : proposed.netInterestMargin - base.netInterestMargin,
    depositFees: dollars(proposed.depositFees - base.depositFees),
    releaseBenefit: dollars(proposed.releaseBenefit - base.releaseBenefit),
    hasDepositBase: Boolean(a && b && a.deposits > 0 && b.deposits > 0),
    cashToDeposits: liquidity(b) - liquidity(a),
    driver: income === 0 || largest[1] === 0 ? 'none' : largest[0],
    netIncome: dollars(income),
    netInterestIncome: dollars(change.netInterestIncome),
    provision: dollars(change.provision),
    noninterestIncome: dollars(change.noninterestIncome),
    securitiesGains: dollars(change.securitiesGains),
    noninterestExpense: dollars(change.noninterestExpense),
    incomeTax: dollars(change.incomeTax),
    loans: dollars((b?.loans ?? 0) - (a?.loans ?? 0)),
    deposits: dollars((b?.deposits ?? 0) - (a?.deposits ?? 0)),
    leverageRatio: (b?.leverageRatio ?? 0) - (a?.leverageRatio ?? 0),
  };
}

/** Series of the economy a forecast is shown with: rates and the unemployment rate as they stand, prices as their change from today. */
export const FORECAST_ECONOMY = ['policyRate', 'treasury2y', 'treasury10y', 'mortgage30y', 'primeRate', 'unemploymentRate', 'housePrices', 'commercialRealEstate', 'equities'] as const;
export type ForecastEconomySeries = (typeof FORECAST_ECONOMY)[number];

/** The bank's months ahead on one economy, in dollars. */
export interface ForecastView {
  readonly trading?: NonNullable<Forecast["trading"]>;
  readonly common?: NonNullable<Forecast["common"]>;
  readonly valuation?: NonNullable<Forecast["valuation"]>;
  readonly requestedMonths: number;
  /** The last month end before the forecast; null at the start of a game. */
  readonly start: MonthPoint | null;
  readonly months: readonly MonthPoint[];
  /** Calendar periods of the statement, including partial periods at either end. */
  readonly periods: readonly {
    readonly label: string; readonly end: MonthPoint;
    readonly interest: number; readonly provision: number; readonly other: number; readonly gains: number;
    readonly depositFees: number; readonly releaseBenefit: number;
    readonly expense: number; readonly pretax: number; readonly tax: number; readonly net: number; readonly margin: number | null;
  }[];
  /** Set on closure, including the last month requested. */
  readonly failure: { readonly month: MonthRef; readonly reason: 'liquidity' | 'capital' } | null;
  /** The economy the forecast ran on, month by month; null in a game whose rates are frozen. */
  readonly economy: Readonly<Record<ForecastEconomySeries, readonly number[]>> | null;
  /** The lines of business on the same path, by the same periods. */
  readonly lines: LinesForecast;
  /** For each of the bank's own capital targets (10 §4.5), the first month of the forecast its ratio falls under it; null where it never does. */
  readonly capitalTargets: readonly { readonly id: CapitalTarget; readonly target: number; readonly missedFrom: MonthRef | null }[];
}

export function forecastView(catalog: Catalog, calendar: Calendar, state: GameState, forecast: Forecast): ForecastView {
  const last = state.summaries[state.summaries.length - 1];
  const months = forecast.reports.map(s => point(calendar, s));
  const byYear = forecast.requestedMonths > 24;
  const first = forecast.months[0]?.month ?? 0;
  const spans = calendarSpans(calendar, first, first + months.length - 1, byYear ? 'year' : 'quarter');
  const periods = spans.map(span => {
    const end = months[span.to - first] as MonthPoint;
    const period = financialPeriod(forecast.reports.slice(span.from - first, span.to - first + 1));
    const label = byYear ? String(end.month.year) : calendar.quarterLabel(monthIndex(span.to));
    return {
      label: span.months === (byYear ? MONTHS_PER_YEAR : MONTHS_PER_QUARTER) ? label : `${label}, ${span.months} mo`,
      end, interest: dollars(period.interest), provision: dollars(period.provision),
      depositFees: dollars(period.depositFees), releaseBenefit: dollars(period.releaseBenefit),
      other: dollars(period.other), gains: dollars(period.gains), expense: dollars(period.expense),
      pretax: dollars(period.pretaxIncome), tax: dollars(period.tax), net: dollars(period.netIncome),
      margin: period.netInterestMargin,
    };
  });
  const path = forecast.economy;
  let economy: ForecastView['economy'] = null;
  if (path && state.macro) {
    const { layout } = catalog.macro;
    const { at, count } = layout;
    const now = state.macro.values;
    const cell = (series: number, h: number) => path.values[h * count + series] as number;
    const level = (series: number) => Array.from({ length: forecast.months.length }, (_, h) => cell(series, h));
    const change = (series: number) => Array.from({ length: forecast.months.length }, (_, h) => cell(series, h) / (now[series] as number) - 1);
    economy = {
      policyRate: Array.from({ length: forecast.months.length }, (_, h) => (cell(at.fedFundsTargetLower, h) + cell(at.fedFundsTargetUpper, h)) / 2),
      treasury2y: level(layout.yieldAt[layout.tenor2y] as number),
      treasury10y: level(layout.yieldAt[layout.tenor10y] as number),
      mortgage30y: level(at.mortgage30y),
      primeRate: level(at.primeRate),
      unemploymentRate: level(at.unemploymentRate),
      housePrices: change(at.housePriceIndex),
      commercialRealEstate: change(at.crePriceIndex),
      equities: change(at.equityIndex),
    };
  }
  return {
    requestedMonths: forecast.requestedMonths,
    trading:forecast.trading??[],
    common:forecast.common??[],
    valuation:forecast.valuation??[],
    start: last ? point(calendar, reportingMonth(catalog, state.bank.ledger, last)) : null,
    lines: linesForecast(catalog, state, forecast, spans.map((span) => ({ from: span.from - first, to: span.to - first })), periods.map((period) => period.net)),
    periods,
    months,
    failure: forecast.failure ? { month: monthRef(calendar, forecast.failure.month), reason: forecast.failure.reason } : null,
    economy,
    capitalTargets: CAPITAL_TARGETS.map((id) => {
      const target = state.settings.capitalTargets[id];
      // A risk-based ratio is nothing while nothing is at risk, and is not judged then.
      const missed = forecast.months.find((s) => {
        const ratio = id === 'leverage' ? s.leverageRatio : id === 'cet1' ? s.cet1Ratio : s.totalRatio;
        return (id === 'leverage' || ratio > 0) && ratio < target;
      });
      return { id, target, missedFrom: missed ? monthRef(calendar, missed.month) : null };
    }),
  };
}

/** The spread of outcomes over many random economies, in dollars: for each month the 10th, 50th and 90th percentile of each figure. */
export interface FanView extends Omit<Fan, 'months'> {
  readonly months: readonly MonthRef[];
}

export function fanView(calendar: Calendar, fan: Fan): FanView {
  // Cents to dollars by dividing: multiplying by a hundredth is not the same figure to the last digit.
  const unit = (figure: FanFigure) => (figure === 'leverageRatio' ? 1 : CENTS);
  return {
    survivors: fan.survivors,
    failures: fan.failures,
    paths: fan.paths,
    months: fan.months.map((month) => monthRef(calendar, month)),
    figures: Object.fromEntries(
      FAN_FIGURES.map((figure) => {
        const band = fan.figures[figure];
        const to = (values: readonly (number | null)[]) => values.map((value) => value === null ? null : value / unit(figure));
        return [figure, { p10: to(band.p10), p50: to(band.p50), p90: to(band.p90) }];
      }),
    ) as unknown as FanView['figures'],
    shareClosed: fan.shareClosed,
  };
}
