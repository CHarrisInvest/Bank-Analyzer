import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { REGIONAL_HAZARDS, REGIONAL_SECTORS, REGIONAL_VARIABLES } from '@denovo/data-schema';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);
const label = z.string().min(1);
const fips5 = z.string().regex(/^\d{5}$/);
const fips2 = z.string().regex(/^\d{2}$/);
const range = z.tuple([z.number(), z.number()]).refine(([low, high]) => low < high, 'low must be below high');
const months = z
  .array(z.number().min(0).max(1))
  .length(12)
  .refine((values) => Math.abs(values.reduce((a, b) => a + b, 0) - 1) < 1e-6, 'the twelve months must add to 1');

export const regionalConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  variables: z
    .array(
      z.strictObject({
        id: z.enum(REGIONAL_VARIABLES),
        label,
        /** `level`: the figure itself is fitted; `growth`: its yearly log change. */
        form: z.enum(['level', 'growth']),
        /** Annual series of `markets/county-history.bin`. */
        countySeries: id,
        /** Series of `macro/history.bin` the engine applies the response to. */
        national: id,
        /**
         * What the county figure is fitted to: the yearly average of the `national` series, or the
         * sum of the counties' own figures where the national series measures something a little
         * different (disposable income is after tax, county personal income before).
         */
        fitTo: z.enum(['national', 'countySum']),
        /** Feature columns whose product weights counties into areas, states and the nation. */
        weight: z.array(id).min(1),
        /** Limits on the fitted response to the national figure. */
        betaRange: range,
        /** Limits on the county's average gap to the nation over the years fitted (points of rate, or growth a year). */
        gapRange: range,
        /** Fewest years of history a fit needs. */
        minYears: z.number().int().min(4),
      }),
    )
    .length(REGIONAL_VARIABLES.length)
    .refine((variables) => new Set(variables.map((variable) => variable.id)).size === variables.length, 'each variable must appear once'),
  shrinkage: z.strictObject({
    /** Least spread (standard deviation) of true values around their priors assumed at any level, so an estimate is never discarded outright. */
    minSpread: z.strictObject({ center: z.number().positive(), beta: z.number().positive() }),
    /** Years of history the prior for a county's unexplained variance is worth. */
    residualPriorYears: z.number().positive(),
  }),
  /** Monthly county unemployment rates are not seasonally adjusted: the start is the average of this many months, moved to the data date by the national change. */
  startUnemploymentMonths: z.number().int().min(1).max(24),
  /** Limits on the starting unemployment rate. */
  startUnemploymentRange: range,
  sectors: z
    .array(
      z.strictObject({
        id: z.enum(REGIONAL_SECTORS),
        label,
        /** GDP-by-industry columns of the county features that make up the sector. */
        gdpColumns: z.array(id).min(1),
        /** National series whose yearly change is the sector's driver in the report's sensitivity estimates; null for sectors treated as steady. */
        driver: id.nullable(),
      }),
    )
    .length(REGIONAL_SECTORS.length)
    .refine((sectors) => new Set(sectors.map((sector) => sector.id)).size === sectors.length, 'each sector must appear once'),
  hazards: z.strictObject({
    /** Most a hazard's expected yearly loss may be as a share of building value; a larger figure is a bad join. */
    highestLossRate: z.number().positive().max(1),
    /** Season of each hazard: the first profile is the default, a later one applies to the states it lists. */
    seasons: z
      .array(
        z.strictObject({
          hazard: z.enum(REGIONAL_HAZARDS),
          profiles: z.array(z.strictObject({ id, label, basis: z.string().min(1), months, states: z.array(fips2).optional() })).min(1),
        }),
      )
      .length(REGIONAL_HAZARDS.length)
      .refine((seasons) => new Set(seasons.map((season) => season.hazard)).size === seasons.length, 'each hazard must appear once'),
  }),
  /**
   * Exposure of the freely associated states' markets, which the risk index does not cover
   * (02_data_pipeline.md §2.4). A hazard not listed does not occur there.
   */
  freelyAssociated: z.array(
    z.strictObject({
      fips: fips5,
      basis: z.string().min(1),
      hazards: z.partialRecord(z.enum(REGIONAL_HAZARDS), z.strictObject({ perYear: z.number().nonnegative(), lossRate: z.number().nonnegative().max(1) })),
    }),
  ),
  gates: z.strictObject({
    /** Fewest counties that must be fitted on their own history, by variable. */
    minimumOwn: z.record(z.enum(REGIONAL_VARIABLES), z.number().int().nonnegative()),
    /** How far the weighted average response to the national figure may sit from 1 before it is rescaled to 1. */
    betaMeanTolerance: z.number().positive(),
  }),
});

export type RegionalConfig = z.infer<typeof regionalConfigSchema>;

export async function loadRegionalConfig(): Promise<RegionalConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'regional.json');
  return regionalConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
