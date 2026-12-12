/**
 * The rule marketing is run by in Policy and Delegated modes (26_automation_and_delegation.md §2;
 * 11_customers_satisfaction_marketing.md §4.4-§4.5). Both run the simple settings: a year's budget over
 * assets and an emphasis (the player's in Policy, the house's for the bank's business model under a
 * department head).
 *
 * The ceiling: what a customer won at the margin costs, over its kind's margin a month, weighed by what is
 * spent on each target (the months it takes to pay back: 11 §4.5). While it runs over the ceiling the
 * budget in force is moved part of the way toward a share of the budget set at which it would meet it,
 * never over the budget set nor under the least share. A department head also moves each target's weight
 * in the emphasis toward where every target's customers are worth the same multiple of what they cost at
 * the margin, part of the way each month, and refreshes a channel's creative once what it has lost to
 * fatigue is worth more than a refresh.
 */
import { MARKETING_CHANNELS, MARKETING_TARGETS, type MarketingConfig, type PoliciesConfig } from '@denovo/config';
import { log, exp, pow } from '../core/dmath';
import { MONTHS_PER_YEAR } from '../core/time';

export type MarketingRule = PoliciesConfig['marketing']['house'];
type MarketingPolicy = PoliciesConfig['marketing'];

const T = MARKETING_TARGETS.length;
const C = MARKETING_CHANNELS.length;
/** What a target whose customers are worth nothing at the margin is weighed at, against the others, before the bounds. */
const WORTHLESS = 1e-3;

/** What the rule reads of the bank's marketing as the last month left it. Dollars of the month. */
export interface MarketingSignals {
  /** By target (`MARKETING_TARGETS`): last month's spend, and the customers a tenth more spent on it would have won besides. */
  readonly spend: readonly number[];
  readonly marginal: readonly number[];
  /** By target: a customer of its kind's margin a month, and what one is worth over the years it stays; null where the bank has none of them. */
  readonly margin: readonly (number | null)[];
  readonly value: readonly (number | null)[];
  /** By channel (`MARKETING_CHANNELS`): last month's spend, and the months its creative has run. */
  readonly channelSpend: readonly number[];
  readonly creativeMonths: readonly number[];
  /** What a refresh of one channel's creative costs this month. */
  readonly refreshCost: number;
}

/** The months a customer won at the margin takes to pay back what it cost, over every target spent on: a tenth more of the month's spend, over the margin a month of the customers it would win. Infinite where they would earn nothing; null where nothing was spent. */
export function marginalPayback(signals: MarketingSignals | null): number | null {
  if (!signals) return null;
  let spent = 0;
  let earned = 0;
  for (let t = 0; t < T; t++) {
    const spend = signals.spend[t] ?? 0;
    if (!(spend > 0)) continue;
    spent += spend;
    earned += (signals.marginal[t] ?? 0) * Math.max(0, signals.margin[t] ?? 0);
  }
  if (!(spent > 0)) return null;
  return earned > 0 ? (0.1 * spent) / earned : Number.POSITIVE_INFINITY;
}

/** A month's move of the share of the budget set that is spent (1: all of it), toward the share at which the payback would meet the ceiling. */
export function stepMarketingShare(policy: MarketingPolicy, rule: MarketingRule, share: number, signals: MarketingSignals | null): number {
  const payback = marginalPayback(signals);
  if (payback === null) return share;
  const ratio = Number.isFinite(payback) ? rule.paybackCeiling / Math.max(payback, 1e-9) : 0;
  const wanted = Math.min(1, Math.max(policy.leastBudget, share * (ratio > 0 ? pow(ratio, policy.elasticity) : 0)));
  return share + (wanted - share) * policy.adjustmentPerMonth;
}

/** The share in force: in steps of `budgetStep`, never under the least. */
export function shareInForce(policy: MarketingPolicy, share: number): number {
  return Math.min(1, Math.max(policy.leastBudget, Math.round(share / policy.budgetStep) * policy.budgetStep));
}

/**
 * A month's move of a department head's weights by target, against the emphasis's: each target spent on
 * moves toward the weight at which its customers would be worth, over what one costs at the margin, what
 * the spend-weighted mean of the targets' is, to the elasticity. Empty `tilt` is every target at 1.
 */
export function stepMarketingTilt(policy: MarketingPolicy, tilt: readonly number[], signals: MarketingSignals | null): number[] {
  const at = MARKETING_TARGETS.map((_, t) => tilt[t] ?? 1);
  if (!signals) return at;
  const ratio = new Float64Array(T);
  let weight = 0;
  let sum = 0;
  for (let t = 0; t < T; t++) {
    const spend = signals.spend[t] ?? 0;
    if (!(spend > 0)) continue;
    const marginal = signals.marginal[t] ?? 0;
    const value = signals.value[t] ?? 0;
    // A customer's worth over what one costs at the margin: a tenth more spent wins `marginal` customers.
    const r = marginal > 0 && value > 0 ? (value * marginal) / (0.1 * spend) : WORTHLESS;
    ratio[t] = Math.max(WORTHLESS, r);
    weight += spend;
    sum += spend * log(ratio[t] as number);
  }
  if (!(weight > 0)) return at;
  const mean = exp(sum / weight);
  const { lowest, highest } = policy.tilt;
  return at.map((value, t) => {
    if (!((signals.spend[t] ?? 0) > 0)) return value;
    const wanted = Math.min(highest, Math.max(lowest, value * pow((ratio[t] as number) / mean, policy.elasticity)));
    return value + (wanted - value) * policy.adjustmentPerMonth;
  });
}

/** The weights in force: in steps of `tilt.step`, within the bounds. */
export function tiltInForce(policy: MarketingPolicy, tilt: readonly number[]): number[] {
  const { lowest, highest, step } = policy.tilt;
  return MARKETING_TARGETS.map((_, t) => Math.min(highest, Math.max(lowest, Math.round((tilt[t] ?? 1) / step) * step)));
}

/** By channel position: those whose creative a department head refreshes this month, where a year (`worthYears`) of what fatigue takes from its response is worth more than a refresh costs. */
export function creativeToRefresh(policy: MarketingPolicy, fatigue: MarketingConfig['fatigue'], signals: MarketingSignals | null): number[] {
  if (!signals) return [];
  const out: number[] = [];
  for (let c = 0; c < C; c++) {
    const lost = Math.min(1 - fatigue.least, fatigue.perMonth * (signals.creativeMonths[c] ?? 0));
    if (lost * (signals.channelSpend[c] ?? 0) * MONTHS_PER_YEAR * policy.creative.worthYears > signals.refreshCost && signals.refreshCost > 0) out.push(c);
  }
  return out;
}
