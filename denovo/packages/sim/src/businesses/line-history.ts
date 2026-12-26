/**
 * What a bank's past in a line of business does to a new proposal of it (12 §§1, 8; Stage 35, corrections of parts A to D):
 * the business it has, the one it has proposed, the one that is still winding down, the one it closed for good, and the
 * proposal that was refused, with who refused it and the month it may be made again. One cause for each, in the order the
 * player can do something about them. `submitBusiness` refuses a launch by it, and the screens read it: nothing else does.
 */
import { titleCompanyLines, type BusinessCase, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { discharged } from './agency-license';
import { openingPaid } from './companies';

/** Whether its line may be started again once this one is wound down: for the rest of the lines the bank may have one, and never a second. A sponsor bank's is one of those: nothing says when its old desk is discharged. */
export const startsAgain=(t: BusinessCase['terms'])=>!!(t.community||t.titleCompany||t.dataServices||t.syndication||t.insurer||t.underwriter||t.swap||t.arranger||t.merchant||t.agency||t.ndfi||t.abl||t.warehouse||t.lease||t.correspondent);

/**
 * Whether closing this very business ends its line for the bank, or has: its line may be had once; or it was approved and never
 * set up, and nothing then says when what it left is discharged. The game never takes a proposal of the line again.
 */
export const closesForGood = (s: GameState, b: BusinessCase): boolean =>
  !startsAgain(b.terms) || (b.effective !== null && !openingPaid(s, b) && !discharged(s, { ...b, status: 'runoff', pending: null }, Infinity));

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
    reviews, cost: Math.round(b.reviews.reduce((sum, r) => sum + r.cost, 0) * 100),
    again: reviews.length ? Math.max(...reviews.map((r) => r.month)) + c.config.applications.reapplyMonths : s.meta.monthIndex,
  };
}

export interface LineHeld {
  /** The bank has the business; has proposed it; has one that still winds down; closed it for good; or was refused it too lately. */
  readonly what: 'atWork' | 'proposed' | 'closing' | 'once' | 'refused';
  /** The business in the way, and its line: another of the group's where the group may have one of a kind. */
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
  closing: 'The business the bank had in this line is still winding down. It may be proposed again once nothing is left of it.',
  once: 'The bank has closed this business for good, and can never start it again.',
} as const;
const GROUP = {
  mortgage: {
    atWork: 'The group may have one mortgage business, and has one already.',
    proposed: 'The group may have one mortgage business, and has proposed one already.',
    once: 'The group may have one mortgage business in all, and has closed the one it had for good.',
  },
  lease: { atWork: 'The group may lease equipment through one business alone, and does so already.', proposed: 'The group may lease equipment through one business alone, and has proposed one already.' },
  title: {
    atWork: 'The group already has a title or settlement company. One alone may close its loans.', proposed: 'The group has proposed a title or settlement company already. One alone may close its loans.',
    closing: 'The group’s other title or settlement company is still winding down. One alone may close its loans.',
  },
  cards: {
    atWork: 'The bank issues cards of its own: it cannot also sell another issuer’s.', proposed: 'The bank has proposed to issue cards of its own: it cannot also sell another issuer’s.',
    once: 'The bank has issued cards of its own, and can no longer sell another issuer’s.',
  },
} as const;
const ORDER = ['atWork', 'proposed', 'once', 'closing', 'refused'] as const;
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
      } else if (status !== 'runoff') add(b, stage(b), WHY[stage(b) === 'proposed' && t.route.mode === 'buy' ? 'purchase' : stage(b)]);
      else if (closesForGood(s, b)) add(b, 'once', WHY.once);
      else if (!discharged(s, b, month)) add(b, 'closing', WHY.closing);
      continue;
    }
    if (status === 'refused' || t.line === terms.line) continue;
    // Of some kinds the group may have one, whichever of its companies it is.
    if (terms.mortgage && t.mortgage) add(b, status === 'runoff' ? 'once' : stage(b), GROUP.mortgage[status === 'runoff' ? 'once' : stage(b)]);
    if (terms.lease && t.lease && status !== 'runoff' && status !== 'marketplace') add(b, stage(b), GROUP.lease[stage(b)]);
    if (terms.cards && t.issuing) add(b, status === 'runoff' ? 'once' : stage(b), GROUP.cards[status === 'runoff' ? 'once' : stage(b)]);
    if (titleCompanyLines.includes(terms.line) && t.titleCompany && status !== 'marketplace' && !discharged(s, b, month)) {
      const what = status === 'runoff' ? 'closing' as const : stage(b);
      add(b, what, GROUP.title[what]);
    }
  }
  return ORDER.flatMap((what) => held.filter((one) => one.what === what))[0] ?? null;
}

const NEEDS = 'Requires active ', PAYABLES = 'Requires active commercial cards';
/** The line a bank closed for good on which this one stands, whichever of those above it that is: it can never be there again. */
function goneFor(c: Catalog, s: GameState, line: string): string | null {
  if (s.businesses.cases.some((b) => b.terms.line === line && b.status === 'runoff' && closesForGood(s, b))) return line;
  const over = c.config.authority.profiles.find((p) => p.id === line)?.addonOf;
  return over ? goneFor(c, s, over) : null;
}
export const GONE = 'Closed for good ';
/** A bar as a proposal meets it: one that waits for a line the bank closed for good says so, since nothing the player does brings that line back. */
export function barMet(c: Catalog, s: GameState, bar: string): string {
  const line = bar === PAYABLES ? goneFor(c, s, 'ownCards') : bar.startsWith(NEEDS) ? goneFor(c, s, bar.slice(NEEDS.length)) : null;
  return line === null ? bar : GONE + line;
}
