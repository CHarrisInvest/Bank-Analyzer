/**
 * One book of every loan product run through an economy month by month, with the same kernels
 * and the same credit pass the player's bank uses, and nothing else of a bank: no ledger, no
 * funding, no pricing. The calibration replays the published history and a forecast scenario
 * with it (22_calibration_and_validation.md §1), and tests read vintage curves from it.
 *
 * Lending is a steady stream that grows at a fixed pace, spread over the credit tiers as a
 * lender of ordinary standards books them, at one coupon.
 */
import type { LoanProduct, TiersConfig } from '@denovo/config';
import { log, pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';
import { createLoanFlows, createLoanGrid, createLoanProductParams, type LoanFlows, type LoanGrid, type LoanProductParams, type OriginationTerms, type VintageRules } from '../kernels/loan-grid';
import { beginMonth, matureBalloons, originate, rollVintages, runoff, smmFromCpr } from '../kernels/loan-kernels';
import type { BookConditions } from './conditions';
import { createLossRates, growCollateral, lossRates, type LossRates } from './losses';
import type { CreditModel } from './model';

export interface ReplayBook {
  readonly grid: LoanGrid;
  readonly flows: LoanFlows;
  readonly params: LoanProductParams;
  readonly rules: VintageRules;
  readonly rates: LossRates;
  /** Per row: this month's lending, its coupon and the terms it is made on. */
  readonly volume: Float64Array;
  readonly coupon: Float64Array;
  readonly spread: Float64Array;
  readonly terms: OriginationTerms;
  /** Per product: amortization months of a new loan, and the share of a month's lending each tier takes. */
  readonly termMonths: Float64Array;
  readonly tierShare: Float64Array;
  /** Per product: what was owed at the start of the month's credit pass, and what the pass lost. */
  readonly owed: Float64Array;
  readonly lost: Float64Array;
  /** Months run. */
  months: number;
}

export interface ReplaySetup {
  readonly loans: readonly LoanProduct[];
  readonly tiers: TiersConfig;
  /** Quarters of vintages the book keeps, as the player's does. */
  readonly quarters: number;
  /** How a balloon and an interest-only period run, as the catalog resolves them. */
  readonly rules: VintageRules;
  readonly interestOnlyQuarters: Int32Array;
  /** The coupon every loan is made at. */
  readonly coupon: number;
  /** Credit standards level 1 to 5 the loans are made on; the ordinary level when left out. */
  readonly standardsLevel?: number;
}

export function createReplayBook(model: CreditModel, setup: ReplaySetup): ReplayBook {
  const products = setup.loans.length;
  const tierCount = setup.tiers.labels.length;
  const grid = createLoanGrid({ banks: 1, products, tiers: tierCount, scheme: { kind: 'vintage', quarters: setup.quarters }, quantized: false });
  const params = createLoanProductParams(products);
  const rows = products * tierCount;
  const standards = setup.tiers.standards[(setup.standardsLevel ?? setup.tiers.defaultStandardsLevel) - 1];
  if (!standards) throw new RangeError('credit standards levels run from 1 to 5');
  const tierShare = new Float64Array(rows);
  const risk = new Float64Array(rows);
  const severity = new Float64Array(rows);
  setup.loans.forEach((p, i) => {
    params.smm[i] = p.prepayment.model === 'constantSmm' ? p.prepayment.smm : smmFromCpr(p.prepayment.cpr);
    params.interestOnlyBuckets[i] = setup.interestOnlyQuarters[i] as number;
    const mix = setup.tiers[p.credit.tiers].applicantMix;
    let made = 0;
    for (let t = 0; t < tierCount; t++) made += (mix[t] as number) * (standards.approval[t] as number);
    for (let t = 0; t < tierCount; t++) {
      tierShare[i * tierCount + t] = made > 0 ? ((mix[t] as number) * (standards.approval[t] as number)) / made : 0;
      risk[i * tierCount + t] = log(standards.pdMultiplier);
      severity[i * tierCount + t] = standards.lgdMultiplier;
    }
  });
  return {
    grid,
    flows: createLoanFlows(grid),
    params,
    rules: setup.rules,
    rates: createLossRates(grid),
    volume: new Float64Array(rows),
    coupon: new Float64Array(rows).fill(setup.coupon),
    spread: new Float64Array(rows),
    terms: { risk, severity },
    termMonths: Float64Array.from(setup.loans, (p) => p.term.amortMonths),
    tierShare,
    owed: new Float64Array(products),
    lost: new Float64Array(products),
    months: 0,
  };
}

/**
 * One month: last month's loans season, a quarter's vintages roll and its balloons come due,
 * new loans are made, loans are repaid, and the credit pass takes its losses. `lending` is what
 * is lent of each product this month; a growing stream when left out. `monthOfQuarter` is 0 in
 * the first month of a quarter.
 */
export function replayMonth(model: CreditModel, book: ReplayBook, conditions: BookConditions, monthOfQuarter: number, yearlyGrowth: number, lending?: ArrayLike<number>): void {
  const { grid, flows } = book;
  const { products, tiers, buckets, balance, fresh } = grid;
  beginMonth(grid, flows);
  if (monthOfQuarter === 0) {
    rollVintages(grid);
    matureBalloons(grid, book.rules, book.coupon, book.spread, flows);
  }
  const stream = pow(1 + yearlyGrowth, book.months / MONTHS_PER_YEAR);
  for (let p = 0; p < products; p++) {
    const lent = lending ? (lending[p] as number) : stream;
    for (let t = 0; t < tiers; t++) book.volume[p * tiers + t] = lent * (book.tierShare[p * tiers + t] as number);
  }
  originate(grid, book.volume, book.coupon, book.spread, book.termMonths, flows, book.terms);
  runoff(grid, book.params, flows);
  growCollateral(model, grid, 0, conditions);
  lossRates(model, grid, 0, conditions, 0, book.rates);
  let cell = 0;
  for (let p = 0; p < products; p++) {
    let owed = 0;
    let lost = 0;
    for (let t = 0; t < tiers; t++) {
      const row = p * tiers + t;
      for (let k = 0; k < buckets; k++, cell++) {
        const held = balance[cell] as number;
        if (held === 0) continue;
        owed += held;
        // A loan made this month has had no time to default.
        const seasoned = k === 0 ? held - (fresh[row] as number) : held;
        if (!(seasoned > 0)) continue;
        const loss = seasoned * (book.rates.month[cell] as number);
        balance[cell] = held - loss;
        lost += loss;
      }
    }
    book.owed[p] = owed;
    book.lost[p] = lost;
  }
  book.months += 1;
}
