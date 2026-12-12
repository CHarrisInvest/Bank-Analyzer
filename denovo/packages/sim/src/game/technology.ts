/**
 * Technology (13_costs_staffing_operations.md §4; appendix B §9.3; OWNER_DECISIONS.md 7.P1): the
 * tier of each platform the bank runs on (its core, its digital banking, its loan origination
 * system), chosen by the player; what each tier does to what the bank's people can carry, to the
 * loans that close, to cross-sell, to its customers' satisfaction and to the odds of an outage or a
 * cyber incident; converting a platform to another tier, and refreshing it; platforms that age,
 * their fees and their odds of an incident rising unless refreshed; and the system upgrades a bank
 * can buy, each live some months after it is ordered.
 *
 * A conversion, a refresh and an upgrade cost once as they are ordered: software, paid for then,
 * capitalized and amortized from the month it is live, and written off if it is stopped or dropped
 * (`premises.ts`); an upgrade costs a yearly fee from then, paid with the month's other costs
 * (`operations.ts`).
 * What the platforms cost by tier is `costs/operations.json`'s; what they do, `costs/technology.json`'s.
 */
import { PLATFORM_TIERS, PLATFORMS, STAFFED_FUNCTIONS, type Platform, type PlatformTier, type TechnologyConfig } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { MONTHS_PER_YEAR } from '../core/time';
import { priceLevel } from './compliance';
import type { PlayerDecisions } from './decisions';
import { buySoftware, platformSoftware, retireSoftware, upgradeSoftware } from './premises';
import { depositAccountCount, familiesLentIn } from './staffing';
import type { Alert, GameState } from './state';

const P = PLATFORMS.length;
const F = STAFFED_FUNCTIONS.length;
const CENTS = 100;
const CORE = PLATFORMS.indexOf('core');
const DIGITAL = PLATFORMS.indexOf('digital');
const ORIGINATION = PLATFORMS.indexOf('origination');

export interface TechnologyState {
  /** By platform (`PLATFORMS`): the tier in force, its position in `PLATFORM_TIERS`. */
  tiers: Uint8Array;
  /** By platform: months since it was installed, converted or last refreshed, as the month opened. */
  ages: Int32Array;
  /** By platform: the tier it is being converted to (for a refresh, the tier in force), -1 where none; and the month it is done. */
  converting: Int32Array;
  ready: Int32Array;
  /** By platform: 1 once the player has been told it has aged. */
  told: Uint8Array;
  /** By upgrade of the config: the month it is live, -1 where it is not ordered; and 1 once it is live. */
  upgrades: Int32Array;
  live: Uint8Array;
  /** What the month's conversions, refreshes and upgrades ordered cost once, cents: software, capitalized and amortized from the month it is live (`premises.ts`). */
  due: number;
}

export function createTechnologyState(config: TechnologyConfig): TechnologyState {
  const U = config.upgrades.length;
  return {
    tiers: Uint8Array.from(PLATFORMS, (platform) => PLATFORM_TIERS.indexOf(config.opening[platform])),
    ages: new Int32Array(P),
    converting: new Int32Array(P).fill(-1),
    ready: new Int32Array(P).fill(-1),
    told: new Uint8Array(P),
    upgrades: new Int32Array(U).fill(-1),
    live: new Uint8Array(U),
    due: 0,
  };
}

export function technologyStateProblem(config: TechnologyConfig, state: TechnologyState | undefined): string | null {
  if (!state || typeof state !== 'object') return 'this save keeps no record of the bank’s technology';
  const U = config.upgrades.length;
  const sized = state.tiers instanceof Uint8Array && state.tiers.length === P && state.ages instanceof Int32Array && state.ages.length === P && state.converting instanceof Int32Array && state.converting.length === P && state.ready instanceof Int32Array && state.ready.length === P && state.told instanceof Uint8Array && state.told.length === P;
  if (!sized || !(state.upgrades instanceof Int32Array) || state.upgrades.length !== U || !(state.live instanceof Uint8Array) || state.live.length !== U) return 'this save was made with another set of platforms or upgrades';
  const valid = state.tiers.every((tier) => tier < PLATFORM_TIERS.length) && state.converting.every((tier) => tier < PLATFORM_TIERS.length) && state.ages.every((age) => age >= 0) && Number.isFinite(state.due) && state.due >= 0;
  return valid ? null : 'the bank’s record of its technology is not valid';
}

/** The tier a platform runs on. */
export function tierOf(state: TechnologyState, platform: Platform): PlatformTier {
  return PLATFORM_TIERS[state.tiers[PLATFORMS.indexOf(platform)] ?? 0] ?? 'basic';
}

const yearsPast = (config: TechnologyConfig, months: number) => Math.max(0, months - config.aging.freshMonths) / MONTHS_PER_YEAR;

/** What a platform's age multiplies its fees by. */
export function agingCost(config: TechnologyConfig, months: number): number {
  return 1 + Math.min(config.aging.costMost, config.aging.costPerYear * yearsPast(config, months));
}

/** What a platform's age multiplies the odds of its incidents by. */
export function agingHazard(config: TechnologyConfig, months: number): number {
  return Math.min(config.aging.hazardMost, 1 + config.aging.hazardPerYear * yearsPast(config, months));
}

/** What the bank's technology does this month: each a multiple of what it would be on the basic tier without upgrades. */
export interface TechnologyEffects {
  /** By function of `STAFFED_FUNCTIONS`: what its work calls for. */
  readonly staff: Float64Array;
  /** By kind of loan of the catalog: what a lender closes, and the share of approved loans that close. */
  readonly lenders: Float64Array;
  readonly through: Float64Array;
  readonly crossSell: number;
  /** The bank's pull on households' money that comes for the bank. */
  readonly retailAppeal: number;
  /** The odds of fraud; the base losses and errors. */
  readonly fraud: number;
  readonly errors: number;
  /** The noise in what marketing sees, and whether it sees its true incremental results. */
  readonly measurement: number;
  readonly incremental: boolean;
  /** The odds of an outage and of a cyber incident, by the tiers, the platforms' age and any conversion of the core or digital banking. */
  readonly outage: number;
  readonly cyber: number;
}

/** What `technologyEffects` last reckoned for a state, and what it read: read many times a month, it is reckoned again only once something it reads has moved. */
interface Remembered {
  readonly catalog: Catalog;
  readonly tiers: Uint8Array;
  readonly converting: Int32Array;
  readonly ages: Int32Array;
  readonly live: Uint8Array;
  readonly effects: TechnologyEffects;
}
const remembered = new WeakMap<TechnologyState, Remembered>();
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return a.length === b.length;
};

/** What the bank's technology does as its state stands (the arrays are shared by every caller until the state moves: read them, never write them). */
export function technologyEffects(catalog: Catalog, state: TechnologyState): TechnologyEffects {
  const known = remembered.get(state);
  if (known && known.catalog === catalog && same(known.tiers, state.tiers) && same(known.converting, state.converting) && same(known.ages, state.ages) && same(known.live, state.live)) return known.effects;
  const effects = reckonEffects(catalog, state);
  remembered.set(state, { catalog, tiers: Uint8Array.from(state.tiers), converting: Int32Array.from(state.converting), ages: Int32Array.from(state.ages), live: Uint8Array.from(state.live), effects });
  return effects;
}

function reckonEffects(catalog: Catalog, state: TechnologyState): TechnologyEffects {
  const config = catalog.config.technology;
  const staff = new Float64Array(F).fill(1);
  for (const [fn, entry] of Object.entries(config.staff)) {
    if (!entry) continue;
    const k = STAFFED_FUNCTIONS.indexOf(fn as (typeof STAFFED_FUNCTIONS)[number]);
    staff[k] = (staff[k] as number) * entry.tiers[tierOf(state, entry.platform)];
  }
  const origination = tierOf(state, 'origination');
  const lenders = new Float64Array(catalog.families.length).fill(config.lenders[origination]);
  const through = new Float64Array(catalog.families.length).fill(config.pullThrough[origination]);
  let crossSell = config.crossSell[tierOf(state, 'digital')];
  let retailAppeal = 1;
  let fraud = 1;
  let errors = 1;
  let measurement = 1;
  let incremental = false;
  config.upgrades.forEach((upgrade, u) => {
    if (!state.live[u]) return;
    const effects = upgrade.effects;
    catalog.families.forEach((family, f) => {
      lenders[f] = (lenders[f] as number) * (effects.lenders?.[family] ?? 1);
      through[f] = (through[f] as number) * (effects.pullThrough?.[family] ?? 1);
    });
    for (const [fn, value] of Object.entries(effects.staff ?? {})) {
      const k = STAFFED_FUNCTIONS.indexOf(fn as (typeof STAFFED_FUNCTIONS)[number]);
      staff[k] = (staff[k] as number) * (value ?? 1);
    }
    crossSell *= effects.crossSell ?? 1;
    retailAppeal *= effects.retailAppeal ?? 1;
    fraud *= effects.fraud ?? 1;
    errors *= effects.errors ?? 1;
    measurement *= effects.measurement ?? 1;
    incremental ||= effects.incremental === true;
  });
  const core = tierOf(state, 'core');
  const digital = tierOf(state, 'digital');
  const aged = (agingHazard(config, state.ages[CORE] as number) + agingHazard(config, state.ages[DIGITAL] as number)) / 2;
  const converting = (state.converting[CORE] as number) >= 0 || (state.converting[DIGITAL] as number) >= 0;
  return {
    staff,
    lenders,
    through,
    crossSell,
    retailAppeal,
    fraud,
    errors,
    measurement,
    incremental,
    outage: ((config.outage[core] + config.outage[digital]) / 2) * aged * (converting ? config.conversion.outage : 1),
    cyber: config.cyber[digital] * aged,
  };
}

/** By loan product of the catalog: what multiplies the share of its approved loans that close. */
export function pullThroughByProduct(catalog: Catalog, state: TechnologyState): Float64Array {
  const { through } = technologyEffects(catalog, state);
  return Float64Array.from(catalog.loans, (_, i) => through[catalog.loanFamily[i] as number] ?? 1);
}

/** What converting a platform to another tier costs once, dollars at today's prices: its fixed fee and its fee for each unit. */
export function conversionCost(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'loanOffered' | 'loanOpens'>, platform: Platform, month: number): number {
  const config = catalog.config.technology.conversion;
  const prices = priceLevel(catalog, month);
  const accounts = depositAccountCount(catalog, state, state.staff.prices);
  const entry = config[platform];
  if (platform === 'core') return (entry.fixed + entry.perUnit * accounts) * prices;
  if (platform === 'digital') return (entry.fixed + entry.perUnit * accounts * catalog.config.operations.platforms.usersPerAccount) * prices;
  const families = Math.max(1, familiesLentIn(catalog, decided).filter(Boolean).length);
  return entry.fixed * families * prices;
}

/** An upgrade's cost once, and a year, dollars at today's prices: a fixed amount at opening prices and a rate on assets. */
export function upgradeCost(catalog: Catalog, u: number, assets: number, month: number): { readonly oneTime: number; readonly yearly: number } {
  const upgrade = catalog.config.technology.upgrades[u];
  if (!upgrade) return { oneTime: 0, yearly: 0 };
  const prices = priceLevel(catalog, month);
  return { oneTime: upgrade.oneTime.fixed * prices + upgrade.oneTime.perAssets * assets, yearly: upgrade.yearly.fixed * prices + upgrade.yearly.perAssets * assets };
}

/** The months a platform's conversion takes; a refresh at the same tier a share of them. */
function conversionMonths(config: TechnologyConfig, platform: Platform, refresh: boolean): number {
  const months = config.conversion[platform].months;
  return refresh ? Math.max(1, Math.round(months * config.conversion.refresh.monthsShare)) : months;
}

/**
 * The month opens (lock decisions): a bank opens on the tiers chosen before its first month; a
 * conversion or refresh done puts its tier in force and the platform starts anew; every other platform is a month older; an upgrade whose months have passed
 * goes live. Then what the month's decisions order: a platform set to another tier is converted
 * (one already converting to another is turned to the new one, what it cost spent), one set back to
 * its tier stops converting, one named to refresh is refreshed; an upgrade ordered starts, one
 * dropped stops. What is ordered costs once, paid with the month's costs. Returns what the player
 * is told: platforms and upgrades going live, a platform grown old.
 */
export function openTechnologyMonth(catalog: Catalog, state: GameState, decided: Pick<PlayerDecisions, 'platformTiers' | 'upgrades' | 'platformRefresh' | 'loanOffered' | 'loanOpens'>, month: number): Alert[] {
  const config = catalog.config.technology;
  const tech = state.technology;
  const alerts: Alert[] = [];
  tech.due = 0;
  PLATFORMS.forEach((platform, p) => {
    if ((tech.converting[p] as number) >= 0 && (tech.ready[p] as number) <= month) {
      // The platform's software before this conversion or refresh is replaced by it.
      retireSoftware(catalog, state, platformSoftware(p), month, 'before');
      tech.tiers[p] = tech.converting[p] as number;
      tech.ages[p] = 0;
      tech.told[p] = 0;
      tech.converting[p] = -1;
      tech.ready[p] = -1;
      alerts.push({ kind: 'technologyLive', severity: 'amber', month, policy: `${platform}:${PLATFORM_TIERS[tech.tiers[p] as number] ?? 'basic'}` });
    } else if (month > 0) tech.ages[p] = (tech.ages[p] as number) + 1;
    if ((tech.ages[p] as number) >= config.aging.toldAtMonths && !tech.told[p]) {
      tech.told[p] = 1;
      alerts.push({ kind: 'platformAging', severity: 'amber', month, policy: platform, ratio: (tech.ages[p] as number) / MONTHS_PER_YEAR });
    }
  });
  config.upgrades.forEach((upgrade, u) => {
    const at = tech.upgrades[u] as number;
    if (at >= 0 && month >= at && !tech.live[u]) {
      tech.live[u] = 1;
      alerts.push({ kind: 'technologyLive', severity: 'amber', month, policy: `upgrade:${upgrade.id}` });
    }
  });
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
  // A bank opens on the platforms it chose before its first month: what putting them in costs is in its pre-opening costs.
  const opening = state.summaries.length === 0;
  PLATFORMS.forEach((platform, p) => {
    const wanted = decided.platformTiers[p] ?? (tech.tiers[p] as number);
    if (opening) {
      tech.tiers[p] = wanted;
      return;
    }
    const going = tech.converting[p] as number;
    const refresh = decided.platformRefresh.includes(p);
    if (wanted !== (tech.tiers[p] as number) && wanted !== going) {
      // One already converting to another tier is turned to this one: what it cost is written off.
      if (going >= 0) retireSoftware(catalog, state, platformSoftware(p), month, 'inProgress');
      tech.converting[p] = wanted;
      tech.ready[p] = month + conversionMonths(config, platform, false);
      const cost = Math.round(conversionCost(catalog, state, decided, platform, month) * CENTS);
      tech.due += cost;
      buySoftware(catalog, state, platformSoftware(p), cost, month, tech.ready[p] as number);
    } else if (wanted === (tech.tiers[p] as number) && going >= 0 && going !== wanted) {
      // Set back to the tier in force: the conversion stops, what it cost written off.
      retireSoftware(catalog, state, platformSoftware(p), month, 'inProgress');
      tech.converting[p] = -1;
      tech.ready[p] = -1;
    } else if (refresh && going < 0) {
      tech.converting[p] = tech.tiers[p] as number;
      tech.ready[p] = month + conversionMonths(config, platform, true);
      const cost = Math.round(conversionCost(catalog, state, decided, platform, month) * config.conversion.refresh.costShare * CENTS);
      tech.due += cost;
      buySoftware(catalog, state, platformSoftware(p), cost, month, tech.ready[p] as number);
    }
  });
  config.upgrades.forEach((upgrade, u) => {
    const ordered = decided.upgrades[u] === true;
    const at = tech.upgrades[u] as number;
    if (ordered && at < 0) {
      tech.upgrades[u] = month + upgrade.months;
      const cost = Math.round(upgradeCost(catalog, u, assets, month).oneTime * CENTS);
      tech.due += cost;
      buySoftware(catalog, state, upgradeSoftware(u), cost, month, tech.upgrades[u] as number);
    } else if (!ordered && at >= 0) {
      // Dropped: what is left of it in the books is written off.
      retireSoftware(catalog, state, upgradeSoftware(u), month, 'all');
      tech.upgrades[u] = -1;
      tech.live[u] = 0;
    }
  });
  return alerts;
}

/** What the upgrades ordered cost a month, cents: each one's yearly fee from the month it was ordered. */
export function upgradesMonth(catalog: Catalog, state: TechnologyState, assets: number, month: number): number {
  let total = 0;
  catalog.config.technology.upgrades.forEach((_, u) => {
    if ((state.upgrades[u] as number) >= 0) total += upgradeCost(catalog, u, assets, month).yearly;
  });
  return (total * CENTS) / MONTHS_PER_YEAR;
}

/** Read model for Operations > Technology and systems (19 §3). Dollars at today's prices. */
export interface TechnologyView {
  readonly platforms: readonly {
    readonly id: Platform;
    /** In force, as the player has set it for the coming month, and being converted to (null where none). */
    readonly tier: PlatformTier;
    readonly ownTier: PlatformTier;
    readonly converting: PlatformTier | null;
    /** The month a conversion or refresh is done; null where none. */
    readonly ready: number | null;
    /** Months since it was installed, converted or refreshed; what its age multiplies its fees and its odds of an incident by. */
    readonly ageMonths: number;
    readonly agingCost: number;
    readonly agingHazard: number;
    /** What converting it to each tier would cost once, and how many months it takes; a refresh at its tier. */
    readonly conversion: { readonly cost: number; readonly months: number };
    readonly refresh: { readonly cost: number; readonly months: number };
  }[];
  readonly upgrades: readonly {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    /** 'none', 'ordered' (being put in) or 'live'; and as the player has set it. */
    readonly status: 'none' | 'ordered' | 'live';
    readonly own: boolean;
    /** The month it is, or will be, live; null where not ordered. */
    readonly liveAt: number | null;
    /** What it costs once and a year at today's size; the months it takes. */
    readonly oneTime: number;
    readonly yearly: number;
    readonly months: number;
  }[];
  readonly effects: Omit<TechnologyEffects, 'staff' | 'lenders' | 'through'> & {
    readonly staff: readonly { readonly id: (typeof STAFFED_FUNCTIONS)[number]; readonly multiple: number }[];
    readonly lenders: readonly { readonly family: string; readonly closes: number; readonly pullThrough: number }[];
  };
}

export function technologyView(catalog: Catalog, state: GameState): TechnologyView {
  const config = catalog.config.technology;
  const tech = state.technology;
  const month = state.meta.monthIndex;
  const decided = state.decisions ?? state.settings;
  const assets = totalAssets(catalog, state.bank.ledger.balances) / CENTS;
  const effects = technologyEffects(catalog, tech);
  return {
    platforms: PLATFORMS.map((id, p) => {
      const converting = tech.converting[p] as number;
      const cost = conversionCost(catalog, state, decided, id, month);
      return {
        id,
        tier: PLATFORM_TIERS[tech.tiers[p] as number] ?? 'basic',
        ownTier: PLATFORM_TIERS[state.settings.platformTiers[p] ?? 0] ?? 'basic',
        converting: converting >= 0 ? (PLATFORM_TIERS[converting] ?? null) : null,
        ready: converting >= 0 ? (tech.ready[p] as number) : null,
        ageMonths: tech.ages[p] as number,
        agingCost: agingCost(config, tech.ages[p] as number),
        agingHazard: agingHazard(config, tech.ages[p] as number),
        conversion: { cost, months: conversionMonths(config, id, false) },
        refresh: { cost: cost * config.conversion.refresh.costShare, months: conversionMonths(config, id, true) },
      };
    }),
    upgrades: config.upgrades.map((upgrade, u) => {
      const at = tech.upgrades[u] as number;
      const price = upgradeCost(catalog, u, assets, month);
      return { id: upgrade.id, name: upgrade.name, description: upgrade.description, status: at < 0 ? 'none' : tech.live[u] ? 'live' : 'ordered', own: state.settings.upgrades[u] === true, liveAt: at >= 0 ? at : null, oneTime: price.oneTime, yearly: price.yearly, months: upgrade.months };
    }),
    effects: {
      ...effects,
      staff: STAFFED_FUNCTIONS.flatMap((id, k) => ((effects.staff[k] as number) !== 1 ? [{ id, multiple: effects.staff[k] as number }] : [])),
      lenders: catalog.families.map((family, f) => ({ family, closes: effects.lenders[f] as number, pullThrough: effects.through[f] as number })),
    },
  };
}

export { CORE, DIGITAL, ORIGINATION };
