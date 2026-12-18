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
    /** Borrowed money: the lines that the borrowing expense lines of the seeds pay for together. */
    borrowings: z.array(column).min(1),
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
    /** Interest paid on borrowed money, and earned on cash and on the other earning assets. */
    borrowings: z.array(column).min(1),
    cash: column,
    otherInterest: column,
    /** What a bank earns and spends outside interest, carried forward as a share of its assets. */
    noninterestIncome: z.array(column).min(1),
    noninterestExpense: z.array(column).min(1),
    dividends: z.array(column).min(1),
  }),
  /** Revealed traits of the seeds that the engine carries forward (14_ai_banks_and_competition.md §2.2). */
  parameters: z.strictObject({
    standardsLevel: column,
    depositCost: column,
    loanGrowth: column,
    depositGrowth: column,
    payoutRatio: column,
    efficiencyRatio: column,
    noninterestIncomeShare: column,
    /** Advertising and marketing over average assets, as filed (capped where a bank did not itemise it): where each bank's budget starts (11 §5). */
    marketing: column,
    /** How far each kind of deposit line follows the policy rate when it rises and when it falls. Lines of a kind not listed do not move. */
    betas: z.record(z.string(), z.strictObject({ rising: column, falling: column })),
    /** What the filings say of each bank's deposits beyond their lines (08 §4, §6): what is over the insurance limit, what came through brokers, a reciprocal network or a listing service, what states and municipalities hold, and the number of accounts. */
    depositFacts: z.strictObject({ uninsured: column, brokered: column, reciprocal: column, listing: column, publicFunds: column, accounts: column }),
    /** What the filings say of each bank's debt securities beyond their lines (09 §3): what they are worth over or under their cost, both kinds together, and how much of them is held to maturity. */
    securitiesFacts: z.strictObject({ unrealizedGain: column, heldToMaturity: column }),
  }),
  books: z.record(
    z.string().regex(/^[a-z][A-Za-z0-9]*$/),
    z.strictObject({
      /** The loan product of the catalog whose credit terms stand for the book: what it loses by, how it falls behind, what its collateral is. */
      product: z.string().min(1),
      /** Which tier set of `credit/tiers.json` the book's borrowers are graded on. */
      tiers: z.enum(['consumer', 'commercial']),
      /** Months a new loan of the book amortizes over. */
      termMonths: z.number().int().min(1).max(480),
      /**
       * The part of the book whose rate follows an index month by month, and how much of the book
       * that is: at a large bank, and at a community bank where it differs (their commercial, farm
       * and construction loans are more often fixed for a term or floored). A share below 1 also
       * stands for floors, swaps and resets less often than monthly. Set against how banks' loan
       * yields moved from mid-2024 to mid-2026 (22_calibration_and_validation.md §3).
       */
      floating: z.strictObject({ benchmark: z.enum(BENCHMARKS), share: z.number().positive().max(1), communityShare: z.number().min(0).max(1).optional() }).optional(),
      /**
       * The rest of the book: loans whose rate is fixed when they are made, off this benchmark as
       * it stood then. With `resetMonths`, `resetShare` of them have their rate set again off the
       * benchmark every so many months of their life (commercial real estate and farm loans are
       * mostly fixed for five years of a longer term). `resetMonths` must be an age at which one
       * seasoning bucket of `credit/cohorts.json` ends. A book with no fixed part named keeps the
       * rest of its yield where the bank's filings had it.
       */
      fixed: z
        .strictObject({ benchmark: z.enum(BENCHMARKS), resetMonths: z.number().int().min(1).max(120).optional(), resetShare: z.number().min(0).max(1).optional() })
        .refine((part) => part.resetShare === undefined || part.resetMonths !== undefined, 'resetShare needs resetMonths')
        .optional(),
    })
      .refine((book) => book.floating !== undefined || book.fixed !== undefined, 'a book needs a floating part, a fixed part or both'),
  ),
  /** A seeded cohort has at least this many months left, however old its bucket. */
  minRemainingTermMonths: z.number().int().min(1),
  /** How far past its starting age the open-ended last seasoning bucket's loans are, on average. */
  openBucketExtraMonths: z.number().int().min(0),
  /** Loans of the open-ended bucket were made when rates stood as they did over this many of the oldest months the starting economy remembers. */
  openBucketRateMonths: z.number().int().min(1).max(120),
  /** Ceilings on rates read from a bank's filings, where a small balance can give a wild figure. */
  rates: z.strictObject({ maxLoanCoupon: rate, maxSecuritiesYield: rate, maxDepositRate: rate, maxMarketingRate: rate }),
  allowance: z.strictObject({
    /** A book with no loss history still takes a share of the bank's allowance, as if it lost this much a year. */
    minLossRateWeight: z.number().positive().max(0.1),
  }),
  /**
   * How an AI bank carries on from month to month until the market, credit, funding and cost
   * models of later stages replace each part (14_ai_banks_and_competition.md §1, §4.1).
   */
  behavior: z.strictObject({
    deposits: z.strictObject({
      /** Share of the way a rate on an account without a term moves each month toward where the bank's beta puts it. */
      passThroughPerMonth: rate,
      /** Share of time deposits that come due each month and take the rate then offered. */
      timeRollPerMonth: rate,
      /**
       * What a bank offers on new time deposits moves this multiple of the beta its filings show:
       * that beta is of the rate paid, which trails the rate offered as deposits come due. Fitted,
       * with the share that comes due, to the beta backtest (`industry/deposit-backtest.json`).
       */
      timeOfferedBeta: z.number().min(0.5).max(3),
      /**
       * A rate offered is tied to the level of the policy rate (stage 13 of Phase 5): a cut moves
       * it by the beta its filings show for a fall, and each month it then moves this share of the
       * way to its anchor, the rate it started at plus the beta for a rise times how far the
       * policy rate has moved since. So a rise and a fall back leave it where it was.
       */
      lagUnwindPerMonth: rate,
    }),
    growth: z.strictObject({
      /** Yearly growth a bank's own pace of lending and deposit gathering drifts toward. */
      longRun: z.number().min(-0.1).max(0.2),
      /** Share of the gap to the long-run pace closed in a year. */
      fadePerYear: rate,
      lowest: z.number().min(-0.5).max(0),
      highest: z.number().min(0).max(1),
      /** Points of yearly loan growth added or taken away for each unit the cycle moves loan demand from normal: at 0.1, demand 30% above normal adds 3 points. */
      cycleSwing: z.number().min(0).max(1),
    }),
    credit: z.strictObject({
      /** Share of the gap between the allowance and where the book's loss rate puts it that a month's provision closes. */
      allowanceAdjustmentPerMonth: rate,
      /** Share of a rise in what the credit model expects a book to lose, against the starting economy, that the allowance looks through to. */
      allowanceShare: rate,
      /**
       * The most the allowance reads that rise as, a multiple of what the model expected at the
       * start: a book that starts expecting almost nothing (loans to governments and financial
       * firms) can be expected to lose hundreds of times as much in a mild recession.
       */
      allowanceOutlookMost: z.number().min(1).max(1000),
      /** The most of a book's paying loans that fall into trouble in a month, whatever the model and the bank's record say. */
      mostDefaultsPerMonth: z.number().positive().max(1),
      /**
       * A bank's own record (14 §4.5): what it reported losing on a book over what the credit model
       * expects of such a book in the starting economy. It multiplies the defaults the model gives
       * the book in that economy, and is held within the limits. Each year it closes a share of its distance from the record of the
       * banks of its size on the same book, taken together: `above` where it loses more than they
       * do, `below` where it loses less. While the economy is bad a bad record fades more slowly:
       * `aboveInSevere` in a severe recession (the credit model's stress at 1), and in proportion
       * between.
       */
      record: z.strictObject({
        lowest: z.number().min(0).max(1),
        highest: z.number().min(1).max(50),
        fadePerYear: z.strictObject({ above: rate, below: rate, aboveInSevere: rate }),
        /**
         * What the economy adds to a book's defaults beyond where it stood at the start is the
         * model's for the industry, spread over the banks by their record over their peers', held
         * within these, and by their concentration: the weights are scaled each month so that the
         * industry's book takes what the model adds.
         */
        standing: z.strictObject({ lowest: z.number().positive().max(1), highest: z.number().min(1).max(20) }),
      }),
      /**
       * A bank's concentration in construction and commercial real estate past the supervisors'
       * guidance (`credit.concentration`, as examiners read it) multiplies its weight in what the
       * economy adds to those books: by 1 + `perMultiple` for each multiple of the guidance past
       * it, to no more than `highest`. Only where the banks' month is built with their capital.
       */
      concentration: z.strictObject({ perMultiple: z.number().min(0).max(20), highest: z.number().min(1).max(20) }),
      /**
       * Losses come loan by loan (07 §7.1): a book expecting fewer than `exactAboveDefaults` loans
       * to fall into trouble in a month draws how many do; one expecting more takes the expected
       * figure. `averageLoan` is the size of an ordinary loan of each book, dollars.
       */
      lumpy: z.strictObject({ exactAboveDefaults: z.number().min(0).max(1000), averageLoan: z.record(z.string().min(1), z.number().positive()) }),
      /**
       * Credit standards (14 §4.1): a bank's level moves from where it started by `perTightening`
       * for a net share of 1 of banks tightening on its kinds of loan, and by `perChargeOffPoint`
       * for each percentage point its charge-offs over loans stand above where they started; by no
       * more than `mostMove` levels, closing `adjustmentPerMonth` of the gap each month.
       */
      standards: z.strictObject({ perTightening: z.number().min(0).max(10), perChargeOffPoint: z.number().min(0).max(10), mostMove: z.number().min(0).max(4), adjustmentPerMonth: rate }),
      source: z.string().min(1),
    }),
    securities: z.strictObject({
      /** Months a holding spends in each maturity bucket of the seeds before moving to the next shorter one; from the shortest it comes due. */
      bucketMonths: z.array(z.number().int().min(1)).min(1),
      /** Maturity each bucket's purchases are priced at, in months, on the Treasury curve. */
      reinvestAtMonths: z.array(z.number().int().min(1)).min(1),
      /** What a bank's purchases yield over Treasuries of the same maturity. */
      spread: z.number().min(0).max(0.05),
    }),
    cash: z.strictObject({
      /** A bank whose cash falls below this share of its assets borrows enough to bring it back there. */
      floorShareOfAssets: z.number().min(0).max(0.5),
    }),
    borrowings: z.strictObject({
      /** Share of a change in the policy rate that reaches the cost of a bank's borrowed money within the month. */
      passThrough: rate,
    }),
    tax: z.strictObject({ defaultRate: rate, maxRate: rate }),
    dividends: z.strictObject({ maxPayout: z.number().min(0).max(2) }),
    /**
     * Each bank keeps its capital with its growth (14 §4.2, §4.5; Phase 6 stage 13). Its target is
     * its leverage ratio as filed, held within `target`. While its leverage stands at or above the
     * target it pays out and grows as its filings show; as its leverage falls under it, its payout
     * falls in proportion, to nothing `payoutHeldOver` under the target; further under, its pace
     * of lending and deposit gathering falls in proportion, to `growthAtMost` a year once it is
     * `growthHeldOver` further under. Only in a game, and only where the banks' month is built with
     * their capital: a replay of the banks' past leaves what they paid and how they grew as filed.
     */
    capital: z.strictObject({
      target: z.strictObject({ lowest: z.number().min(0).max(0.3), highest: z.number().min(0).max(0.3) }).refine((t) => t.lowest <= t.highest, 'target.lowest must not be above target.highest'),
      placement: z.strictObject({capacity:z.number().positive().max(1),fee:z.number().positive().max(0.05),discount:z.number().positive().lt(1),loss:z.number().positive(),tightening:z.number().positive(),weakManagement:z.number().positive(),minimum:z.number().positive().lt(1)}),
      payoutHeldOver: z.number().positive().max(0.1),
      growthHeldOver: z.number().positive().max(0.1),
      growthAtMost: z.number().min(-0.5).max(0.2),
      source: z.string().min(1),
    }),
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
