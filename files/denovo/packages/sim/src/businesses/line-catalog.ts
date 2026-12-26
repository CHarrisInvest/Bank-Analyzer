/**
 * The catalog as the player reads it (12_business_lines.md §§1, 3; Stage 35, B1): for every line, whether the bank could sign
 * for it now and everything that stops it, and for each way into it what it costs, who must approve it and when it could open.
 * A way is open where the game would take its launch on the proposed terms: the launch is tried on a copy, and nothing of the
 * game is changed. A purchase opens nothing (9.P1a), so a line is open only by another way.
 */
import { bankingLine, type AuthorityProfile, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { totalAssets } from '../bank/measures';
import { restrictionsOf } from '../game/enforcement';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { submitBusiness } from './lifecycle';
import { exposure, powers, schedule } from './powers';
import { proposedTerms } from './proposed-terms';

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
  /** Whether the board's approval runs out before it can open, and is to be renewed on the way. */
  readonly renewal: boolean;
}
export interface CatalogLine {
  readonly id: string;
  readonly open: boolean;
  readonly bars: readonly string[];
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

function wayOf(c: Catalog, regional: RegionalModel | null, s: GameState, p: AuthorityProfile, mode: Mode): CatalogWay | null {
  const proposed = proposedTerms(c, s, p, mode);
  if (!proposed) return null;
  const { terms, lacks } = proposed, { route } = terms, month = s.meta.monthIndex;
  const bars = powers(c, regional, s, p, mode);
  if (lacks) bars.push(lacks);
  // What `powers` does not ask: another business in the way, a license or an approval of the line's own, and the board.
  if (!bars.length) {
    const refused = submitBusiness(c, regional, { ...s }, { action: 'launch', month, id: s.businesses.next, terms })?.issues[0];
    if (refused) bars.push(refused.reason ?? '');
  }
  const extended = restrictionsOf(c, s, month).action === 'informal' || !!s.organization.parent?.review?.order;
  const { filings, earliest } = schedule(c, p, terms, month, extended), answered = Math.max(month, ...filings.map((x) => x.due));
  return {
    mode, proposal: mode === 'buy', open: !bars.length, bars, setup: exposure(route), share: route.mode === 'partner' ? route.bankShare : 1,
    team: 'producers' in route ? route.producers : 0, capital: terms.insurer ? c.config.insurer.license.surplus : terms.wealth?.dealer || terms.line === bankingLine ? c.config.dealer.minimum : 0,
    reviews: filings.map((x) => ({ kind: x.kind, months: x.due - month, cost: Math.round(x.cost * 100) })),
    build: earliest - answered, months: earliest - month, renewal: earliest - month >= c.config.governance.expires,
  };
}

export function lineCatalog(c: Catalog, regional: RegionalModel | null, s: GameState): LineCatalog {
  return {
    month: s.meta.monthIndex, assets: totalAssets(c, s.bank.ledger.balances), approval: c.config.governance.expires,
    lines: c.config.authority.profiles.map((p) => {
      const ways = p.modes.flatMap((mode) => wayOf(c, regional, s, p, mode) ?? []), opens = ways.filter((way) => !way.proposal), open = opens.some((way) => way.open);
      return { id: p.id, open, bars: open ? [] : [...new Set(opens.flatMap((way) => way.bars))], ways };
    }),
  };
}
