import { z } from 'zod';
import { LOAN_MARKETS, NATIONAL_LOAN_POOLS } from './tam';

const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const label = z.string().min(1);
const columnType = z.enum(['u8', 'u16', 'u32', 'i32', 'f32', 'f64']);

/**
 * A bank's loan books (14_ai_banks_and_competition.md §2): the county loan markets and national
 * pools of `markets/loan-fee-tam.json`, plus loans booked in offices outside the United States.
 */
export const LOAN_BOOKS = [...LOAN_MARKETS, ...NATIONAL_LOAN_POOLS, 'foreignOffice'] as const;
export type LoanBook = (typeof LOAN_BOOKS)[number];

/** Seasoning buckets of AI bank loan cohorts, in quarters since origination (07_lending_and_credit.md §6). */
export const SEASONING_BUCKETS = [
  { id: 'q0to1', fromQuarter: 0, toQuarter: 1 },
  { id: 'q2to3', fromQuarter: 2, toQuarter: 3 },
  { id: 'q4to7', fromQuarter: 4, toQuarter: 7 },
  { id: 'q8to11', fromQuarter: 8, toQuarter: 11 },
  { id: 'q12to19', fromQuarter: 12, toQuarter: 19 },
  { id: 'q20plus', fromQuarter: 20, toQuarter: null },
] as const;

/** Time to maturity or next repricing, as the call report buckets it. */
export const REPRICING_BUCKETS = ['months3', 'months12', 'years3', 'years5', 'years15', 'over15'] as const;

/** Where a balance sheet line sits. A contra-asset is stored positive and subtracted from assets. */
export const BALANCE_SIDES = ['asset', 'contraAsset', 'liability', 'equity'] as const;

/** Loans whose interest income the call report gives as one figure. */
export const YIELD_GROUPS = ['residential', 'commercialRealEstate', 'ci', 'card', 'consumer', 'otherLoans'] as const;
export type YieldGroup = (typeof YIELD_GROUPS)[number];

/** Business lines a bank is already in (14_ai_banks_and_competition.md §2.2). Bit positions of the `businesses` column. */
export const BUSINESS_FLAGS = ['trust', 'brokerageInsurance', 'mortgageBanking', 'card', 'trading'] as const;

/** How a holding company's figures were obtained. Positions of the `source` column of the holding company table. */
export const HC_SOURCES = ['none', 'smallParent', 'parentOnly', 'consolidated'] as const;

const column = z.strictObject({
  name,
  type: columnType,
  /** `rate` is a decimal yearly rate; `ratio` and `share` are plain fractions. */
  unit: z.enum(['dollars', 'dollarsPerYear', 'count', 'rate', 'ratio', 'share', 'level', 'flags', 'quarters']),
  label,
});

/** A measured trait of the bank that the engine carries forward (14_ai_banks_and_competition.md §2.2). */
const parameter = z.strictObject({
  column: name,
  label,
  /**
   * Bit of the `anchored` column set when the bank's own filings could not give the figure and
   * the median of its peer group stands in; null for a figure that never needs one.
   */
  anchorBit: z.number().int().min(0).max(31).nullable(),
  /** National median over banks with their own figure. */
  median: z.number(),
});

/**
 * `institutions/seeds.json`: describes `institutions/seeds.bin` (row index = InstId). Every bank
 * starts as a copy of its own filings: balance sheet at the as-of date, income over the latest
 * four quarters, loan quality and seasoning by book, regulatory capital, and revealed traits.
 */
export const bankSeedsMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().positive(),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  file: z.string().min(1),
  /** Quarters of filings read, oldest first, for example `2021Q4`. */
  quarters: z.array(z.string().regex(/^\d{4}Q[1-4]$/)).min(1),
  columns: z.array(column),
  /** Lines that add up: assets less contra-assets equal liabilities plus equity for every bank. */
  balanceSheet: z.array(z.strictObject({ column: name, label, side: z.enum(BALANCE_SIDES), group: z.string().min(1) })),
  /** Year-to-date lines over the latest four quarters. `sign` is the line's effect on net income. */
  income: z.array(z.strictObject({ column: name, label, sign: z.union([z.literal(1), z.literal(-1)]) })),
  /** Column of net income as reported; the income lines add up to it for every bank. */
  netIncomeColumn: name,
  books: z.array(
    z.strictObject({
      id: z.enum(LOAN_BOOKS),
      label,
      /** Balance, dollars; also a line of `balanceSheet`. */
      column: name,
      /** Shares of the balance: 30 to 89 days past due, 90 days or more past due, and nonaccrual. */
      pastDue30Column: name,
      pastDue90Column: name,
      nonaccrualColumn: name,
      /** Net charge-offs in a year over the average balance. */
      chargeOffColumn: name,
      /** Shares of the balance by `seasoningBuckets`, adding to 1. */
      seasoningColumns: z.array(name).length(SEASONING_BUCKETS.length),
      yieldGroup: z.enum(YIELD_GROUPS),
      /** Share of the balance that leaves in a year, used to date the book's loans. */
      runoff: z.number().positive().max(1),
      national: z.number().nonnegative(),
    }),
  ),
  seasoningBuckets: z.array(z.strictObject({ id: name, fromQuarter: z.number().int().nonnegative(), toQuarter: z.number().int().nonnegative().nullable() })),
  /**
   * `column` is the group's yield over the bank's latest year. `driftColumn`, where the seeds carry it, is how far the yield of
   * its latest quarters stands from that: what the loans pay now is the two together.
   */
  yieldGroups: z.array(z.strictObject({ id: z.enum(YIELD_GROUPS), label, column: name, driftColumn: name.optional() })),
  /** The same for what deposits cost: by income line of the seeds that holds their interest, how far the cost of the latest quarters stands from the year's. */
  depositDrift: z.array(z.strictObject({ expenseColumn: name, column: name })).optional(),
  repricing: z.strictObject({
    buckets: z.array(z.enum(REPRICING_BUCKETS)),
    /** Shares of loans and of debt securities by `buckets`, each adding to 1. */
    loanColumns: z.array(name),
    securitiesColumns: z.array(name),
  }),
  parameters: z.array(parameter),
  /** Column of bits, one per `parameters[].anchorBit`. */
  anchoredColumn: name,
  peerGroups: z.array(z.strictObject({ label, minAssets: z.number().nonnegative(), banks: z.number().int().nonnegative() })),
  /** Column giving each bank's position in `peerGroups`. */
  peerGroupColumn: name,
  businesses: z.strictObject({ column: name, flags: z.array(z.enum(BUSINESS_FLAGS)) }),
  /** Column that is 1 for a bank with a call report and 0 for one seeded from its deposits alone. */
  filedColumn: name,
});
export type BankSeedsMeta = z.infer<typeof bankSeedsMetaSchema>;

/**
 * `institutions/loan-footprint.json`: describes `institutions/loan-footprint.bin`, one row per
 * bank and county where the bank has offices, sorted by bank then county. A bank's loans in a
 * county are the row's amount plus the bank's share of what no local bank holds:
 * `remote[bank] * unserved[county] / sum(unserved)`, where `unserved[county]` is the county's
 * bank-held stock (`stock * bankShare`) less the rows of that county.
 */
export const loanFootprintMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().nonnegative(),
  file: z.string().min(1),
  instColumn: name,
  countyColumn: name,
  markets: z.array(
    z.strictObject({
      id: z.enum(LOAN_MARKETS),
      /** Dollars lent in the row's county. */
      column: name,
      /** Column of `institutions/seeds.bin`: dollars the bank lends outside the counties of its offices. */
      remoteColumn: name,
      /** Banks' share of the market's stock in every county (`markets/loan-fee-tam.json`). */
      bankShare: z.number().min(0).max(1),
      national: z.strictObject({ local: z.number().nonnegative(), remote: z.number().nonnegative() }),
    }),
  ),
});
export type LoanFootprintMeta = z.infer<typeof loanFootprintMetaSchema>;

/**
 * `institutions/hc-seeds.json`: describes `institutions/hc-seeds.bin` (row index = HcId): the
 * parent company's own balance sheet and, where it files one, the consolidated group.
 */
export const hcSeedsMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().positive(),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  file: z.string().min(1),
  columns: z.array(column),
  sourceColumn: name,
  sources: z.array(z.enum(HC_SOURCES)),
});
export type HcSeedsMeta = z.infer<typeof hcSeedsMetaSchema>;
