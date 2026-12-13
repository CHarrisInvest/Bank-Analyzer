/**
 * CAMELS ratings (10_capital_and_regulation.md §6.1): what examiners make of a bank's figures.
 * Each metric is scored from 1 to 5 against its bands, each component from its metrics (between
 * their mean and the worst of them), management from its own metrics and from how everything
 * else stands, and the composite from the components weighted, never much better than the worst of
 * capital, asset quality and management allows. Examiners' judgment then leans on the bank's last
 * ratings and moves each component by a draw; the ratings are whole numbers.
 *
 * Pure: the figures are measured elsewhere, for the player's bank (`game/supervision.ts`) and for
 * the other banks (`industry/supervision.ts`), on the same scale.
 */
import { CAMELS_COMPONENTS, EXAM_METRICS, type CamelsComponent, type ExamMetric, type ExamsConfig, type PcaCategory } from '@denovo/config';

/** What examiners measure of a bank; a metric that is null is not judged (no risk-weighted assets, a new bank's growth). */
export type ExamFigures = { readonly [metric in ExamMetric]: number | null } & {
  /** Inside its de novo period and keeping its leverage condition: its losses are in its plan. */
  readonly deNovo: boolean;
  /** Borrowing in an emergency, or at the discount window. */
  readonly emergency: boolean;
  /** What it assumes of its deposits without a term no longer holds. */
  readonly assumptionsOff: boolean;
  /** Its category of prompt corrective action: capital is rated no better than the category allows. */
  readonly category: PcaCategory;
};

/** Scores from 1 to 5 before examiners' judgment. */
export interface ExamScores {
  readonly metrics: Readonly<Partial<Record<ExamMetric, number>>>;
  readonly components: Readonly<Record<CamelsComponent, number>>;
  readonly composite: number;
}

/** A bank's ratings: each component and the composite, whole numbers from 1 (strong) to 5. */
export type Ratings = Readonly<Record<CamelsComponent | 'composite', number>>;

/** Where a value stands on a metric's bands: 1.5 on the line between a 1 and a 2, 4.5 on the line between a 4 and a 5, straight between, held to 1 and 5. */
export function bandScore(metric: ExamsConfig['metrics'][ExamMetric], value: number): number {
  const sign = metric.better === 'higher' ? -1 : 1;
  const x = sign * value;
  const lines = metric.bands.map((line) => sign * line);
  const [l1, l2, l3, l4] = lines as [number, number, number, number];
  let score: number;
  if (x <= l1) score = 1.5 - (l1 - x) / (l2 - l1);
  else if (x <= l2) score = 1.5 + (x - l1) / (l2 - l1);
  else if (x <= l3) score = 2.5 + (x - l2) / (l3 - l2);
  else if (x <= l4) score = 3.5 + (x - l3) / (l4 - l3);
  else score = 4.5 + (x - l4) / (l4 - l3);
  return Math.min(5, Math.max(1, score));
}

/** The weighted mean of what the composite reads, never more than `dominantGap` better than the worst of the dominant components. */
function compositeOf(config: ExamsConfig, components: Readonly<Record<CamelsComponent, number>>): number {
  let sum = 0;
  let weight = 0;
  for (const id of CAMELS_COMPONENTS) {
    const w = config.composite.weights[id] ?? 0;
    sum += w * components[id];
    weight += w;
  }
  const weighted = weight > 0 ? sum / weight : 1;
  let worst = 1;
  for (const id of config.composite.dominant) worst = Math.max(worst, components[id]);
  return Math.max(weighted, worst - config.composite.dominantGap);
}

/** What a bank's figures score, before examiners' judgment. */
export function scoreExam(config: ExamsConfig, figures: ExamFigures): ExamScores {
  const metrics: Partial<Record<ExamMetric, number>> = {};
  const sum = {} as Record<CamelsComponent, number>;
  const weight = {} as Record<CamelsComponent, number>;
  const worst = {} as Record<CamelsComponent, number>;
  for (const id of CAMELS_COMPONENTS) {
    sum[id] = 0;
    weight[id] = 0;
    worst[id] = 1;
  }
  for (const id of EXAM_METRICS) {
    const value = figures[id];
    const metric = config.metrics[id];
    if (value === null || !metric || !Number.isFinite(value)) continue;
    const score = bandScore(metric, value);
    metrics[id] = score;
    sum[metric.component] += metric.weight * score;
    weight[metric.component] += metric.weight;
    worst[metric.component] = Math.max(worst[metric.component], score);
  }
  const lean = config.judgment.worstWeight;
  const own = (id: CamelsComponent): number | null => (weight[id] > 0 ? (1 - lean) * (sum[id] / weight[id]) + lean * worst[id] : null);
  const components = {} as Record<CamelsComponent, number>;
  for (const id of CAMELS_COMPONENTS) if (id !== 'management') components[id] = own(id) ?? 1;
  components.capital = Math.max(components.capital, config.capitalFloors[figures.category] ?? 1);
  if (figures.deNovo) components.earnings = Math.min(components.earnings, config.deNovoEarningsCap);
  if (figures.emergency) components.liquidity = Math.max(components.liquidity, config.emergencyFloor);
  if (figures.assumptionsOff) components.sensitivity = Math.min(5, components.sensitivity + config.assumptionsOffAdd);
  // Management answers for how the bank as a whole stands, beside what is its own.
  const others = CAMELS_COMPONENTS.filter((id) => id !== 'management');
  const elsewhere = others.reduce((total, id) => total + components[id], 0) / others.length;
  const managed = own('management');
  components.management = managed === null ? elsewhere : config.management.ownWeight * managed + (1 - config.management.ownWeight) * elsewhere;
  return { metrics, components, composite: compositeOf(config, components) };
}

const whole = (score: number) => Math.min(5, Math.max(1, Math.round(score)));

/**
 * Examiners' ratings from a bank's scores: each component leans on the bank's last rating (more
 * where it has improved than where it has weakened) and moves by `draws` (standard normal, one a
 * component) times `noise`; the composite follows from the components so judged. With no draws,
 * as at the start of a game, none move.
 */
export function judgeExam(config: ExamsConfig, scores: ExamScores, previous: Ratings | null, draws: Readonly<Record<CamelsComponent, number>> | null): Ratings {
  const { memoryBetter, memoryWorse, noise } = config.judgment;
  const judged = {} as Record<CamelsComponent, number>;
  for (const id of CAMELS_COMPONENTS) {
    const score = scores.components[id];
    const memory = previous ? (score < previous[id] ? memoryBetter : memoryWorse) : 0;
    const leaned = previous ? memory * previous[id] + (1 - memory) * score : score;
    judged[id] = Math.min(5, Math.max(1, leaned + (draws ? noise * draws[id] : 0)));
  }
  const ratings = {} as Record<CamelsComponent | 'composite', number>;
  for (const id of CAMELS_COMPONENTS) ratings[id] = whole(judged[id]);
  ratings.composite = whole(compositeOf(config, judged));
  return ratings;
}

/** Months to the next full-scope exam (10 §6.2): the longer cycle for a small, sound, well-capitalized bank past its de novo period. */
export function examCycle(config: ExamsConfig, ratings: Ratings, standing: { readonly totalAssets: number; readonly wellCapitalized: boolean; readonly monthsOpen: number | null }): number {
  const { cycle } = config;
  const sound = ratings.composite <= cycle.extendedAtMostComposite && standing.wellCapitalized && standing.totalAssets < cycle.extendedBelowAssets;
  const settled = standing.monthsOpen === null || standing.monthsOpen >= cycle.deNovoMonths;
  return sound && settled ? cycle.extendedMonths : cycle.standardMonths;
}

/** Ratings as kept in the state: the components in CAMELS order, then the composite. */
export function ratingsFrom(values: ArrayLike<number>, at = 0): Ratings | null {
  if (!((values[at + CAMELS_COMPONENTS.length] as number) > 0)) return null;
  const out = {} as Record<CamelsComponent | 'composite', number>;
  CAMELS_COMPONENTS.forEach((id, i) => (out[id] = values[at + i] as number));
  out.composite = values[at + CAMELS_COMPONENTS.length] as number;
  return out;
}

export function storeRatings(ratings: Ratings, into: Uint8Array, at = 0): void {
  CAMELS_COMPONENTS.forEach((id, i) => (into[at + i] = ratings[id]));
  into[at + CAMELS_COMPONENTS.length] = ratings.composite;
}

/** Ratings kept: six components and the composite. */
export const RATING_SLOTS = CAMELS_COMPONENTS.length + 1;
