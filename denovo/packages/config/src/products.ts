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

/**
 * A loan product (appendix A §2; 07_lending_and_credit.md §1). Fields the Phase 1 engine does not
 * use yet (channels, capacity, gates, PD and LGD model references, seasoning curve) are added
 * with the systems that read them.
 */
export const loanProductSchema = versioned(1, {
  id: productId,
  name: z.string().min(1),
  family: z.enum(['residential', 'consumer', 'commercial', 'cre', 'ag', 'specialty']),
  callReport: z.strictObject({ rcLine: z.string().min(1), y9cLine: z.string().min(1), mdrm: z.array(z.string()).optional() }),
  /** Ledger accounts the product's balance and interest post to. */
  ledger: z.strictObject({ balance: accountCode, interestIncome: accountCode }),
  /** Market-median pricing for the middle credit tier: benchmark + spread. */
  rate: z.strictObject({ type: z.enum(['fixed', 'floating', 'hybrid', 'reset']), benchmark: z.enum(BENCHMARKS), spread: rate, floor: rate.optional() }),
  term: z.strictObject({ months: z.number().int().min(1).max(480), amortMonths: z.number().int().min(1).max(480), ioMonths: z.number().int().min(0).optional(), balloon: z.boolean() }),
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
