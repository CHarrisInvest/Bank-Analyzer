import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { MACRO_UNITS } from '@denovo/data-schema';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const label = z.string().min(1);
const positive = z.number().positive();
const months = z.number().int().positive();

const seriesSchema = z.strictObject({
  id,
  label,
  /** FRED series id; the file is `macro/fred/<id>.csv`. */
  fred: z.string().min(1),
  unit: z.enum(MACRO_UNITS),
  /** Multiplier from the file's unit to the engine's (0.01 for percent, 1e9 for billions). */
  scale: positive,
  /** Frequency of the column. Daily and weekly files become monthly. */
  frequency: z.enum(['monthly', 'quarterly']).default('monthly'),
  /** How observations within a month are combined. */
  aggregate: z.enum(['average', 'last']).default('average'),
  /** The build goes on without the file. */
  optional: z.boolean().default(false),
  /** Exempt from the minimum length of history (series the source publishes only for recent years). */
  shortHistory: z.boolean().default(false),
});
export type MacroSeriesConfig = z.infer<typeof seriesSchema>;

const derivedSchema = z.discriminatedUnion('kind', [
  /** Growth of `of` over `months`, as an annual rate. */
  z.strictObject({ id, label, kind: z.literal('growth'), of: id, months }),
  z.strictObject({ id, label, kind: z.literal('difference'), of: id, minus: id }),
]);
export type MacroDerivedConfig = z.infer<typeof derivedSchema>;

export const macroConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** First month of the history table, YYYY-MM. */
  historyStart: z.string().regex(/^\d{4}-\d{2}$/),
  /** Months of history repeated in the initial state for momentum terms (04_macro_economy.md §7: at least 36). */
  recentMonths: z.number().int().min(36),
  series: z.array(seriesSchema).min(1),
  /** Series taken from the stress test history file, each carried on to the data date from another source. */
  stress: z.strictObject({
    /** Carried on by the growth of the `chainWithFred` series when that file is supplied, else by the baseline scenario. */
    equity: z.strictObject({ id, label, column: z.string().min(1), chainWithFred: z.string().min(1) }),
    /** Carried on by the change from a year earlier in `changeSeries`. */
    cre: z.strictObject({ id, label, column: z.string().min(1), changeSeries: id }),
    /** Carried on by `indexSeries` plus the average gap between the two over the quarters both cover. */
    bbb: z.strictObject({ id, label, column: z.string().min(1), scale: positive, indexSeries: id, minOverlapQuarters: z.number().int().positive() }),
    /** The stress test's variables, for the scenario file. */
    variables: z.array(z.strictObject({ id, label, column: z.string().min(1), unit: z.enum(MACRO_UNITS), scale: positive })).min(1),
  }),
  derived: z.array(derivedSchema),
  /**
   * Quarterly figures rebuilt from the monthly columns and compared with the stress test history
   * file, in that file's units (percentage points). `average`: mean of the quarter; `growth`:
   * annualized growth of the quarter's mean level. The median gap must be within `tolerance`.
   */
  crossChecks: z.array(z.strictObject({ label, stressColumn: z.string().min(1), series: id, kind: z.enum(['average', 'growth']), tolerance: positive })),
  crossCheckSinceYear: z.number().int(),
  regime: z.strictObject({
    /** Months after a trough counted as recovery, then as early and middle expansion; later is late expansion. */
    recoveryMonths: months,
    earlyMonths: months,
    midMonths: months,
    curveInversionWindowMonths: months,
    creditToGdpGapYears: z.number().int().positive(),
  }),
  gates: z.strictObject({
    /** Shortest history a series may have at the data date, unless marked `shortHistory` or `optional`. */
    minHistoryMonths: months,
  }),
  /** Variables of 04_macro_economy.md §1 that no supplied file covers, listed in the report. */
  notSupplied: z.array(z.string().min(1)),
});
export type MacroConfig = z.infer<typeof macroConfigSchema>;

export async function loadMacroConfig(): Promise<MacroConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'macro.json');
  return macroConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
