import { z } from 'zod';

const amount = z.number().nonnegative();
const share = z.number().min(0).max(1);
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

/**
 * County loan markets (02_data_pipeline.md §5, 05_markets_and_geography.md §3.2). Their stocks
 * add up along the call report loan schedule: nothing is counted in two of them.
 */
export const LOAN_MARKETS = [
  'mortgage',
  'homeEquity',
  'auto',
  'card',
  'personal',
  'ci',
  'creOwnerOccupied',
  'creOffice',
  'creRetail',
  'creIndustrial',
  'creHotel',
  'creOther',
  'multifamily',
  'construction1to4',
  'landDevelopment',
  'farmland',
  'agProduction',
  'leases',
  'municipal',
] as const;
export type LoanMarket = (typeof LOAN_MARKETS)[number];

/**
 * Loans of small original amount, as the call report and the CRA data define them. Each is a
 * part of the loan markets named in `partOf`, not an addition to them.
 */
export const SMALL_LOAN_MARKETS = ['smallBusiness', 'smallFarm'] as const;
export type SmallLoanMarket = (typeof SMALL_LOAN_MARKETS)[number];

/** Loan pools with no county: the customers are funds and finance companies, not places. */
export const NATIONAL_LOAN_POOLS = ['mortgageWarehouse', 'fundFinance', 'otherNonbankFinancial', 'securitiesBased', 'otherLoans'] as const;
export type NationalLoanPool = (typeof NATIONAL_LOAN_POOLS)[number];

/** Fee-business pools per county (05_markets_and_geography.md §3.3). */
export const FEE_POOLS = ['wealth', 'insurance', 'treasury', 'merchant'] as const;
export type FeePool = (typeof FEE_POOLS)[number];

/** Who holds a market's stock nationally, dollars. `stock` is the sum of the three. */
const holders = z.strictObject({ banks: amount, creditUnions: amount, other: amount, stock: amount });

/**
 * Yearly new lending. `column` holds county dollars from a source that counts originations;
 * otherwise each county's flow is its stock times `turnover`.
 */
const flow = z.strictObject({
  column: name.nullable(),
  /** National yearly originations over national stock. */
  turnover: amount,
  /** National yearly originations, dollars. */
  national: amount,
});

const loanMarket = z.strictObject({
  id: z.enum(LOAN_MARKETS),
  label: z.string().min(1),
  /** Product ids of the loan catalog (07_lending_and_credit.md §1) that draw on this market. */
  products: z.array(z.string().min(1)).min(1),
  stockColumn: name,
  national: holders,
  /** Share of the stock held outside banks and credit unions, from config. */
  otherShare: share,
  flow,
});

const smallLoanMarket = z.strictObject({
  id: z.enum(SMALL_LOAN_MARKETS),
  label: z.string().min(1),
  partOf: z.array(z.enum(LOAN_MARKETS)).min(1),
  /** Bank balances only, dollars, by county. */
  stockColumn: name,
  /** Bank originations in a year, dollars, by county. */
  flowColumn: name,
  national: z.strictObject({ bankStock: amount, bankFlow: amount }),
});

const feePool = z.strictObject({
  id: z.enum(FEE_POOLS),
  label: z.string().min(1),
  unit: z.enum(['dollars', 'count']),
  /** Size of the pool by county: assets, yearly premiums, clients or yearly card volume. */
  poolColumn: name,
  national: amount,
  /** The part of the national pool the call reports show at banks, where they do; null otherwise. */
  nationalBanks: amount.nullable(),
  /** Share of the pool that changes provider in a year. */
  switchRate: share,
});

/**
 * `markets/loan-fee-tam.json`: describes `markets/loan-fee-tam.bin` (row index = county index).
 * Amounts in the table are single precision: they are estimates, and a column adds up to the
 * national figure given here only to about seven digits.
 */
export const loanFeeTamMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().positive(),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  file: z.string().min(1),
  columns: z.array(
    z.strictObject({
      name,
      type: z.enum(['u8', 'u16', 'u32', 'i32', 'f32', 'f64']),
      unit: z.enum(['dollars', 'count', 'share', 'level']),
      label: z.string().min(1),
    }),
  ),
  loans: z.array(loanMarket),
  /** Mortgage originations by purpose, and the share with a government guarantee. */
  mortgage: z.strictObject({
    year: z.number().int(),
    purchaseColumn: name,
    refinanceColumn: name,
    governmentShareColumn: name,
    /** Column of imputation levels (positions in `levels`) for the three columns above and home equity originations. */
    flagColumn: name,
    national: z.strictObject({ purchase: amount, refinance: amount, governmentShare: share }),
  }),
  smallLoans: z.array(smallLoanMarket),
  /** How a county's value was obtained, for the flag columns. */
  levels: z.array(z.string().min(1)),
  nationalPools: z.array(z.strictObject({ id: z.enum(NATIONAL_LOAN_POOLS), label: z.string().min(1), banks: amount })),
  fees: z.array(feePool),
});
export type LoanFeeTamMeta = z.infer<typeof loanFeeTamMetaSchema>;
