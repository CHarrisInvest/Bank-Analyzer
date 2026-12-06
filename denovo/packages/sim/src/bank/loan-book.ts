/**
 * The player bank's loans: quarterly vintages by product and credit tier, in integer cents
 * (07_lending_and_credit.md §6). Every change to a balance posts to the ledger in the same call,
 * so the cohorts and the ledger cannot drift apart.
 *
 * Month order: beginLoanMonth, originateLoans, runOffLoans, assessLoans, chargeOffLoans,
 * provideForLoans, accrueLoanInterest.
 *
 * What a rate does over a loan's life (07_lending_and_credit.md §5) happens at the start of a
 * quarter, when the vintages roll: fixed rates that reset and hybrids past their fixed years
 * take the quarter's rate, and balloons come due.
 */
import { exp, expm1, log1p, pow } from '../core/dmath';
import { credit, debit, post, type Ledger, type PostingLine } from '../accounting/ledger';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import { createBookConditions, ordinaryConditions, type BookConditions } from '../credit/conditions';
import { createLossRates, growCollateral, lossRates, type LossRates } from '../credit/losses';
import { createLoanFlows, createLoanGrid, createLoanProductParams, type LoanFlows, type LoanGrid, type LoanProductParams, type OriginationTerms, type VintageRules } from '../kernels/loan-grid';
import { accrueOnAverage, beginMonth, loanTotals, matureBalloons, originate, reprice, rollVintages, runoff, setRatesAgain } from '../kernels/loan-kernels';
import type { Catalog } from './catalog';
import { benchmarkRate, type MarketRates } from './market-rates';

export interface LoanBook {
  grid: LoanGrid;
  flows: LoanFlows;
  /** Allowance for credit losses by product, cents. */
  allowance: Float64Array;
  /** Interest earned but not yet collected, by product, cents. */
  accrued: Float64Array;
  /** Origination fees taken and not yet earned, by product, cents. */
  deferredFees: Float64Array;
  /** Balance × coupon by product at the start of the month. */
  weightedBegin: Float64Array;
  /** This month's charge-offs, provision and interest by product, cents. */
  chargedOff: Float64Array;
  provision: Float64Array;
  interest: Float64Array;
  /** Working arrays, by product. */
  weightedEnd: Float64Array;
  work: Float64Array;
}

export function createLoanBook(catalog: Catalog): LoanBook {
  const products = catalog.loans.length;
  const grid = createLoanGrid({
    banks: 1,
    products,
    tiers: catalog.tiers,
    scheme: { kind: 'vintage', quarters: catalog.config.cohorts.playerVintageQuarters },
    quantized: true,
  });
  const perProduct = () => new Float64Array(products);
  return { grid, flows: createLoanFlows(grid), allowance: perProduct(), accrued: perProduct(), deferredFees: perProduct(), weightedBegin: perProduct(), chargedOff: perProduct(), provision: perProduct(), interest: perProduct(), weightedEnd: perProduct(), work: perProduct() };
}

/** This month's kernel inputs by product, with how each product's rates and terms change over a loan's life. */
export interface BankLoanParams extends LoanProductParams {
  readonly rules: VintageRules;
}

export function loanParams(catalog: Catalog, rates: MarketRates): BankLoanParams {
  const params = createLoanProductParams(catalog.loans.length);
  const rules: VintageRules = { ...catalog.loanRules, resetIndex: new Float64Array(catalog.loans.length) };
  catalog.loans.forEach((p, i) => {
    params.floating[i] = p.rate.type === 'floating' ? 1 : 0;
    params.indexRate[i] = benchmarkRate(rates, p.rate.benchmark);
    params.floorRate[i] = p.rate.floor ?? 0;
    params.smm[i] = catalog.loanSmm[i] as number;
    params.interestOnlyBuckets[i] = catalog.loanInterestOnlyQuarters[i] as number;
    // A hybrid adjusts to its own index; a fixed rate that resets, to the benchmark it was priced off.
    rules.resetIndex[i] = benchmarkRate(rates, p.rate.adjusts?.benchmark ?? p.rate.benchmark);
  });
  return { ...params, rules };
}

/** What the bank quotes this month, per product × tier row: the rate a balloon refinanced with it takes. */
export interface LoanQuotes {
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
}

function sum(values: Float64Array): number {
  let total = 0;
  for (let i = 0; i < values.length; i++) total += values[i] as number;
  return total;
}

/**
 * Start of the month: borrowers pay last month's interest and floating rates reset. At a
 * quarter start the vintages roll, rates that have come up for setting are set, and balloons
 * come due: the share refinanced with the bank takes `quotes`, the rest is paid off. Without
 * `quotes` a balloon is paid off whole.
 */
export function beginLoanMonth(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, quarterStart: boolean, params: BankLoanParams, quotes?: LoanQuotes): void {
  const collected = sum(book.accrued);
  post(catalog.chart, ledger, {
    period,
    phase: 'runoff',
    source: 'loans.interestCollected',
    lines: [debit(catalog.roles.cash, cents(collected)), credit(catalog.roles.accruedInterestReceivable, cents(collected))],
  });
  book.accrued.fill(0);
  book.chargedOff.fill(0);
  book.provision.fill(0);
  book.interest.fill(0);
  beginMonth(book.grid, book.flows);
  if (quarterStart) {
    rollVintages(book.grid);
    setRatesAgain(book.grid, params.rules, params);
    const rules = quotes ? params.rules : { ...params.rules, refinancedShare: new Float64Array(catalog.loans.length) };
    matureBalloons(book.grid, rules, quotes?.coupon ?? book.work, quotes?.spread ?? book.work, book.flows);
    const lines: PostingLine[] = [];
    let paidOff = 0;
    catalog.loans.forEach((p, i) => {
      const matured = book.flows.matured[i] as number;
      if (!(matured > 0)) return;
      lines.push(credit(p.ledger.balance, cents(matured), { product: p.id, kind: 'matured' }));
      paidOff += matured;
    });
    if (paidOff > 0) post(catalog.chart, ledger, { period, phase: 'runoff', source: 'loans.matured', lines: [...lines, debit(catalog.roles.cash, cents(paidOff))] });
  }
  reprice(book.grid, params);
  loanTotals(book.grid, book.work, book.weightedBegin);
}

/**
 * Books new loans. `volume` (cents) and `coupon` are per product × tier row. The upfront fee is
 * taken out of the cash lent and carried as not yet earned: it comes into interest income over
 * the loan's life (06_entities_accounting_reporting.md §2.3). `terms` is what the standards and
 * pricing the loans are made on do to their credit; ordinary standards at the market's rate when
 * left out.
 */
export function originateLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, volume: Float64Array, coupon: Float64Array, spread: Float64Array, terms?: OriginationTerms): void {
  for (let row = 0; row < volume.length; row++) {
    const v = volume[row] as number;
    if (!Number.isSafeInteger(v) || v < 0) throw new RangeError(`loan volume must be a non-negative whole number of cents, got ${v}`);
  }
  originate(book.grid, volume, coupon, spread, catalog.loanTermMonths, book.flows, terms);
  const lines: PostingLine[] = [];
  let cashOut = 0;
  catalog.loans.forEach((p, i) => {
    const lent = book.flows.originated[i] as number;
    if (lent === 0) return;
    const fee = roundHalfAway(lent * p.fees.upfront);
    lines.push(debit(p.ledger.balance, cents(lent), { product: p.id }));
    if (fee > 0) lines.push(credit(catalog.roles.deferredLoanFees, cents(fee), { product: p.id, kind: 'originationFee' }));
    book.deferredFees[i] = (book.deferredFees[i] as number) + fee;
    cashOut += lent - fee;
  });
  lines.push(credit(catalog.roles.cash, cents(cashOut)));
  post(catalog.chart, ledger, { period, phase: 'originations', source: 'loans.originated', lines });
}

/** Scheduled payments and prepayments on everything but this month's new loans. */
export function runOffLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, params: BankLoanParams): void {
  runoff(book.grid, params, book.flows);
  const lines: PostingLine[] = [];
  let cashIn = 0;
  catalog.loans.forEach((p, i) => {
    const scheduled = book.flows.scheduled[i] as number;
    const prepaid = book.flows.prepaid[i] as number;
    if (scheduled > 0) lines.push(credit(p.ledger.balance, cents(scheduled), { product: p.id, kind: 'scheduled' }));
    if (prepaid > 0) lines.push(credit(p.ledger.balance, cents(prepaid), { product: p.id, kind: 'prepaid' }));
    cashIn += scheduled + prepaid;
  });
  lines.push(debit(catalog.roles.cash, cents(cashIn)));
  post(catalog.chart, ledger, { period, phase: 'runoff', source: 'loans.principalRepaid', lines });
}

/**
 * The credit model's month (07_lending_and_credit.md §7): each cohort's collateral takes the
 * month's change in value, and what each cohort is expected to lose is reckoned into `rates`.
 * `conditions` is what the bank's loans meet this month; ordinary times when null.
 */
export function assessLoans(catalog: Catalog, book: LoanBook, conditions: BookConditions | null, rates: LossRates): void {
  const met = conditions ?? ordinaryConditions(catalog.credit, createBookConditions(catalog.credit));
  growCollateral(catalog.credit, book.grid, 0, met);
  lossRates(catalog.credit, book.grid, 0, met, catalog.config.standin.cycle.allowanceShare, rates);
}

/** What each cohort is expected to lose in ordinary times, as the book stands; for a caller with no economy to assess it in. */
function ordinaryRates(catalog: Catalog, book: LoanBook): LossRates {
  const rates = createLossRates(book.grid);
  lossRates(catalog.credit, book.grid, 0, ordinaryConditions(catalog.credit, createBookConditions(catalog.credit)), catalog.config.standin.cycle.allowanceShare, rates);
  return rates;
}

/**
 * The month's net charge-offs, taken against the allowance: each cohort loses the share of its
 * balance that `rates` (from `assessLoans`) gives it; a loan made this month loses nothing yet.
 * Until loans are followed through delinquency, a default is charged off in the month it comes.
 */
export function chargeOffLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, rates: LossRates = ordinaryRates(catalog, book)): void {
  const { grid } = book;
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((p, product) => {
    let lost = 0;
    for (let tier = 0; tier < grid.tiers; tier++) {
      const row = product * grid.tiers + tier;
      const base = row * grid.buckets;
      for (let k = 0; k < grid.buckets; k++) {
        const held = grid.balance[base + k] as number;
        const seasoned = k === 0 ? held - (grid.fresh[row] as number) : held;
        if (!(seasoned > 0)) continue;
        const loss = roundHalfAway(seasoned * (rates.month[base + k] as number));
        grid.balance[base + k] = held - loss;
        lost += loss;
      }
    }
    book.chargedOff[product] = lost;
    book.allowance[product] = (book.allowance[product] as number) - lost;
    if (lost > 0) lines.push(credit(p.ledger.balance, cents(lost), { product: p.id }));
    total += lost;
  });
  lines.push(debit(catalog.roles.allowance, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'credit', source: 'loans.chargedOff', lines });
}

/**
 * The closed form of the lifetime loss share takes the difference of two sums that nearly agree
 * when the monthly rate is all but nothing, and each sum is itself known less well the less of a
 * loan leaves in a month. Below either of these the months are added up one by one instead. The
 * first sits far under any rate a loan pays; the second is met by any loan that prepays at an
 * ordinary pace, and a loan that hardly prepays or loses takes the slower sum. Numerical
 * tolerances, not tunables.
 */
const CLOSED_FORM_FROM = { monthlyRate: 1e-7, monthlyOutflow: 1e-4 };

/**
 * Expected lifetime losses on a level-payment loan, as a share of today's balance: a monthly
 * loss rate applied to the balance each month until it is repaid, with the balance falling by
 * its schedule, by prepayments and by the losses themselves.
 */
export function lifetimeLossShare(annualRate: number, monthsLeft: number, smm: number, monthlyLoss: number): number {
  if (!(monthlyLoss > 0) || !(monthsLeft > 0)) return 0;
  const n = monthsLeft;
  const i = annualRate / MONTHS_PER_YEAR;
  const q = (1 - smm) * (1 - monthlyLoss);
  let balanceMonths: number;
  if (Math.abs(i) >= CLOSED_FORM_FROM.monthlyRate && 1 - q >= CLOSED_FORM_FROM.monthlyOutflow) {
    // Level payments: the balance share at month t is (g^n − g^t) / (g^n − 1) with g = 1 + i, summed over the months in closed form.
    // Σ x^t for t = 0..n-1.
    const series = (x: number) => (Math.abs(1 - x) < 1e-9 ? n : (1 - pow(x, n)) / (1 - x));
    const g = 1 + i;
    const gn = exp(n * log1p(i));
    balanceMonths = (gn * series(q) - series(g * q)) / (gn - 1);
  } else {
    // A rate too close to nothing for that, or too little leaving each month: the same share, 1 − (g^t − 1) / (g^n − 1), month by month.
    // At a zero rate the loan repays in equal parts.
    const growth = log1p(i);
    const whole = expm1(n * growth);
    let left = 1;
    balanceMonths = 0;
    for (let t = 0; t < n; t++) {
      const repaid = whole === 0 ? t / n : expm1(t * growth) / whole;
      balanceMonths += left * (1 - repaid);
      left *= q;
    }
  }
  return Math.min(1, monthlyLoss * balanceMonths);
}

/**
 * The allowance each product should carry: expected lifetime losses on what is on the books, at
 * the monthly rate `rates` gives each cohort for it (the credit model's, with the cycle counted
 * in part: a stand-in until the allowance has a forecast of its own).
 */
export function requiredAllowance(catalog: Catalog, book: LoanBook, out: Float64Array, rates: LossRates = ordinaryRates(catalog, book)): void {
  const { grid } = book;
  const overlay = 1 + catalog.config.standin.credit.qFactor;
  catalog.loans.forEach((_, product) => {
    const smm = catalog.loanSmm[product] as number;
    let expected = 0;
    for (let tier = 0; tier < grid.tiers; tier++) {
      const base = (product * grid.tiers + tier) * grid.buckets;
      for (let k = 0; k < grid.buckets; k++) {
        const held = grid.balance[base + k] as number;
        if (held === 0) continue;
        expected += held * lifetimeLossShare(grid.coupon[base + k] as number, grid.remTerm[base + k] as number, smm, rates.allowance[base + k] as number);
      }
    }
    out[product] = roundHalfAway(expected * overlay);
  });
}

/** Brings each product's allowance to its required level through the provision. */
export function provideForLoans(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number, rates: LossRates = ordinaryRates(catalog, book)): void {
  requiredAllowance(catalog, book, book.provision, rates);
  let build = 0;
  for (let p = 0; p < book.provision.length; p++) {
    const change = (book.provision[p] as number) - (book.allowance[p] as number);
    book.allowance[p] = book.provision[p] as number;
    book.provision[p] = change;
    build += change;
  }
  const amount = cents(Math.abs(build));
  post(catalog.chart, ledger, {
    period,
    phase: 'credit',
    source: 'loans.provision',
    lines: build >= 0 ? [debit(catalog.roles.provision, amount), credit(catalog.roles.allowance, amount)] : [debit(catalog.roles.allowance, amount), credit(catalog.roles.provision, amount)],
  });
}

/**
 * Interest for the month on the average of opening and closing balances, and the month's share
 * of the fees not yet earned.
 */
export function accrueLoanInterest(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number): void {
  loanTotals(book.grid, book.work, book.weightedEnd);
  accrueOnAverage(book.weightedBegin, book.weightedEnd, 1, MONTHS_PER_YEAR, true, book.interest);
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((p, i) => {
    const interest = book.interest[i] as number;
    book.accrued[i] = (book.accrued[i] as number) + interest;
    if (interest > 0) lines.push(credit(p.ledger.interestIncome, cents(interest), { product: p.id }));
    total += interest;
  });
  lines.push(debit(catalog.roles.accruedInterestReceivable, cents(total)));
  post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.interestAccrued', lines });
  earnLoanFees(catalog, book, ledger, period);
}

/**
 * Fees come into income with the loans they were taken on (an approximation of the effective
 * yield): each month one month's share of the months the product's loans have left, and
 * with them the fees of every loan paid off early, matured or charged off. A fee taken this
 * month waits a month, as its loan does. A product with no loans left has earned all of its fees.
 */
function earnLoanFees(catalog: Catalog, book: LoanBook, ledger: Ledger, period: number): void {
  const { grid, flows } = book;
  const perProduct = grid.tiers * grid.buckets;
  const lines: PostingLine[] = [];
  let total = 0;
  catalog.loans.forEach((p, i) => {
    const held = book.deferredFees[i] as number;
    if (!(held > 0)) return;
    const lent = flows.originated[i] as number;
    const waiting = held - roundHalfAway(lent * p.fees.upfront);
    if (!(waiting > 0)) return;
    let balance = 0;
    let months = 0;
    for (let cell = i * perProduct, end = cell + perProduct; cell < end; cell++) {
      balance += grid.balance[cell] as number;
      months += (grid.balance[cell] as number) * (grid.remTerm[cell] as number);
    }
    const gone = (flows.prepaid[i] as number) + (flows.matured[i] as number) + (book.chargedOff[i] as number);
    // What was owed before the month's repayments, without this month's loans.
    const before = balance - lent + (flows.scheduled[i] as number) + gone;
    const share = balance - lent > 0 && before > 0 && months > 0 ? Math.min(1, balance / months + gone / before) : 1;
    const earned = Math.min(waiting, roundHalfAway(waiting * share));
    if (!(earned > 0)) return;
    book.deferredFees[i] = held - earned;
    lines.push(credit(p.ledger.interestIncome, cents(earned), { product: p.id, kind: 'feeEarned' }));
    total += earned;
  });
  if (total > 0) post(catalog.chart, ledger, { period, phase: 'accrual', source: 'loans.feesEarned', lines: [...lines, debit(catalog.roles.deferredLoanFees, cents(total))] });
}

/** Outstanding principal by product, cents. */
export function loanBalances(book: LoanBook, out: Float64Array): void {
  loanTotals(book.grid, out, book.weightedEnd);
}
