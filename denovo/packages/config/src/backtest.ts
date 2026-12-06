import { z } from 'zod';
import raw from '../data/industry/backtest.json' with { type: 'json' };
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
