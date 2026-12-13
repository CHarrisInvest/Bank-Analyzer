import { z } from 'zod';
import raw from '../data/industry/backtest.json' with { type: 'json' };
import depositRaw from '../data/industry/deposit-backtest.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);
const tolerance = z.number().positive().max(1);

/**
 * The backtest of the other banks (22_calibration_and_validation.md §3): the banks as they
 * reported two years before the data date are played through the economy as it went, and each
 * is set against what it reported at the data date. `pnpm sim:calibrate --layer agents`.
 *
 * The pass rule, as the owner restated it on 2026-12-05: on every figure the middle bank's gap
 * is within the figure's tolerance, and at least as many banks are within it as a forecast that
 * knows nothing of the two years would put there (each bank's ratios unchanged, every bank
 * growing at the middle bank's pace), a share within `pass.levelWithin` of that counting as
 * level with it; and every total of the banks together is within `pass.aggregates` of the
 * reported total.
 */
export const backtestConfigSchema = versioned(1, {
  /** How far a bank's simulated figure may be from the one it reported and still count as in band; the middle bank's gap must be within it. */
  tolerances: z.strictObject({
    /** Net interest income over average earning assets, a year. */
    netInterestMargin: tolerance,
    /** Noninterest expense over net interest income plus noninterest income. */
    efficiencyRatio: tolerance,
    /** Growth of loans and of deposits, a year, over the months replayed. */
    loanGrowth: tolerance,
    depositGrowth: tolerance,
    /** Net charge-offs over loans, a year. */
    chargeOffRate: tolerance,
    /** Tier 1 capital over average assets. */
    leverageRatio: tolerance,
  }),
  pass: z.strictObject({
    /** How far each total of all banks together may be from the reported total. */
    aggregates: tolerance,
    /** A share of banks in band this close below the no-change forecast's counts as level with it (the owner, 2026-12-06): the rule cannot tell a smaller difference from chance. */
    levelWithin: share,
  }),
  /**
   * The replay has the economy as it went but no county's own: every county market grows at the
   * nation's pace over the months replayed, read from these series of the economy.
   */
  marketGrowth: z.strictObject({ deposits: z.string().min(1), loans: z.string().min(1) }),
  /** A bank with less than this share of its assets in loans is left out of the loan figures: a ratio to almost nothing says little. */
  minLoanShareOfAssets: share,
});
export type BacktestConfig = z.infer<typeof backtestConfigSchema>;
export type BacktestFigure = keyof BacktestConfig['tolerances'];

export const backtestConfig: BacktestConfig = parseConfig('industry/backtest.json', backtestConfigSchema, raw);

const quarter = z.string().regex(/^\d{4}Q[1-4]$/);
const window = z.strictObject({ from: quarter, to: quarter });

/**
 * The beta backtest (23_roadmap.md, Phase 5; `OWNER_DECISIONS.md` 5.P3): the banks as seeded are
 * played through the rates of a past cycle, the rest of the economy held where the game starts,
 * and what they come to pay is set against the betas their filings showed over the same
 * quarters. `pnpm sim:calibrate --layer deposits`.
 */
export const depositBacktestConfigSchema = versioned(1, {
  /** The first month replayed and how many. */
  start: z.string().regex(/^\d{4}-\d{2}$/),
  months: z.number().int().min(12).max(240),
  /** The quarters a beta is measured between when rates rose, and when they fell. */
  rising: window,
  falling: window,
  /** The series of the economy that follow history in the replay; and the one betas are measured against. */
  rateSeries: z.array(z.string().min(1)).min(1),
  policyRate: z.string().min(1),
  /** A bank's beta on a kind of account is measured where the kind is at least this share of its assets in both quarters, and is held within `clamp`: as the filings' betas were. */
  minBalanceShare: share,
  clamp: z.strictObject({ min: z.number(), max: z.number() }),
  tolerances: z.strictObject({
    /** How far the middle bank's beta on interest-bearing deposits may be from the filings' middle bank's. */
    interestBearing: tolerance,
    /** The same for each kind of account. */
    kind: tolerance,
    /** How far a bank that prices at its market's middle may be from the filings' middle bank. */
    follower: tolerance,
  }),
  /** The share of deposits in checking that pays nothing falls by a share in this band for each point the policy rate rises. */
  noninterestLossPerPoint: z.strictObject({ low: share, high: share }),
  /** Where the bank that prices at its market's middle is opened: the county of the state whose deposits are nearest the figure. */
  follower: z.strictObject({ state: z.string().regex(/^[A-Z]{2}$/), countyDeposits: z.number().positive() }),
  source: z.string().min(1),
});
export type DepositBacktestConfig = z.infer<typeof depositBacktestConfigSchema>;
export const depositBacktestConfig: DepositBacktestConfig = parseConfig('industry/deposit-backtest.json', depositBacktestConfigSchema, depositRaw);
