/**
 * Income tax (17_tax.md): current tax on year-to-date taxable income with loss carryforwards,
 * deferred tax on timing differences, and a valuation allowance until the bank is durably
 * profitable. Federal and apportioned state losses are tracked separately.
 */
import { credit, debit, periodRecord, post, type PostingLine } from '../accounting/ledger';
import { leafOf } from '../accounting/coa';
import { createCalendar } from '../core/time';
import { monthIndex } from '../core/ids';
import { cents, roundHalfAway } from '../core/money';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import { classTotal, pretaxIncome, totalAssets } from './measures';
import { hedgeOci } from './hedges';
import { exemptHoldings } from './securities-book';
import { propertyWrittenDown } from './workouts';

export interface TaxState {
  /** State equivalents of the federal bases below. One pooled schedule for the bank. */
  stateNolAtYearStart: number;
  stateNol: number;
  stateTaxableIncome: number;
  stateYtdTaxableIncome: number;
  /** YTD liabilities and the outstanding amount for each return (negative for overpayment). */
  federalUnpaid: number;
  stateUnpaid: number;
  federalCurrent: number;
  stateCurrent: number;
  disallowedCarry: number;
  disallowedPremium: number;
  /** Loss carryforward at the start of the tax year, cents. */
  nolAtYearStart: number;
  /** Loss carryforward after this year's results so far, cents. */
  nol: number;
  /** Federal taxable income and combined current tax of the tax year so far, cents. */
  ytdTaxableIncome: number;
  ytdCurrentTax: number;
  /** The allowance for credit losses when tax was last computed: its change is not deductible. */
  allowanceForLoansAtLastStep: number;
  /** Deferred tax assets by source, before the valuation allowance, cents. */
  dtaLossCarryforward: number;
  dtaTimingDifferences: number;
  /** Deferred tax on unrealized securities losses (asset) or gains (liability), carried in OCI. */
  dtaUnrealizedLosses: number;
  dtlUnrealizedGains: number;
  valuationAllowance: number;
  /** True while deferred tax assets are fully reserved, as at a new bank. */
  valuationAllowanceInPlace: boolean;
  /** Evidence at the latest review. Null when not observed or not needed for release. */
  trailingPretax: number | null;
  forecastPretax: number | null;
  /** Unpaid current tax, total tax receivable and the part due from the prior year, cents. */
  payable: number;
  receivable: number;
  refundDue: number;
  /** Last month's figures. */
  rate: number;
  taxableIncome: number;
  currentExpense: number;
  deferredExpense: number;
}

export function createTaxState(): TaxState {
  return {
    stateNolAtYearStart: 0,
    stateNol: 0,
    stateTaxableIncome: 0,
    stateYtdTaxableIncome: 0,
    federalUnpaid: 0,
    stateUnpaid: 0,
    federalCurrent: 0,
    stateCurrent: 0,
    disallowedCarry: 0,
    disallowedPremium: 0,
    nolAtYearStart: 0,
    nol: 0,
    ytdTaxableIncome: 0,
    ytdCurrentTax: 0,
    allowanceForLoansAtLastStep: 0,
    dtaLossCarryforward: 0,
    dtaTimingDifferences: 0,
    dtaUnrealizedLosses: 0,
    dtlUnrealizedGains: 0,
    valuationAllowance: 0,
    valuationAllowanceInPlace: true,
    trailingPretax: null,
    forecastPretax: null,
    payable: 0,
    receivable: 0,
    refundDue: 0,
    rate: 0,
    taxableIncome: 0,
    currentExpense: 0,
    deferredExpense: 0,
  };
}

/**
 * The combined rate: federal plus each state's add-on weighted by `weights` (the organization's
 * apportioned shares; any positive scale).
 */
export function taxRate(catalog: Catalog, weights: Readonly<Record<string, number>>): number {
  const { federalRate, stateRates } = catalog.config.tax;
  let total = 0;
  let weighted = 0;
  for (const state of Object.keys(weights).sort()) {
    const weight = weights[state] as number;
    const rate = stateRates[state];
    if (rate === undefined) throw new RangeError(`tax/rates.json has no rate for ${state}`);
    if (!Number.isFinite(weight) || weight < 0) throw new RangeError(`tax weight for ${state} must be finite and nonnegative, got ${weight}`);
    total += weight;
    weighted += weight * rate;
  }
  return federalRate + (total > 0 ? weighted / total : 0);
}

/** The allowance for loans, the reserve for unfunded commitments, and what property taken in foreclosure has been written down since: none is deductible until the loss it is for is taken. */
function sumAllowance(bank: PlayerBank): number {
  let total = propertyWrittenDown(bank.loans.workouts);
  for (let i = 0; i < bank.loans.allowance.length; i++) total += (bank.loans.allowance[i] as number) + (bank.loans.unfunded[i] as number);
  return total;
}

/** The current month counts at close. The opening period (-1) never does. */
function trailingPretax(catalog: Catalog, bank: PlayerBank, period: number, months: number): number | null {
  if (period + 1 < months) return null;
  let total = pretaxIncome(catalog, bank.ledger.balances);
  for (let i = 1; i < months; i++) total += pretaxIncome(catalog, periodRecord(bank.ledger, period - i).activity);
  return total;
}

/** A change in a balance as a posting line: an increase on the account's normal side. */
function move(account: string, change: number, normal: 'debit' | 'credit'): PostingLine {
  const amount = cents(Math.abs(change));
  return (change >= 0) === (normal === 'debit') ? debit(account, amount) : credit(account, amount);
}

/** The losses made before opening start the first tax year's taxable income. Call once, after `capitalize`. */
export function openTaxYear(catalog: Catalog, bank: PlayerBank): void {
  const opening = bank.ledger.periods[0];
  if (opening) {
    bank.tax.ytdTaxableIncome = pretaxIncome(catalog, opening.activity);
    bank.tax.stateYtdTaxableIncome = bank.tax.ytdTaxableIncome;
  }
}

export interface TaxMonth {
  /** Combined rate for the month, from `taxRate`. */
  readonly rate: number;
  readonly quarterEnd: boolean;
  readonly yearEnd: boolean;
  /** Expenses of the month that are never deductible (civil money penalties: 17 §2), cents. */
  readonly nondeductible?: number;
  /** No release without positive forward evidence. Computed lazily at eligible quarter ends. */
  readonly forecastPretax?: () => number;
}

/**
 * The estimated payment made at the start of a quarter: the tax accrued and not yet paid. Call
 * before the funding step, which has to find the cash for it like any other outflow.
 */
export function payIncomeTax(catalog: Catalog, bank: PlayerBank, period: number): void {
  const { roles, chart } = catalog;
  const tax = bank.tax;
  if (tax.refundDue > 0 && createCalendar(catalog.config.game.startDate).monthOfYear(monthIndex(period)) === catalog.config.tax.refundMonth) {
    const amount = cents(tax.refundDue);
    post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.refund', lines: [debit(roles.cash, amount), credit(roles.taxesReceivable, amount)] });
    tax.receivable -= tax.refundDue;
    tax.refundDue = 0;
  }
  if (!(tax.payable > 0)) return;
  post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.paid', lines: [debit(roles.taxesPayable, cents(tax.payable)), credit(roles.cash, cents(tax.payable))] });
  tax.payable = 0;
  tax.federalUnpaid = Math.min(0, tax.federalUnpaid);
  tax.stateUnpaid = Math.min(0, tax.stateUnpaid);
}

/** Federal adjustment in cents. Use the same half-month exposure for purchases and
 * sales as coupon accrual. A sold bond can earn interest and incur carry in its last month. */
export function municipalAdjustment(catalog: Catalog, bank: PlayerBank) {
  const { ledger, securities } = bank;
  const { exemptQualified, exemptOther, openingQualified, openingOther } = securities.month;
  const loan = catalog.loans.find(p => p.ledger.interestIncome === catalog.roles.municipalLoanInterest);
  const municipal = leafOf(catalog.chart, catalog.roles.municipalLoanInterest);
  const interest = exemptQualified + exemptOther - (ledger.balances[municipal] as number);
  const open = ledger.periods.at(-1)?.closing ?? ledger.balances;
  const end = ledger.balances;
  const expense = classTotal(catalog, end, 'interestExpense');
  if (expense <= 0) return { interest, carry: 0 };
  const assets = totalAssets(catalog, open) + totalAssets(catalog, end);
  const loanAccount = loan && leafOf(catalog.chart, loan.ledger.balance);
  const loans = loanAccount === undefined ? 0 : (open[loanAccount] as number) + (end[loanAccount] as number);
  const held = exemptHoldings(catalog, securities);
  const shares = catalog.config.tax.exemptInterest.disallowedCarry;
  const weighted = (openingQualified + held.qualified) * shares.exemptQualified + (openingOther + held.other + loans) * shares.exempt;
  const carry = assets > 0 ? roundHalfAway(expense * Math.min(1, weighted / assets)) : 0;
  return { interest, carry };
}

/** One jurisdiction's YTD liability. Recompute usage from opening NOL every month,
 * so a subsequent loss restores earlier usage without a carryback. */
function liability(base: number, opening: number, limit: number, rate: number) {
  const used = Math.min(opening, roundHalfAway(Math.max(0, base) * limit));
  return { nol: opening - used - Math.min(0, base), current: roundHalfAway(Math.max(0, base - used) * rate) };
}

/**
 * The month's tax entries. Call after everything else that affects the month's income or the
 * securities marks, and before the close.
 */
export function accrueIncomeTax(catalog: Catalog, bank: PlayerBank, period: number, month: TaxMonth): void {
  const { roles, chart } = catalog;
  const config = catalog.config.tax;
  const tax = bank.tax;
  const { rate } = month;

  const { federalRate, nolUsageLimit, fdicPhaseOut } = config;
  const stateRate = rate - federalRate;
  if (!Number.isFinite(rate) || stateRate < 0) throw new RangeError('invalid combined tax rate');
  const { balances, periods } = bank.ledger;
  const allowance = sumAllowance(bank);
  const common = pretaxIncome(catalog, balances) + (allowance - tax.allowanceForLoansAtLastStep) + (month.nondeductible ?? 0);
  tax.allowanceForLoansAtLastStep = allowance;

  const municipal = municipalAdjustment(catalog, bank);
  tax.disallowedCarry = municipal.carry;
  const assets = (bank.fees.yearEndAssets || totalAssets(catalog, periods[0]?.closing ?? balances)) / 100;
  const fraction = Math.min(1, Math.max(0, (assets - fdicPhaseOut.startDollars) / (fdicPhaseOut.fullDollars - fdicPhaseOut.startDollars)));
  tax.disallowedPremium = roundHalfAway((balances[leafOf(chart, roles.depositInsurance)] as number) * fraction);
  tax.taxableIncome = common - municipal.interest + municipal.carry + tax.disallowedPremium;
  // Interest accounts are credit-negative. Only Treasury interest leaves the state base.
  tax.stateTaxableIncome = common + (balances[leafOf(chart, roles.treasuryInterest)] as number);
  tax.ytdTaxableIncome += tax.taxableIncome;
  tax.stateYtdTaxableIncome += tax.stateTaxableIncome;

  const federal = liability(tax.ytdTaxableIncome, tax.nolAtYearStart, nolUsageLimit, federalRate);
  const state = liability(tax.stateYtdTaxableIncome, tax.stateNolAtYearStart, nolUsageLimit, stateRate);
  tax.nol = federal.nol;
  tax.stateNol = state.nol;
  tax.federalUnpaid += federal.current - tax.federalCurrent;
  tax.stateUnpaid += state.current - tax.stateCurrent;
  tax.federalCurrent = federal.current;
  tax.stateCurrent = state.current;
  const ytdCurrent = federal.current + state.current;
  const current = ytdCurrent - tax.ytdCurrentTax;
  tax.ytdCurrentTax = ytdCurrent;
  tax.currentExpense = current;
  // Reverse this year's paid estimates into an asset. A prior-year claim is separate.
  const payable = Math.max(0, tax.federalUnpaid) + Math.max(0, tax.stateUnpaid);
  const receivable = tax.refundDue - Math.min(0, tax.federalUnpaid) - Math.min(0, tax.stateUnpaid);
  post(chart, bank.ledger, {
    period, phase: 'tax', source: 'tax.current',
    lines: [move(roles.currentTax, current, 'debit'), move(roles.taxesPayable, payable - tax.payable, 'credit'), move(roles.taxesReceivable, receivable - tax.receivable, 'debit')],
  });
  tax.payable = payable;
  tax.receivable = receivable;

  // The valuation allowance is reviewed each quarter end.
  if (month.quarterEnd) {
    tax.trailingPretax = trailingPretax(catalog, bank, period, config.valuationAllowance.lookbackMonths);
    tax.forecastPretax = null;
    if (tax.trailingPretax === null || tax.trailingPretax <= 0) tax.valuationAllowanceInPlace = true;
    else if (tax.valuationAllowanceInPlace) {
      tax.forecastPretax = month.forecastPretax?.() ?? null;
      tax.valuationAllowanceInPlace = !(tax.forecastPretax !== null && tax.forecastPretax > 0);
    }
  }

  // Deferred tax on the carryforward and on the allowance for loan losses.
  const dtaLoss = roundHalfAway(tax.nol * federalRate) + roundHalfAway(tax.stateNol * stateRate);
  const dtaTiming = roundHalfAway(allowance * rate);
  const reserve = tax.valuationAllowanceInPlace ? dtaLoss + dtaTiming : 0;
  const assetChange = dtaLoss + dtaTiming - tax.dtaLossCarryforward - tax.dtaTimingDifferences;
  const reserveChange = reserve - tax.valuationAllowance;
  tax.dtaLossCarryforward = dtaLoss;
  tax.dtaTimingDifferences = dtaTiming;
  tax.valuationAllowance = reserve;
  tax.deferredExpense = reserveChange - assetChange;
  post(chart, bank.ledger, {
    period,
    phase: 'tax',
    source: 'tax.deferred',
    lines: [move(roles.deferredTaxAsset, assetChange, 'debit'), move(roles.deferredTaxValuationAllowance, reserveChange, 'credit'), move(roles.deferredTax, tax.deferredExpense, 'debit')],
  });

  // Deferred tax on unrealized securities gains and losses, through OCI.
  // What is frozen of securities moved to held to maturity is in equity too, and taxed with the rest; so is what cash-flow hedges have gained and lost there.
  const unrealized = bank.securities.unrealized + bank.securities.frozenTotal + hedgeOci(bank.hedges);
  const dtaLosses = unrealized < 0 ? roundHalfAway(-unrealized * rate) : 0;
  const dtlGains = unrealized > 0 ? roundHalfAway(unrealized * rate) : 0;
  const lossChange = dtaLosses - tax.dtaUnrealizedLosses;
  const gainChange = dtlGains - tax.dtlUnrealizedGains;
  tax.dtaUnrealizedLosses = dtaLosses;
  tax.dtlUnrealizedGains = dtlGains;
  post(chart, bank.ledger, {
    period,
    phase: 'tax',
    source: 'tax.onOci',
    lines: [move(roles.deferredTaxAsset, lossChange, 'debit'), move(roles.deferredTaxLiability, gainChange, 'credit'), move(roles.taxOnOci, gainChange - lossChange, 'debit')],
  });

  tax.rate = rate;
  if (month.yearEnd) {
    tax.refundDue = tax.receivable;
    tax.federalUnpaid = Math.max(0, tax.federalUnpaid);
    tax.stateUnpaid = Math.max(0, tax.stateUnpaid);
    tax.federalCurrent = 0;
    tax.stateCurrent = 0;
    tax.nolAtYearStart = tax.nol;
    tax.stateNolAtYearStart = tax.stateNol;
    tax.stateYtdTaxableIncome = 0;
    tax.ytdTaxableIncome = 0;
    tax.ytdCurrentTax = 0;
  }
}
