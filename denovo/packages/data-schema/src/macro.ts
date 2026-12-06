import { z } from 'zod';

const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const month = z.string().regex(/^\d{4}-\d{2}$/);
const quarter = z.string().regex(/^\d{4}Q[1-4]$/);
const row = z.number().int().nonnegative();

/**
 * Units of the national series. `rate` is a decimal per year (0.0525), also used for growth
 * rates and the unemployment rate; `share` is a decimal fraction that can be negative (net share
 * of banks tightening); `dollars` flows are annual rates unless the label says otherwise.
 */
export const MACRO_UNITS = ['rate', 'share', 'index', 'dollars', 'count', 'price', 'level', 'flag'] as const;
export type MacroUnit = (typeof MACRO_UNITS)[number];

/** Business-cycle states of the macro model (04_macro_economy.md §2.1). */
export const REGIME_STATES = ['expansion_early', 'expansion_mid', 'expansion_late', 'recession', 'recovery'] as const;
export type RegimeState = (typeof REGIME_STATES)[number];

const column = z.strictObject({
  name,
  label: z.string().min(1),
  unit: z.enum(MACRO_UNITS),
  /** Quarterly series hold the quarter's value on each of its three months. */
  frequency: z.enum(['monthly', 'quarterly']),
  /** Rows outside firstRow..lastRow hold 0 and mean "no observation". */
  firstRow: row,
  lastRow: row,
  /** First row whose value is an estimate rather than the source's own figure; null when none is. */
  estimatedFromRow: row.nullable(),
  /** Rows inside the range the source left blank, filled by interpolation. */
  filledRows: z.array(row),
  source: z.string().min(1),
});

/**
 * `macro/history.json`: describes `macro/history.bin`, a column table of float64 with one row
 * per month from `start` to `end`.
 */
export const macroHistoryMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  file: z.string().min(1),
  count: z.number().int().positive(),
  start: month,
  end: month,
  /** MonthIndex of the last row (MonthIndex 0 is the first month of play). */
  monthIndexOfLastRow: z.number().int(),
  columns: z.array(column),
});
export type MacroHistoryMeta = z.infer<typeof macroHistoryMetaSchema>;
export type MacroHistoryColumn = MacroHistoryMeta['columns'][number];

/** `macro/initial-state.json`: where the economy stands when play begins (04_macro_economy.md §7). */
export const macroInitialStateSchema = z.strictObject({
  schemaVersion: z.literal(1),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  month,
  /** The value of every series that reaches `month`, by column name of the history table. */
  values: z.record(name, z.strictObject({ value: z.number(), estimated: z.boolean() })),
  /** The last `months` months of the same series, oldest first; null where a series has no observation. */
  recent: z.strictObject({
    start: month,
    months: z.number().int().positive(),
    series: z.record(name, z.array(z.number().nullable())),
  }),
  regime: z.strictObject({
    state: z.enum(REGIME_STATES),
    inRecession: z.boolean(),
    /** Last month of the expansion before the latest recession. */
    lastPeak: month,
    /** Last month of the latest recession; null while it is still running. */
    lastTrough: month.nullable(),
    /** Months since the trough, or since the peak while in recession. */
    ageMonths: z.number().int().nonnegative(),
    /** Plain readings of the data that the recession hazard draws on; the engine turns them into model terms. */
    indicators: z.strictObject({
      /** Three-month average unemployment less its lowest three-month average of the previous 12 months. */
      unemploymentRise: z.number(),
      /** 10-year Treasury yield less the 3-month bill rate. */
      termSpread: z.number(),
      /** Months of the window in which that spread was negative. */
      curveInversionMonths: z.number().int().nonnegative(),
      curveInversionWindowMonths: z.number().int().positive(),
      /** Effective federal funds rate less consumer price inflation over 12 months. */
      realPolicyRate: z.number(),
      oilPriceChange12m: z.number(),
      /** Equity index over its highest level to date, less 1. */
      equityDrawdown: z.number(),
      /** Bank credit over GDP, less its average over the years before. */
      creditToGdpGap: z.number(),
      creditToGdpGapYears: z.number().int().positive(),
    }),
  }),
});
export type MacroInitialState = z.infer<typeof macroInitialStateSchema>;

/**
 * `macro/scenarios.json`: the Federal Reserve's 2026 supervisory scenarios in engine units, for
 * calibrating recession severity (04_macro_economy.md §3). Calibration only; the game does not replay them.
 */
export const macroScenariosSchema = z.strictObject({
  schemaVersion: z.literal(1),
  source: z.string().min(1),
  variables: z.array(z.strictObject({ name, label: z.string().min(1), unit: z.enum(MACRO_UNITS) })),
  /** The last quarter of history, which the scenario paths start from. */
  jumpOff: z.strictObject({ quarter, values: z.record(name, z.number()) }),
  scenarios: z.array(
    z.strictObject({
      id: z.enum(['baseline', 'severelyAdverse']),
      quarters: z.array(quarter).min(1),
      values: z.record(name, z.array(z.number())),
    }),
  ),
});
export type MacroScenarios = z.infer<typeof macroScenariosSchema>;

/** The kinds of loan the Federal Reserve's charge-off and delinquency release reports, and the groups of banks. */
export const CREDIT_HISTORY_LOANS = ['total', 'realEstate', 'residential', 'commercialRealEstate', 'farmland', 'business', 'consumer', 'creditCards', 'otherConsumer', 'farmProduction', 'leases'] as const;
export const CREDIT_HISTORY_BANKS = ['all', 'top100', 'other'] as const;

/**
 * `macro/credit-history.json`: yearly rates of net charge-offs and of delinquency by kind of
 * loan, quarter by quarter, seasonally adjusted. The credit model's calibration target
 * (22_calibration_and_validation.md §1); calibration only, the game does not read it.
 */
export const creditHistorySchema = z.strictObject({
  schemaVersion: z.literal(1),
  source: z.string().min(1),
  start: quarter,
  end: quarter,
  quarters: z.number().int().positive(),
  series: z.array(
    z.strictObject({
      measure: z.enum(['chargeOff', 'delinquency']),
      loans: z.enum(CREDIT_HISTORY_LOANS),
      banks: z.enum(CREDIT_HISTORY_BANKS),
      /** One value per quarter from `start`, decimal; null where the release has none. */
      values: z.array(z.number().nullable()),
    }),
  ),
});
export type CreditHistory = z.infer<typeof creditHistorySchema>;
