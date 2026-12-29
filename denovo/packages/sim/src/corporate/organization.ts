/** 06 §1, 15 §1, 21. Stable entity IDs within a game, independent of charter and naming. */
import { CAMELS_COMPONENTS, type Tier, type CraRating } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { craRatingsFrom } from '../bank/cra';
import { allocate, cents, fromDollars } from '../core/money';
import { restrictionsOf } from '../game/enforcement';
import type { GameState } from '../game/state';
import type { Parent } from './books';

export type FedKind = 'bhc' | 'fhc';
export interface FedCase {
  id: number;
  kind: FedKind;
  filed: number;
  decides: number;
  status: 'pending' | 'approved' | 'denied' | 'effective' | 'lapsed';
  odds: number | null;
  /** Scheduled settlement, with the exact day for the FHC notice. */
  effective: number;
  day: number;
  filingCents: number;
  closingCents: number;
}

interface Entity {
  id: number;
  kind: 'bank' | 'holdingCompany';
  since: number;
  shares: number;
  /** One voting common class. A numeric holder is another legal entity. */
  owners: { holder: 'organizers' | 'local' | 'community' | 'accredited' | 'employee' | 'director' | 'retail' | 'institution' | 'sponsor' | number; shares: number }[];
}

export interface Organization {
  entities: Entity[];
  issuer: number;
  listing: 'private' | 'takenPrivate' | 'unlisted' | Tier;
  parent: Parent | null;
  cases: FedCase[];
  fhcSince: number | null;
  /** Restrictions on new 4(k) activity. CRA alone does not start a divestiture clock. */
  restrictedSince: number | null;
  cureDue: number | null;
}

export function standalone(catalog: Catalog, commonStock: number): Organization {
  const { par, organizers, community } = catalog.config.newGame.share;
  const shares = commonStock / fromDollars(par);
  if (!Number.isSafeInteger(shares) || shares <= 0) throw new Error('Common stock must represent whole shares at par');
  const split = allocate(cents(shares), [organizers, 1 - organizers - community, community]);
  const owners = (['organizers', 'local', 'community'] as const).map((holder, i) => ({ holder, shares: Number(split[i]) }));
  return { entities: [{ id: 1, kind: 'bank', since: 0, shares, owners }], issuer: 1, listing: 'private',
    parent: null, cases: [], fhcSince: null, restrictedSince: null, cureDue: null };
}

export interface InsuredStanding {
  id: number;
  wellCapitalized: boolean;
  composite: number;
  management: number;
  cra: CraRating | null;
  restricted: boolean;
}

export function fhcEligibility(banks: readonly InsuredStanding[], parent: Parent | null = null) {
  const managed = (score: number) => score === 1 || score === 2;
  const deficiencies = banks.map(b => ({
    id: b.id, capital: !b.wellCapitalized, management: !managed(b.composite) || !managed(b.management),
    cra: b.cra !== 'outstanding' && b.cra !== 'satisfactory', restricted: b.restricted,
  })).filter(b => b.capital || b.management || b.cra || b.restricted);
  const review = parent?.review;
  const parentCapital = !!review && (!review.plan.wellCapitalized || review.insolvent);
  const parentRestricted = !!review?.restricted;
  return { eligible: banks.length > 0 && !deficiencies.length && !parentCapital && !parentRestricted,
    deficiencies, parentCapital, parentRestricted,
    needsCure: parentCapital || deficiencies.some(b => b.capital || b.management) };
}

export function insuredStanding(catalog: Catalog, state: GameState, month: number): InsuredStanding[] {
  const { ratings } = state.supervision;
  return state.organization.entities.filter(e => e.kind === 'bank').map(e => {
    // An additional charter must bring its own supervisory record, never inherit Bank A's.
    if (e.id !== 1) throw new Error('Missing insured bank standing');
    return { id: e.id, wellCapitalized: state.bank.capital?.wellCapitalized === true,
      composite: ratings[CAMELS_COMPONENTS.length] as number, management: ratings[CAMELS_COMPONENTS.indexOf('management')] as number,
      cra: craRatingsFrom(state.cra.ratings)?.rating ?? null,
      restricted: restrictionsOf(catalog, state, month).activitiesBarredBy !== null };
  });
}

export function qualifies(catalog: Catalog, state: GameState, kind: FedKind, month: number) {
  if (state.status !== 'active') return false;
  const org = state.organization;
  return kind === 'bhc' ? !org.parent && restrictionsOf(catalog, state, month).activitiesBarredBy === null
    : !!org.parent && org.fhcSince === null && fhcEligibility(insuredStanding(catalog, state, month),org.parent).eligible;
}

export function canFile(catalog: Catalog, state: GameState, kind: FedKind, month: number) {
  const last = state.organization.cases.at(-1);
  if (last && (last.status === 'pending' || last.status === 'approved' ||
    ((last.status === 'denied' || last.status === 'lapsed') && last.decides > month - catalog.config.applications.reapplyMonths))) return false;
  return qualifies(catalog, state, kind, month);
}

export function structure(org: Organization) {
  return org.parent === null ? 'standalone' : org.fhcSince === null ? 'bhc' : org.restrictedSince === null ? 'fhc' : 'restrictedFhc';
}

export const STANDING_LOST = 'FHC powers require capital, management and CRA clearance';
/** Existing election alone is insufficient. Re-read all insured charters
 * and the parent's latest review, including intervening restrictions. */
export function subsidiaryBar(catalog: Catalog, state: GameState, financial: boolean): string | null {
  const org = state.organization;
  if (!org.parent?.review) return 'Parent review required';
  if (org.parent.review.restricted) return 'Parent restricted';
  if (financial && (structure(org) !== 'fhc' ||
    !fhcEligibility(insuredStanding(catalog, state, state.meta.monthIndex), org.parent).eligible))
    return STANDING_LOST;
  return null;
}
