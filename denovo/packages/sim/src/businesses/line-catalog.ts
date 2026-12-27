/**
 * The catalog as the player reads it (12_business_lines.md §§1, 3; Stage 35, B1): for every line, whether the bank could sign
 * for it now and everything that stops it, and for each way into it what it costs, who must approve it and when it could open.
 * A way is open where the game would take its launch on the proposed terms: the launch is tried on a copy, and nothing of the
 * game is changed. A purchase opens nothing (9.P1a), so a line is open only by another way.
 */
import type { AuthorityProfile, BusinessCase, BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { businessOdds } from '../game/applications';
import { restrictionsOf } from '../game/enforcement';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { submitBusiness } from './lifecycle';
import { barMet, closesForGood, heldBy, type LineHeld } from './line-history';
import { exposure, isParent, powers, profile, schedule } from './powers';
import { leastCapital, proposedTerms } from './proposed-terms';
import { accountsClaimed } from './settle';
import { serviceLane, type ServiceLane } from './service-lane';

type Mode = BusinessTerms['route']['mode'];
export interface CatalogReview {
  readonly kind: ReturnType<typeof schedule>['filings'][number]['kind'];
  /** Months from the filing to the answer. */
  readonly months: number;
  /** Cents. */
  readonly cost: number;
}
export interface CatalogWay {
  readonly mode: Mode;
  /** A purchase: it can be proposed and approved, and nobody closes it. */
  readonly proposal: boolean;
  /** Whether a launch on the proposed terms would be taken if it were signed now, and what stops it where it would not. */
  readonly open: boolean;
  readonly bars: readonly string[];
  /** What setting it up costs, and the share of its income the bank keeps. Cents. */
  readonly setup: number;
  readonly share: number;
  /** People it opens with, beside those who support them; none of its own with a partner. */
  readonly team: number;
  /** The least its owner must put in and keep there, by its license or its registration, beside the setup. Cents. */
  readonly capital: number;
  readonly reviews: readonly CatalogReview[];
  /** Months of setting up once the last review is answered, and from signing to opening. */
  readonly build: number;
  readonly months: number;
  /** Months from signing to the first in which it works, where its money is paid as soon as it may be: it is approved, a company is formed on its capital the month after, and what sets it up is paid the month after that. */
  readonly works: number;
  /** Whether the board's approval runs out before it can open, and is to be renewed on the way. */
  readonly renewal: boolean;
}
export interface CatalogLine {
  readonly id: string;
  readonly open: boolean;
  readonly bars: readonly string[];
  /** What of the bank's past in the line stands in the way, whatever else does; null where nothing. */
  readonly held: LineHeld | null;
  readonly ways: readonly CatalogWay[];
}
export interface LineCatalog {
  readonly month: number;
  /** The bank's own assets, cents: what the advice on size is set beside. */
  readonly assets: number;
  /** Months the board's approval stands. */
  readonly approval: number;
  readonly lines: readonly CatalogLine[];
}

/** A way into a line on these terms, and what stops it: nothing where the game would take a launch signed on them now. */
function wayOn(c: Catalog, s: GameState, p: AuthorityProfile, terms: BusinessTerms, bars: readonly string[]): CatalogWay {
  const { route } = terms, month = s.meta.monthIndex;
  const extended = restrictionsOf(c, s, month).action === 'informal' || !!s.organization.parent?.review?.order;
  const { filings, earliest } = schedule(c, p, terms, month, extended), answered = Math.max(month, ...filings.map((x) => x.due));
  return {
    mode: route.mode, proposal: route.mode === 'buy', open: !bars.length, bars, setup: exposure(route), share: route.mode === 'partner' ? route.bankShare : 1,
    team: 'producers' in route ? route.producers : 0, capital: leastCapital(c, terms),
    reviews: filings.map((x) => ({ kind: x.kind, months: x.due - month, cost: Math.round(x.cost * 100) })),
    build: earliest - answered, months: earliest - month, works: earliest - month + (p.entity === 'bank' ? 2 : 3), renewal: earliest - month >= c.config.governance.expires,
  };
}
/** What stops a launch on these terms now, by the game itself: nothing where it would be taken. The board's minutes of it are on `copy`. */
function barsOn(c: Catalog, regional: RegionalModel | null, copy: GameState, terms: BusinessTerms): string[] {
  const refused = submitBusiness(c, regional, copy, { action: 'launch', month: copy.meta.monthIndex, id: copy.businesses.next, terms })?.issues[0];
  if (refused) return [refused.reason ?? ''];
  // The game would take the proposal and then never set it up: it is stopped here, where it is drawn up.
  const taken = accountsClaimed(copy, terms);
  return taken ? [taken] : [];
}

function wayOf(c: Catalog, regional: RegionalModel | null, s: GameState, p: AuthorityProfile, mode: Mode): CatalogWay | null {
  const proposed = proposedTerms(c, s, p, mode);
  if (!proposed) return null;
  const { terms, lacks } = proposed, held = heldBy(c, s, terms), bars = held?.what === 'once' ? [] : powers(c, regional, s, p, mode).map((bar) => barMet(c, s, bar));
  // A line closed for good has nothing else to mend.
  if (held) bars.unshift(held.why);
  if (lacks && held?.what !== 'once') bars.push(lacks);
  // What `powers` does not ask: another business in the way, a license or an approval of the line's own, and the board.
  return wayOn(c, s, p, terms, bars.length ? bars : barsOn(c, regional, { ...s }, terms));
}

/** What a launch the player has drawn up would meet: the same as the catalog's of a way, on its own terms, and what the board says of it. */
export interface LaunchReview extends CatalogWay {
  /** Each review with its odds on the bank as it stands today, by the function that decides it in the month its answer is due; none where the bank is barred. */
  readonly reviews: readonly (CatalogReview & { readonly odds: number })[];
  /** Who must agree to pay for it: the bank, or the holding company of a line that is its own. */
  readonly owner: 'bank' | 'parent';
  /** Whether it is a company of its own, which needs capital before it is set up. */
  readonly company: boolean;
  /** What the board answers; null where the proposal is stopped before it reaches the board. */
  readonly board: {
    readonly accepted: boolean;
    readonly reason: string;
    /** What the owner has in cash and in equity, cents, and what the setup is of that equity; the board turns down more than `most` of it at once. */
    readonly cash: number;
    readonly equity: number;
    readonly part: number;
    readonly most: number;
  } | null;
  /** Months the board's approval stands. */
  readonly approval: number;
  /** What a service of the treasury desk has to serve, and serves on these terms; null for any other line. */
  readonly lane: ServiceLane | null;
  /** Whether the bank may have the line once: closed, it can never be proposed again. The closing form asks the same of the business itself. */
  readonly once: boolean;
}
export function launchReview(c: Catalog, regional: RegionalModel | null, s: GameState, terms: BusinessTerms): LaunchReview {
  const p = profile(c, terms.line), copy = { ...s }, way = wayOn(c, s, p, terms, barsOn(c, regional, copy, terms)), minute = copy.governance.minutes.slice(s.governance.minutes.length)[0];
  // The business as it would stand once signed, and not approved yet.
  const asSigned: BusinessCase = { id: 0, terms, jurisdiction: s.setup.homeState, vote: false, signed: s.meta.monthIndex, consent: s.meta.monthIndex, filed: null, earliest: null, effective: null, reviews: [], extended: false, status: 'queued', pending: null };
  return {
    ...way, lane: serviceLane(c, s, p, terms), once: terms.route.mode !== 'buy' && closesForGood(s, asSigned), reviews: way.reviews.map((review) => ({ ...review, odds: businessOdds(c, s, review.kind) })), owner: isParent(p) ? 'parent' : 'bank', company: p.entity !== 'bank', approval: c.config.governance.expires,
    board: minute ? { accepted: minute.accepted, reason: minute.reason, cash: minute.cash, equity: minute.equity, part: minute.proposal.cost / Math.max(1, minute.equity), most: c.config.governance.costLimit } : null,
  };
}

/** One line of the catalog as it stands. */
export function catalogLine(c: Catalog, regional: RegionalModel | null, s: GameState, p: AuthorityProfile): CatalogLine {
  const terms = p.modes.map((mode) => proposedTerms(c, s, p, mode)?.terms).find((one) => one !== undefined), held = terms ? heldBy(c, s, terms) : null;
  const ways = p.modes.flatMap((mode) => wayOf(c, regional, s, p, mode) ?? []), opens = ways.filter((way) => !way.proposal), open = opens.some((way) => way.open);
  return { id: p.id, open, held, bars: open ? [] : [...new Set(opens.flatMap((way) => way.bars))], ways };
}
export function lineCatalog(c: Catalog, regional: RegionalModel | null, s: GameState): LineCatalog {
  return {
    month: s.meta.monthIndex, assets: totalAssets(c, s.bank.ledger.balances), approval: c.config.governance.expires,
    lines: c.config.authority.profiles.map((p) => catalogLine(c, regional, s, p)),
  };
}
