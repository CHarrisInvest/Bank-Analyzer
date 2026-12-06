/**
 * One bank's starting balance sheet and yearly income from its call report
 * (14_ai_banks_and_competition.md §2, 06_entities_accounting_reporting.md §6). Every group of
 * lines ends in a line that takes what the named lines leave of the reported total, so assets
 * equal liabilities plus equity, and the income lines add up to net income, to the dollar.
 */
import { LOAN_BOOKS, REPRICING_BUCKETS, type BALANCE_SIDES, type LoanBook } from '@denovo/data-schema';
import type { LoanFeeTamConfig } from '../tam/config';
import type { BankSeedsConfig } from './config';

export type BalanceSide = (typeof BALANCE_SIDES)[number];
export interface BalanceLine {
  column: string;
  label: string;
  side: BalanceSide;
  group: string;
}

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const bookColumn = (book: string): string => `loan${cap(book)}`;

/** A loan book: lines of the loan schedule, each times a share. `foreignOffice` has none. */
export interface BookDef {
  id: LoanBook;
  label: string;
  parts: readonly { item: string; share: number }[];
}

/** The books in `LOAN_BOOKS` order, from the loan markets and national pools of the TAM config. */
export function bookDefs(tam: Pick<LoanFeeTamConfig, 'loans' | 'nationalPools'>, foreignOfficeLabel: string): BookDef[] {
  const defs = new Map<string, BookDef>();
  for (const entry of [...tam.loans, ...tam.nationalPools]) defs.set(entry.id, { id: entry.id, label: entry.label, parts: entry.banks });
  defs.set('foreignOffice', { id: 'foreignOffice', label: foreignOfficeLabel, parts: [] });
  return LOAN_BOOKS.map((id) => {
    const def = defs.get(id);
    if (!def) throw new Error(`config/loan-fee-tam.json has no loan market or national pool ${id}`);
    return def;
  });
}

const line = (column: string, label: string, side: BalanceSide, group: string): BalanceLine => ({ column, label, side, group });

export function balanceLines(books: readonly BookDef[]): BalanceLine[] {
  return [
    line('cash', 'Cash and balances at other banks', 'asset', 'cash'),
    line('fedFundsSold', 'Federal funds sold and securities bought under agreements to resell', 'asset', 'cash'),
    line('secTreasuryAgency', 'Treasury and agency debt', 'asset', 'securities'),
    line('secMunicipal', 'State and municipal securities', 'asset', 'securities'),
    line('secAgencyMbs', 'Agency mortgage-backed securities', 'asset', 'securities'),
    line('secOtherMbs', 'Other mortgage-backed securities', 'asset', 'securities'),
    line('secOtherDebt', 'Other debt securities', 'asset', 'securities'),
    line('equitySecurities', 'Equity securities', 'asset', 'securities'),
    line('tradingAssets', 'Trading assets', 'asset', 'securities'),
    ...books.map((book) => line(bookColumn(book.id), book.label, 'asset', 'loans')),
    line('allowance', 'Allowance for credit losses on loans', 'contraAsset', 'loans'),
    line('premises', 'Premises and equipment', 'asset', 'other'),
    line('otherRealEstate', 'Other real estate owned', 'asset', 'other'),
    line('goodwill', 'Goodwill', 'asset', 'other'),
    line('otherIntangibles', 'Other intangible assets', 'asset', 'other'),
    line('otherAssets', 'Other assets', 'asset', 'other'),
    line('depNoninterest', 'Noninterest-bearing deposits', 'liability', 'deposits'),
    line('depInterestChecking', 'Interest-bearing checking', 'liability', 'deposits'),
    line('depMoneyMarket', 'Money market deposit accounts', 'liability', 'deposits'),
    line('depSavings', 'Savings', 'liability', 'deposits'),
    line('depTimeSmall', 'Time deposits of $250,000 or less', 'liability', 'deposits'),
    line('depTimeLarge', 'Time deposits over $250,000', 'liability', 'deposits'),
    line('depForeign', 'Deposits in offices outside the United States', 'liability', 'deposits'),
    line('fedFundsPurchased', 'Federal funds purchased and securities sold under agreements to repurchase', 'liability', 'borrowings'),
    line('fhlbAdvances', 'Federal Home Loan Bank advances', 'liability', 'borrowings'),
    line('otherBorrowings', 'Other borrowed money', 'liability', 'borrowings'),
    line('subordinatedDebt', 'Subordinated notes and debentures', 'liability', 'borrowings'),
    line('tradingLiabilities', 'Trading liabilities', 'liability', 'other'),
    line('otherLiabilities', 'Other liabilities', 'liability', 'other'),
    line('preferredStock', 'Perpetual preferred stock', 'equity', 'equity'),
    line('commonStock', 'Common stock and surplus', 'equity', 'equity'),
    line('retainedEarnings', 'Retained earnings', 'equity', 'equity'),
    line('aoci', 'Accumulated other comprehensive income', 'equity', 'equity'),
    line('otherEquity', 'Other equity components', 'equity', 'equity'),
    line('noncontrollingInterests', 'Noncontrolling interests', 'equity', 'equity'),
  ];
}

/** Amounts carried beside the balance sheet. `count` columns are plain numbers. */
export const MEMO_COLUMNS = [
  { name: 'loansHeldForSale', unit: 'dollars', label: 'Loans held for sale (part of the loan books)' },
  { name: 'secHeldToMaturity', unit: 'dollars', label: 'Securities held to maturity (part of the securities lines)' },
  { name: 'secUnrealizedGain', unit: 'dollars', label: 'Fair value less cost of debt securities, both kinds (negative for a loss)' },
  { name: 'secPledged', unit: 'dollars', label: 'Securities pledged' },
  { name: 'servicingAssets', unit: 'dollars', label: 'Mortgage servicing assets (part of other intangible assets)' },
  { name: 'depBrokered', unit: 'dollars', label: 'Brokered deposits' },
  { name: 'depReciprocal', unit: 'dollars', label: 'Reciprocal deposits' },
  { name: 'depListing', unit: 'dollars', label: 'Deposits from listing services' },
  { name: 'depPublic', unit: 'dollars', label: 'Deposits of states and municipalities' },
  { name: 'depUninsured', unit: 'dollars', label: 'Uninsured deposits (reported by larger banks, otherwise from accounts over $250,000)' },
  { name: 'depAccounts', unit: 'count', label: 'Deposit accounts' },
  { name: 'fhlbWithinYear', unit: 'dollars', label: 'Federal Home Loan Bank advances due or repricing within a year' },
  { name: 'unusedHomeEquity', unit: 'dollars', label: 'Unused home equity lines' },
  { name: 'unusedCard', unit: 'dollars', label: 'Unused credit card lines' },
  { name: 'unusedConstruction', unit: 'dollars', label: 'Unused construction and land loan commitments' },
  { name: 'unusedCommercialRealEstate', unit: 'dollars', label: 'Unused commitments for real estate loans not yet secured' },
  { name: 'unusedCommercial', unit: 'dollars', label: 'Unused commercial and industrial commitments' },
  { name: 'unusedOther', unit: 'dollars', label: 'Other unused commitments' },
  { name: 'standbyLetters', unit: 'dollars', label: 'Standby letters of credit' },
  { name: 'fiduciaryAssets', unit: 'dollars', label: 'Trust, retirement and investment agency assets' },
  { name: 'employees', unit: 'count', label: 'Full-time equivalent employees' },
] as const;

const FIDUCIARY_ITEMS = ['personalTrustManaged', 'personalTrustNonManaged', 'otherRetirementManaged', 'otherRetirementNonManaged', 'investmentAgencyManaged', 'investmentAdvisoryNonManaged'];
const UNINSURED_LIMIT = 250_000;
/** Call report figures are whole thousands of dollars: a difference smaller than half a cent is arithmetic, not money. */
const ROUNDING_DOLLARS = 0.005;

/** Reads one item of the bank's latest call report, dollars. */
export type Reader = (item: string) => number;

export interface Sheet {
  values: Record<string, number>;
  /** Book balances in `books` order. */
  books: number[];
  /** Loan schedule lines scaled as the books are (net of unearned income). */
  loanScale: number;
  /** Assets less liabilities and equity as the bank reported them. */
  reportedGap: number;
  /** Loans on the balance sheet less the loan schedule total. */
  loanScheduleGap: number;
  /** Lines of the loan schedule less the schedule's own total, before scaling. */
  loanLinesGap: number;
}

export function buildSheet(v: Reader, books: readonly BookDef[], loanTotalItems: readonly string[]): Sheet {
  const out: Record<string, number> = {};
  out.cash = v('cashNoninterest') + v('cashInterest');
  out.fedFundsSold = v('fedFundsSold') + v('reverseRepos');

  // Securities: held to maturity at cost, available for sale at fair value, as on the balance sheet.
  const classes: Record<string, number> = {
    secTreasuryAgency: v('treasuryHtm') + v('treasuryAfs') + v('agencyHtm') + v('agencyAfs'),
    secMunicipal: v('municipalHtm') + v('municipalAfs'),
    secAgencyMbs: v('agencyPassThroughHtm') + v('agencyPassThroughAfs') + v('agencyCmoHtm') + v('agencyCmoAfs') + v('agencyCommercialMbsHtm') + v('agencyCommercialMbsAfs'),
    secOtherMbs: v('otherMbsHtm') + v('otherMbsAfs'),
  };
  const carrying = v('htmSecurities') + v('afsSecurities');
  const named = Object.values(classes).reduce((total, value) => total + value, 0);
  const fit = named > carrying && named > 0 ? carrying / named : 1;
  for (const [column, value] of Object.entries(classes)) out[column] = value * fit;
  out.secOtherDebt = Math.max(0, carrying - named * fit);
  out.equitySecurities = v('equitySecurities');
  out.tradingAssets = v('tradingAssets');

  // Loans: the schedule's lines by book, net of unearned income, plus loans booked abroad.
  const domestic = v('totalLoans');
  const raw = books.map((book) => Math.max(0, book.parts.reduce((total, part) => total + part.share * v(part.item), 0)));
  const rawTotal = raw.reduce((total, value) => total + value, 0);
  const loanScale = rawTotal > 0 ? domestic / rawTotal : 1;
  const balances = raw.map((value) => value * loanScale);
  const foreign = Math.max(0, v('totalLoansConsolidated') - domestic);
  const spare = books.findIndex((book) => book.id === 'otherLoans');
  if (rawTotal <= 0 && domestic > 0) balances[spare] = domestic;
  balances[books.findIndex((book) => book.id === 'foreignOffice')] = foreign;
  books.forEach((book, k) => (out[bookColumn(book.id)] = balances[k] ?? 0));
  out.allowance = v('allowance');

  out.premises = v('premises');
  out.otherRealEstate = v('otherRealEstate');
  out.goodwill = Math.min(v('goodwill'), v('intangibles'));
  out.otherIntangibles = v('intangibles') - out.goodwill;
  const loans = balances.reduce((total, value) => total + value, 0);
  const assetsNamed =
    out.cash + out.fedFundsSold + carrying + out.equitySecurities + out.tradingAssets + loans - out.allowance + out.premises + out.otherRealEstate + out.goodwill + out.otherIntangibles;
  out.otherAssets = v('totalAssets') - assetsNamed;

  // Deposits: noninterest-bearing and time deposits as reported; the rest of domestic deposits is
  // shared among checking, money market and savings. A bank whose noninterest-bearing deposits
  // exceed its transaction accounts reports some of them as savings, and those lines shrink to fit.
  const domesticDeposits = Math.max(0, v('domesticDeposits'));
  out.depNoninterest = Math.min(Math.max(0, v('noninterestDeposits')), domesticDeposits);
  const time: [number, number] = [Math.max(0, v('timeUnder100') + v('time100to250')), Math.max(0, v('timeOver250'))];
  const timeRoom = domesticDeposits - out.depNoninterest;
  const timeFit = time[0] + time[1] > timeRoom ? timeRoom / (time[0] + time[1]) : 1;
  out.depTimeSmall = time[0] * timeFit;
  out.depTimeLarge = time[1] * timeFit;
  const liquid: [number, number, number] = [Math.max(0, v('transactionAccounts') - v('noninterestDeposits')), Math.max(0, v('moneyMarket')), Math.max(0, v('otherSavings'))];
  const liquidRoom = Math.max(0, timeRoom - out.depTimeSmall - out.depTimeLarge);
  const liquidTotal = liquid[0] + liquid[1] + liquid[2];
  out.depMoneyMarket = liquidTotal > 0 ? (liquidRoom * liquid[1]) / liquidTotal : 0;
  out.depSavings = liquidTotal > 0 ? (liquidRoom * liquid[2]) / liquidTotal : 0;
  // What the other lines leave. Where they leave nothing, the subtraction can end a hair below zero; a balance is never negative.
  const interestChecking = domesticDeposits - out.depNoninterest - out.depTimeSmall - out.depTimeLarge - out.depMoneyMarket - out.depSavings;
  out.depInterestChecking = interestChecking < 0 && interestChecking > -ROUNDING_DOLLARS ? 0 : interestChecking;
  out.depForeign = v('foreignDeposits');
  out.fedFundsPurchased = v('fedFundsPurchased') + v('repos');
  out.fhlbAdvances = Math.min(v('fhlbAdvances'), v('otherBorrowedMoney'));
  out.otherBorrowings = v('otherBorrowedMoney') - out.fhlbAdvances;
  out.subordinatedDebt = v('subordinatedDebt');
  out.tradingLiabilities = v('tradingLiabilities');
  const liabilitiesNamed = v('domesticDeposits') + out.depForeign + out.fedFundsPurchased + out.fhlbAdvances + out.otherBorrowings + out.subordinatedDebt + out.tradingLiabilities;
  out.otherLiabilities = v('totalLiabilities') - liabilitiesNamed;

  out.preferredStock = v('preferredStock');
  out.commonStock = v('commonStock') + v('surplus');
  out.retainedEarnings = v('retainedEarnings');
  out.aoci = v('aoci');
  out.noncontrollingInterests = v('noncontrollingInterests');
  out.otherEquity = v('totalEquity') - (out.preferredStock + out.commonStock + out.retainedEarnings + out.aoci + out.noncontrollingInterests);

  out.loansHeldForSale = v('loansHeldForSale');
  out.secHeldToMaturity = v('htmSecurities');
  out.secUnrealizedGain = v('htmFairValue') - v('htmCost') + (v('afsSecurities') - v('afsCost'));
  out.secPledged = v('pledgedSecurities');
  out.servicingAssets = v('servicingAssets');
  out.depBrokered = v('brokeredDeposits');
  out.depReciprocal = v('reciprocalDeposits');
  out.depListing = v('listingServiceDeposits');
  out.depPublic = v('publicTransaction') + v('publicNontransaction');
  const overLimit = Math.max(0, v('depositsOver250') - UNINSURED_LIMIT * v('accountsOver250'));
  out.depUninsured = Math.min(domesticDeposits + out.depForeign, v('uninsuredEstimate') > 0 ? v('uninsuredEstimate') : overLimit);
  out.depAccounts = v('accounts250OrLess') + v('accountsOver250');
  out.fhlbWithinYear = Math.min(out.fhlbAdvances, v('fhlbAdvancesWithinYear'));
  for (const name of ['unusedHomeEquity', 'unusedCard', 'unusedConstruction', 'unusedCommercialRealEstate', 'unusedCommercial', 'unusedOther', 'standbyLetters']) out[name] = v(name);
  out.fiduciaryAssets = FIDUCIARY_ITEMS.reduce((total, item) => total + v(item), 0);
  out.employees = v('employees');

  return {
    values: out,
    books: balances,
    loanScale,
    reportedGap: v('totalAssets') - v('totalLiabilities') - v('totalEquity'),
    loanScheduleGap: v('loansHeldForSale') + v('loansHeldForInvestment') - v('totalLoansConsolidated'),
    loanLinesGap: rawTotal - loanTotalItems.reduce((total, item) => total + v(item), 0),
  };
}

/** Assets less contra-assets, less liabilities and equity, from the lines themselves. */
export function tieOut(lines: readonly BalanceLine[], value: (column: string) => number): number {
  let gap = 0;
  for (const entry of lines) gap += (entry.side === 'asset' ? 1 : -1) * value(entry.column);
  return gap;
}

export interface IncomeLine {
  column: string;
  label: string;
  sign: 1 | -1;
}

/** Yearly income lines. The four marked "what is left" take the rest of a reported total. */
export const INCOME_LINES: readonly IncomeLine[] = [
  { column: 'incLoans', label: 'Interest and fees on loans and leases', sign: 1 },
  { column: 'incSecurities', label: 'Interest and dividends on securities', sign: 1 },
  { column: 'incBalances', label: 'Interest on balances at banks and federal funds sold', sign: 1 },
  { column: 'incOtherInterest', label: 'Other interest income (what is left of the total)', sign: 1 },
  { column: 'expTransaction', label: 'Interest on transaction accounts', sign: -1 },
  { column: 'expSavings', label: 'Interest on savings and money market accounts', sign: -1 },
  { column: 'expTime', label: 'Interest on time deposits', sign: -1 },
  { column: 'expForeignDeposits', label: 'Interest on deposits in offices outside the United States', sign: -1 },
  { column: 'expFedFunds', label: 'Interest on federal funds purchased and repurchase agreements', sign: -1 },
  { column: 'expBorrowings', label: 'Interest on other borrowings and subordinated debt', sign: -1 },
  { column: 'expOtherInterest', label: 'Other interest expense (what is left of the total)', sign: -1 },
  { column: 'expProvision', label: 'Provision for credit losses', sign: -1 },
  { column: 'incServiceCharges', label: 'Service charges on deposit accounts', sign: 1 },
  { column: 'incFiduciary', label: 'Fiduciary income', sign: 1 },
  { column: 'incBrokerageInsurance', label: 'Brokerage, investment banking and insurance income', sign: 1 },
  { column: 'incMortgageBanking', label: 'Loan servicing fees and gains on loan sales', sign: 1 },
  { column: 'incTrading', label: 'Trading revenue', sign: 1 },
  { column: 'incOtherNoninterest', label: 'Other noninterest income (what is left of the total)', sign: 1 },
  { column: 'incOneTime', label: 'Gains on securities and other assets, and other items outside the run-rate', sign: 1 },
  { column: 'expSalaries', label: 'Salaries and benefits', sign: -1 },
  { column: 'expPremises', label: 'Premises and equipment expense', sign: -1 },
  { column: 'expIntangibles', label: 'Amortization and impairment of intangibles', sign: -1 },
  { column: 'expOtherNoninterest', label: 'Other noninterest expense (what is left of the total)', sign: -1 },
  { column: 'expTaxes', label: 'Income taxes', sign: -1 },
];

/** Yearly income lines from a reader of yearly amounts. `incOneTime` takes what the others leave of net income. */
export function buildIncome(y: Reader): Record<string, number> {
  const out: Record<string, number> = {};
  out.incLoans = y('loanInterest') + y('leaseIncome');
  out.incSecurities = y('securitiesInterest');
  out.incBalances = y('balancesInterest') + y('fedFundsSoldInterest');
  out.incOtherInterest = y('totalInterestIncome') - out.incLoans - out.incSecurities - out.incBalances;
  out.expTransaction = y('transactionInterest');
  out.expSavings = y('savingsInterest');
  out.expTime = y('timeSmallInterest') + y('timeLargeInterest');
  out.expForeignDeposits = y('foreignDepositInterest');
  out.expFedFunds = y('fedFundsPurchasedInterest');
  out.expBorrowings = y('borrowingsInterest') + y('subordinatedDebtInterest');
  out.expOtherInterest = y('totalInterestExpense') - out.expTransaction - out.expSavings - out.expTime - out.expForeignDeposits - out.expFedFunds - out.expBorrowings;
  out.expProvision = y('provision');
  out.incServiceCharges = y('serviceCharges');
  out.incFiduciary = y('fiduciaryIncome');
  out.incBrokerageInsurance = y('brokerageInsuranceIncome');
  out.incMortgageBanking = y('servicingFees') + y('loanSaleGains');
  out.incTrading = y('tradingRevenue');
  out.incOtherNoninterest =
    y('totalNoninterestIncome') - y('otherAssetGains') - out.incServiceCharges - out.incFiduciary - out.incBrokerageInsurance - out.incMortgageBanking - out.incTrading;
  out.expSalaries = y('salaries');
  out.expPremises = y('premisesExpense');
  out.expIntangibles = y('goodwillImpairment') + y('intangibleAmortization');
  out.expOtherNoninterest = y('totalNoninterestExpense') - out.expSalaries - out.expPremises - out.expIntangibles;
  out.expTaxes = y('incomeTaxes');
  out.incOneTime = 0;
  out.incNetIncome = y('netIncome');
  out.incOneTime = out.incNetIncome - INCOME_LINES.reduce((total, entry) => total + entry.sign * (out[entry.column] ?? 0), 0);
  out.divCommon = y('commonDividends');
  out.divPreferred = y('preferredDividends');
  return out;
}

const REPRICE_SUFFIX: Record<(typeof REPRICING_BUCKETS)[number], string> = {
  months3: 'Reprice3m',
  months12: 'Reprice12m',
  years3: 'Reprice3y',
  years5: 'Reprice5y',
  years15: 'Reprice15y',
  over15: 'RepriceOver15y',
};
const shares = (amounts: number[]): number[] => {
  const total = amounts.reduce((sum, value) => sum + value, 0);
  return total > 0 ? amounts.map((value) => value / total) : amounts.map(() => Number.NaN);
};

/** Shares of loans and of debt securities by time to maturity or repricing; NaN where the bank reports none. */
export function repricing(v: Reader, securities: BankSeedsConfig['securities']): { loans: number[]; securities: number[] } {
  const loans = REPRICING_BUCKETS.map((bucket) => v(`firstLien${REPRICE_SUFFIX[bucket]}`) + v(`otherLoans${REPRICE_SUFFIX[bucket]}`));
  const debt = REPRICING_BUCKETS.map(
    (bucket) =>
      v(`debt${REPRICE_SUFFIX[bucket]}`) +
      v(`passThrough${REPRICE_SUFFIX[bucket]}`) +
      (bucket === securities.otherMbsShortBucket ? v('otherMbsLife3y') : 0) +
      (bucket === securities.otherMbsLongBucket ? v('otherMbsLifeOver3y') : 0),
  );
  return { loans: shares(loans), securities: shares(debt) };
}
