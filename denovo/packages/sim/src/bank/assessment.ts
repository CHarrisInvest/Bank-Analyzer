/**
 * Deposit insurance pricing (10_capital_and_regulation.md §8): what the FDIC charges a bank a year
 * on its assessment base, from its figures, its last CAMELS ratings and the schedule the fund's
 * reserve ratio puts in force.
 *
 * A bank insured under five years pays by its risk category, from its capital group and its
 * supervisory group, with a brokered deposit adjustment in categories II to IV. An established
 * small bank pays what the scorecard gives (a uniform amount and each financial measure, in
 * percent and held to its cutoffs, times its multiplier, with its CAMELS components weighted),
 * held between the bounds of its composite, less an adjustment for long-term unsecured debt. A
 * large bank's measures are each turned into a score from 0 to 100 between two cutoffs, weighted
 * into one score, and that into a rate between its schedule's bounds; it takes the brokered
 * deposit adjustment unless it is well capitalized and rated 1 or 2. While the fund is under its
 * statutory minimum, every rate carries the restoration's add.
 *
 * Pure: the figures are measured elsewhere, for the player's bank (`game/assessments.ts`) and for
 * the other banks (`industry/assessments.ts`), on the same scale.
 */
import { CAMELS_COMPONENTS, PCA_CATEGORIES, RISK_CATEGORIES, SUPERVISORY_GROUPS, type AssessmentPricing, type AssessmentsConfig, type LargeMeasure, type LoanMixCategory, type PcaCategory, type SmallMeasure } from '@denovo/config';
import type { Ratings } from './camels';

const BPS = 10_000;
const PERCENT = 100;
const SCORE = 100;

/** What the FDIC reads of a bank. Ratios decimal; a year where they are of a flow. */
export interface AssessmentFigures {
  readonly dida?: number;
  readonly pricing: AssessmentPricing;
  readonly category: PcaCategory;
  /** The last report's ratings; null before the first, when a bank is taken as rated 1. */
  readonly ratings: Ratings | null;
  /** Tier 1 over average assets. */
  readonly leverage: number;
  /** Income before tax over average assets, a year. */
  readonly pretaxReturn: number;
  /** Loans 90 days past due or not accruing, and property taken, over gross assets (assets and the allowance). */
  readonly nonperforming: number;
  readonly otherRealEstate: number;
  /** Brokered deposits over assets; brokered deposits and domestic deposits over the assessment base. */
  readonly brokeredToAssets: number;
  readonly brokeredToBase: number;
  readonly domesticToBase: number;
  /** Assets over assets a year and four years before, less one; null where the bank is too new to say. */
  readonly growth: number | null;
  readonly fourYearGrowth: number | null;
  /** The loan mix index: what the bank's loans charge off in a year by their categories' rates, over assets, in percent. */
  readonly loanMix: number;
  /** Long-term unsecured debt over the assessment base. */
  readonly unsecuredDebt: number;
  /** The large bank's own: concentration against the guidance on commercial real estate (a multiple of it); loans past due and property taken over tier 1 and the allowance; deposits not brokered over liabilities; cash and securities over assets. */
  readonly concentration: number;
  readonly creditQuality: number;
  readonly coreDeposits: number;
  readonly liquidity: number;
}

export interface AssessmentResult {
  readonly dida?: number;
  readonly pricing: AssessmentPricing;
  /** The schedule in force, by its place among the config's. */
  readonly schedule: number;
  /** A newly insured bank's risk category, 1 to 4; 0 for any other. */
  readonly riskCategory: number;
  /** Each measure's part: basis points of the small bank's scorecard, points of the large bank's score. */
  readonly terms: Readonly<Partial<Record<SmallMeasure | LargeMeasure, number>>>;
  /** The small bank's scorecard before its bounds, or the large bank's score; null for a newly insured bank. */
  readonly computed: number | null;
  /** Basis points a year: the bounds of the initial rate, the initial rate, the adjustments (the unsecured debt's taken off), the restoration's add, and the total. */
  readonly bounds: readonly [number, number];
  readonly initial: number;
  readonly brokeredAdjustment: number;
  readonly unsecuredAdjustment: number;
  readonly restoration: number;
  readonly total: number;
  /** The total as a decimal rate a year on the assessment base. */
  readonly rate: number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The schedule in force at a reserve ratio, by its place among the config's. */
export function scheduleOf(config: AssessmentsConfig, reserveRatio: number): number {
  let at = 0;
  config.schedules.forEach((schedule, i) => {
    if (reserveRatio >= schedule.fromReserveRatio) at = i;
  });
  return at;
}

/** True where the fund stands under its statutory minimum, and every rate carries the restoration's add. */
export const restoring = (config: AssessmentsConfig, reserveRatio: number): boolean => reserveRatio < config.fund.statutoryMinimum;

/** Capital group: 0 well capitalized, 1 adequately, 2 undercapitalized or worse. */
export function capitalGroup(category: PcaCategory): number {
  return Math.min(2, PCA_CATEGORIES.indexOf(category));
}

/** Supervisory group from the composite: 0 (A), 1 (B), 2 (C). A bank not yet rated is in A. */
export function supervisoryGroup(config: AssessmentsConfig, ratings: Ratings | null): number {
  const composite = clamp(ratings?.composite ?? 1, 1, 5);
  return SUPERVISORY_GROUPS.indexOf(config.riskCategories.groupByComposite[composite - 1] as (typeof SUPERVISORY_GROUPS)[number]);
}

/** A newly insured bank's risk category, 1 to 4. */
export function riskCategory(config: AssessmentsConfig, category: PcaCategory, ratings: Ratings | null): number {
  const row = config.riskCategories.byCapitalGroup[capitalGroup(category)] as readonly (typeof RISK_CATEGORIES)[number][];
  return RISK_CATEGORIES.indexOf(row[supervisoryGroup(config, ratings)] as (typeof RISK_CATEGORIES)[number]) + 1;
}

/** The CAMELS components weighted as the small bank's scorecard weighs them; 1 for a bank not yet rated. */
export function weightedCamels(config: AssessmentsConfig, ratings: Ratings | null): number {
  if (!ratings) return 1;
  return CAMELS_COMPONENTS.reduce((sum, id) => sum + config.small.camelsWeights[id] * ratings[id], 0);
}

/** The loan mix index's category of a loan on a line of the call report (`RC-C 1.a.(1)`): the longest line of the config it begins with; null where none. */
export function loanMixCategory(config: AssessmentsConfig, callReportLine: string): LoanMixCategory | null {
  const line = callReportLine.replace(/^RC-C\s+/, '');
  let found: { readonly length: number; readonly category: LoanMixCategory } | null = null;
  for (const entry of config.loanMix.lines) {
    const prefix = entry.callReport;
    const matches = line === prefix || line.startsWith(`${prefix}.`);
    if (matches && (!found || prefix.length > found.length)) found = { length: prefix.length, category: entry.category };
  }
  return found?.category ?? null;
}

/** Brokered deposits over a tenth of domestic deposits, over the assessment base, at the config's rate: no more than its most. Basis points. */
function brokeredAdjustment(config: AssessmentsConfig, figures: AssessmentFigures): number {
  const rule = config.brokeredAdjustment;
  return Math.min(rule.most, rule.rate * Math.max(0, figures.brokeredToBase - rule.overShareOfDomestic * figures.domesticToBase));
}

/** What long-term unsecured debt takes off an initial rate, basis points. */
function unsecuredAdjustment(config: AssessmentsConfig, figures: AssessmentFigures, initial: number): number {
  const rule = config.unsecuredDebt;
  return Math.max(0, Math.min(rule.most, rule.mostShareOfInitial * initial, (rule.add + initial) * Math.max(0, figures.unsecuredDebt)));
}

/** A measure turned into a score from 0 at its first cutoff to 100 at its second, held at either end. */
function score(value: number, [zero, hundred]: readonly [number, number]): number {
  return clamp((value - zero) / (hundred - zero), 0, 1) * SCORE;
}

/** The established small bank's scorecard: each measure's part, basis points. */
function smallTerms(config: AssessmentsConfig, figures: AssessmentFigures): Record<SmallMeasure, number> {
  const { multipliers: m, cutoffs: c, brokered } = config.small;
  const held = (value: number, cutoff: readonly [number, number]) => clamp(value * PERCENT, cutoff[0], cutoff[1]);
  // Brokered deposits count only at a bank that grew fast, and only beyond a share of its assets.
  const fast = figures.fourYearGrowth !== null && figures.fourYearGrowth > brokered.fourYearGrowthOver;
  const brokeredRatio = fast ? Math.max(0, figures.brokeredToAssets - brokered.overShareOfAssets) : 0;
  return {
    leverage: m.leverage * held(figures.leverage, c.leverage),
    pretaxReturn: m.pretaxReturn * held(figures.pretaxReturn, c.pretaxReturn),
    nonperforming: m.nonperforming * held(figures.nonperforming, c.nonperforming),
    otherRealEstate: m.otherRealEstate * held(figures.otherRealEstate, c.otherRealEstate),
    brokered: m.brokered * held(brokeredRatio, c.brokered),
    growth: m.growth * held(figures.growth ?? 0, c.growth),
    loanMix: m.loanMix * clamp(figures.loanMix, c.loanMix[0], c.loanMix[1]),
    camels: m.camels * weightedCamels(config, figures.ratings),
  };
}

/** The large bank's scorecard: each measure's score, and the total. */
function largeTerms(config: AssessmentsConfig, figures: AssessmentFigures): { readonly terms: Record<LargeMeasure, number>; readonly total: number } {
  const card = config.largeScorecard;
  const c = card.cutoffs;
  const terms: Record<LargeMeasure, number> = {
    camels: score(weightedCamels(config, figures.ratings), c.camels),
    leverage: score(figures.leverage, c.leverage),
    concentration: score(figures.concentration, c.concentration),
    coreEarnings: score(figures.pretaxReturn, c.coreEarnings),
    creditQuality: score(figures.creditQuality, c.creditQuality),
    coreDeposits: score(figures.coreDeposits, c.coreDeposits),
    liquidity: score(figures.liquidity, c.liquidity),
  };
  const a = card.assetStress;
  const f = card.fundingStress;
  const asset = a.leverage * terms.leverage + a.concentration * terms.concentration + a.coreEarnings * terms.coreEarnings + a.creditQuality * terms.creditQuality;
  const funding = f.coreDeposits * terms.coreDeposits + f.liquidity * terms.liquidity;
  return { terms, total: card.weights.camels * terms.camels + card.weights.assetStress * asset + card.weights.fundingStress * funding };
}

/** What a bank of these figures pays at a reserve ratio of the fund. */
export function priceAssessment(config: AssessmentsConfig, figures: AssessmentFigures, reserveRatio: number): AssessmentResult {
  const at = scheduleOf(config, reserveRatio);
  const schedule = config.schedules[at] as AssessmentsConfig['schedules'][number];
  const restoration = restoring(config, reserveRatio) ? config.fund.restorationAdd : 0;
  const composite = clamp(figures.ratings?.composite ?? 1, 1, 5);
  const finish = (fields: Omit<AssessmentResult, 'pricing' | 'schedule' | 'restoration' | 'total' | 'rate'>): AssessmentResult => {
    const total = (figures.dida??0)+fields.initial + fields.brokeredAdjustment - fields.unsecuredAdjustment + restoration;
    return { pricing: figures.pricing, schedule: at, restoration, ...fields, ...(figures.dida?{dida:figures.dida}:{}), total, rate: total / BPS };
  };
  if (figures.pricing === 'newSmall') {
    // A newly insured bank keeps the first schedule whatever the fund's ratio: it is not eligible for the lower ones.
    const risk = riskCategory(config, figures.category, figures.ratings);
    const initial = config.newlyInsured[risk - 1] as number;
    return finish({ riskCategory: risk, terms: {}, computed: null, bounds: [initial, initial], initial, brokeredAdjustment: risk > 1 ? brokeredAdjustment(config, figures) : 0, unsecuredAdjustment: 0 });
  }
  if (figures.pricing === 'establishedSmall') {
    const terms = smallTerms(config, figures);
    const computed = config.small.uniform + schedule.uniformShift + Object.values(terms).reduce((sum, part) => sum + part, 0);
    const bounds = schedule.established[composite - 1] as readonly [number, number];
    const initial = clamp(computed, bounds[0], bounds[1]);
    return finish({ riskCategory: 0, terms, computed, bounds, initial, brokeredAdjustment: 0, unsecuredAdjustment: unsecuredAdjustment(config, figures, initial) });
  }
  const { terms, total } = largeTerms(config, figures);
  const [low, high] = config.largeScorecard.scoreBounds;
  const [least, most] = schedule.large;
  const initial = least + (most - least) * clamp((total - low) / (high - low), 0, 1);
  // A well-capitalized bank rated 1 or 2 takes no brokered deposit adjustment.
  const sound = figures.category === 'wellCapitalized' && composite <= 2;
  return finish({ riskCategory: 0, terms, computed: total, bounds: schedule.large, initial, brokeredAdjustment: sound ? 0 : brokeredAdjustment(config, figures), unsecuredAdjustment: unsecuredAdjustment(config, figures, initial) });
}
