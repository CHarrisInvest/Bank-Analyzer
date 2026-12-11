import { z } from 'zod';
import craRaw from '../data/regulation/cra.json' with { type: 'json' };
import { parseConfig, versioned } from './parse';

/** A bank's size under the Community Reinvestment Act (10 §9, §13): which tests it is evaluated on. */
export const CRA_SIZES = ['small', 'intermediate', 'large'] as const;
export type CraSize = (typeof CRA_SIZES)[number];

/** The ratings of a bank's evaluation, best first (10 §13). */
export const CRA_RATINGS = ['outstanding', 'satisfactory', 'needsToImprove', 'substantialNoncompliance'] as const;
export type CraRating = (typeof CRA_RATINGS)[number];

/** The ratings of a test, best first: a large bank's tests split satisfactory in two; a smaller bank's read both as satisfactory. */
export const CRA_TEST_RATINGS = ['outstanding', 'highSatisfactory', 'lowSatisfactory', 'needsToImprove', 'substantialNoncompliance'] as const;
export type CraTestRating = (typeof CRA_TEST_RATINGS)[number];

/** The tests: a small bank's lending; an intermediate small bank's lending and community development; a large bank's lending, investment and service. */
export const CRA_TESTS = ['lending', 'development', 'investment', 'service'] as const;
export type CraTest = (typeof CRA_TESTS)[number];

/**
 * What examiners measure (10 §13): loans over deposits; the share of lending inside the assessment
 * area; lending in low- and moderate-income geographies, and to such borrowers and small
 * businesses, each against what the area's households would give; community development against
 * what a bank of its size is expected to do; branches in such geographies against the area's
 * households; and retail and community development services.
 */
export const CRA_MEASURES = ['loanToDeposit', 'inArea', 'geographic', 'borrower', 'development', 'branches', 'services'] as const;
export type CraMeasure = (typeof CRA_MEASURES)[number];

const share = z.number().min(0).max(1);
const lineId = z.string().regex(/^[a-z][A-Za-z0-9]*$/);
const months = z.number().int().min(1).max(120);
const tierShares = z.array(share).min(1);
/** A criterion's four lines between the ratings of a test, falling: higher is better. */
const bands = z.tuple([z.number(), z.number(), z.number(), z.number()]).refine((lines) => lines.every((line, i) => i === 0 || line < (lines[i - 1] as number)), 'the lines must fall from the best rating to the worst');
const measures = z.array(z.enum(CRA_MEASURES)).min(1);
const points = z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]);
const cycleBy = z.strictObject({ outstanding: months, satisfactory: months, below: months });

/** The Community Reinvestment Act (10 §13): assessment areas, the tests and their criteria, ratings, the exam cycle, outreach and community development, and the other banks' ratings. */
export const craConfigSchema = versioned(1, {
  source: z.string().min(1),
  /** A bank is an intermediate small bank from this much in assets, dollars, and a large bank from this much. */
  sizes: z.strictObject({ intermediateFrom: z.number().positive(), largeFrom: z.number().positive() }).refine((s) => s.largeFrom > s.intermediateFrom, 'a large bank is larger than an intermediate one'),
  /**
   * Low- and moderate-income geographies: under `lowModerateBelow` of the area's median income. On
   * county figures, the share of a county's households in them is 1 / (1 + (r / lowModerateBelow) ^ spread),
   * r its median household income over its area's.
   */
  areas: z.strictObject({ lowModerateBelow: z.number().positive().max(2), spread: z.number().positive().max(20) }),
  lending: z.strictObject({
    /** The player's loan products the lending test counts: home mortgages, small business and small farm lending. */
    products: z.array(z.string().min(1)).min(1),
    /** The other banks' books it counts. */
    books: z.array(z.string().min(1)).min(1),
    /** Consumer loans, the player's products and the other banks' books: counted where they are more than `countedFrom` of what the bank lends of these and the rest together. */
    consumer: z.strictObject({ products: z.array(z.string().min(1)), books: z.array(z.string().min(1)), countedFrom: share }),
    /** By credit tier, best first: the share of a tier's applicants who are low- or moderate-income households, or businesses with revenue of $1 million or less. */
    lowerIncome: z.strictObject({ consumer: tierShares, commercial: tierShares }),
  }),
  /**
   * What the bank does beyond lending where it is asked, each a level of what is expected of a bank
   * its size (the standard): outreach to low- and moderate-income neighborhoods and borrowers, and
   * community development loans, investments, grants and services. A level costs its share of the
   * standard's cost (the lines held the standard until Phase 7 built them from what the bank runs on
   * and does: OWNER_DECISIONS.md 7.5).
   */
  programs: z.strictObject({
    level: z.strictObject({ lowest: z.number().min(0), highest: z.number().positive(), standard: z.number().positive() }).refine((l) => l.lowest <= l.standard && l.standard <= l.highest, 'the standard lies between the lowest and the highest'),
    /** Outreach costs a fixed amount and a rate on the loans the test counts, a year at the standard; each level above or below it moves the share of lending that reaches such neighborhoods and borrowers by `tiltPerLevel` of what the market's would. */
    outreach: z.strictObject({ line: lineId, fixed: z.number().min(0), perLoans: z.number().min(0).max(0.01), tiltPerLevel: z.number().min(0).max(1) }),
    /** At the standard the bank holds community development of `ofTier1` of its tier 1 capital, at a cost of `costRate` of it a year (grants, and terms below the market's). */
    development: z.strictObject({ line: lineId, ofTier1: z.number().min(0).max(1), costRate: z.number().min(0).max(1) }),
  }),
  measures: z.strictObject(Object.fromEntries(CRA_MEASURES.map((id) => [id, bands])) as Record<CraMeasure, typeof bands>),
  /** The criteria of each test, by size. */
  tests: z.strictObject({
    small: z.strictObject({ lending: measures }),
    intermediate: z.strictObject({ lending: measures, development: measures }),
    large: z.strictObject({ lending: measures, investment: measures, service: measures }),
  }),
  /** A test's score lies this share of the way from the mean of its criteria to the worst. */
  worstWeight: share,
  /** A small bank's community development lifts a satisfactory lending test toward its own score by this much, where that helps. */
  smallDevelopment: share,
  /** A large bank's points for each test's rating, best first, and the points each overall rating needs. */
  points: z.strictObject({ lending: points, investment: points, service: points, outstandingFrom: z.number(), satisfactoryFrom: z.number(), needsToImproveFrom: z.number() }),
  /** The month of the game (0 = the first) a new bank is first evaluated in; the report this many months after; then months to the next by size and rating. */
  cycle: z.strictObject({ firstExamMonth: z.number().int().min(0), reportMonthsAfter: z.number().int().min(0).max(6), small: cycleBy, large: cycleBy }),
  /**
   * The other banks: rated from their filings as the game opens and on their own cycle after. What
   * the data cannot show of each (its outreach, its community development) is a lean drawn once for
   * the bank from the generator of `recordSeed`, the same in every game, as its published rating
   * would be: a standard normal draw times `judgment.better` rating points where it favors the bank
   * and `judgment.worse` where it does not. A bank rated worse than 2 on management is worse here by
   * `management` a point of it. Banks of the specialization groups named, and industrial banks, are
   * limited-purpose banks rated on community development alone. `atStart` is the share of banks the
   * ratings at the start should give outstanding, and below satisfactory.
   */
  otherBanks: z.strictObject({
    recordSeed: z.string().min(1),
    judgment: z.strictObject({ better: z.number().min(0).max(3), worse: z.number().min(0).max(3) }),
    management: z.number().min(0).max(2),
    limitedPurpose: z.strictObject({ specGroups: z.array(z.number().int().min(0).max(9)), industrial: z.boolean() }),
    atStart: z.strictObject({ outstanding: z.tuple([share, share]), belowSatisfactory: z.tuple([share, share]), source: z.string().min(1) }),
  }),
})
  .refine((c) => c.points.outstandingFrom > c.points.satisfactoryFrom && c.points.satisfactoryFrom > c.points.needsToImproveFrom, { path: ['points'], message: 'the overall ratings need more points the better they are' })
  .refine((c) => c.lending.lowerIncome.consumer.length === c.lending.lowerIncome.commercial.length, { path: ['lending', 'lowerIncome'], message: 'both kinds of tier need a share for every tier' });
export type CraConfig = z.infer<typeof craConfigSchema>;
export const craConfig: CraConfig = parseConfig('regulation/cra.json', craConfigSchema, craRaw);
