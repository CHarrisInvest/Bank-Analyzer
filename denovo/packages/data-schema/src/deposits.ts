import { z } from 'zod';
import { BRANCH_COLUMNS } from './institutions';

const index = z.number().int().nonnegative();
const amount = z.number().nonnegative();
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

/**
 * How a bank gathers deposits (02_data_pipeline.md §4.2). Everything but `branch_retail` books
 * deposits at a few offices that say little about where the customers are.
 */
export const DEPOSIT_MODELS = [
  'branch_retail',
  'money_center_wholesale',
  'digital_national',
  'card_bank',
  'ilc_or_captive',
  'brokerage_sweep',
  'custodial_trust',
] as const;
export type DepositModel = (typeof DEPOSIT_MODELS)[number];

/** Channel through which deposits held away from the branch network reach a county. */
export const DEPOSIT_CHANNELS = ['corporate', 'digital', 'custodial'] as const;
export type DepositChannel = (typeof DEPOSIT_CHANNELS)[number];

/** Deposit market segments of a county (02_data_pipeline.md §4.7). */
export const DEPOSIT_SEGMENTS = [
  'consumerTransaction',
  'consumerSavings',
  'consumerTime',
  'smallBusiness',
  'commercial',
  'publicFunds',
  'highBalanceWealth',
] as const;
export type DepositSegment = (typeof DEPOSIT_SEGMENTS)[number];

/** Columns of `institutions/branches.bin` as shipped: the office table plus adjusted deposits. */
export const BRANCH_FILE_COLUMNS = [
  ...BRANCH_COLUMNS,
  /**
   * Deposits the office holds for customers of its own area, dollars: the reported figure capped
   * at what an office of its market can plausibly gather, plus the office's part of any excess
   * its bank holds at head office. The game uses this; `deposits` is the as-reported view.
   */
  { name: 'adjustedDeposits', type: 'f64' },
] as const;

/**
 * `institutions/deposit-models.json`: each bank's deposit model and its deposits held away from
 * branches. A pool's deposits in county `c` are `amount * w[c] / sum(w)`, where `w` is the
 * channel's weight column in `markets/deposit-tam.bin` and the sum runs over the counties of
 * `states` (every county when `states` is null).
 */
export const depositModelsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  models: z.array(z.enum(DEPOSIT_MODELS)),
  /** Position in `models`, by InstId. */
  bankModel: z.array(index),
  pools: z.array(
    z.strictObject({
      inst: index,
      channel: z.enum(DEPOSIT_CHANNELS),
      /** Dollars. */
      amount: z.number().positive(),
      /** State indices the pool is spread over; null = national. */
      states: z.array(index).min(1).nullable(),
    }),
  ),
});
export type DepositModelsFile = z.infer<typeof depositModelsFileSchema>;

/** `markets/deposit-tam.json`: describes `markets/deposit-tam.bin` (row index = county index). */
export const depositTamMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().positive(),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  file: z.string().min(1),
  columns: z.array(
    z.strictObject({
      name,
      type: z.enum(['u8', 'u16', 'u32', 'i32', 'f32', 'f64']),
      unit: z.enum(['dollars', 'weight']),
      label: z.string().min(1),
    }),
  ),
  segments: z.array(z.enum(DEPOSIT_SEGMENTS)),
  /** Weight column of each channel. */
  channelWeights: z.record(z.enum(DEPOSIT_CHANNELS), name),
  /** Fitted deposit potential: dollars of deposits per unit of each county feature. */
  potential: z.strictObject({
    terms: z.array(z.strictObject({ id: z.string().min(1), label: z.string().min(1), coefficient: amount })),
    fitCounties: z.number().int().positive(),
  }),
  /** National split of bank deposits the county segments were fitted to; sums to 1. */
  nationalSegmentShares: z.record(z.enum(DEPOSIT_SEGMENTS), z.number().min(0).max(1)),
  unbanked: z.strictObject({ potentialBalance: amount, nationalRate: z.number().min(0).max(1) }),
});
export type DepositTamMeta = z.infer<typeof depositTamMetaSchema>;

const creditUnionSchema = z.strictObject({
  /** CuId: position in charter-number order. */
  id: index,
  /** Fictional name. */
  name: z.string().min(1),
  charter: z.enum(['federal', 'state']),
  /** County index of the main office. */
  hqCounty: index,
  /** Counties with an office, with the shares and deposits allocated to each; sums to `shares`. */
  counties: z.array(z.strictObject({ county: index, branches: z.number().int().positive(), shares: amount })).min(1),
  /** Dollars, June 30 2026. */
  assets: amount,
  /** Total shares and deposits. */
  shares: amount,
  sharesByType: z.strictObject({ drafts: amount, savings: amount, certificates: amount }),
  loans: z.strictObject({
    total: amount,
    auto: amount,
    mortgage: amount,
    card: amount,
    otherConsumer: amount,
    memberBusiness: amount,
  }),
  members: z.number().int().nonnegative(),
  /** People eligible to join, as the credit union reports it. */
  potentialMembers: z.number().int().nonnegative(),
  /** NCUA type-of-membership code as filed. */
  membershipCode: z.string(),
  /** Change over the year to June 2026; null for a credit union that did not file a year earlier. */
  sharesGrowth1y: z.number().nullable(),
  membersGrowth1y: z.number().nullable(),
});

export const creditUnionsFileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  creditUnions: z.array(creditUnionSchema),
});
export type CreditUnion = z.infer<typeof creditUnionSchema>;
export type CreditUnionsFile = z.infer<typeof creditUnionsFileSchema>;
