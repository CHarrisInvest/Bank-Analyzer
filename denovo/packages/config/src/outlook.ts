import { z } from 'zod';
import raw from '../data/macro/outlook.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/**
 * The consensus survey, the lags public data arrives with, the Federal Reserve's projections and
 * the forecast's scenarios (04_macro_economy.md §8-§9, 03_time_and_turn_loop.md §5.2).
 */

const share = z.number().min(0).max(1);
const months = z.number().int().positive();
const id = z.string().regex(/^[a-z][A-Za-z0-9]*$/);

const recessionOrder = z.strictObject({
  /** A severity and type of macro/model.json: they set the shape; the figures below replace the severity's own. */
  severity: id,
  type: id,
  months,
  unemploymentRise: z.number().positive().max(0.2),
  housePrices: z.number().min(-0.9).max(0),
  crePrices: z.number().min(-0.9).max(0),
  equity: z.number().min(-0.9).max(0),
});

export const outlookConfigSchema = versioned(1, {
  /** The survey's name: a fictional publication (24_design_decisions_and_realism_notes.md §6). */
  surveyName: z.string().min(1),
  /** Months ahead the consensus path runs; forecasts cannot be longer. */
  pathMonths: months.max(120),
  /** Quarters and calendar years the survey table shows. */
  quarters: months,
  years: months,
  perception: z.strictObject({
    /** Months a recession runs before forecasters see it, shortest and longest. */
    recessionLagMonths: z.tuple([months, months]).refine(([a, b]) => a <= b, 'shortest lag must not exceed the longest'),
  }),
  /** Forecasters lean on recent data: the weight of "the latest figure and its trend" against the model's expectation, fading with the horizon. */
  extrapolation: z.strictObject({
    weightAtStart: share,
    halfLifeMonths: months,
    /** Months of published data the trend is taken from, and the months over which it is assumed to fade. */
    trendMonths: months,
    trendFadeMonths: months,
  }),
  forecasters: z.strictObject({
    /** How much of last month's shared error forecasters carry into this month's survey. */
    errorPersistence: share,
    /** The error applies in full to forecasts this many months ahead and beyond, and in proportion before. */
    fullErrorAtMonths: months,
    /** The high and low forecasters stand this many error standard deviations from the consensus at `bandGrowthMonths` and beyond, and `bandStartShare` of that for the nearest month. */
    bandWidth: z.number().positive(),
    bandStartShare: share,
    bandGrowthMonths: months,
  }),
  /**
   * The series forecasters form their own view of. Every other series of the consensus path
   * follows from these. `level`: errors and trends are in the series' own unit; `index`: in logs.
   */
  series: z.array(z.strictObject({ id, kind: z.enum(['level', 'index']), errorSd: z.number().nonnegative() })).min(1),
  /** The survey's chance of a recession starting within a year. */
  recessionProbability: z.strictObject({
    floor: share,
    /** Multiple of the model's own probability, read with a lag. */
    scale: z.number().positive(),
    /** The most the survey says before forecasters see a recession. */
    cap: share,
    indicatorLagMonths: z.number().int().nonnegative(),
    /** Share of the distance to the new reading covered each month. */
    smoothing: share,
    /** What it says once they see one. */
    inRecession: share,
  }),
  publication: z.strictObject({
    /** Months after the month they describe that monthly series are published; series not listed are known at once. */
    lagMonths: z.record(id, z.number().int().min(0).max(12)),
    /** Series published once a quarter, a number of quarters late: every series whose name starts with one of the prefixes. */
    quarterly: z.strictObject({ lagQuarters: z.number().int().min(0).max(4), prefixes: z.array(z.string().min(1)) }),
    /** GDP: first published `advanceMonths` after the quarter, revised in each of the following months; each revision's error is `revisionShrink` of the one before. */
    gdp: z.strictObject({ advanceMonths: months, revisions: z.number().int().min(0).max(6), advanceErrorSd: z.number().nonnegative(), revisionShrink: share, kept: months }),
  }),
  /** The Federal Reserve's own projections: the months of the year they come out, and the calendar years they cover. */
  fedProjections: z.strictObject({ months: z.array(z.number().int().min(1).max(12)).min(1), years: months }),
  scenarios: z.strictObject({
    /** The parallel move of the two rate scenarios, up and down. */
    ratesShift: z.number().positive().max(0.1),
    adverse: recessionOrder,
    severelyAdverse: recessionOrder,
  }),
  /** Paths drawn for the fan around a forecast. */
  fan: z.strictObject({ paths: z.number().int().min(10).max(500) }),
});
export type OutlookConfig = z.infer<typeof outlookConfigSchema>;

export const outlookConfig: OutlookConfig = parseConfig('macro/outlook.json', outlookConfigSchema, raw);
