import { z } from 'zod';
import raw from '../data/industry/books.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';
import { BENCHMARKS, DEPOSIT_TYPES } from './products';

const rate = z.number().min(0).max(1);
const check = z.strictObject({ target: z.number(), tolerance: z.number().nonnegative() });
/** A column of `institutions/seeds.bin`. */
const column = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

/**
 * How the engine carries the loan books of AI banks (14_ai_banks_and_competition.md §2.3,
 * appendix B §2). A book is one loan line of `institutions/seeds.json`: a county loan market, a
 * national pool, or loans booked abroad. Every book of the seeds needs an entry here.
 */
export const industryConfigSchema = versioned(1, {
  /** The balance sheet lines of the seeds that the engine posts to or adds up, so that no line is named in engine code. */
  lines: z.strictObject({
    cash: column,
    /** The allowance for credit losses: one line for the bank, shared among its books by the engine. */
    allowance: column,
    retainedEarnings: column,
    /** Where a bank short of cash borrows. */
    plugBorrowing: column,
    /** Debt securities: the lines that the repricing buckets of the seeds describe together. */
    debtSecurities: z.array(column).min(1),
    /** Assets other than loans and debt securities that earn interest. */
    otherEarningAssets: z.array(column),
    /** Deposit lines with the product type each behaves as and the income line that holds its interest; lines sharing one are priced together at the start. */
    deposits: z.array(z.strictObject({ line: column, type: z.enum([...DEPOSIT_TYPES, 'foreign']), expense: column.nullable() })).min(1),
  }),
  /** Income lines of the seeds, a year of each. */
  income: z.strictObject({
    interestIncome: z.array(column).min(1),
    interestExpense: z.array(column).min(1),
    securities: column,
    netIncome: column,
    oneTime: column,
    taxes: column,
    averageAssets: column,
    /** Quarters of filings behind the yearly lines; a bank short of a full year has no run-rate of its own. */
    quarters: column,
  }),
  parameters: z.strictObject({ standardsLevel: column, depositCost: column }),
  books: z.record(
    z.string().regex(/^[a-z][A-Za-z0-9]*$/),
    z.strictObject({
      /** Which tier set of `credit/tiers.json` the book's borrowers are graded on. */
      tiers: z.enum(['consumer', 'commercial']),
      /** Months a new loan of the book amortizes over. */
      termMonths: z.number().int().min(1).max(480),
      /** A floating book resets every month to its benchmark plus each cohort's spread. */
      rate: z.enum(['fixed', 'floating']),
      benchmark: z.enum(BENCHMARKS),
    }),
  ),
  /** A seeded cohort has at least this many months left, however old its bucket. */
  minRemainingTermMonths: z.number().int().min(1),
  /** How far past its starting age the open-ended last seasoning bucket's loans are, on average. */
  openBucketExtraMonths: z.number().int().min(0),
  /** Ceilings on rates read from a bank's filings, where a small balance can give a wild figure. */
  rates: z.strictObject({ maxLoanCoupon: rate, maxSecuritiesYield: rate, maxDepositRate: rate }),
  allowance: z.strictObject({
    /** A book with no loss history still takes a share of the bank's allowance, as if it lost this much a year. */
    minLossRateWeight: z.number().positive().max(0.1),
  }),
  /** What the seeded industry must look like at the start (22_calibration_and_validation.md §2). */
  startChecks: z.strictObject({
    institutions: check,
    netInterestMargin: check,
    communityBankNetInterestMargin: check,
    returnOnAssets: check,
  }),
});
export type IndustryConfig = z.infer<typeof industryConfigSchema>;

export const industryConfig: IndustryConfig = parseConfig('industry/books.json', industryConfigSchema, raw);
