/** Player reports (06 §3, 20 §2). Read only closed records. */
import { leafOf } from '../accounting/coa';
import { entriesBetween, journalFrom, periodRecord, type Ledger } from '../accounting/ledger';
import { annualized, bookPeriod, ratio, trailingYear } from '../accounting/period';
import { incomeTotals } from '../accounting/selectors';
import { totalAssets } from '../bank/measures';
import type { Catalog } from '../bank/catalog';
import { EXEMPT, INVENTORY } from '../businesses/capital-markets';
import type { PeerFigure } from '../industry/selectors';
import type { CreditQualityView } from './credit-views';
import type { GameState, MonthSummary } from './state';

/** Cents. A release recognizes the current deferred asset, which can change during the month. */
export function releaseBenefit(reserved: boolean, tax: Pick<GameState['bank']['tax'], 'valuationAllowanceInPlace' | 'deferredExpense'>) {
  return reserved && !tax.valuationAllowanceInPlace ? -tax.deferredExpense : 0;
}

/** Cents, except the gross-up which may include a fraction of a cent. */
type MonthlyBalances = Pick<MonthSummary, 'month' | 'cash' | 'loans' | 'securities' | 'deposits'>;
export function reportingMonth<T extends MonthlyBalances>(catalog: Catalog, ledger: Ledger, s: T, benefit = 0) {
  const { chart, roles } = catalog;
  const { closing, activity } = periodRecord(ledger, s.month);
  const balance = (code: string) => closing[leafOf(chart, code)] as number;
  const { securitiesGains, noninterestIncome, incomeTax } = incomeTotals(chart, activity);
  // Both kinds of municipal debt credit the same RI memo account. Count it only once.
  const exempt = new Set(catalog.securities.filter(c => c.tax !== 'taxable').map(c => c.interestIncome));
  exempt.add(roles.municipalLoanInterest);
  // A dealer's unsold municipal bonds pay exempt coupons too. Its taxable coupons are ordinary interest.
  exempt.add(EXEMPT);
  let exemptInterest = 0;
  for (const code of exempt) exemptInterest -= activity[leafOf(chart, code)] as number;
  const rate = catalog.config.tax.federalRate;
  const adjustment = exemptInterest === 0 ? 0 : rate < 1 ? exemptInterest * rate / (1 - rate) : null;
  // Earning balances behind RI 1. Exclude negative cash at a failed close, marks on
  // derivatives and interest receivable. Include HFS even though it is outside the ACL book,
  // and bonds a dealer has yet to sell, whose coupons are in RI 1.
  const earningAssets = Math.max(0, s.cash) + balance(catalog.config.correspondent.asset) + s.loans + s.securities + balance(roles.fedFundsSold)
    + balance(roles.loansHeldForSale) + balance(roles.homeLoanBankStock)
    + balance(roles.reserveBankStock) + balance(roles.hedgeCollateral) + balance(INVENTORY)
    + balance(catalog.config.community.accounts.deposits);
  const depositFees = -(activity[leafOf(chart, roles.serviceCharges)] as number);
  return { ...s, depositFees, releaseBenefit: benefit, securitiesGains, noninterestIncome, incomeTax, exemptInterest, adjustment, earningAssets };
}
export type ReportingMonth = ReturnType<typeof reportingMonth<MonthSummary>>;

/** Dollar drill-down. The summary already includes forgiveness and losses on defaulted
 * notes. Recover the gross side from the ACL credits, never from provision or changes in ACL. */
export function lossDetail(catalog: Catalog, ledger: Ledger, months: readonly MonthSummary[]) {
  const first = months[0];
  const last = months.at(-1);
  if (!first || !last || first.month < journalFrom(ledger)) return null;
  const allowance = leafOf(catalog.chart, catalog.roles.allowance);
  let recovered = 0;
  for (const entry of entriesBetween(ledger, first.month, last.month)) {
    if (entry.source !== 'loans.recovered' && entry.source !== 'community.recovered') continue;
    for (const line of entry.lines) if (line.account === allowance) recovered -= line.amount;
  }
  const net = months.reduce((sum, m) => sum + m.netChargeOffs, 0);
  return { chargedOff: (net + recovered) / 100, recovered: recovered / 100, net: net / 100 };
}

/** Sum flows before annualizing. Each closed month contributes one balance. */
type FinancialMonth = Omit<ReportingMonth, 'leverageRatio' | 'category' | 'wellCapitalized' | 'cet1Ratio' | 'totalRatio' | 'borrowed' | 'equity' | 'taxRate'>;
export function financialPeriod(months: readonly FinancialMonth[]) {
  const book = bookPeriod(months);
  const count = months.length;
  let loans = 0;
  let earning = 0;
  let interest = 0;
  let adjustment: number | null = 0;
  let other = 0;
  let gains = 0;
  let provision = 0;
  let tax = 0;
  let depositFees = 0;
  let releaseBenefit = 0;
  for (const s of months) {
    loans += s.loans;
    earning += s.earningAssets;
    interest += s.netInterestIncome;
    if (s.adjustment === null) adjustment = null;
    else if (adjustment !== null) adjustment += s.adjustment;
    other += s.noninterestIncome;
    gains += s.securitiesGains;
    provision += s.provision;
    tax += s.incomeTax;
    depositFees += s.depositFees;
    releaseBenefit += s.releaseBenefit;
  }
  const averageLoans = count ? loans / count : 0;
  const averageEarning = count ? earning / count : 0;
  const equivalent = adjustment === null ? null : interest + adjustment;
  return {
    ...book, averageLoans, averageEarning, interest, adjustment, other, gains, provision, tax, depositFees, releaseBenefit,
    chargeOffRate: ratio(book.annualLoss, averageLoans),
    netInterestMargin: equivalent === null ? null : ratio(annualized(equivalent, count), averageEarning),
    efficiencyRatio: equivalent === null ? null : ratio(book.expense, equivalent + other),
    // Competitors report book income and store no loan balance history.
    peerMargin: ratio(annualized(interest, count), averageEarning),
    peerEfficiency: ratio(book.expense, interest + other),
    peerLossRate: ratio(book.annualLoss, months.at(-1)?.loans ?? 0),
  };
}

export function playerFigures(catalog: Catalog, state: GameState, quality: CreditQualityView) {
  const { ledger } = state.bank;
  const year = trailingYear(state.summaries);
  const last = year.at(-1);
  const period = financialPeriod(year.map(s => reportingMonth(catalog, ledger, s)));
  const figures: Readonly<Record<PeerFigure, number | null>> = {
    netInterestMargin: period.netInterestMargin,
    returnOnAssets: period.returnOnAssets,
    efficiencyRatio: period.efficiencyRatio,
    chargeOffRate: period.chargeOffRate,
    noncurrentShare: ratio(quality.days90 + quality.nonaccrual, quality.loans),
    equityToAssets: last ? ratio(last.equity, last.totalAssets) : null,
    loansToDeposits: last ? ratio(last.loans, last.deposits) : null,
  };
  const comparable = { ...figures, netInterestMargin: period.peerMargin, efficiencyRatio: period.peerEfficiency, chargeOffRate: period.peerLossRate };
  return {
    assets: (last?.totalAssets ?? totalAssets(catalog, ledger.balances)) / 100, months: year.length, figures, comparable,
    costRatio: period.costRatio,
    detail: last ? {
      losses: lossDetail(catalog, ledger, year),
      averageLoans: period.averageLoans / 100,
      averageEarning: period.averageEarning / 100,
      averageAssets: period.averageAssets / 100,
      interest: period.interest / 100,
      adjustment: period.adjustment === null ? null : period.adjustment / 100,
      noninterestIncome: period.other / 100,
      expense: period.expense / 100,
    } : null,
  };
}
