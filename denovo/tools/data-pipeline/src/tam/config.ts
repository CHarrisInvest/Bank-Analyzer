import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { FEE_POOLS, LOAN_MARKETS, NATIONAL_LOAN_POOLS, SMALL_LOAN_MARKETS } from '@denovo/data-schema';

const fraction = z.number().min(0).max(1);
const belowOne = z.number().min(0).lt(1);
const positive = z.number().positive();
const columnName = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

/**
 * How a national amount is spread over counties: a blend of keys. Each key is a product of
 * county columns raised to the given powers; each key's counties are scaled to add to 1, then
 * the keys are mixed by `weight`. Columns are county features or the columns this stage derives
 * (see `derivedColumns` in build.ts).
 */
export const driverSchema = z
  .array(z.strictObject({ weight: positive, factors: z.record(columnName, z.number()).refine((factors) => Object.keys(factors).length > 0, 'a key needs a column') }))
  .min(1)
  .refine((terms) => Math.abs(terms.reduce((total, term) => total + term.weight, 0) - 1) < 1e-9, 'weights must add to 1');
export type Driver = z.infer<typeof driverSchema>;

/** Call report items added up, each times `share` (negative to take a part out of a total). */
const bankItems = z.array(z.strictObject({ item: z.string().min(1), share: z.number().min(-1).max(1) })).min(1);
const HMDA_GROUPS = ['purchase', 'refinance', 'homeEquity'] as const;
export type HmdaGroup = (typeof HMDA_GROUPS)[number];
const CREDIT_UNION_LOAN_TYPES = ['auto', 'mortgage', 'card', 'otherConsumer', 'memberBusiness'] as const;
export type CreditUnionLoanType = (typeof CREDIT_UNION_LOAN_TYPES)[number];

const loanSchema = z.strictObject({
  id: z.enum(LOAN_MARKETS),
  label: z.string().min(1),
  /** Product ids of the loan catalog (07_lending_and_credit.md §1). */
  products: z.array(z.string().min(1)).min(1),
  banks: bankItems,
  /** Credit union loan types counted in this market, each times `share`. */
  creditUnions: z.array(z.strictObject({ type: z.enum(CREDIT_UNION_LOAN_TYPES), share: fraction })),
  /** Share of the market's stock held by neither banks nor credit unions (appendix_B_parameter_tables.md §7). */
  otherShare: belowOne,
  driver: driverSchema,
  /** Yearly originations: counted by HMDA, or the stock times `turnover`. */
  flow: z.union([z.strictObject({ hmda: z.array(z.enum(HMDA_GROUPS)).min(1) }), z.strictObject({ turnover: positive })]),
});

const feeSchema = z.strictObject({
  id: z.enum(FEE_POOLS),
  label: z.string().min(1),
  unit: z.enum(['dollars', 'count']),
  /** Share of the pool that changes provider in a year (05_markets_and_geography.md §3.3). */
  switchRate: fraction,
  pool: z.discriminatedUnion('source', [
    /** Assets banks report holding, grossed up by the share held elsewhere. */
    z.strictObject({ source: z.literal('bankHoldings'), items: z.array(z.string().min(1)).min(1), otherShare: belowOne, driver: driverSchema }),
    /** A national figure no supplied file gives. */
    z.strictObject({ source: z.literal('fixed'), amount: positive, basis: z.string().min(1), driver: driverSchema }),
    /** A share of retail and food-service sales over the latest 12 months. */
    z.strictObject({ source: z.literal('retailSales'), share: fraction, driver: driverSchema }),
    /** A county column used as it is. */
    z.strictObject({ source: z.literal('column'), column: columnName }),
  ]),
});

export const loanFeeTamConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** GDP columns left out of `privateGdp`: output that says little about who borrows in the county. */
  privateGdpExcluded: z.array(columnName),
  /** Establishment size-class columns counted as `establishments20Plus`. */
  largeEstablishmentColumns: z.array(columnName).min(1),
  hmda: z.strictObject({
    /** HMDA loan purpose codes in each group. Codes in no group are left out and reported. */
    purposes: z.record(z.enum(HMDA_GROUPS), z.array(z.number().int()).min(1)),
    /** HMDA loan type codes with a government guarantee (FHA, VA, USDA). */
    governmentTypes: z.array(z.number().int()).min(1),
  }),
  farm: z.strictObject({ averageYears: z.number().int().positive() }),
  smallLoans: z.array(
    z.strictObject({
      id: z.enum(SMALL_LOAN_MARKETS),
      label: z.string().min(1),
      partOf: z.array(z.enum(LOAN_MARKETS)).min(1),
      /** Call report items (Schedule RC-C Part II) added up. */
      items: z.array(z.string().min(1)).min(1),
    }),
  ),
  loans: z.array(loanSchema),
  nationalPools: z.array(z.strictObject({ id: z.enum(NATIONAL_LOAN_POOLS), label: z.string().min(1), banks: bankItems })),
  /** Items that give the total of the loan schedule: the loans above must add up to their sum. */
  loanTotalItems: z.array(z.string().min(1)).min(1),
  fees: z.array(feeSchema),
  gates: z.strictObject({
    /** Largest gap between the loans assigned above and total loans in the call reports, as a share. */
    callReportCoverage: fraction,
    /** Smallest share of the game's banks that must have a call report. */
    minBanksWithCallReport: fraction,
    hmdaMinCounties: z.number().int().nonnegative(),
    craMinCounties: z.number().int().nonnegative(),
    /** Band for national mortgage debt over the value of owner-occupied homes. */
    mortgageLoanToValue: z.strictObject({ min: fraction, max: fraction }),
    /** Highest county loans per person as a multiple of the median county. */
    perCapitaMaxOverMedian: positive,
    perCapitaMinPopulation: z.number().nonnegative(),
  }),
});
export type LoanFeeTamConfig = z.infer<typeof loanFeeTamConfigSchema>;

export async function loadLoanFeeTamConfig(): Promise<LoanFeeTamConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'loan-fee-tam.json');
  return loanFeeTamConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
