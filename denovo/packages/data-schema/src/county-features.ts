import { z } from 'zod';

/**
 * How a county's value was obtained. Stored in the `u8` flag columns of the county feature files;
 * the number is the position in this list.
 *
 * - `reported`: the source publishes the value for this county.
 * - `split`: the source publishes one value for a group of counties; divided by population.
 * - `metro`, `state`, `national`: estimated from the counties of the same metro or micro area,
 *   the same state, or the whole country (02_data_pipeline.md §7).
 * - `assumed`: rests on a figure in the pipeline config because no supplied file covers the area.
 */
export const IMPUTATION_LEVELS = ['reported', 'split', 'metro', 'state', 'national', 'assumed'] as const;
export type ImputationLevel = (typeof IMPUTATION_LEVELS)[number];

export const FEATURE_UNITS = [
  /** Whole numbers of people, households, establishments, returns and so on. */
  'count',
  'dollars',
  /** Fraction of a total, 0-1. */
  'share',
  /** Decimal rate per year (0.021 = 2.1% a year), or a decimal unemployment rate. */
  'rate',
  /** Relative to a base: 1 = national average for price parities, 100 = base year for series. */
  'index',
  /** 0-100 score. */
  'score',
  /** Events per year. */
  'perYear',
  /** Plain ratio, for example vehicles per household. */
  'ratio',
] as const;

const columnType = z.enum(['u8', 'u16', 'u32', 'i32', 'f32', 'f64']);
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

const columnSchema = z.strictObject({
  name,
  type: columnType,
  unit: z.enum(FEATURE_UNITS),
  label: z.string().min(1),
  /** Id in `sources`. */
  source: z.string().min(1),
  /** Flag column in the same file holding each county's imputation level. */
  flag: name,
});

const seriesSchema = z.strictObject({
  id: name,
  label: z.string().min(1),
  unit: z.enum(FEATURE_UNITS),
  source: z.string().min(1),
  frequency: z.enum(['annual', 'monthly']),
  /** `YYYY` or `YYYY-MM`, oldest first; `columns[i]` holds `periods[i]`. */
  periods: z.array(z.string()),
  columns: z.array(name),
  /** One flag per county for the whole series: the weakest level used in any period. */
  flag: name,
});

/**
 * `markets/county-features.json`: describes the two column tables beside it. Row index is the
 * county index of `geo/geo-index.json`.
 */
export const countyFeaturesMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  count: z.number().int().positive(),
  /** Month of the labor-market snapshot, `YYYY-MM`. */
  asOf: z.string().regex(/^\d{4}-\d{2}$/),
  levels: z.array(z.enum(IMPUTATION_LEVELS)),
  sources: z.array(z.strictObject({ id: z.string().min(1), title: z.string().min(1), period: z.string().min(1) })),
  /** Current cross-section, loaded with the game. */
  features: z.strictObject({ file: z.string().min(1), columns: z.array(columnSchema) }),
  /** Annual and monthly history, loaded when a chart asks for it. */
  history: z.strictObject({ file: z.string().min(1), series: z.array(seriesSchema) }),
});

export type CountyFeaturesMeta = z.infer<typeof countyFeaturesMetaSchema>;
export type CountyFeatureColumn = z.infer<typeof columnSchema>;
export type CountyFeatureSeries = z.infer<typeof seriesSchema>;
export type FeatureUnit = (typeof FEATURE_UNITS)[number];
