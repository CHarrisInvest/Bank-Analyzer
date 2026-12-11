/**
 * Technology (13 §4): the tier of each platform, the system upgrades bought, and the platforms to
 * refresh this month. The player's own in every mode until technology and the back office become
 * a decision area of their own (Phase 7 stage 9; 7.P9), when converting the core will still always
 * ask (26 §4; 7.P8). A platform set to another tier is converted over its months; a refresh is
 * queued for the coming month alone.
 */
import { PLATFORM_TIERS, PLATFORMS, type Platform, type PlatformTier } from '@denovo/config';
import type { ControlSet } from './types';

export interface TechnologySettings {
  /** By platform, in the order of `PLATFORMS`: the tier's position in `PLATFORM_TIERS`. */
  platformTiers: number[];
  /** By upgrade of `costs/technology.json`: true where it is bought. */
  upgrades: boolean[];
  /** Platforms to refresh at their tier in the coming month, by position in `PLATFORMS`. */
  platformRefresh: number[];
}

export interface TechnologyDecisions {
  readonly platformTiers: readonly number[];
  readonly upgrades: readonly boolean[];
  readonly platformRefresh: readonly number[];
}

export interface TechnologyPatch {
  /** Only the platforms named change. */
  readonly platformTiers?: Partial<Readonly<Record<Platform, PlatformTier>>>;
  /** Upgrades bought (true) or dropped (false), by id. */
  readonly upgrades?: Readonly<Record<string, boolean>>;
  /** Platforms to refresh at their tier in the coming month. */
  readonly platformRefresh?: readonly Platform[];
}

export const technologyControls: ControlSet<TechnologySettings, TechnologyDecisions> = {
  defaults: (catalog) => ({
    platformTiers: PLATFORMS.map((platform) => PLATFORM_TIERS.indexOf(catalog.config.technology.opening[platform])),
    upgrades: catalog.config.technology.upgrades.map(() => false),
    platformRefresh: [],
  }),
  queued: ['platformRefresh'],
  patch({ catalog, patch, next, issues }) {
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
  decide: ({ settings }) => ({ platformTiers: [...settings.platformTiers], upgrades: [...settings.upgrades], platformRefresh: [...settings.platformRefresh].sort((a, b) => a - b) }),
  changes({ catalog, previous, next, setting }) {
    PLATFORMS.forEach((platform, p) => setting('corporate', `technology.tier.${platform}`, PLATFORM_TIERS[previous.platformTiers[p] ?? 0] ?? 'basic', PLATFORM_TIERS[next.platformTiers[p] ?? 0] ?? 'basic', 'text'));
    catalog.config.technology.upgrades.forEach((upgrade, u) => setting('corporate', `technology.upgrade.${upgrade.id}`, previous.upgrades[u] === true, next.upgrades[u] === true, 'flag'));
    for (const p of next.platformRefresh) setting('corporate', `technology.refresh.${PLATFORMS[p] ?? 'core'}`, false, true, 'flag');
  },
};
