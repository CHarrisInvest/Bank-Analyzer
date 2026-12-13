/**
 * Technology (13 §4): the tier of each platform, the system upgrades bought, and the platforms to
 * refresh this month. A platform set to another tier is converted over its months; a refresh is
 * queued for the coming month alone.
 *
 * Technology and the back office are a decision area (26 §1-§2; 7.P9): by hand the player's own; in
 * Policy the player's tiers and upgrades, platforms refreshed by the policy's months and the back office
 * sourced by its preference (`back-office.ts`); a department head refreshes on the house's schedule and
 * moves digital banking and loan origination up a tier, and buys an upgrade, as the bank grows into
 * them (`agents/technology-policy.ts`). Converting the core always asks (26 §4; 7.P8): its tier is the
 * player's in every mode, and a refresh the player names is theirs.
 */
import { PLATFORM_TIERS, PLATFORMS, type Platform, type PlatformTier } from '@denovo/config';
import { houseOrder, platformsToRefresh, type HouseOrder, type TechnologyRule } from '../../agents/technology-policy';
import type { ControlMode } from '@denovo/config';
import type { Catalog } from '../../bank/catalog';
import type { PlayerSettings } from './index';
import type { ControlSet } from './types';

const CORE = PLATFORMS.indexOf('core');

/** The refresh policy and outsourcing preference an area runs by: the player's in Policy, the house's when Delegated. */
export function technologyRuleOf(catalog: Catalog, mode: ControlMode, settings: Pick<PlayerSettings, 'technologyPolicy'>): TechnologyRule {
  return mode === 'policy' ? settings.technologyPolicy : catalog.config.policies.technology.house;
}

export interface TechnologySettings {
  /** By platform, in the order of `PLATFORMS`: the tier's position in `PLATFORM_TIERS`. */
  platformTiers: number[];
  /** By upgrade of `costs/technology.json`: true where it is bought. */
  upgrades: boolean[];
  /** Platforms to refresh at their tier in the coming month, by position in `PLATFORMS`. */
  platformRefresh: number[];
  /** Policy mode (26 §2): the refresh policy and the outsourcing preference. */
  technologyPolicy: TechnologyRule;
}

export interface TechnologyDecisions {
  readonly platformTiers: readonly number[];
  readonly upgrades: readonly boolean[];
  readonly platformRefresh: readonly number[];
  /** The platforms the rule refreshed this month, beside any the player named; and what a department head ordered as the bank grew (a better tier or an upgrade), if anything. */
  readonly ruledRefresh: readonly number[];
  readonly ruledTechnology: HouseOrder | null;
}

export interface TechnologyPatch {
  /** Only the platforms named change. */
  readonly platformTiers?: Partial<Readonly<Record<Platform, PlatformTier>>>;
  /** Upgrades bought (true) or dropped (false), by id. */
  readonly upgrades?: Readonly<Record<string, boolean>>;
  /** Platforms to refresh at their tier in the coming month. */
  readonly platformRefresh?: readonly Platform[];
  /** The technology policy: only what is named changes. */
  readonly technologyPolicy?: Partial<Readonly<TechnologyRule>>;
}

export const technologyControls: ControlSet<TechnologySettings, TechnologyDecisions> = {
  defaults: (catalog) => ({
    platformTiers: PLATFORMS.map((platform) => PLATFORM_TIERS.indexOf(catalog.config.technology.opening[platform])),
    upgrades: catalog.config.technology.upgrades.map(() => false),
    platformRefresh: [],
    technologyPolicy: { ...catalog.config.policies.technology.house },
  }),
  queued: ['platformRefresh'],
  patch({ catalog, patch, next, issues }) {
    const rule = patch.technologyPolicy;
    const policy = catalog.config.policies.technology;
    if (rule?.refresh !== undefined) {
      if (!policy.refresh.some((entry) => entry.id === rule.refresh)) issues.push({ control: 'technologyPolicy.refresh', code: 'unknown' });
      else next.technologyPolicy.refresh = rule.refresh;
    }
    if (rule?.sourcing !== undefined) {
      if (!policy.sourcing.some((entry) => entry.id === rule.sourcing)) issues.push({ control: 'technologyPolicy.sourcing', code: 'unknown' });
      else next.technologyPolicy.sourcing = rule.sourcing;
    }
    for (const [id, tier] of Object.entries(patch.platformTiers ?? {})) {
      const at = (PLATFORMS as readonly string[]).indexOf(id);
      const level = (PLATFORM_TIERS as readonly string[]).indexOf(tier as string);
      if (at < 0 || level < 0) issues.push({ control: `platformTiers.${id}`, code: 'unknown' });
      else next.platformTiers[at] = level;
    }
    for (const [id, bought] of Object.entries(patch.upgrades ?? {})) {
      const at = catalog.config.technology.upgrades.findIndex((entry) => entry.id === id);
      if (at < 0 || typeof bought !== 'boolean') issues.push({ control: `upgrades.${id}`, code: 'unknown' });
      else next.upgrades[at] = bought;
    }
    for (const id of patch.platformRefresh ?? []) {
      const at = (PLATFORMS as readonly string[]).indexOf(id);
      if (at < 0) issues.push({ control: `platformRefresh.${String(id)}`, code: 'unknown' });
      else if (!next.platformRefresh.includes(at)) next.platformRefresh.push(at);
    }
  },
  // By hand the player's own; in Policy the player's tiers and upgrades; a department head keeps what is in force and orders what the bank has grown into, the core as the player sets it. Either refreshes by its months.
  decide: ({ catalog, settings, technology: signals }) => {
    const mode = settings.modes.technology;
    const queued = [...settings.platformRefresh].sort((a, b) => a - b);
    if (mode === 'manual') return { platformTiers: [...settings.platformTiers], upgrades: [...settings.upgrades], platformRefresh: queued, ruledRefresh: [], ruledTechnology: null };
    const policy = catalog.config.policies.technology;
    // A platform set to another tier this month is converted, not refreshed.
    const inForce = (p: number) => (signals ? ((signals.converting[p] ?? -1) >= 0 ? (signals.converting[p] as number) : (signals.tiers[p] ?? 0)) : (settings.platformTiers[p] ?? 0));
    const refreshing = (tiers: readonly number[]) => platformsToRefresh(policy, technologyRuleOf(catalog, mode, settings), signals, queued).filter((p) => tiers[p] === inForce(p));
    if (mode === 'policy') {
      const ruledRefresh = refreshing(settings.platformTiers);
      return { platformTiers: [...settings.platformTiers], upgrades: [...settings.upgrades], platformRefresh: [...queued, ...ruledRefresh].sort((a, b) => a - b), ruledRefresh, ruledTechnology: null };
    }
    // A department head keeps the tier each platform runs on or is being converted to, and every upgrade ordered; the core's tier is the player's.
    const tiers = PLATFORMS.map((_, p) => (p === CORE ? (settings.platformTiers[p] ?? 0) : inForce(p)));
    const upgrades = catalog.config.technology.upgrades.map((_, u) => (signals ? signals.upgrades[u] === true : settings.upgrades[u] === true));
    const ruledRefresh = refreshing(tiers);
    const platformRefresh = [...queued, ...ruledRefresh].sort((a, b) => a - b);
    // One new thing a month, and none while a refresh begins.
    const order = platformRefresh.length > 0 ? null : houseOrder(policy, catalog.config.technology, signals, tiers);
    if (order?.kind === 'tier') tiers[order.at] = order.tier;
    if (order?.kind === 'upgrade') upgrades[order.at] = true;
    return { platformTiers: tiers, upgrades, platformRefresh, ruledRefresh, ruledTechnology: order };
  },
  // What a department head ordered as the bank grew and the platforms the rule refreshed are the rule's, with what they turned on; the core's tier and a refresh the player named are the player's in every mode; any other change is the player's own, or the rule's in the month it took charge.
  changes({ catalog, previous, next, digest, changes, handed, own }) {
    const mode = next.modes.technology;
    const order = mode === 'delegated' && previous.modes.technology === 'delegated' ? next.ruledTechnology : null;
    const assets = digest?.signals?.technology?.assets;
    const grown = (size: number) => ({ code: 'bankGrown' as const, ...(assets !== undefined ? { value: Math.round(assets * 100) } : {}), limit: Math.round(size * 100) });
    PLATFORMS.forEach((platform, p) => {
      const control = `technology.tier.${platform}`;
      const from = PLATFORM_TIERS[previous.platformTiers[p] ?? 0] ?? 'basic';
      const to = PLATFORM_TIERS[next.platformTiers[p] ?? 0] ?? 'basic';
      if (p === CORE) own('technology', control, from, to, 'text');
      else if (order?.kind === 'tier' && order.at === p && from !== to) changes.push({ month: next.month, area: 'technology', mode, kind: 'setting', control, from, to, unit: 'text', reason: grown(order.size) });
      else handed('technology', control, from, to, 'text');
    });
    catalog.config.technology.upgrades.forEach((upgrade, u) => {
      const control = `technology.upgrade.${upgrade.id}`;
      const from = previous.upgrades[u] === true;
      const to = next.upgrades[u] === true;
      if (order?.kind === 'upgrade' && order.at === u && from !== to) changes.push({ month: next.month, area: 'technology', mode, kind: 'setting', control, from, to, unit: 'flag', reason: grown(order.size) });
      else handed('technology', control, from, to, 'flag');
    });
    const ages = digest?.signals?.technology?.ages ?? null;
    for (const p of next.platformRefresh) {
      const control = `technology.refresh.${PLATFORMS[p] ?? 'core'}`;
      if (next.ruledRefresh.includes(p) && mode !== 'manual') changes.push({ month: next.month, area: 'technology', mode, kind: 'setting', control, from: false, to: true, unit: 'flag', reason: { code: 'platformAged', ...(ages ? { value: (ages[p] ?? 0) + 1 } : {}), ...(digest?.refreshMonths !== undefined && digest.refreshMonths !== null ? { limit: digest.refreshMonths } : {}) } });
      else own('technology', control, false, true, 'flag');
    }
  },
  // Taking technology back by hand starts from the tiers and upgrades in force, where the patch does not say otherwise (26 §1: no reset).
  takeBack({ catalog, patch, settings, last, taken }) {
    if (!taken('technology')) return;
    PLATFORMS.forEach((platform, p) => {
      if (patch.platformTiers?.[platform] === undefined) settings.platformTiers[p] = last.platformTiers[p] ?? 0;
    });
    catalog.config.technology.upgrades.forEach((upgrade, u) => {
      if (patch.upgrades?.[upgrade.id] === undefined) settings.upgrades[u] = last.upgrades[u] === true;
    });
  },
};
