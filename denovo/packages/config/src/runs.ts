import { z } from 'zod';
import raw from '../data/funding/runs.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const weight = z.number().min(0).max(10);

/**
 * What a bank's run score is made of (08_deposits_funding_liquidity.md §8), in the order they are
 * kept and shown: the last four are taken off the score, the rest added to it.
 */
export const RUN_TERMS = ['uninsured', 'capital', 'allIn', 'losses', 'contagion', 'concentration', 'stickiness', 'insured', 'backing', 'cushion'] as const;
export type RunTerm = (typeof RUN_TERMS)[number];
/** The terms that steady depositors: their weights are taken off the score. */
export const RUN_STEADYING: readonly RunTerm[] = ['stickiness', 'insured', 'backing', 'cushion'];

/** Deposit runs and contagion (08_deposits_funding_liquidity.md §8; 10_capital_and_regulation.md §10). */
export const runsConfigSchema = versioned(1, {
  score: z
    .strictObject({
      /** What each term, a share from 0 to 1, counts for in the score. */
      weights: z.strictObject(Object.fromEntries(RUN_TERMS.map((id) => [id, weight])) as Record<RunTerm, typeof weight>),
      /** Equity over assets at which depositors have no concern for a bank's capital: the concern is how far it stands below, as a share of this; and the cushion that steadies them is how far equity all in stands above it, in full at twice this. */
      comfortEquityToAssets: z.number().positive().max(0.5),
      /** A year's losses count in full when they come to this share of equity. */
      lossesFullAtShareOfEquity: z.number().positive().max(1),
      /** The average balance of an account, dollars, at which concentration begins to count and at which it counts in full: by the logarithm between. */
      largeAccount: z.strictObject({ from: z.number().positive(), to: z.number().positive() }).refine((range) => range.from < range.to, 'the range runs upward'),
      /** Total assets, dollars, from which depositors begin to take a bank for one the government would stand behind, and at which they take it so in full: by the logarithm between. */
      backed: z.strictObject({ from: z.number().positive(), to: z.number().positive() }).refine((range) => range.from < range.to, 'the range runs upward'),
      /** The score at which depositors are uneasy and the bank is told; from which a run may begin; and at which one is certain. */
      watch: z.number(),
      threshold: z.number(),
      certain: z.number(),
    })
    .refine((score) => score.watch <= score.threshold && score.threshold < score.certain, 'unease comes before a run, and a run before certainty'),
  run: z.strictObject({
    /** The share of uninsured balances a run takes 'in days', drawn evenly between the two. */
    severity: z.strictObject({ lowest: share, highest: share }).refine((range) => range.lowest <= range.highest, 'the range runs upward'),
    /** What the month's model multiplies it by, for the speed at which money now moves. */
    digitalSpeed: z.number().min(1).max(4),
    /** A run is as hard as the score is high: what the severity drawn is multiplied by at a score where a run is certain, rising evenly from 1 at the score where one may begin. */
    intensityAtCertain: z.number().min(1).max(5),
    /** Each month of a run takes this share of what the month before took. */
    decayPerMonth: share,
    /** Insured balances leave at this share of the rate at which uninsured ones do. */
    insuredShare: share,
    /** Of what a bank's collateral would secure at the discount window, the share it can raise within the month a run begins: money leaves in days, and collateral not yet in the lender's hands takes weeks to pledge. */
    windowInTimeShare: share,
    /** A run is over once a month would take less than this share of what is uninsured. */
    endsBelowShare: share,
  }),
  contagion: z.strictObject({
    /** Runs beginning in a month at banks that together hold this share of the industry's deposits raise the alarm to its full height. */
    systemicShareOfDeposits: z.number().positive().max(1),
    /** How much of the economy's own measure of bank stress (0 to 1) becomes alarm. */
    marketStressShare: share,
    /** What is left of the alarm a month later. */
    persistence: share,
    /** The player is told of runs beginning at other banks when those of the month would alone raise the alarm to this. */
    toldAtAlarm: share,
  }),
  /** The emergency facility: the alarm at which it may open, the chance in such a month that it does, and the months it stays open. */
  facility: z.strictObject({ opensAtPanic: share, chancePerMonth: share, months: z.number().int().min(1).max(60) }),
  otherBanks: z.strictObject({
    /** What a bank other than the player's pays, a year, over its other borrowing on what it must borrow beyond what anyone would lend it. */
    emergencySpread: z.number().min(0).max(0.2),
  }),
  source: z.string().min(1),
});
export type RunsConfig = z.infer<typeof runsConfigSchema>;
export const runsConfig: RunsConfig = parseConfig('funding/runs.json', runsConfigSchema, raw);
