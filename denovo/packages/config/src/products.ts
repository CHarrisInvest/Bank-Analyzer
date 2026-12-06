import { z } from 'zod';
import autoDirect from '../data/products/loans/auto_direct.json' with { type: 'json' };
import ciTerm from '../data/products/loans/ci_term.json' with { type: 'json' };
import resFixed30 from '../data/products/loans/res_1st_fixed30.json' with { type: 'json' };
import cd3 from '../data/products/deposits/cd_3m.json' with { type: 'json' };
import cd6 from '../data/products/deposits/cd_6m.json' with { type: 'json' };
import cd12 from '../data/products/deposits/cd_12m.json' with { type: 'json' };
import cd18 from '../data/products/deposits/cd_18m.json' with { type: 'json' };
import cd24 from '../data/products/deposits/cd_24m.json' with { type: 'json' };
import cd36 from '../data/products/deposits/cd_36m.json' with { type: 'json' };
import cd60 from '../data/products/deposits/cd_60m.json' with { type: 'json' };
import checkingInterest from '../data/products/deposits/checking_interest.json' with { type: 'json' };
import ddaBusiness from '../data/products/deposits/dda_business.json' with { type: 'json' };
import ddaConsumer from '../data/products/deposits/dda_consumer.json' with { type: 'json' };
import mmda from '../data/products/deposits/mmda.json' with { type: 'json' };
import savings from '../data/products/deposits/savings.json' with { type: 'json' };
import securitiesRaw from '../data/products/securities.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** Decimal annual rate. */
const rate = z.number().min(-0.05).max(1);
const productId = z.string().regex(/^[a-z][a-z0-9_]*$/, 'expected a lower-case id such as "auto_direct"');
const accountCode = z.string().regex(/^\d{1,6}$/);

/** Market rates a product can be priced from. `ustNm`/`ustNy` is the Treasury curve at that maturity. */
export const BENCHMARKS = ['fedFunds', 'iorb', 'sofr', 'prime', 'mortgage30y', 'ust3m', 'ust6m', 'ust1y', 'ust2y', 'ust3y', 'ust5y', 'ust7y', 'ust10y', 'ust30y'] as const;
export type BenchmarkId = (typeof BENCHMARKS)[number];

export const SEGMENTS = ['consumer', 'smallBusiness', 'commercial', 'wealth', 'municipal'] as const;

const MONTHS_PER_QUARTER = 3;
/** Months that are a whole number of quarters: the bank's loans are kept by the quarter they were made in. */
const wholeQuarters = (max: number) => z.number().int().min(MONTHS_PER_QUARTER).max(max).refine((months) => months % MONTHS_PER_QUARTER === 0, 'must be a whole number of quarters');

/**
 * A loan product (appendix A §2; 07_lending_and_credit.md §1). Fields the engine does not use
 * yet (channels, capacity, gates, PD and LGD model references, seasoning curve) are added with
 * the systems that read them.
 */
export const loanProductSchema = versioned(1, {
  id: productId,
  name: z.string().min(1),
  family: z.enum(['residential', 'consumer', 'commercial', 'cre', 'ag', 'specialty']),
  callReport: z.strictObject({ rcLine: z.string().min(1), y9cLine: z.string().min(1), mdrm: z.array(z.string()).optional() }),
  /** Ledger accounts the product's balance and interest post to. */
  ledger: z.strictObject({ balance: accountCode, interestIncome: accountCode }),
  /**
   * Market-median pricing for the middle credit tier: benchmark + spread. A `fixed` rate holds
   * for the loan's life and a `floating` one follows the benchmark month by month, no lower than
   * the floor. A `reset` rate is fixed for `fixedMonths` at a time and then set again at the
   * benchmark plus the loan's own spread. A `hybrid` is fixed for `fixedMonths` and then
   * `adjusts`: to another index plus a margin, every so many months, within its caps.
   */
  rate: z.strictObject({
    type: z.enum(['fixed', 'floating', 'hybrid', 'reset']),
    benchmark: z.enum(BENCHMARKS),
    spread: rate,
    floor: rate.optional(),
    fixedMonths: wholeQuarters(240).optional(),
    adjusts: z
      .strictObject({
        benchmark: z.enum(BENCHMARKS),
        /** Over the index, for the middle credit tier. */
        margin: rate,
        everyMonths: wholeQuarters(60),
        /** The most the rate may move at one adjustment, and the most it may ever stand above the rate the loan was made at. */
        caps: z.strictObject({ periodic: rate, lifetime: rate }).optional(),
      })
      .optional(),
  }),
  /**
   * `months` to maturity and `amortMonths` the payments are worked out over. A `balloon` loan
   * matures before it has amortized: what is left comes due, and `refinancedShare` of it is
   * refinanced with the bank at the rate it then quotes. For `ioMonths` from the start a loan
   * pays interest only.
   */
  term: z.strictObject({
    months: z.number().int().min(1).max(480),
    amortMonths: z.number().int().min(1).max(480),
    ioMonths: z.number().int().min(0).max(480).refine((months) => months % MONTHS_PER_QUARTER === 0, 'must be a whole number of quarters').optional(),
    balloon: z.boolean(),
    refinancedShare: z.number().min(0).max(1).optional(),
  }),
  /** Upfront fee as a share of the amount lent. */
  fees: z.strictObject({ upfront: z.number().min(0).max(0.1) }),
  collateral: z.string().min(1),
  riskWeight: z.number().min(0).max(12.5),
  prepayment: z.discriminatedUnion('model', [
    /** A fixed share of the balance prepays each month. */
    z.strictObject({ model: z.literal('constantSmm'), smm: z.number().min(0).max(0.5) }),
    /** A fixed annual conditional prepayment rate. */
    z.strictObject({ model: z.literal('constantCpr'), cpr: z.number().min(0).max(0.99) }),
  ]),
  credit: z.strictObject({
    tiers: z.enum(['consumer', 'commercial']),
    /** Through-the-cycle annual net charge-off rate of the middle tier. */
    ttcNco: z.number().min(0).max(0.5),
    lgd: z.number().min(0).max(1),
  }),
  segment: z.enum(SEGMENTS),
}).superRefine((p, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const resets = p.rate.type === 'reset' || p.rate.type === 'hybrid';
  if (resets !== (p.rate.fixedMonths !== undefined)) issue(['rate', 'fixedMonths'], 'reset and hybrid rates, and only they, say how long the rate is fixed for');
  if ((p.rate.type === 'hybrid') !== (p.rate.adjusts !== undefined)) issue(['rate', 'adjusts'], 'hybrid rates, and only they, say what the rate adjusts to');
  if (p.term.balloon !== (p.term.refinancedShare !== undefined)) issue(['term', 'refinancedShare'], 'balloon loans, and only they, say what share is refinanced with the bank');
  if (p.term.balloon && !(p.term.months < p.term.amortMonths)) issue(['term', 'months'], 'a balloon loan matures before it has amortized');
  if (p.term.balloon && p.term.months % MONTHS_PER_QUARTER !== 0) issue(['term', 'months'], 'a balloon loan matures a whole number of quarters after it is made');
  if (!p.term.balloon && p.term.months !== p.term.amortMonths && (p.term.ioMonths ?? 0) === 0) issue(['term', 'amortMonths'], 'a loan that is no balloon and has no interest-only years amortizes over its term');
  if ((p.term.ioMonths ?? 0) > p.term.months) issue(['term', 'ioMonths'], 'the interest-only years cannot outlast the loan');
});
export type LoanProduct = z.infer<typeof loanProductSchema>;

export const DEPOSIT_TYPES = ['nib', 'ib_transaction', 'savings', 'mmda', 'time', 'brokered', 'reciprocal', 'sweep', 'public'] as const;
export type DepositType = (typeof DEPOSIT_TYPES)[number];

/** A deposit product (appendix A §2; 08_deposits_funding_liquidity.md §1). */
export const depositProductSchema = versioned(1, {
  id: productId,
  name: z.string().min(1),
  callReport: z.strictObject({ rcELine: z.string().min(1) }),
  /** Ledger accounts; a product that pays no interest has no interest expense account. */
  ledger: z.strictObject({ balance: accountCode, interestExpense: accountCode.optional() }),
  type: z.enum(DEPOSIT_TYPES),
  termMonths: z.number().int().min(1).max(120).optional(),
  earlyWithdrawalPenaltyMonths: z.number().int().min(0).optional(),
  segments: z.array(z.enum(SEGMENTS)).min(1),
}).superRefine((p, ctx) => {
  if ((p.type === 'time') !== (p.termMonths !== undefined)) ctx.addIssue({ code: 'custom', path: ['termMonths'], message: 'time deposits, and only time deposits, have a term' });
  if ((p.type === 'nib') === (p.ledger.interestExpense !== undefined)) ctx.addIssue({ code: 'custom', path: ['ledger', 'interestExpense'], message: 'every product except noninterest-bearing ones needs an interest expense account' });
});
export type DepositProduct = z.infer<typeof depositProductSchema>;

/** Securities the bank can hold (09_securities_alm_irr.md §1). */
export const securitiesConfigSchema = versioned(1, {
  ledger: z.strictObject({
    availableForSale: accountCode,
    heldToMaturity: accountCode,
    /** Fair-value adjustment of available-for-sale securities. */
    unrealized: accountCode,
    unrealizedOci: accountCode,
    realizedGains: accountCode,
  }),
  classes: z
    .array(
      z.strictObject({
        id: productId,
        name: z.string().min(1),
        /** Yield over the Treasury curve at the same maturity. */
        spread: rate,
        minMaturityMonths: z.number().int().min(1),
        maxMaturityMonths: z.number().int().min(1).max(360),
        riskWeight: z.number().min(0).max(12.5),
        dayCount: z.enum(['30/360', 'actual/365']),
        interestIncome: accountCode,
      }),
    )
    .min(1),
});
export type SecuritiesConfig = z.infer<typeof securitiesConfigSchema>;

function loadAll<S extends z.ZodType>(folder: string, schema: S, files: readonly unknown[]): z.infer<S>[] {
  const parsed = files.map((raw, i) => {
    const id = typeof raw === 'object' && raw !== null && 'id' in raw ? String((raw as { id: unknown }).id) : `#${i}`;
    return parseConfig(`${folder}/${id}.json`, schema, raw);
  });
  const ids = new Set<string>();
  for (const p of parsed as { id: string }[]) {
    if (ids.has(p.id)) throw new Error(`Duplicate product id ${p.id} in ${folder}`);
    ids.add(p.id);
  }
  return parsed;
}

/**
 * The product catalog. Order is the order of the engine's product arrays, so new products are
 * added at the end of each list.
 */
export const loanProducts: LoanProduct[] = loadAll('products/loans', loanProductSchema, [autoDirect, ciTerm, resFixed30]);
export const depositProducts: DepositProduct[] = loadAll('products/deposits', depositProductSchema, [
  ddaConsumer,
  ddaBusiness,
  checkingInterest,
  savings,
  mmda,
  cd3,
  cd6,
  cd12,
  cd18,
  cd24,
  cd36,
  cd60,
]);
export const securitiesConfig: SecuritiesConfig = parseConfig('products/securities.json', securitiesConfigSchema, securitiesRaw);
