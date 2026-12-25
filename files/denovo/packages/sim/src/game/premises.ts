/**
 * The bank's premises (13_costs_staffing_operations.md §6, §7; 05_markets_and_geography.md §9;
 * 21_new_game_and_onboarding.md §6): its offices one by one, how each is had (leased, or bought or
 * built and owned), when it opened and was last remodelled, and the books of what it owns: land,
 * buildings and fit-outs at cost and depreciated, and software capitalized and amortized.
 *
 * An office's fit-out, and a building bought or built, are capitalized when the bank commits to
 * them (a branch once the regulator approves it) and depreciated from the month the office opens;
 * land is not depreciated. A conversion or an upgrade of the platforms is software, amortized from
 * the month it is live. The bank's counts of offices in each county, and what its offices are
 * worth to customers there as they age, are read into its place in the county markets (`Guest`)
 * whenever they change and as each month opens.
 *
 * Amounts are integer cents; a cost at opening prices is moved by `priceLevel` to the month it
 * is spent in.
 */
import { BRANCH_KINDS, OFFICE_KINDS, PLATFORMS, PLATFORM_TIERS, type OfficeKind, type OfficesConfig, type Tenure } from '@denovo/config';
import { credit, debit, openPeriod, post, type PostingLine } from '../accounting/ledger';
import type { Catalog } from '../bank/catalog';
import { pow } from '../core/dmath';
import { cents, roundHalfAway } from '../core/money';
import { MONTHS_PER_YEAR } from '../core/time';
import type { Guest } from '../markets/guest';
import type { MarketAssets } from '../markets/model';
import { priceLevel } from './compliance';
import { spaceIndex } from './operations';
import { shutOffices } from '../shocks/offices';
import type { GameState } from './state';

/** The owner of a fixed asset that is not an office's: the head office's space; a platform's software (its conversions and refreshes) and an upgrade's. */
export const HEAD_OFFICE = -1;
export const platformSoftware = (platform: number): number => -(100 + platform);
export const upgradeSoftware = (upgrade: number): number => -(200 + upgrade);
export const ASSET_KINDS = ['land', 'building', 'fitOut', 'software'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/** One of the bank's offices, open or under notice. */
export interface Office {
  readonly id: number;
  /** Position of its county among the counties of the market data; -1 in a game without them (the bank's one office). */
  readonly county: number;
  kind: OfficeKind;
  /** Leased, or owned (bought or built). */
  tenure: 'lease' | 'own';
  readonly opened: number;
  /** The month its lease is next renewed, for as long again; -1 where it is owned. */
  leaseEnds: number;
  /** The month it opened or was last remodelled or moved: what it is worth to customers ages from here. */
  freshened: number;
  /** A remodel under way: the month it is done; -1 where none. */
  remodelDone: number;
  /** The month it closes, its notice given; -1 where none. */
  closes: number;
  /** The main office (the first branch): it may be moved and remodelled, never closed or sold. */
  readonly main: boolean;
  /** A first branch being built: the month it is done, the bank working from a modular building beside it until then; -1 where none. */
  modularUntil: number;
}

/** A fixed asset: whose it is (an office's id, `HEAD_OFFICE` or `SOFTWARE`), what it is, its cost and depreciation so far, cents. */
export interface FixedAsset {
  readonly owner: number;
  readonly kind: AssetKind;
  readonly cost: number;
  accumulated: number;
  /** Months it is depreciated over; 0 for land. */
  readonly life: number;
  /** The month its depreciation begins: the month its office opens or its software is live. */
  readonly from: number;
  /** The month it was bought, for what prices have done to it since. */
  readonly bought: number;
}

/** An office closed, sold, moved or converted, for the record. Dollars. */
export interface PastOffice {
  readonly id: number;
  readonly county: number;
  readonly kind: OfficeKind;
  readonly month: number;
  readonly how: 'closed' | 'sold' | 'relocated' | 'converted';
  /** Its deposits as it went (dollars), and what was gained or lost on its premises and, sold, its deposits' premium. */
  readonly deposits: number;
  readonly gain: number;
}

/** What the month did to the bank's premises, cents. */
export interface PremisesMonth {
  /** Spent on land, buildings, fit-outs and software, capitalized. */
  spent: number;
  depreciation: number;
  amortization: number;
  /** Leases bought out on closing (expensed), and what was gained and lost on what was sold or written off, deposit premiums among it. */
  buyouts: number;
  gains: number;
  premiums: number;
  /** Deposits handed to the buyers of branches sold, and lost with branches closed, dollars. */
  sold: number;
  lost: number;
}

export interface PremisesState {
  /** The next office's id. */
  nextId: number;
  /** Offices open (and those under notice), by id. */
  offices: Office[];
  assets: FixedAsset[];
  past: PastOffice[];
  month: PremisesMonth;
}

export const emptyPremisesMonth = (): PremisesMonth => ({ spent: 0, depreciation: 0, amortization: 0, buyouts: 0, gains: 0, premiums: 0, sold: 0, lost: 0 });

export function createPremisesState(): PremisesState {
  return { nextId: 0, offices: [], assets: [], past: [], month: emptyPremisesMonth() };
}

const KINDS: readonly string[] = OFFICE_KINDS;
const whole = (value: unknown): boolean => Number.isInteger(value);
const money = (value: unknown): boolean => typeof value === 'number' && Number.isSafeInteger(value);

export function premisesStateProblem(state: PremisesState | undefined): string | null {
  if (!state || typeof state !== 'object' || !Array.isArray(state.offices) || !Array.isArray(state.assets) || !Array.isArray(state.past)) return 'this save keeps no record of the bank’s offices and what it owns';
  const offices = state.offices.every((office) => whole(office?.id) && whole(office.county) && KINDS.includes(office.kind) && (office.tenure === 'lease' || office.tenure === 'own') && [office.opened, office.leaseEnds, office.freshened, office.remodelDone, office.closes, office.modularUntil].every(whole) && typeof office.main === 'boolean');
  const assets = state.assets.every((asset) => whole(asset?.owner) && (ASSET_KINDS as readonly string[]).includes(asset.kind) && money(asset.cost) && money(asset.accumulated) && asset.accumulated >= 0 && asset.accumulated <= asset.cost && whole(asset.life) && asset.life >= 0 && whole(asset.from) && whole(asset.bought));
  const past = state.past.every((entry) => whole(entry?.id) && KINDS.includes(entry.kind) && whole(entry.month) && Number.isFinite(entry.deposits) && Number.isFinite(entry.gain));
  const month = state.month && Object.values(state.month).every((value) => typeof value === 'number' && Number.isFinite(value));
  if (!offices || !assets || !past || !month || !whole(state.nextId)) return 'the bank’s record of its offices is not valid';
  return null;
}

/** A county's cost of building against the nation's: its price parity for housing to the config's exponent, within its bounds; 1 where the game has no county figures. */
export function constructionIndex(config: OfficesConfig, assets: MarketAssets | null, county: number | null): number {
  const housing = assets?.housing;
  if (!housing || county === null || county < 0) return 1;
  const parity = housing[county] as number;
  if (!(parity > 0) || !Number.isFinite(parity)) return 1;
  const { exponent, lowest, highest } = config.construction;
  return Math.min(highest, Math.max(lowest, pow(parity, exponent)));
}

/** What having an office of a kind one way costs once, dollars at the month's prices: its fit-out, and the building and land bought or built. Null where the kind cannot be had that way. */
export function officeOutlay(catalog: Catalog, assets: MarketAssets | null, county: number | null, kind: OfficeKind, tenure: Tenure, month: number): { readonly fitOut: number; readonly building: number; readonly land: number; readonly leadMonths: number } | null {
  const entry = catalog.config.offices.kinds[kind].tenures[tenure];
  if (!entry) return null;
  const prices = priceLevel(catalog, month);
  const fitOut = entry.fitOut * constructionIndex(catalog.config.offices, assets, county) * prices;
  const property = (entry.property ?? 0) * spaceIndex(catalog.config.operations, assets, county) * prices;
  const land = property * (entry.landShare ?? 0);
  return { fitOut, building: property - land, land, leadMonths: entry.leadMonths };
}

/** The ways an office of a kind may be had. */
export function tenuresOf(config: OfficesConfig, kind: OfficeKind): Tenure[] {
  return (['lease', 'buy', 'build'] as const).filter((way) => config.kinds[kind].tenures[way] !== undefined);
}

/** Adds what is bought for an office (or the head office) to the register, cents; returns what was spent. A fit-out in leased space is depreciated over the lease, where that is shorter than its life. */
export function capitalize(config: OfficesConfig, premises: PremisesState, owner: number, outlay: { readonly fitOut: number; readonly building: number; readonly land: number }, month: number, from: number, leaseMonths = 0): number {
  const add = (kind: AssetKind, dollars: number, life: number): number => {
    const cost = Math.max(0, roundHalfAway(dollars * 100));
    if (cost > 0) premises.assets.push({ owner, kind, cost, accumulated: 0, life, from, bought: month });
    return cost;
  };
  const fitOutLife = leaseMonths > 0 ? Math.min(config.lives.fitOut, leaseMonths) : config.lives.fitOut;
  return add('land', outlay.land, 0) + add('building', outlay.building, config.lives.building) + add('fitOut', outlay.fitOut, fitOutLife);
}

/** What an asset is depreciated by in a month, cents: straight line from the month it is in service until it is fully depreciated. */
export function depreciationIn(asset: FixedAsset, month: number): number {
  if (asset.life <= 0 || month < asset.from || asset.accumulated >= asset.cost) return 0;
  return Math.min(asset.cost - asset.accumulated, Math.max(1, roundHalfAway(asset.cost / asset.life)));
}

/** An asset's value in the books, cents. */
export const netBook = (asset: FixedAsset): number => asset.cost - asset.accumulated;

/** What an office is worth to its customers as it ages, against new (1): it holds for the config's years after it opened or was last remodelled, then falls to its lowest. */
export function conditionOf(config: OfficesConfig, office: Office, month: number): number {
  const age = (month - office.freshened) / MONTHS_PER_YEAR;
  const { fromYears, perYear, lowest } = config.condition;
  return age <= fromYears ? 1 : Math.max(lowest, 1 - perYear * (age - fromYears));
}

/** True for an office that takes deposits at a counter (a branch, in a store or limited). */
export const takesDeposits = (kind: OfficeKind): boolean => BRANCH_KINDS.includes(kind);

/** The bank's offices counted: full-service branches; in-store and limited offices; loan production offices; ATM sites; and the branches' people's work, a full-service branch 1 and the others their share. */
export interface OfficeCounts {
  readonly branches: number;
  readonly limited: number;
  readonly loanOffices: number;
  readonly atms: number;
  readonly staffed: number;
}

export function officeCounts(catalog: Catalog, state: Pick<GameState, 'premises'>, county?: number): OfficeCounts {
  let branches = 0;
  let limited = 0;
  let loanOffices = 0;
  let atms = 0;
  let staffed = 0;
  for (const office of state.premises.offices) {
    if (county !== undefined && office.county !== county) continue;
    if (office.kind === 'branch') branches += 1;
    else if (office.kind === 'lpo') loanOffices += 1;
    else if (office.kind === 'atm') atms += 1;
    else limited += 1;
    staffed += catalog.config.offices.kinds[office.kind].staffShare;
  }
  return { branches, limited, loanOffices, atms, staffed };
}

/**
 * The bank's place in its counties follows its offices: each county's full-service branches, its
 * in-store and limited offices and its loan production offices, and what its offices that take
 * deposits are worth to customers as they age, weighed as convenience weighs them (a limited office
 * at the entrant's weight). An office a storm has shut is worth nothing while it is. Called whenever an
 * office opens, closes or moves, as each month opens, and again where a storm strikes in it.
 */
export function syncGuest(catalog: Catalog, state: Pick<GameState, 'premises' | 'franchise' | 'shocks'>, month: number): void {
  const guest = state.franchise;
  if (!guest) return;
  const weight = catalog.config.marketDynamics.entrant.limitedOfficeWeight;
  const K = guest.counties.length;
  const worth = new Float64Array(K);
  const weights = new Float64Array(K);
  for (let k = 0; k < K; k++) {
    guest.branches[k] = 0;
    guest.loanOffices[k] = 0;
    guest.limited[k] = 0;
  }
  const shut = shutOffices(catalog.config.shocks, state, month);
  /** By county: loan production offices that are open, for a county with no other kind. */
  const lending = new Float64Array(K);
  for (const office of state.premises.offices) {
    const k = guest.counties.indexOf(office.county);
    if (k < 0) continue;
    if (office.kind === 'lpo' && !shut.has(office.id)) lending[k] = (lending[k] as number) + 1;
    if (office.kind === 'branch') guest.branches[k] = (guest.branches[k] as number) + 1;
    else if (office.kind === 'lpo') guest.loanOffices[k] = (guest.loanOffices[k] as number) + 1;
    else if (office.kind !== 'atm') guest.limited[k] = (guest.limited[k] as number) + 1;
    if (!takesDeposits(office.kind)) continue;
    const w = office.kind === 'branch' ? 1 : weight;
    weights[k] = (weights[k] as number) + w;
    if (!shut.has(office.id)) worth[k] = (worth[k] as number) + w * conditionOf(catalog.config.offices, office, month);
  }
  for (let k = 0; k < K; k++) guest.condition[k] = (weights[k] as number) > 0 ? (worth[k] as number) / (weights[k] as number) : (guest.loanOffices[k] as number) > 0 ? (lending[k] as number) / (guest.loanOffices[k] as number) : 1;
}

/** What a county's offices that take deposits are worth to customers as they have aged, whether or not a storm has shut them (as `depositOffices` counts them). */
export function openWorth(catalog: Catalog, state: Pick<GameState, 'premises'>, county: number, month: number): number {
  const { limitedOfficeWeight } = catalog.config.marketDynamics.entrant;
  return state.premises.offices.reduce((sum, office) => sum + (office.county === county && takesDeposits(office.kind) ? (office.kind === 'branch' ? 1 : limitedOfficeWeight) * conditionOf(catalog.config.offices, office, month) : 0), 0);
}

/** Opens an office: its record, kept in the order of ids. Its county is among the bank's already, from the month it was decided. */
export function addOffice(catalog: Catalog, premises: PremisesState, office: Omit<Office, 'leaseEnds' | 'freshened' | 'remodelDone' | 'closes' | 'modularUntil'> & Partial<Pick<Office, 'modularUntil'>>, month: number): Office {
  const record: Office = { ...office, leaseEnds: office.tenure === 'lease' ? month + catalog.config.offices.leaseMonths : -1, freshened: month, remodelDone: -1, closes: -1, modularUntil: office.modularUntil ?? -1 };
  const at = premises.offices.findIndex((other) => other.id > record.id);
  premises.offices.splice(at < 0 ? premises.offices.length : at, 0, record);
  return record;
}

/** What digital banking at its tier takes off what a closed branch's customers do: a step for each tier above basic. */
export function digitalSteps(state: Pick<GameState, 'technology'>): number {
  const tier = state.technology.tiers[PLATFORMS.indexOf('digital')] ?? 0;
  return Math.min(PLATFORM_TIERS.length - 1, tier);
}

/**
 * What the month's office actions hand the markets (`MonthWork.premises`, never the state): the
 * deposits of offices closed or moved whose customers go to the county's other holders, and the
 * deposits of branches sold, to their buyers, each by county (among all of the data's) and segment,
 * dollars.
 */
export interface PremisesWork {
  leaving: { readonly county: number; readonly amounts: Float64Array }[];
  sold: { readonly county: number; readonly bank: number; readonly amounts: Float64Array }[];
}

export function createPremisesWork(): PremisesWork {
  return { leaving: [], sold: [] };
}

/** What leaves by the bank's position among its counties × segment, as the clearing reads it; undefined where nothing does. */
export function leavingByPosition(guest: Guest | null, work: PremisesWork, segments: number): Float64Array | undefined {
  if (!guest || work.leaving.length === 0) return undefined;
  const out = new Float64Array(guest.counties.length * segments);
  for (const entry of work.leaving) {
    const k = guest.counties.indexOf(entry.county);
    if (k < 0) continue;
    for (let s = 0; s < segments; s++) out[k * segments + s] = (out[k * segments + s] as number) + (entry.amounts[s] as number);
  }
  return out;
}

/** Software bought (a conversion, a refresh, an upgrade), cents: capitalized and paid for now, amortized from the month it is live. */
export function buySoftware(catalog: Catalog, state: Pick<GameState, 'premises' | 'bank'>, owner: number, amount: number, month: number, from: number): void {
  const cost = Math.max(0, Math.round(amount));
  if (cost <= 0) return;
  state.premises.assets.push({ owner, kind: 'software', cost, accumulated: 0, life: catalog.config.offices.lives.software, from, bought: month });
  state.premises.month.spent += cost;
  post(catalog.chart, state.bank.ledger, { period: openPeriod(state.bank.ledger), phase: 'lockDecisions', source: 'software.bought', lines: [debit(catalog.roles.softwareCost, cents(cost)), credit(catalog.roles.cash, cents(cost))] });
}

/**
 * Software retired, its value in the books written off to data processing: `inProgress` what is
 * not live yet (a conversion stopped or turned to another tier, an upgrade dropped before it was),
 * `before` what was live before `month` (a platform converted or refreshed anew), or `all`.
 */
export function retireSoftware(catalog: Catalog, state: Pick<GameState, 'premises' | 'bank'>, owner: number, month: number, which: 'inProgress' | 'before' | 'all'): void {
  let cost = 0;
  let accumulated = 0;
  state.premises.assets = state.premises.assets.filter((asset) => {
    const goes = asset.owner === owner && (which === 'all' || (which === 'inProgress' ? asset.from > month : asset.from < month));
    if (!goes) return true;
    cost += asset.cost;
    accumulated += asset.accumulated;
    return false;
  });
  if (cost <= 0) return;
  const lines: PostingLine[] = [];
  if (cost > accumulated) lines.push(debit(catalog.roles.amortizationExpense, cents(cost - accumulated)));
  if (accumulated > 0) lines.push(debit(catalog.roles.accumulatedAmortization, cents(accumulated)));
  lines.push(credit(catalog.roles.softwareCost, cents(cost)));
  post(catalog.chart, state.bank.ledger, { period: openPeriod(state.bank.ledger), phase: 'lockDecisions', source: 'software.retired', lines });
}

/** The month opens (lock decisions): remodels done freshen their offices, a first branch being built is done, leases at the end of their term are renewed for as long again. */
export function tendOffices(catalog: Catalog, state: Pick<GameState, 'premises'>, month: number): void {
  for (const office of state.premises.offices) {
    if (office.remodelDone >= 0 && office.remodelDone <= month) {
      office.remodelDone = -1;
      office.freshened = month;
    }
    if (office.modularUntil >= 0 && office.modularUntil <= month) office.modularUntil = -1;
    if (office.tenure === 'lease' && office.leaseEnds >= 0 && office.leaseEnds <= month) office.leaseEnds += catalog.config.offices.leaseMonths;
  }
}

/** The bank's ATM sites in a county. */
export function atmSites(state: Pick<GameState, 'premises'>, county: number): number {
  let sites = 0;
  for (const office of state.premises.offices) if (office.kind === 'atm' && office.county === county) sites += 1;
  return sites;
}
