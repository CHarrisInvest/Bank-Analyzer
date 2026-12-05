import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const fips5 = z.string().regex(/^\d{5}$/);
const fips2 = z.string().regex(/^\d{2}$/);
const year = z.number().int().min(1990).max(2100);
const fraction = z.number().positive().max(1);

export const countyFeaturesConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** Reference year of the BEA income and GDP tables. */
  beaYear: year,
  /** First year of the personal income and GDP history. */
  incomeHistoryFromYear: year,
  /** Span of the "recent growth" rates (population, income, GDP, house prices). */
  growthYears: z.number().int().positive(),
  unemployment: z.strictObject({ annualFromYear: year, monthlyMonths: z.number().int().positive() }),
  housePrices: z.strictObject({
    /** The house price series is an index with this year = 100. */
    baseYear: year,
    /** Last year of the annual county index. */
    toYear: year,
  }),
  /** Number of latest permit years averaged into the current permit figures. */
  permitAverageYears: z.number().int().positive(),
  /** Vehicles counted for a household in the ACS "4 or more vehicles" class. */
  vehiclesInTopClass: z.number().min(4),
  /** `agi_stub` of the highest income class in the IRS file ($200,000 or more). */
  soiHighIncomeStub: z.number().int().positive(),
  /** Counties with a published value needed before a metro area is used to fill a missing county. */
  metroMinDonors: z.number().int().positive(),
  /**
   * BEA publishes some counties only as a combined area (Virginia independent cities with their
   * surrounding county; Maui with Kalawao). Combined-area values are divided by population.
   */
  beaCombinedAreas: z.record(fips5, z.array(fips5).min(2)),
  /** Populations for markets no supplied file covers. */
  populationOverrides: z.array(z.strictObject({ fips: fips5, population: z.number().int().nonnegative(), basis: z.string().min(1) })),
  /**
   * Where no supplied file gives incomes or home values for a whole state or territory, the
   * national figure is used multiplied by this ratio.
   */
  incomeRelativeToNation: z.array(z.strictObject({ state: fips2, ratio: fraction, basis: z.string().min(1) })),
  gates: z.strictObject({
    /** Fewest counties each source must match, by source id; the build fails below it. */
    minimumMatched: z.record(z.string(), z.number().int().nonnegative()),
    /** Allowed gap between a combined area's population in the BEA file and the sum of its counties. */
    combinedAreaPopulation: fraction,
    /** Allowed gap between the sum of counties and the national line of the BEA tables. */
    nationalTotals: fraction,
  }),
});

export type CountyFeaturesConfig = z.infer<typeof countyFeaturesConfigSchema>;

export async function loadCountyFeaturesConfig(): Promise<CountyFeaturesConfig> {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'config', 'county-features.json');
  return countyFeaturesConfigSchema.parse(JSON.parse(await readFile(file, 'utf8')));
}
