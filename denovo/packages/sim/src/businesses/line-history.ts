/**
 * What a bank's past in a line of business does to a new proposal of it (12 §§1, 8; Stage 35, corrections of parts A to D; before
 * Stage 36, item 123): the business it has, the one it has proposed, the one that is still winding down, and the proposal that was
 * refused, with who refused it and the month it may be made again. One cause for each, in the order the player can do something
 * about them. No line is ever closed for good: once nothing is left of the business (`discharged`) and every service of it is
 * closed too, the line is open again, for a new one. `submitBusiness` refuses a launch by it, and the screens read it: nothing else does.
 */
import { titleCompanyLines, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { reviewCents } from '../game/applications';
import type { GameState } from '../game/state';
import { discharged, partOf } from './companies';
import { profile } from './powers';

/** A review that turned a proposal down: whose it was and the month of the game it answered in. */
export interface RefusedReview {
  readonly kind: BusinessCase['reviews'][number]['kind'];
  readonly month: number;
}
/** How a proposal ended that was refused. */
export interface Refusal {
  /** The reviews that turned it down; none where an outside company declined its agreement. */
  readonly reviews: readonly RefusedReview[];
  /** Cents: what was spent on filing it, which does not come back. */
  readonly cost: number;
  /** The first month of the game the line may be proposed again. */
  readonly again: number;
}
/** How a refused proposal ended; null for one that was not refused. */
export function refusalOf(c: Catalog, s: Pick<GameState, 'meta'>, b: BusinessCase): Refusal | null {
  if (b.status !== 'refused') return null;
  const reviews = b.reviews.filter((r) => r.granted === false).map((r): RefusedReview => ({ kind: r.kind, month: r.due }));
  return {
    reviews, cost: reviewCents(c, s, b).reduce((sum, paid) => sum + paid, 0),
    again: reviews.length ? Math.max(...reviews.map((r) => r.month)) + c.config.applications.reapplyMonths : s.meta.monthIndex,
  };
}

export interface LineHeld {
  /** The bank has the business; has proposed it; has one that still winds down, or a service of it that is not closed; or was refused it too lately. */
  readonly what: 'atWork' | 'proposed' | 'closing' | 'refused';
  /** The business in the way, and its line: another of the group's where the group may have one of a kind, or a service of the one it had. */
  readonly business: number;
  readonly line: string;
  /** Why, in a sentence: the refusal of a launch says it. Months are numbered, as in everything the engine writes. */
  readonly why: string;
  readonly refusal: Refusal | null;
}
const WHY = {
  atWork: 'The bank already has this business.',
  proposed: 'The bank has proposed this business already. Go on with that proposal, or withdraw it first.',
  purchase: 'The bank has proposed to buy this business, and no purchase is completed in this game. Withdraw that proposal first.',
  left: 'The bank has proposed this business already, and that proposal cannot open any more. Withdraw it first.',
  closing: 'The business the bank had in this line is still winding down. It may be proposed again once nothing is left of it.',
  services: 'The business the bank had in this line is over, but a service of it is not. Close or withdraw every service of it first.',
} as const;
const GROUP = {
  mortgage: {
    atWork: 'The group may have one mortgage business, and has one already.',
    proposed: 'The group may have one mortgage business, and has proposed one already.',
    closing: 'The group may have one mortgage business, and the one it had is still winding down.',
  },
  lease: { atWork: 'The group may lease equipment through one business alone, and does so already.', proposed: 'The group may lease equipment through one business alone, and has proposed one already.' },
  title: {
    atWork: 'The group already has a title or settlement company. One alone may close its loans.', proposed: 'The group has proposed a title or settlement company already. One alone may close its loans.',
    closing: 'The group’s other title or settlement company is still winding down. One alone may close its loans.',
  },
  cards: {
    atWork: 'The bank issues cards of its own: it cannot also sell another issuer’s.', proposed: 'The bank has proposed to issue cards of its own: it cannot also sell another issuer’s.',
    closing: 'The bank’s own cards are still winding down: until nothing is left of them it cannot sell another issuer’s.',
  },
} as const;
const ORDER = ['atWork', 'proposed', 'closing', 'refused'] as const;
const OVER: readonly BusinessCase['status'][] = ['cancelled', 'refused', 'runoff'];
/** The services of a business that are neither closed nor refused or withdrawn: those its desk has, and those on their way that would join it. */
export function servicesOpen(c: Catalog, s: GameState, b: BusinessCase): BusinessCase[] {
  return s.businesses.cases.filter((x) => !OVER.includes(x.status) && above(c, s, x)?.id === b.id);
}
const PROPOSED: readonly BusinessCase['status'][] = ['queued', 'review', 'building', 'expired', 'marketplace'];

/** What stands in the way of a launch on these terms; null where nothing of the bank's past does. `own`: the business it takes the place of, by a handover or a raised agreement. */
export function heldBy(c: Catalog, s: GameState, terms: BusinessTerms, own?: BusinessCase): LineHeld | null {
  const month = s.meta.monthIndex, held: LineHeld[] = [];
  const add = (b: BusinessCase, what: LineHeld['what'], why: string | undefined, refusal: Refusal | null = null) => { if (why !== undefined) held.push({ what, business: b.id, line: b.terms.line, why, refusal }); };
  const stage = (b: BusinessCase): 'atWork' | 'proposed' => (PROPOSED.includes(b.status) ? 'proposed' : 'atWork');
  for (const b of s.businesses.cases) {
    if (b.id === own?.id || b.status === 'cancelled') continue;
    const { terms: t, status } = b;
    if (t.line === terms.line && !(own?.terms.merchant && status === 'runoff')) {
      if (status === 'refused') {
        const refusal = refusalOf(c, s, b);
        if (refusal && month < refusal.again) add(b, 'refused', `It was refused in month ${String(Math.max(...refusal.reviews.map((r) => r.month)))}. It may be proposed again from month ${String(refusal.again)}.`, refusal);
      } else if (status !== 'runoff') add(b, stage(b), WHY[stage(b) !== 'proposed' ? 'atWork' : t.route.mode === 'buy' ? 'purchase' : closedAbove(c, s, b) !== null ? 'left' : 'proposed']);
      else if (!discharged(s, b, month)) add(b, 'closing', WHY.closing);
      else {
        const [open] = servicesOpen(c, s, b);
        if (open) add(open, 'closing', WHY.services);
      }
      continue;
    }
    if (status === 'refused' || t.line === terms.line) continue;
    // Of some kinds the group may have one, whichever of its companies it is.
    const over = discharged(s, b, month), what = status === 'runoff' ? 'closing' as const : stage(b);
    if (terms.mortgage && t.mortgage && !over) add(b, what, GROUP.mortgage[what]);
    if (terms.lease && t.lease && status !== 'runoff' && status !== 'marketplace') add(b, stage(b), GROUP.lease[stage(b)]);
    if (terms.cards && t.issuing && !over) add(b, what, GROUP.cards[what]);
    if (titleCompanyLines.includes(terms.line) && t.titleCompany && status !== 'marketplace' && !over) add(b, what, GROUP.title[what]);
  }
  return ORDER.flatMap((what) => held.filter((one) => one.what === what))[0] ?? null;
}

/**
 * The business right above a service: the desk that has it, or for a service of a service the one beside it there. One that is not set up
 * belongs to the business it would join as things stand, the last of the line, and so goes on to the next desk where its own is handed
 * over; one that never will be stays with the one it was proposed under. Nothing else says whose a service is.
 */
function above(c: Catalog, s: GameState, b: BusinessCase): BusinessCase | undefined {
  const { addonOf } = profile(c, b.terms.line), { cases } = s.businesses;
  if (!addonOf) return undefined;
  const desk = partOf(s.entityBooks, b.id);
  if (desk) {
    const id = desk.fiduciary?.find((m) => m.name === addonOf)?.id ?? desk.id;
    return cases.find((x) => x.id === id);
  }
  return cases.findLast((x) => x.terms.line === addonOf && (OVER.includes(b.status) ? x.effective !== null && x.id < b.id : x.status !== 'cancelled' && x.status !== 'refused'));
}
/** The business whose desk an add-on is part of: an add-on of an add-on works on the first one's. */
export function hostOf(c: Catalog, s: GameState, b: BusinessCase): BusinessCase | undefined {
  const host = above(c, s, b);
  return host && (hostOf(c, s, host) ?? host);
}
/** The line above a service that is closed, or was handed over with the service still at its desk, whichever of those above it that is: the service never starts again, nor opens. Null for any other. */
export function closedAbove(c: Catalog, s: GameState, b: BusinessCase): string | null {
  const host = above(c, s, b);
  return !host ? null : host.status === 'runoff' ? host.terms.line : closedAbove(c, s, host);
}
export const NEEDS = 'Requires active ';
export const ENDED = 'Worked through a closed ', NEVER = 'Was to work through a closed ';
/** Why a service whose business is closed takes no order but the one that ends it: one the bank has is closed, a proposal withdrawn. */
export const leftBar = ({ effective }: Pick<BusinessCase, 'effective'>, closed: string): string => (effective === null ? NEVER : ENDED) + closed;
/** A bar as a business the bank has already meets it: a service that waits for a line which was closed says so, since the next of the line is not its own. */
export function barMet(c: Catalog, s: GameState, b: BusinessCase, bar: string): string {
  const { addonOf } = profile(c, b.terms.line), closed = addonOf && bar === NEEDS + addonOf ? closedAbove(c, s, b) : null;
  return closed === null ? bar : leftBar(b, closed);
}
