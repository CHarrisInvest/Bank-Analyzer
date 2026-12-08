/**
 * Income tax (17_tax.md): current tax on year-to-date taxable income with loss carryforwards,
 * deferred tax on timing differences, and a valuation allowance until the bank is durably
 * profitable. Rates come from the simplified federal-plus-state table.
 */
import { credit, debit, post, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import type { PlayerBank } from './bank';
import type { Catalog } from './catalog';
import { classTotal, pretaxIncome, totalAssets } from './measures';
import { hedgeOci } from './hedges';
import { exemptHoldings } from './securities-book';
import { propertyWrittenDown } from './workouts';

export interface TaxState {
  /** Loss carryforward at the start of the tax year, cents. */
  nolAtYearStart: number;
  /** Loss carryforward after this year's results so far, cents. */
  nol: number;
  /** Taxable income and current tax of the tax year so far, cents. */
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
  /** Current tax accrued and not yet paid; negative when the year's accrual has fallen below what was paid. */
  payable: number;
  /** Last month's figures. */
  rate: number;
  taxableIncome: number;
  currentExpense: number;
  deferredExpense: number;
}

export function createTaxState(): TaxState {
  return {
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
    payable: 0,
    rate: 0,
    taxableIncome: 0,
    currentExpense: 0,
    deferredExpense: 0,
  };
}

/**
 * The combined rate: federal plus each state's add-on weighted by `weights` (the organization's
 * deposits by state; any positive scale).
 */
export function taxRate(catalog: Catalog, weights: Readonly<Record<string, number>>): number {
  const { federalRate, stateRates } = catalog.config.tax;
  let total = 0;
  let weighted = 0;
  for (const state of Object.keys(weights).sort()) {
    const weight = weights[state] as number;
    const rate = stateRates[state];
    if (rate === undefined) throw new RangeError(`tax/rates.json has no rate for ${state}`);
    if (!(weight >= 0)) throw new RangeError(`tax weight for ${state} must not be negative, got ${weight}`);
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

/** Pre-tax income over the latest `months` months: the open month and the closed periods before it. */
function trailingPretax(catalog: Catalog, bank: PlayerBank, months: number): number {
  let total = pretaxIncome(catalog, bank.ledger.balances);
  const { periods } = bank.ledger;
  for (let i = periods.length - 1, n = 1; i >= 0 && n < months; i--, n++) total += pretaxIncome(catalog, (periods[i] as (typeof periods)[number]).activity);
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
  if (opening) bank.tax.ytdTaxableIncome = pretaxIncome(catalog, opening.activity);
}

export interface TaxMonth {
  /** Combined rate for the month, from `taxRate`. */
  readonly rate: number;
  readonly quarterEnd: boolean;
  readonly yearEnd: boolean;
  /** Expenses of the month that are never deductible (civil money penalties: 17 §2), cents. */
  readonly nondeductible?: number;
}

/**
 * The estimated payment made at the start of a quarter: the tax accrued and not yet paid. Call
 * before the funding step, which has to find the cash for it like any other outflow.
 */
export function payIncomeTax(catalog: Catalog, bank: PlayerBank, period: number): void {
  const { roles, chart } = catalog;
  const tax = bank.tax;
  if (!(tax.payable > 0)) return;
  post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.paid', lines: [debit(roles.taxesPayable, cents(tax.payable)), credit(roles.cash, cents(tax.payable))] });
  tax.payable = 0;
}

/**
 * What interest exempt from federal tax takes off the month's taxable income, cents (17 §2): the
 * interest itself, less the part of what it cost to carry the securities that may not be deducted
 * (the bank's interest expense, by the share of its assets they are). The states tax it like any
 * other income, so it comes off in the proportion the federal rate is of the whole rate.
 */
export function exemptInterestAdjustment(catalog: Catalog, bank: PlayerBank, rate: number): number {
  const { exemptQualified, exemptOther } = bank.securities.month;
  if (exemptQualified === 0 && exemptOther === 0) return 0;
  const { federalRate, exemptInterest } = catalog.config.tax;
  const assets = totalAssets(catalog, bank.ledger.balances);
  const expense = classTotal(catalog, bank.ledger.balances, 'interestExpense');
  const held = exemptHoldings(catalog, bank.securities);
  const disallowed = assets > 0 ? (Math.max(0, expense) * (held.qualified * exemptInterest.disallowedCarry.exemptQualified + held.other * exemptInterest.disallowedCarry.exempt)) / assets : 0;
  return roundHalfAway((disallowed - exemptQualified - exemptOther) * (rate > 0 ? Math.min(1, federalRate / rate) : 0));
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

  // Taxable income: book income, with loan losses deducted when charged off rather than when provided for, and what is never deductible added back.
  const allowance = sumAllowance(bank);
  const taxable = pretaxIncome(catalog, bank.ledger.balances) + (allowance - tax.allowanceForLoansAtLastStep) + exemptInterestAdjustment(catalog, bank, rate) + (month.nondeductible ?? 0);
  tax.allowanceForLoansAtLastStep = allowance;
  tax.taxableIncome = taxable;
  tax.ytdTaxableIncome += taxable;

  // Current tax on the year so far, after carryforwards up to the usage limit.
  const ytd = tax.ytdTaxableIncome;
  const used = ytd > 0 ? Math.min(tax.nolAtYearStart, roundHalfAway(ytd * config.nolUsageLimit)) : 0;
  tax.nol = ytd > 0 ? tax.nolAtYearStart - used : tax.nolAtYearStart - ytd;
  const ytdCurrent = ytd > 0 ? roundHalfAway((ytd - used) * rate) : 0;
  const current = ytdCurrent - tax.ytdCurrentTax;
  tax.ytdCurrentTax = ytdCurrent;
  tax.currentExpense = current;
  tax.payable += current;
  post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.current', lines: [move(roles.currentTax, current, 'debit'), move(roles.taxesPayable, current, 'credit')] });

  // The valuation allowance is reviewed each quarter end.
  if (month.quarterEnd) {
    const sustained = trailingPretax(catalog, bank, config.valuationAllowance.lookbackMonths);
    if (tax.valuationAllowanceInPlace) {
      if (sustained > 0 && trailingPretax(catalog, bank, config.valuationAllowance.recentMonths) > 0) tax.valuationAllowanceInPlace = false;
    } else if (sustained <= 0) {
      tax.valuationAllowanceInPlace = true;
    }
  }

  // Deferred tax on the carryforward and on the allowance for loan losses.
  const dtaLoss = roundHalfAway(tax.nol * rate);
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
    tax.nolAtYearStart = tax.nol;
    tax.ytdTaxableIncome = 0;
    tax.ytdCurrentTax = 0;
  }
}
