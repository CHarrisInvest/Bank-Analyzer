import { z } from 'zod';
import raw from '../data/macro/regional.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const range = z.tuple([z.number(), z.number()]).refine(([low, high]) => low < high, 'low must be below high');
const share = z.number().min(0).max(1);
/** A departure of a level from its path that fades: its standard deviation in logs and its monthly carry-over. */
const deviation = z.strictObject({ sd: z.number().nonnegative(), persistence: share });

/**
 * The regional economy (04_macro_economy.md §4) and the chance of a disaster (§5): what the engine
 * adds to the county figures the data pipeline estimates (`markets/regional.json`). The county
 * responses themselves are data, not config.
 */
export const regionalModelSchema = versioned(1, {
  /** A county's unemployment rate is held inside these. */
  unemploymentRange: range,
  /**
   * Sector groups with a national driver. A county feels a driver by how much more (or less) of
   * its output the sector is than of the nation's: effect = sensitivity × (county share −
   * national share) × the driver in standard deviations.
   */
  sectors: z
    .array(
      z.strictObject({
        /** A sector of `markets/regional.json`. */
        id,
        driver: z.strictObject({
          /** A series of the national economy. */
          series: z.string().min(1),
          /**
           * `yearlyChange`: the log change of the series' 12-month average over the 12 months
           * before. `rate`: the series itself, which is already a yearly rate.
           */
          kind: z.enum(['yearlyChange', 'rate']),
          /** Mean and standard deviation of the driver, which put it in standard deviations. */
          mean: z.number(),
          sd: z.number().positive(),
        }),
        /** Effect of one standard deviation of the driver on a county with all its output in the sector: points of rate, or of growth a year. */
        sensitivity: z.strictObject({ unemployment: z.number(), income: z.number(), housePrices: z.number() }),
        /** Where each figure comes from. */
        source: z.string().min(1),
      }),
    )
    .refine((sectors) => new Set(sectors.map((sector) => sector.id)).size === sectors.length, 'each sector must appear once'),
  /** A driver is held inside this many standard deviations. */
  driverLimit: z.number().positive(),
  housePrices: z.strictObject({
    /** How much of last year's county house price growth beyond what the nation explains the area's term starts with. */
    startMomentum: share,
    /** The area term never starts beyond this, growth a year either way. */
    startLimit: z.number().nonnegative(),
    /**
     * An area's prices do not drift from the path the nation sets for ever: each year its growth
     * is pulled back by this much for each unit (in logs) its price level has run ahead. Booms
     * are followed by busts.
     */
    levelReversionPerYear: z.number().nonnegative(),
  }),
  /** Commercial property has no county history: it follows the national index and the county's housing. */
  commercialRealEstate: z.strictObject({
    /** How far a county's response to the national index departs from 1, as a share of its house price response's departure. */
    housingResponseShare: share,
    /** Share of the area's house price term that commercial property shares. */
    housingTermShare: share,
    deviation,
  }),
  population: z.strictObject({
    /** Limits on the yearly growth a county's trend starts from and stays inside. */
    trendRange: range,
    /** Growth a year that every county's trend drifts toward. */
    longRunGrowth: z.number(),
    /** Share of the gap between a county's trend and that figure closed each year. */
    trendReversionPerYear: share,
    /** Growth lost, a year, for each point the county's unemployment sits above what the nation explains. */
    perPointOfExcessUnemployment: z.number().nonnegative(),
    /** Growth gained, a year, for each point of the area's house price term. */
    perPointOfHousingTerm: z.number(),
    /** Standard deviation of the month's own shock to growth, as a yearly rate. */
    noiseSd: z.number().nonnegative(),
  }),
  /** Deposits have no county history: they follow national deposits, shifted by how the county's income and population grow against the nation's. */
  deposits: z.strictObject({ incomeElasticity: z.number(), populationElasticity: z.number(), deviation }),
  /** Limits on the growth figures the starting year is drawn from. */
  startGrowthRange: range,
  hazards: z.strictObject({
    /**
     * A damaging event is one that costs at least this share of the value of a county's
     * buildings. The risk index counts events of any size; this turns them into disasters.
     */
    damagingLossShare: z.number().positive().max(1),
    /**
     * How heavy the tail of losses is, by hazard: the Pareto shape. Nearer 1, more of a hazard's
     * loss comes from rare large events.
     */
    tailShape: z.record(id, z.number().gt(1)),
  }),
});
export type RegionalModelConfig = z.infer<typeof regionalModelSchema>;

export const regionalModelConfig: RegionalModelConfig = parseConfig('macro/regional.json', regionalModelSchema, raw);
