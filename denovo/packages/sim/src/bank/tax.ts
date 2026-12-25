import { builtIn, roll, usage, type Limit } from './limitations';
import { carriedCredits, creditMonth, heldSupport, roomInCredits, roomSpent, shareCredits, supportedCredits, usedNow, withinLimits, type CreditBook, type CreditFlows } from './tax-credits';
/**
 * Income tax (17_tax.md): current tax on year-to-date taxable income with loss carryforwards,
 * deferred tax on timing differences, and a valuation allowance until the bank is durably
 * profitable. Federal and modeled state losses are tracked separately.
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
import { exemptPar } from '../businesses/capital-markets-book';
import { propertyWrittenDown } from './workouts';

interface ReturnEvidence {
  /** Operating taxable bases before NOL use, in a rolling window. */
  history: Float64Array;
  forecast: number | null;
  /** Principal supported at review, reduced as deductions are consumed. */
  timing: number;
  loss: number;
}

export interface TaxState {
  limits?: Limit[];
  /** Federal credits of community development funds, from the first month a fund brings anything. The bank's return alone ever has them. */
  credits?: CreditBook;
  federalEvidence: ReturnEvidence;
  stateEvidence: ReturnEvidence;
  recognizedLoss: number;
  recognizedTiming: number;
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

export function createTaxState(catalog: Catalog): TaxState {
  const evidence = (): ReturnEvidence => ({
    history: new Float64Array(catalog.config.tax.valuationAllowance.lookbackMonths),
    forecast: null, timing: 0, loss: 0,
  });
  return {
    federalEvidence: evidence(),
    stateEvidence: evidence(),
    recognizedLoss: 0,
    recognizedTiming: 0,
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

export function taxRate(catalog: Catalog): number {
  const { federalRate, stateRate } = catalog.config.tax;
  return federalRate + stateRate;
}

/** The allowance for loans, the reserve for unfunded commitments, and what property taken in foreclosure has been written down since: none is deductible until the loss it is for is taken. */
function sumAllowance(bank: PlayerBank): number {
  let total = (bank.trustPositions?.reduce((n,x)=>n+x.acl,0)??0)+(bank.loans.equipment?.feeBasis??0)+(bank.loans.equipment?.acl??0)+(bank.community?.allowance??0)+propertyWrittenDown(bank.loans.workouts) + (bank.msrReserve ?? 0);
  for (let i = 0; i < bank.loans.allowance.length; i++) total += (bank.loans.allowance[i] as number) + (bank.loans.unfunded[i] as number);
  return total;
}

/** The current month counts at close. The opening period (-1) never does. */
function trailingPretax(catalog: Catalog, bank: PlayerBank, period: number, months: number, pickup?: (m:number)=>number): number | null {
  if (period + 1 < months) return null;
  let total = pretaxIncome(catalog, bank.ledger.balances);
  for (let i = 1; i < months; i++) total += pretaxIncome(catalog, periodRecord(bank.ledger, period - i).activity) - (pickup?.(period-i) ?? 0);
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
  readonly pickup?: (m:number)=>number;
  readonly quarterEnd: boolean;
  readonly yearEnd: boolean;
  /** Expenses of the month that are never deductible (civil money penalties: 17 §2), cents. */
  readonly nondeductible?: number;
  /** No release without positive forward evidence. Computed lazily at eligible quarter ends. `passed` is what funds will pass through in tax losses, on both returns. */
  readonly outlook?: () => { pretax: number; exempt: number; passed?: number };
  /** What tax credit funds bring this month, of the bank alone. */
  readonly credits?: CreditFlows;
}

/**
 * The estimated payment made at the start of a quarter: the tax accrued and not yet paid. Call
 * before the funding step, which has to find the cash for it like any other outflow.
 */
export function payIncomeTax(catalog: Catalog, bank: TaxBooks, period: number): void {
  const { roles, chart } = catalog;
  const tax = bank.tax;
  collectRefund(catalog, bank, period);
  if (!(tax.payable > 0)) return;
  post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.paid', lines: [debit(roles.taxesPayable, cents(tax.payable)), credit(roles.cash, cents(tax.payable))] });
  tax.payable = 0;
  tax.federalUnpaid = Math.min(0, tax.federalUnpaid);
  tax.stateUnpaid = Math.min(0, tax.stateUnpaid);
}

/** Tax to each authority, cents. */
export type TaxDue = Record<'federal' | 'state', number>;

/**
 * The same payment by a company whose cash may be out when it falls due: `due` as far as its cash goes, the
 * federal part first. Gives back what has to wait. No interest is charged on it.
 */
export function payTaxFromCash(catalog: Catalog, bank: TaxBooks, period: number, due: TaxDue, held = 0): TaxDue {
  const { roles, chart } = catalog;
  const tax = bank.tax;
  collectRefund(catalog, bank, period);
  const cash = Math.max(0, Number(bank.ledger.balances[leafOf(chart, roles.cash)]) - held);
  const federal = Math.min(due.federal, cash), state = Math.min(due.state, cash - federal), paid = federal + state;
  if (paid > 0) post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.paid', lines: [debit(roles.taxesPayable, cents(paid)), credit(roles.cash, cents(paid))] });
  tax.payable -= paid;
  tax.federalUnpaid -= federal;
  tax.stateUnpaid -= state;
  return { federal: due.federal - federal, state: due.state - state };
}

function collectRefund(catalog: Catalog, bank: TaxBooks, period: number): void {
  const { roles, chart } = catalog;
  const tax = bank.tax;
  if (tax.refundDue > 0 && createCalendar(catalog.config.game.startDate).monthOfYear(monthIndex(period)) === catalog.config.tax.refundMonth) {
    const amount = cents(tax.refundDue);
    post(chart, bank.ledger, { period, phase: 'tax', source: 'tax.refund', lines: [debit(roles.cash, amount), credit(roles.taxesReceivable, amount)] });
    tax.receivable -= tax.refundDue;
    tax.refundDue = 0;
  }
}

/** Federal adjustment in cents. Use the same half-month exposure for purchases and
 * sales as coupon accrual. A sold bond can earn interest and incur carry in its last month. */
export function municipalAdjustment(catalog: Catalog, bank: PlayerBank) {
  const { ledger, securities } = bank;
  const { exemptQualified, exemptOther, openingQualified, openingOther } = securities.month;
  const loan = catalog.loans.find(p => p.ledger.interestIncome === catalog.roles.municipalLoanInterest);
  const municipal = leafOf(catalog.chart, catalog.roles.municipalLoanInterest);
  // A dealer department's unsold municipal bonds are exempt and cost their carry like any other.
  const dealer = bank.underwriting, unsold = exemptPar(dealer?.positions ?? []);
  const interest = exemptQualified + exemptOther - (ledger.balances[municipal] as number) + (dealer?.interest ?? 0);
  const open = ledger.periods.at(-1)?.closing ?? ledger.balances;
  const end = ledger.balances;
  const expense = classTotal(catalog, end, 'interestExpense');
  if (expense <= 0) return { interest, carry: 0 };
  const assets = totalAssets(catalog, open) + totalAssets(catalog, end);
  const loanAccount = loan && leafOf(catalog.chart, loan.ledger.balance);
  const loans = loanAccount === undefined ? 0 : (open[loanAccount] as number) + (end[loanAccount] as number);
  const held = exemptHoldings(catalog, securities);
  const shares = catalog.config.tax.exemptInterest.disallowedCarry;
  const weighted = (openingQualified + held.qualified + unsold.qualified + (dealer?.opening.qualified ?? 0)) * shares.exemptQualified + (openingOther + held.other + loans + unsold.other + (dealer?.opening.other ?? 0)) * shares.exempt;
  const carry = assets > 0 ? roundHalfAway(expense * Math.min(1, weighted / assets)) : 0;
  return { interest, carry };
}

/** One jurisdiction's YTD liability. Recompute usage from opening NOL every month,
 * so a subsequent loss restores earlier usage without a carryback. */
export function liability(base: number, opening: number, limit: number, rate: number, ceiling=opening) {
  const used = Math.min(opening, ceiling, roundHalfAway(Math.max(0, base) * limit));
  return { nol: opening - used - Math.min(0, base), current: roundHalfAway(Math.max(0, base - used) * rate) };
}

/**
 * The month's tax entries. Call after everything else that affects the month's income or the
 * securities marks, and before the close.
 */
export function accrueIncomeTax(catalog: Catalog, bank: PlayerBank, period: number, month: TaxMonth) {
  const { roles, chart } = catalog;
  const config = catalog.config.tax;
  const tax = bank.tax;

  const { fdicPhaseOut } = config;
  const { balances, periods } = bank.ledger;
  const allowance = sumAllowance(bank);
  const priorAllowance = tax.allowanceForLoansAtLastStep;
  const previouslyBlocked=tax.limits?.at(-1)?.blocked??0;
  const adjustment=builtIn(tax,period,catalog.config.common.recognition,priorAllowance-allowance);
  const common = adjustment + pretaxIncome(catalog, balances) + (allowance - tax.allowanceForLoansAtLastStep) + (month.nondeductible ?? 0)
    + (month.credits ? month.credits.impaired - month.credits.losses : 0);
  tax.allowanceForLoansAtLastStep = allowance;

  const municipal = municipalAdjustment(catalog, bank);
  tax.disallowedCarry = municipal.carry;
  const assets = (bank.fees.yearEndAssets || totalAssets(catalog, periods[0]?.closing ?? balances)) / 100;
  const fraction = Math.min(1, Math.max(0, (assets - fdicPhaseOut.startDollars) / (fdicPhaseOut.fullDollars - fdicPhaseOut.startDollars)));
  tax.disallowedPremium = roundHalfAway((balances[leafOf(chart, roles.depositInsurance)] as number) * fraction);
  tax.taxableIncome = common - municipal.interest + municipal.carry + tax.disallowedPremium;
  tax.stateTaxableIncome = common;
  const unrealized = bank.finance.holdings.reduce((v,h)=>v+h.mark,0)+bank.securities.unrealized + bank.securities.frozenTotal + hedgeOci(bank.hedges);
  return accrueReturns(catalog, bank, period, month, priorAllowance+previouslyBlocked, unrealized,
    () => trailingPretax(catalog, bank, period, config.valuationAllowance.lookbackMonths,month.pickup));
}

type TaxBooks = Pick<PlayerBank, 'ledger' | 'tax'>;

/** Parent has only deductible operating costs. Accrue before the equity pickup.
 * Its taxable evidence is also its separate pretax evidence. No projected bank earnings. */
export function accrueParentTax(catalog: Catalog, parent: TaxBooks, period: number, since: number, month: TaxMonth) {
  const { tax } = parent;
  tax.taxableIncome = tax.stateTaxableIncome = pretaxIncome(catalog, parent.ledger.balances);
  return accrueReturns(catalog, parent, period, month, 0, 0, () => {
    const history = tax.federalEvidence.history;
    return period - since + 1 < history.length ? null : history.reduce((sum, v) => sum + v, 0);
  });
}

/**
 * The federal return's credits for the month (17 §2), after its losses: what is taken back, earned and used of
 * the year's tax `due`, and how much of what is carried next year's tax supports. `rooms` of a change of owners
 * are what losses and timing differences leave. Gives back the year's tax after credits.
 */
function accrueCredits(catalog: Catalog, tax: TaxState, period: number, month: TaxMonth, due: number, saved: number) {
  const { taxCredits: rules, tax: { federalRate } } = catalog.config;
  const book = tax.credits ?? { rows: [], back: 0, losses: 0, saved: 0, support: 0, expense: 0, desks: [] };
  const before = { carried: carriedCredits(book.rows), used: usedNow(book.rows), back: book.back, saved: book.saved, support: book.support };
  const limits = tax.limits ?? [];
  // Earlier losses have first claim on a year's room; what they used before the change was never under it.
  const rooms = limits.map((l) => roomInCredits(l.available + l.federal.carry - Math.max(0, l.federal.used - l.federal.priorUse), federalRate));
  const x = creditMonth(book.rows, limits.map((l) => l.credits ?? { year: 0, held: 0, prior: 0, used: 0, rest: 0 }), rooms,
    { year: createCalendar(catalog.config.game.startDate).year(monthIndex(period)), yearEnd: month.yearEnd, earned: month.credits?.earned ?? 0, taken: month.credits?.taken ?? [], tax: due, back: book.back }, rules);
  limits.forEach((l, i) => {
    const c = x.standing[i];
    if (l.credits && c) l.credits = { ...c, spent: roomSpent(Math.max(0, c.used - c.prior), federalRate) };
  });
  tax.credits = { ...book, rows: x.rows, back: x.back, losses: book.losses + (month.credits?.losses ?? 0), saved };
  const carried = carriedCredits(x.rows);
  return {
    due: x.current, used: x.used, before, carried,
    /** Support at a review of `spare` income a year, or held between reviews; `ahead` is what each limit's coming year leaves. */
    support(spare: number | null, ahead: readonly number[]) {
      const left = limits.map((l, i) => roomInCredits(Number(ahead[i]) - (l.credits?.spent ?? 0), federalRate));
      return spare === null ? withinLimits(heldSupport(before.support, before.carried, carried), x.rows, x.limits, left)
        : supportedCredits(x.rows, spare, federalRate, rules.limit, x.limits, left);
    },
  };
}

/** Shared calculation. Each entity supplies only its own taxable bases and evidence. */
function accrueReturns(catalog: Catalog, bank: TaxBooks, period: number, month: TaxMonth,
  priorAllowance: number, unrealized: number, trailing: () => number | null) {
  const { roles, chart } = catalog;
  const { federalRate, stateRate, nolUsageLimit } = catalog.config.tax;
  const tax = bank.tax;
  const rate = taxRate(catalog);
  const allowance = tax.allowanceForLoansAtLastStep+(tax.limits?.at(-1)?.blocked??0);
  tax.ytdTaxableIncome += tax.taxableIncome;
  tax.stateYtdTaxableIncome += tax.stateTaxableIncome;

  function ceiling(key:'federal'|'state',opening:number,ytd:number){
    return tax.limits?usage(tax.limits,key,opening,roundHalfAway(Math.max(0,ytd)*nolUsageLimit)):opening;
  }
  // What the losses of funds have saved this year: the tax without them, first, since a limit keeps its last use.
  const passed = (tax.credits?.losses ?? 0) + (month.credits?.losses ?? 0);
  const without = (key: 'federal' | 'state', ytd: number, opening: number, rate: number) => liability(ytd + passed, opening, nolUsageLimit, rate, ceiling(key, opening, ytd + passed)).current;
  const whole = passed ? without('federal', tax.ytdTaxableIncome, tax.nolAtYearStart, federalRate) + without('state', tax.stateYtdTaxableIncome, tax.stateNolAtYearStart, stateRate) : 0;
  const federal = liability(tax.ytdTaxableIncome, tax.nolAtYearStart, nolUsageLimit, federalRate,ceiling('federal',tax.nolAtYearStart,tax.ytdTaxableIncome));
  const state = liability(tax.stateYtdTaxableIncome, tax.stateNolAtYearStart, nolUsageLimit, stateRate,ceiling('state',tax.stateNolAtYearStart,tax.stateYtdTaxableIncome));
  const credits = tax.credits || month.credits ? accrueCredits(catalog, tax, period, month, federal.current, passed ? whole - federal.current - state.current : 0) : null;
  if (credits) federal.current = credits.due;
  const priorFederal = tax.nol;
  const priorState = tax.stateNol;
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

  // A positive book result is necessary but cannot support either return by itself.
  const { federalEvidence: fed, stateEvidence: local } = tax;
  if (period >= 0) {
    fed.history[period % fed.history.length] = tax.taxableIncome;
    local.history[period % local.history.length] = tax.stateTaxableIncome;
  }
  if (month.quarterEnd) {
    tax.trailingPretax = trailing();
    const outlook = (tax.trailingPretax ?? 0) > 0 ? month.outlook?.() : undefined;
    tax.forecastPretax = outlook?.pretax ?? null;
    // Flat reserves, no assumed future penalty, carry or premium add-backs.
    fed.forecast = outlook ? outlook.pretax - outlook.exempt - (outlook.passed ?? 0) : null;
    local.forecast = outlook ? outlook.pretax - (outlook.passed ?? 0) : null;
  }
  function review(evidence: ReturnEvidence, loss: number, priorLoss: number) {
    if (month.quarterEnd) {
      const history = evidence.history.reduce((sum, base) => sum + base, 0);
      const capacity = history > 0 && (tax.forecastPretax ?? 0) > 0 ? Math.max(0, evidence.forecast ?? 0) : 0;
      // Timing deductions have first claim. Only incremental future income
      // supports losses, never the current YTD base already used in liability().
      evidence.timing = Math.min(allowance, capacity);
      evidence.loss = Math.min(loss, roundHalfAway((capacity - evidence.timing) * nolUsageLimit));
      return capacity;
    }
    evidence.timing = Math.min(allowance, Math.max(0, evidence.timing - Math.max(0, priorAllowance - allowance)));
    evidence.loss = Math.min(loss, Math.max(0, evidence.loss - Math.max(0, priorLoss - loss)));
    return 0;
  }
  const federalSupport = review(fed, tax.nol, priorFederal);
  const stateSupport = review(local, tax.stateNol, priorState);
  // One forward year only. Restrict the pre-change reserve first,
  // then the overlapping loss pool. Never reuse forecast taxable income.
  const ahead: number[] = [];
  for(const l of tax.limits??[])for(const key of ['federal','state'] as const){
    const evidence=key==='federal'?fed:local;
    const loss=key==='federal'?tax.nol:tax.stateNol;
    const p=l[key];
    const room=l.annual+Math.max(0,p.carry-Math.max(0,p.used-p.priorUse));
    const timing=Math.min(l.reserve+l.blocked,evidence.timing,room);
    // All the losses supported are taken for old ones: credits get what is surely left.
    if(key==='federal')ahead.push(Math.max(0,room-timing-evidence.loss));
    evidence.timing=Math.min(evidence.timing,Math.max(0,allowance-l.reserve-l.blocked)+timing);
    evidence.loss=Math.min(evidence.loss,Math.max(0,loss-(p.opening-p.used+p.deficit))+room-timing);
  }
  const dtaLoss = roundHalfAway(tax.nol * federalRate) + roundHalfAway(tax.stateNol * stateRate);
  const dtaTiming = roundHalfAway(allowance * rate);
  tax.recognizedLoss = roundHalfAway(fed.loss * federalRate) + roundHalfAway(local.loss * stateRate);
  tax.recognizedTiming = Math.min(dtaTiming, roundHalfAway(fed.timing * federalRate + local.timing * stateRate));
  const support = credits ? credits.support(month.quarterEnd ? federalSupport - fed.timing - fed.loss : null, ahead) : 0;
  if (tax.credits) tax.credits.support = support;
  const reserve = dtaLoss + dtaTiming - tax.recognizedLoss - tax.recognizedTiming + (credits ? credits.carried - support : 0);
  if (month.quarterEnd || (tax.limits && reserve > 0)) tax.valuationAllowanceInPlace = reserve > 0
    ? tax.recognizedLoss + tax.recognizedTiming + support === 0
    : !federalSupport && !stateSupport;
  const assetChange = dtaLoss + dtaTiming - tax.dtaLossCarryforward - tax.dtaTimingDifferences + (credits ? credits.carried - credits.before.carried : 0);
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
  // Capture December before clearing the YTD accumulators. Do not retain mutable evidence.
  const own = tax.credits, was = credits?.before;
  if (own && credits && was) own.expense = was.used - credits.used + own.back - was.back + was.support - support + was.saved - own.saved;
  if (own) own.desks = shareCredits(own.desks, month.credits?.desks ?? [], { year: createCalendar(catalog.config.game.startDate).year(monthIndex(period)), yearEnd: month.yearEnd, rows: own.rows, support, saved: own.saved });
  const schedule = returnSchedule(tax, credits && own && was ? {
    earned: month.credits?.earned ?? 0, used: credits.used, back: own.back, losses: own.losses, saved: own.saved, carried: credits.carried, support, amortized: month.credits?.amortized ?? 0,
    expense: own.expense, desks: own.desks.map((d) => [d.id, d.expense]),
  } : undefined);
  if (month.yearEnd) {
    roll(tax);
    if (own) tax.credits = { ...own, back: 0, losses: 0, saved: 0 };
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
  return schedule;
}

/** Of the return's credits, for the year so far: used, taken back as tax, losses passed through and the tax they saved; what is carried and supported; and for the month what was earned, what ran off of the funds' cost, and `expense`, what credits and losses did to tax expense beside that, whole and by desk. */
export type CreditSchedule = Record<'earned' | 'used' | 'back' | 'losses' | 'saved' | 'carried' | 'support' | 'amortized' | 'expense', number> & { desks: [id: number, expense: number][] };
export function returnSchedule(t: TaxState, credits?: CreditSchedule) {
  function row(base: number, ytd: number, opening: number, loss: number, current: number, unpaid: number, evidence: ReturnEvidence) {
    return { base, ytd, opening, used: opening - loss - Math.min(0, ytd), loss, current, unpaid,
      supportedLoss: evidence.loss, supportedTiming: evidence.timing, forecast: evidence.forecast };
  }
  return {
    ...(t.limits?{limits:structuredClone(t.limits)}:{}),
    ...(credits?{credits}:{}),
    federal: row(t.taxableIncome, t.ytdTaxableIncome, t.nolAtYearStart, t.nol, t.federalCurrent, t.federalUnpaid, t.federalEvidence),
    state: row(t.stateTaxableIncome, t.stateYtdTaxableIncome, t.stateNolAtYearStart, t.stateNol, t.stateCurrent, t.stateUnpaid, t.stateEvidence),
    current: t.currentExpense, deferred: t.deferredExpense, payable: t.payable, receivable: t.receivable,
    lossAsset: t.dtaLossCarryforward, timingAsset: t.dtaTimingDifferences, ociAsset: t.dtaUnrealizedLosses,
    ociLiability: t.dtlUnrealizedGains, allowance: t.valuationAllowance, reserved: t.valuationAllowanceInPlace,
    carry: t.disallowedCarry, premium: t.disallowedPremium, trailing: t.trailingPretax,
  };
}
export type ReturnSchedule = ReturnType<typeof returnSchedule>;

/** A nonbank supplies its own deductible temporary difference and cumulative
 * pretax OCI. A family with no forward evidence cannot release its reserve. */
export function accrueEntityTax(c: Catalog, books: TaxBooks, period: number, month: TaxMonth,
  temporary: number, unrealized: number, exempt = 0, apart = 0) {
  const t = books.tax;
  const prior = t.allowanceForLoansAtLastStep;
  const blocked = t.limits?.at(-1)?.blocked ?? 0;
  const adjustment = builtIn(t, period, c.config.common.recognition, prior - temporary);
  t.allowanceForLoansAtLastStep = temporary;
  t.stateTaxableIncome = pretaxIncome(c, books.ledger.balances) + temporary - prior + adjustment + apart;
  // Municipal coupons on underwriting inventory. With no interest expense there is no carry to disallow.
  t.taxableIncome = t.stateTaxableIncome - exempt;
  return accrueReturns(c, books, period, month, prior + blocked, unrealized, () => {
    const history = t.federalEvidence.history;
    return books.ledger.periods.length < history.length ? null : history.reduce((v,x) => v+x,0);
  });
}
