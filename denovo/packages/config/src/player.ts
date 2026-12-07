import { z } from 'zod';
import liquidityRaw from '../data/funding/liquidity.json' with { type: 'json' };
import defaultsRaw from '../data/player/defaults.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const share = z.number().min(0).max(1);

/** Decision areas the player can run by hand, by policy, or delegate (26_automation_and_delegation.md §1-§2). Later phases add areas. */
export const DECISION_AREAS = ['depositPricing', 'loanPricing', 'securities', 'funding', 'creditAdministration', 'materialLoans', 'mortgageSales', 'allowance'] as const;
export type DecisionArea = (typeof DECISION_AREAS)[number];
export const CONTROL_MODES = ['manual', 'policy', 'delegated'] as const;
export type ControlMode = (typeof CONTROL_MODES)[number];
export const MANAGEMENT_STYLES = ['handsOn', 'balanced', 'chair'] as const;
export type ManagementStyle = (typeof MANAGEMENT_STYLES)[number];

const mode = z.enum(CONTROL_MODES);
const modes = z.strictObject({ depositPricing: mode, loanPricing: mode, securities: mode, funding: mode, creditAdministration: mode, materialLoans: mode, mortgageSales: mode, allowance: mode });

/** Starting settings for a new game, and what a department head does with a delegated area. */
export const playerDefaultsSchema = versioned(1, {
  /** Management style presets: the control mode of every area. */
  styles: z.strictObject({ handsOn: modes, balanced: modes, chair: modes }),
  defaultStyle: z.enum(MANAGEMENT_STYLES),
  /** Deposit rates relative to the market median, decimal: 0 pays the median. */
  depositOffsetVsMarket: z.number().min(-0.05).max(0.05),
  /**
   * Loans as a share of deposits and capital that automated pricing steers between: above it the
   * bank pays more for deposits and asks more on loans, below it the opposite. A department head
   * uses this band; a policy starts from it.
   */
  fundingBand: z.strictObject({ low: z.number().min(0).max(2), high: z.number().min(0).max(2) }).refine((band) => band.low < band.high, 'the band needs its low end below its high end'),
  /** How many pricing levels automated loan pricing may move below and above the level it starts from. */
  loanPricingMoves: z.strictObject({ down: z.number().int().min(0).max(4), up: z.number().int().min(0).max(4) }),
  /** Cash above this share of assets is invested in the named security. */
  securitiesPolicy: z.strictObject({
    targetCashShareOfAssets: share,
    classId: z.string().min(1),
    maturityMonths: z.number().int().min(1).max(360),
    designation: z.enum(['afs', 'htm']),
  }),
  /** The operating minimum: cash is kept at or above this share of deposits. */
  minimumCashShareOfDeposits: share,
  /** The highest deposit rate a player may enter. */
  maxDepositRate: share,
  /** Adding a loan product in Lending: months from the decision until the bank offers it (12_business_lines.md §1: an addition to a business the bank is in takes a quarter). */
  loanProductLaunch: z.strictObject({ leadMonths: z.number().int().min(0).max(24) }),
  /**
   * The allowance for credit losses (07_lending_and_credit.md §9): management's overlay on the
   * model (0.1 adds 10%), how far it may be set, and the weights of the adverse and severely
   * adverse scenarios in the economic forecast the allowance is reckoned on; the consensus takes
   * the rest.
   */
  allowance: z
    .strictObject({
      overlay: z.number(),
      lowestOverlay: z.number().min(-1).max(0),
      highestOverlay: z.number().min(0).max(5),
      adverseWeight: z.number().min(0).max(1),
      severelyAdverseWeight: z.number().min(0).max(1),
      /** The player is alerted while loans 90 days late or not accruing are more than this share of loans. */
      nonperformingAlertShare: z.number().positive().max(1),
    })
    .refine((a) => a.overlay >= a.lowestOverlay && a.overlay <= a.highestOverlay && a.adverseWeight + a.severelyAdverseWeight <= 1, 'the overlay must be within its limits and the scenario weights add to no more than 1'),
  /** Month-end summaries kept in the game state. */
  summaryMonths: z.number().int().min(1),
  /** Months of individual ledger postings kept for drill-down; statements keep their full history regardless. */
  journalMonths: z.number().int().min(1),
  failure: z.strictObject({
    /** Consecutive month ends critically undercapitalized before the bank is closed. */
    criticallyUndercapitalizedMonths: z.number().int().min(1),
  }),
});
export type PlayerDefaults = z.infer<typeof playerDefaultsSchema>;
export const playerDefaults: PlayerDefaults = parseConfig('player/defaults.json', playerDefaultsSchema, defaultsRaw);

/** Sources of cash when the bank falls below its operating minimum (08_deposits_funding_liquidity.md §7.3). */
export const liquidityConfigSchema = versioned(1, {
  fedFundsPurchased: z.strictObject({
    /** Cost of overnight borrowing over the federal funds rate, decimal. */
    spreadOverFedFunds: z.number().min(0).max(0.05),
    /** Lines available, as a share of total assets. */
    maxShareOfAssets: share,
  }),
  /** Of what the bank could lend out of cash, lines and saleable securities, this many months of its operating costs are kept back: the month's bills come due after its loans are made. */
  lendingReserveExpenseMonths: z.number().min(0).max(12),
});
export type LiquidityConfig = z.infer<typeof liquidityConfigSchema>;
export const liquidityConfig: LiquidityConfig = parseConfig('funding/liquidity.json', liquidityConfigSchema, liquidityRaw);
