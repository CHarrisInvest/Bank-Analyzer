/**
 * Ratings under the Community Reinvestment Act (10_capital_and_regulation.md §13): what
 * examiners make of a bank's record of meeting the credit needs of its whole community, on the
 * 1995 framework in force on July 1, 2026. A bank's size picks its tests: a small bank's lending
 * test, an intermediate small bank's lending and community development tests, a large bank's
 * lending, investment and service tests. Each criterion is scored from 1 (outstanding) to 5
 * (substantial noncompliance) against its lines, each test between the mean of its criteria and
 * the worst, and the rating follows from the tests as the regulation has it: a small bank's
 * community development may lift a satisfactory rating, an intermediate small bank is
 * satisfactory only where both its tests are, a large bank's tests are worth points.
 *
 * Pure: the figures are measured elsewhere, for the player's bank (`game/cra.ts`) and for the
 * other banks (`industry/cra.ts`), on the same scale. Ratings are public, unlike CAMELS.
 */
import { CRA_RATINGS, CRA_SIZES, CRA_TEST_RATINGS, CRA_TESTS, type CraConfig, type CraMeasure, type CraRating, type CraSize, type CraTest, type CraTestRating } from '@denovo/config';
import { pow } from '../core/dmath';

/** What examiners measure of a bank; a criterion that is null is not judged (nothing lent in the area to judge the spread of). */
export type CraFigures = { readonly [measure in CraMeasure]: number | null };

/** A bank's evaluation: its size, the score of each criterion and test (1 to 5, lower better), each test's rating, the rating, and a large bank's points. */
export interface CraResult {
  readonly size: CraSize;
  readonly measures: Readonly<Partial<Record<CraMeasure, number>>>;
  readonly tests: Readonly<Partial<Record<CraTest, number>>>;
  readonly testRatings: Readonly<Partial<Record<CraTest, CraTestRating>>>;
  readonly rating: CraRating;
  /** A large bank's points; null for a smaller bank. */
  readonly points: number | null;
}

/** The slots a rating is kept in: the rating, then each test's (`CRA_TESTS`), each one more than its position in its list; 0 where there is none. */
export const CRA_SLOTS = 1 + CRA_TESTS.length;

/**
 * The share of a county's households in low- and moderate-income geographies, from its median
 * household income over its area's: 1 / (1 + (r / line) ^ spread). Half at the line (80% of the
 * area's median), fewer the richer the county.
 */
export function lowModerateShare(areas: CraConfig['areas'], relative: number): number {
  if (!(relative > 0)) return 1;
  return 1 / (1 + pow(relative / areas.lowModerateBelow, areas.spread));
}

/** The size a bank's assets put it at, dollars. */
export function craSize(config: CraConfig, assets: number): CraSize {
  if (assets >= config.sizes.largeFrom) return 'large';
  if (assets >= config.sizes.intermediateFrom) return 'intermediate';
  return 'small';
}

/** Where a figure stands on a criterion's lines (higher better): 1.5 on the line between outstanding and high satisfactory, 4.5 on the line between needs to improve and substantial noncompliance, straight between, held to 1 and 5. */
export function criterionScore(lines: readonly [number, number, number, number], value: number): number {
  const [l1, l2, l3, l4] = lines;
  let score: number;
  if (value >= l1) score = 1.5 - (value - l1) / (l1 - l2);
  else if (value >= l2) score = 1.5 + (l1 - value) / (l1 - l2);
  else if (value >= l3) score = 2.5 + (l2 - value) / (l2 - l3);
  else if (value >= l4) score = 3.5 + (l3 - value) / (l3 - l4);
  else score = 4.5 + (l4 - value) / (l3 - l4);
  return Math.min(5, Math.max(1, score));
}

const whole = (score: number) => Math.min(5, Math.max(1, Math.round(score)));
const testRating = (score: number): CraTestRating => CRA_TEST_RATINGS[whole(score) - 1] as CraTestRating;
/** A smaller bank's rating from a score: both satisfactory middles are satisfactory. */
const ratingOf = (score: number): CraRating => (CRA_RATINGS[[0, 1, 1, 2, 3][whole(score) - 1] as number] as CraRating);
const worseOf = (a: CraRating, b: CraRating): CraRating => (CRA_RATINGS.indexOf(a) >= CRA_RATINGS.indexOf(b) ? a : b);

/** The tests a bank of a size is evaluated on, with their criteria; a limited-purpose bank on community development alone. */
export function craTests(config: CraConfig, size: CraSize, limitedPurpose = false): Readonly<Partial<Record<CraTest, readonly CraMeasure[]>>> {
  if (limitedPurpose) return { development: config.tests.intermediate.development };
  return config.tests[size];
}

/**
 * What examiners make of a bank's figures. `lean` moves every test's score by that many rating
 * points (the other banks' judgment, which the data cannot show); a limited-purpose bank is
 * rated on community development alone. Null where nothing could be judged.
 */
export function rateCra(config: CraConfig, size: CraSize, figures: CraFigures, lean = 0, limitedPurpose = false): CraResult | null {
  const measures: Partial<Record<CraMeasure, number>> = {};
  const tests: Partial<Record<CraTest, number>> = {};
  const testRatings: Partial<Record<CraTest, CraTestRating>> = {};
  const plan = craTests(config, size, limitedPurpose);
  for (const test of CRA_TESTS) {
    const criteria = plan[test];
    if (!criteria) continue;
    let sum = 0;
    let count = 0;
    let worst = 1;
    for (const id of criteria) {
      const value = figures[id];
      if (value === null || !Number.isFinite(value)) continue;
      const score = criterionScore(config.measures[id], value);
      measures[id] = score;
      sum += score;
      count += 1;
      worst = Math.max(worst, score);
    }
    if (count === 0) continue;
    const score = Math.min(5, Math.max(1, (1 - config.worstWeight) * (sum / count) + config.worstWeight * worst + lean));
    tests[test] = score;
    testRatings[test] = testRating(score);
  }
  const judged = Object.values(tests);
  if (judged.length === 0) return null;
  if (limitedPurpose) return { size, measures, tests, testRatings, rating: ratingOf(tests.development as number), points: null };
  if (size === 'small') {
    let score = tests.lending as number;
    // Community development may lift a satisfactory record, never one below it (12 CFR 345, appendix A).
    const development = figures.development === null ? null : criterionScore(config.measures.development, figures.development);
    if (development !== null && whole(score) <= 3) score = Math.min(score, (1 - config.smallDevelopment) * score + config.smallDevelopment * development);
    return { size, measures, tests, testRatings, rating: ratingOf(score), points: null };
  }
  if (size === 'intermediate') {
    let rating = ratingOf(judged.reduce((total, score) => total + score, 0) / judged.length);
    // Satisfactory only where both tests are.
    for (const score of judged) if (whole(score) >= 4) rating = worseOf(rating, 'needsToImprove');
    return { size, measures, tests, testRatings, rating, points: null };
  }
  const { points: table } = config;
  let points = 0;
  for (const test of ['lending', 'investment', 'service'] as const) {
    const score = tests[test];
    if (score !== undefined) points += table[test][whole(score) - 1] as number;
  }
  let rating: CraRating = points >= table.outstandingFrom ? 'outstanding' : points >= table.satisfactoryFrom ? 'satisfactory' : points >= table.needsToImproveFrom ? 'needsToImprove' : 'substantialNoncompliance';
  const lending = tests.lending;
  if (lending !== undefined) {
    // At least satisfactory where outstanding on lending; no better than needs to improve below low satisfactory on it (12 CFR 345, appendix A).
    if (whole(lending) === 1 && CRA_RATINGS.indexOf(rating) > 1) rating = 'satisfactory';
    if (whole(lending) >= 4) rating = worseOf(rating, 'needsToImprove');
  }
  return { size, measures, tests, testRatings, rating, points };
}

/** Months to a bank's next evaluation after a rating. */
export function craCycle(config: CraConfig, size: CraSize, rating: CraRating): number {
  const by = size === 'large' ? config.cycle.large : config.cycle.small;
  return rating === 'outstanding' ? by.outstanding : rating === 'satisfactory' ? by.satisfactory : by.below;
}

/** Keeps a rating in its slots. */
export function storeCra(result: CraResult, into: Uint8Array, at = 0): void {
  into[at] = CRA_RATINGS.indexOf(result.rating) + 1;
  CRA_TESTS.forEach((test, i) => {
    const rating = result.testRatings[test];
    into[at + 1 + i] = rating ? CRA_TEST_RATINGS.indexOf(rating) + 1 : 0;
  });
}

/** A rating as kept; null before the first. */
export interface CraRatings {
  readonly rating: CraRating;
  readonly tests: Readonly<Partial<Record<CraTest, CraTestRating>>>;
}

export function craRatingsFrom(slots: ArrayLike<number>, at = 0): CraRatings | null {
  const overall = slots[at] as number;
  if (!(overall >= 1)) return null;
  const tests: Partial<Record<CraTest, CraTestRating>> = {};
  CRA_TESTS.forEach((test, i) => {
    const kept = slots[at + 1 + i] as number;
    if (kept >= 1) tests[test] = CRA_TEST_RATINGS[kept - 1] as CraTestRating;
  });
  return { rating: CRA_RATINGS[overall - 1] as CraRating, tests };
}

/** The position of a size, for keeping. */
export const craSizeAt = (size: CraSize): number => CRA_SIZES.indexOf(size);
