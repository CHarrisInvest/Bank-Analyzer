/**
 * The rule technology and the back office are run by in Policy and Delegated modes
 * (26_automation_and_delegation.md §2; 13_costs_staffing_operations.md §3-§4). Converting the core to
 * another tier always asks (26 §4; OWNER_DECISIONS.md 7.P8): its tier is the player's in every mode. A
 * refresh at the tier in force renews the vendor and is no conversion.
 *
 * In Policy the tiers and upgrades are the player's; platforms are refreshed by the policy's months (never,
 * at seven years, at five), and the back office is bought, run in-house where the bank would do it as well
 * as a vendor, or as the player sets it. A department head refreshes on the house's schedule, sources the
 * back office by quality, moves digital banking and loan origination up a tier and buys an upgrade once the
 * bank is past the size named for it: one a month, while the bank has earned money over the last twelve
 * months and no platform is being converted, and an upgrade that makes lenders close more only where the
 * bank lends in what it speeds.
 */
import { BACK_OFFICE_FUNCTIONS, PLATFORMS, SOURCINGS, type LoanFamily, type PoliciesConfig, type TechnologyConfig } from '@denovo/config';

export type TechnologyRule = PoliciesConfig['technology']['house'];
type TechnologyPolicy = PoliciesConfig['technology'];

/** What the rule reads of the bank's technology as the last month left it. */
export interface TechnologySignals {
  /** By platform (`PLATFORMS`): months since it was put in or last refreshed, the tier in force, and the tier it is being converted or refreshed to (-1 where none). */
  readonly ages: readonly number[];
  readonly tiers: readonly number[];
  readonly converting: readonly number[];
  /** By upgrade of the config: true where it is ordered or live. */
  readonly upgrades: readonly boolean[];
  /** The bank's assets, dollars of its opening; its net income over the last twelve months, cents (null before it has had twelve); the kinds of loan it lends in. */
  readonly assets: number;
  readonly yearIncome: number | null;
  readonly lendsIn: readonly LoanFamily[];
  /** By back-office function (`BACK_OFFICE_FUNCTIONS`): how it is sourced in force (`SOURCINGS`), how well the bank would do it in-house at its size, and a vendor's quality. */
  readonly sourcing: readonly number[];
  readonly inHouse: readonly number[];
  readonly vendor: readonly number[];
}

const IN_HOUSE = SOURCINGS.indexOf('inHouse');
const OUTSOURCED = SOURCINGS.indexOf('outsourced');
const DIGITAL = PLATFORMS.indexOf('digital');
const ORIGINATION = PLATFORMS.indexOf('origination');

/** The months a refresh policy refreshes at; null for never. */
export function refreshMonths(policy: TechnologyPolicy, rule: TechnologyRule): number | null {
  return policy.refresh.find((entry) => entry.id === rule.refresh)?.months ?? null;
}

/** By platform position: those the rule refreshes this month, old enough by its policy and not being converted. `queued` are those the player named. */
export function platformsToRefresh(policy: TechnologyPolicy, rule: TechnologyRule, signals: TechnologySignals | null, queued: readonly number[]): number[] {
  const months = refreshMonths(policy, rule);
  if (!signals || months === null) return [];
  const out: number[] = [];
  PLATFORMS.forEach((_, p) => {
    // The month opens a month older than the last left it.
    if ((signals.converting[p] ?? -1) < 0 && (signals.ages[p] ?? 0) + 1 >= months && !queued.includes(p)) out.push(p);
  });
  return out;
}

/** By back-office function: its sourcing by the rule's preference. `own` is the player's, kept where the preference is theirs. */
export function sourcingFor(policy: TechnologyPolicy, rule: TechnologyRule, signals: TechnologySignals | null, own: readonly number[]): number[] {
  if (rule.sourcing === 'asSet') return [...own];
  if (rule.sourcing === 'outsource' || !signals) return BACK_OFFICE_FUNCTIONS.map((_, f) => (rule.sourcing === 'outsource' ? OUTSOURCED : (own[f] ?? OUTSOURCED)));
  return BACK_OFFICE_FUNCTIONS.map((_, f) => {
    const inHouse = signals.inHouse[f] ?? 0;
    const vendor = signals.vendor[f] ?? 1;
    // A function stays as it is until the bank would do it better or worse than a vendor by the margin.
    if ((signals.sourcing[f] ?? OUTSOURCED) === IN_HOUSE) return inHouse < vendor - policy.qualityMargin ? OUTSOURCED : IN_HOUSE;
    return inHouse >= vendor + policy.qualityMargin ? IN_HOUSE : OUTSOURCED;
  });
}

/** What a department head orders this month: at most one new thing, a better tier of digital banking or loan origination or an upgrade, the one named for the smallest size the bank has passed. */
export interface HouseOrder {
  readonly kind: 'tier' | 'upgrade';
  /** The platform's position, or the upgrade's in the config. */
  readonly at: number;
  /** The tier it is moved to (a tier), and the size named for it, dollars of the opening. */
  readonly tier: number;
  readonly size: number;
}

/** The tier the house runs a platform on at the bank's size: digital banking and loan origination only. */
export function houseTier(policy: TechnologyPolicy, platform: number, assets: number): number {
  const sizes = platform === DIGITAL ? policy.tiers.digital : platform === ORIGINATION ? policy.tiers.origination : null;
  if (!sizes) return 0;
  return assets >= sizes.premium ? 2 : assets >= sizes.standard ? 1 : 0;
}

/**
 * A department head's order for the month, if any: while the bank has earned money over the last twelve
 * months and no platform is being converted, the first by size of what the bank has outgrown. `wanted`
 * is the tier each platform is set to before the order.
 */
export function houseOrder(policy: TechnologyPolicy, technology: TechnologyConfig, signals: TechnologySignals | null, wanted: readonly number[]): HouseOrder | null {
  if (!signals || signals.yearIncome === null || !(signals.yearIncome > 0)) return null;
  if (signals.converting.some((tier) => tier >= 0)) return null;
  const choices: HouseOrder[] = [];
  for (const p of [DIGITAL, ORIGINATION]) {
    const tier = houseTier(policy, p, signals.assets);
    const sizes = p === DIGITAL ? policy.tiers.digital : policy.tiers.origination;
    // Loan origination is for a bank that lends.
    if (p === ORIGINATION && signals.lendsIn.length === 0) continue;
    if (tier > (wanted[p] ?? 0)) choices.push({ kind: 'tier', at: p, tier: (wanted[p] ?? 0) + 1, size: (wanted[p] ?? 0) + 1 >= 2 ? sizes.premium : sizes.standard });
  }
  technology.upgrades.forEach((upgrade, u) => {
    const size = policy.upgrades[upgrade.id];
    if (size === undefined || signals.upgrades[u] || signals.assets < size) return;
    // An upgrade that makes lenders close more is for a bank that lends in what it speeds.
    const speeds = Object.keys(upgrade.effects.lenders ?? {});
    if (speeds.length > 0 && !speeds.some((family) => signals.lendsIn.includes(family as LoanFamily))) return;
    choices.push({ kind: 'upgrade', at: u, tier: 0, size });
  });
  if (choices.length === 0) return null;
  // The smallest size first; a tier before an upgrade of the same size.
  choices.sort((a, b) => a.size - b.size || (a.kind === b.kind ? a.at - b.at : a.kind === 'tier' ? -1 : 1));
  return choices[0] ?? null;
}
