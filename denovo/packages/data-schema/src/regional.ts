import { z } from 'zod';
import { IMPUTATION_LEVELS } from './county-features';

const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const index = z.number().int().nonnegative();
const share = z.number().min(0).max(1);

/** County variables whose response to the national economy is estimated from county history (04_macro_economy.md §4). */
export const REGIONAL_VARIABLES = ['unemployment', 'income', 'housePrices'] as const;
export type RegionalVariable = (typeof REGIONAL_VARIABLES)[number];

/** Sector groups a county's economy is exposed through, as shares of its output. */
export const REGIONAL_SECTORS = ['energy', 'agriculture', 'manufacturing', 'tourism', 'techFinance', 'government', 'healthEducation'] as const;
export type RegionalSector = (typeof REGIONAL_SECTORS)[number];

/** Hazards with a monthly probability (04_macro_economy.md §5). */
export const REGIONAL_HAZARDS = ['hurricane', 'coastalFlood', 'inlandFlood', 'tornado', 'hail', 'wildfire', 'earthquake', 'winterWeather'] as const;
export type RegionalHazard = (typeof REGIONAL_HAZARDS)[number];

const months12 = z
  .array(share)
  .length(12)
  .refine((months) => Math.abs(months.reduce((a, b) => a + b, 0) - 1) < 1e-6, 'the twelve months must add to 1');

const variableSchema = z.strictObject({
  id: z.enum(REGIONAL_VARIABLES),
  label: z.string().min(1),
  /**
   * `level`: the county figure itself moves with the national one (the unemployment rate).
   * `growth`: its yearly growth rate does (income, house prices). Both as decimals.
   */
  form: z.enum(['level', 'growth']),
  /** Series of `macro/history.json` the county figure is set against. */
  national: name,
  /** Mean of the national figure over the years of the estimate: the county intercept `Alpha` is the county's figure when the nation stands at zero, so its normal gap is `Alpha + (Beta − 1) × nationalMean`. */
  nationalMean: z.number(),
  years: z.strictObject({ from: z.number().int(), to: z.number().int(), count: z.number().int().positive() }),
  /** Columns of the table, one value a county. */
  columns: z.strictObject({
    alpha: name,
    beta: name,
    /** Standard deviation of what the national figure leaves unexplained, as a yearly average. */
    sd: name,
    /** How much of the county's own history is in its estimate, 0 to 1; the rest is its area's. */
    weight: name,
    /** Where the estimate comes from: position in `levels`. */
    level: name,
  }),
  /**
   * The unexplained part is two terms that fade month by month, one shared by an area and one a
   * county's own. `persistence` is each term's monthly carry-over; a term's standard deviation
   * is `sdFactor` times the yearly figure (the county's `sd` column, or `areas.sd`).
   * `yearlyCorrelation` is what the history showed from one year to the next.
   */
  area: z.strictObject({ share, yearlyCorrelation: z.number().min(-1).max(1), persistence: share, sdFactor: z.number().nonnegative() }),
  /**
   * `term`: added to the figure itself (the rate, or the growth rate). `deviation`: a growth
   * figure whose unexplained part reverses from year to year, which is a passing departure of the
   * level from its path; the term is then that departure, in logs, and growth takes its change.
   */
  county: z.strictObject({ kind: z.enum(['term', 'deviation']), yearlyCorrelation: z.number().min(-1).max(1), persistence: share, sdFactor: z.number().nonnegative() }),
});

/**
 * `markets/regional.json`: describes `markets/regional.bin`, one row a county in the order of
 * `geo/geo-index.json`. Everything the regional economy and the disaster probabilities start from.
 */
export const regionalMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  file: z.string().min(1),
  count: z.number().int().positive(),
  /** Month the starting figures are for, `YYYY-MM`. */
  asOf: z.string().regex(/^\d{4}-\d{2}$/),
  levels: z.array(z.enum(IMPUTATION_LEVELS)),
  /**
   * Areas whose counties share a term: each metro or micro area, and for the counties outside
   * one, the rest of their state. The `area` column of the table is a position in these lists.
   */
  areas: z.strictObject({
    count: z.number().int().positive(),
    kind: z.array(z.enum(['cbsa', 'restOfState'])),
    /** Index into `geo/msas.json` cbsas or `geo/states.json` states, by kind. */
    ref: z.array(index),
    /** Yearly standard deviation of each variable's unexplained part in the area, by variable id. */
    sd: z.record(z.enum(REGIONAL_VARIABLES), z.array(z.number().nonnegative())),
  }),
  /** Starting figures by column: the smoothed unemployment rate, labor force, population and its recent yearly growth, personal income. */
  start: z.strictObject({
    unemploymentRate: name,
    /** Change in the smoothed unemployment rate over the year to `asOf`, and growth of house prices and income over the latest year the sources have. */
    unemploymentChange1y: name,
    housePriceChange1y: name,
    personalIncomeGrowth: name,
    laborForce: name,
    population: name,
    populationGrowth: name,
    personalIncome: name,
  }),
  variables: z.array(variableSchema),
  sectors: z.array(
    z.strictObject({
      id: z.enum(REGIONAL_SECTORS),
      label: z.string().min(1),
      /** Column holding the sector's share of each county's output. */
      column: name,
      /** The sector's share of the nation's output. A county's exposure is its share less this. */
      nationalShare: share,
    }),
  ),
  hazards: z.array(
    z.strictObject({
      id: z.enum(REGIONAL_HAZARDS),
      label: z.string().min(1),
      columns: z.strictObject({
        /** Events a year, of any size. */
        frequency: name,
        /** Expected yearly loss as a share of the value of the county's buildings. */
        lossRate: name,
        /** Position in `seasons` of the county's season. */
        season: name,
      }),
      /** How a year's events fall over the months, January first. */
      seasons: z.array(z.strictObject({ id: name, label: z.string().min(1), months: months12 })).min(1),
    }),
  ),
  /** Column holding where each county's hazard figures come from: position in `levels`. */
  hazardLevel: name,
});

export type RegionalMeta = z.infer<typeof regionalMetaSchema>;
export type RegionalVariableMeta = RegionalMeta['variables'][number];
