/**
 * The rule fees are run by in Policy and Delegated modes (26_automation_and_delegation.md §2;
 * 11_customers_satisfaction_marketing.md §3). In Policy the player's schedules are kept, and each
 * quarter a family of accounts whose customers' score stands under the policy's floor has its fees
 * taken one preset lower, to None at most; once the score stands a margin over the floor they are taken
 * one preset back toward the player's own. A department head keeps the preset a bank of the bank's
 * business model opens at and flags a score that stands near the floor or under it; it does not move
 * fees itself.
 */
import type { FeeSchedule, PoliciesConfig } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { accountCharges, presetSchedule } from '../bank/fees';
import { scoreMap } from '../game/satisfaction';

export type FeeRule = PoliciesConfig['fees']['house'];

/** What the rule reads of the bank as the last month left it. */
export interface FeeSignals {
  /** By score (`SATISFACTION_SCORES`): where it stood at the last month end. */
  readonly scores: readonly number[];
  /** By family of accounts: how many presets charge less than the player's own schedule, at today's rates: how far the rule may cut. */
  readonly cheaper: readonly number[];
}

const families = new WeakMap<Catalog, { readonly scores: readonly (readonly number[])[]; readonly segment: Int32Array }>();

/** By family of accounts (`customers/fees.json`): the scores its customers are counted in (households in the retail score; small businesses in the retail, larger ones in the commercial), and the segment its charges are read for (-1 where none of its segments is the bank's). Derived once per catalog. */
export function feeFamilies(catalog: Catalog): { readonly scores: readonly (readonly number[])[]; readonly segment: Int32Array } {
  const known = families.get(catalog);
  if (known) return known;
  const map = scoreMap(catalog);
  const F = catalog.config.fees.families.length;
  const scores: number[][] = Array.from({ length: F }, () => []);
  const segment = new Int32Array(F).fill(-1);
  for (let s = 0; s < catalog.depositSegments.length; s++) {
    const f = catalog.feeFamilyOf[s] as number;
    const score = map.ofSegment[s] as number;
    if (f < 0) continue;
    if ((segment[f] as number) < 0) segment[f] = s;
    if (score >= 0 && !(scores[f] as number[]).includes(score)) (scores[f] as number[]).push(score);
  }
  for (const list of scores) list.sort((a, b) => a - b);
  const made = { scores, segment };
  families.set(catalog, made);
  return made;
}

/** Where a family's customers stand: the lowest of the scores they are counted in, and which it is; null where none is known. */
export function familyStanding(catalog: Catalog, family: number, scores: readonly number[]): { readonly score: number; readonly value: number } | null {
  let found: { score: number; value: number } | null = null;
  for (const score of feeFamilies(catalog).scores[family] ?? []) {
    const value = scores[score];
    if (value !== undefined && (found === null || value < found.value)) found = { score, value };
  }
  return found;
}

/** What an account of the family's segment pays a year on `schedule`, at `policyRate`: what schedules are ranked by. */
function charge(catalog: Catalog, family: number, schedule: FeeSchedule, policyRate: number): number {
  const s = feeFamilies(catalog).segment[family] as number;
  return s < 0 ? 0 : accountCharges(catalog, s, family, schedule, { policyRate, primary: 0, prices: 1 }).total;
}

/** The presets of a family that charge less than `schedule`, cheapest first: what the rule may cut to. */
export function cheaperPresets(catalog: Catalog, family: number, schedule: FeeSchedule, policyRate: number): number {
  const presets = catalog.config.fees.families[family]?.presets ?? [];
  const own = charge(catalog, family, schedule, policyRate);
  let count = 0;
  presets.forEach((preset) => {
    if (charge(catalog, family, preset, policyRate) < own - 1e-9) count += 1;
  });
  return count;
}

/**
 * A quarter's review: by family, how many presets under the player's own its fees run. A family whose
 * customers' lowest score stands under the floor is cut a step more, to as many steps as there are cheaper presets; one that stands `recover`
 * over it is taken a step back. Families whose score is not known keep their cut.
 */
export function stepFeeCuts(catalog: Catalog, rule: FeeRule, cuts: readonly number[], signals: FeeSignals | null, most: readonly number[]): number[] {
  const { recover } = catalog.config.policies.fees;
  return catalog.config.fees.families.map((_, f) => {
    const at = Math.min(cuts[f] ?? 0, most[f] ?? 0);
    const now = signals ? familyStanding(catalog, f, signals.scores)?.value : undefined;
    if (now === undefined) return at;
    if (now < rule.floor) return Math.min(most[f] ?? 0, at + 1);
    if (now >= rule.floor + recover) return Math.max(0, at - 1);
    return at;
  });
}

/** The schedule in force: the player's own, or the preset `cut` steps under it among the presets that charge less than it (None at most). */
export function cutSchedule(catalog: Catalog, family: number, schedule: FeeSchedule, cut: number, policyRate: number): FeeSchedule {
  if (!(cut > 0)) return { ...schedule };
  const below = cheaperPresets(catalog, family, schedule, policyRate);
  return presetSchedule(catalog, family, Math.max(0, below - cut));
}
