/**
 * What a desk that buys whole issues can take on with its signer's capital, beside the sizes clients bring (Stage 35, corrections
 * of part E): one issue may take a share of that capital, so a company formed on too little could never take on one. Every size
 * comes from config, where the month draws it. A read model for launches and the desk's page: nothing in the month reads it.
 */
import { launchTerms, type AuthorityProfile, type BusinessTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { figures, isBanking } from './investment-bank';
import { exposure } from './powers';
import { mostAtOnce } from './settle';

/** Whole issues, cents: where a partner leads, `share` of each is the desk's. */
export interface IssueRoom {
  /** What it is reckoned on: the signer's capital as it opens. */
  readonly capital: number;
  readonly company: boolean;
  /** The largest issue that capital carries. */
  readonly carries: number;
  /** The smallest, the commonest and the largest issue clients bring. */
  readonly least: number;
  readonly usual: number;
  readonly most: number;
  /** The share of the issues clients bring that it could take on, zero to one. */
  readonly fits: number;
  /** The first capital, or the bank's, that carries the commonest issue. */
  readonly needs: number;
  /** Whether other work, which buys nothing, stays open to it. */
  readonly other: boolean;
}
type Signed = Pick<BusinessTerms, 'line' | 'route'>;
interface Size { readonly par: number; readonly weight: number }

/** Each kind of issue the flow draws, with how often it comes. */
const firm = (c: Catalog, line: string): readonly { readonly monthly: number; readonly sizes: readonly Size[] }[] =>
  isBanking(line) ? c.config.investmentBank.flow.kinds.filter((kind) => kind.kind === 'underwriting') : [c.config.capitalMarkets.flow];
const partOf = ({ route }: Signed): number => (route.mode === 'partner' ? route.bankShare : 1);
const varyOf = (c: Catalog, line: string): number => (isBanking(line) ? c.config.investmentBank : c.config.capitalMarkets).flow.vary;

/** Of issues drawn at these sizes, each evenly between its least and its most, the share no larger than `carries` and their mean size. */
export function within(sizes: readonly Size[], vary: number, carries: number): { readonly fits: number; readonly mean: number } {
  const all = sizes.reduce((sum, one) => sum + one.weight, 0);
  let fits = 0, money = 0;
  for (const { par, weight } of sizes) {
    const low = par * (1 - vary), high = par * (1 + vary), top = Math.min(high, carries);
    if (top <= low) continue;
    const share = ((top - low) / (high - low)) * (weight / all);
    fits += share;
    money += (share * (low + top)) / 2;
  }
  return { fits, mean: fits > 0 ? money / fits : 0 };
}
/** The commonest size of those a line's clients bring. */
const usualOf = (c: Catalog, line: string): number => firm(c, line).flatMap((kind) => kind.sizes.map((size) => ({ par: size.par, weight: size.weight * kind.monthly }))).reduce((a, x) => (x.weight > a.weight ? x : a)).par;
const leastOf = (c: Catalog, line: string): number => Math.min(...firm(c, line).flatMap((kind) => kind.sizes.map((size) => size.par))) * (1 - varyOf(c, line));
/** The signer's capital that lets it take on an issue of this size. */
const carrying = (c: Catalog, t: Signed, issue: number): number => Math.ceil((issue * partOf(t)) / figures(c, t.line).limits.issue);

/** `capital`: the bank's own, or what a company is formed on, out of which it is set up. */
export function issueRoom(c: Catalog, t: Signed, capital: number, company: boolean): IssueRoom {
  const kinds = firm(c, t.line), vary = varyOf(c, t.line), setup = company ? exposure(t.route) : 0, equity = Math.max(0, capital - setup);
  const carries = Math.floor((equity * figures(c, t.line).limits.issue) / partOf(t)), monthly = kinds.reduce((sum, kind) => sum + kind.monthly, 0), usual = usualOf(c, t.line);
  return {
    capital, company, carries, least: leastOf(c, t.line), usual, most: Math.max(...kinds.flatMap((kind) => kind.sizes.map((size) => size.par))) * (1 + vary),
    fits: kinds.reduce((sum, kind) => sum + within(kind.sizes, vary, carries).fits * kind.monthly, 0) / monthly, needs: carrying(c, t, usual) + setup, other: isBanking(t.line),
  };
}

/** What more capital a company that buys whole issues needs before it can sign the smallest its clients bring, and the usual one; null for one that can, and for any other company. */
export function capitalShort(c: Catalog, t: BusinessTerms, equity: number): { readonly least: number; readonly usual: number } | null {
  if (!t.underwriter) return null;
  const least = carrying(c, t, leastOf(c, t.line)) - equity;
  return least > 0 ? { least, usual: carrying(c, t, usualOf(c, t.line)) - equity } : null;
}

export interface FirstCapital {
  /** Cents. */
  readonly amount: number;
  /** What holds it under what would carry the usual issue, and the most its owner could put in at once now; null where nothing does. */
  readonly held: { readonly by: 'board' | 'cash'; readonly most: number } | null;
}
/**
 * What the game proposes a company's owner puts into it to form it: its setup, what its license asks for and its first months'
 * costs (`ui/launch-terms.json`), and for a company that buys whole issues, beside that, what carries the usual one, as far as
 * the board and the owner's cash let it go in at once. Where they allow too little for the smallest issue, more would only lie
 * idle, and what is proposed is the first sum alone.
 */
export function firstCapital(c: Catalog, s: GameState, p: Pick<AuthorityProfile, 'id' | 'entity'>, t: BusinessTerms): FirstCapital {
  const plain = p.entity === 'bank' ? 0 : (launchTerms.capital[p.id] ?? 0);
  if (!plain || !t.underwriter) return { amount: plain, held: null };
  const month = s.meta.monthIndex, limit = mostAtOnce(c, s, { id: s.businesses.next, terms: t, jurisdiction: s.setup.homeState, vote: false, signed: month, consent: month, filed: month, earliest: month, effective: month, reviews: [], extended: false, status: 'effective', pending: null });
  const wanted = plain + carrying(c, t, usualOf(c, t.line)), most = Math.floor(Math.max(0, Math.min(limit.board, limit.cash)) / 100) * 100;
  if (most >= wanted) return { amount: wanted, held: null };
  return { amount: most < plain + carrying(c, t, leastOf(c, t.line)) ? plain : most, held: { by: limit.board <= limit.cash ? 'board' : 'cash', most } };
}

/**
 * The work a year, out of so much asked for, that this capital lets the desk take, and the mean part of the desk's in an issue of it:
 * `kept` is what is held of one afterwards, as a share of it. An investment bank's other work buys nothing and is never cut.
 */
export function takeable(c: Catalog, t: Signed, room: IssueRoom, asked: number, kept: number): { readonly count: number; readonly each: number } {
  if (room.other) {
    const { kinds } = c.config.investmentBank.flow, pace = (firmly: boolean) => kinds.filter((kind) => (kind.kind === 'underwriting') === firmly).reduce((sum, kind) => sum + kind.monthly, 0);
    return { count: Math.floor((asked * (pace(false) + pace(true) * room.fits)) / (pace(false) + pace(true))), each: 0 };
  }
  const { limits, flow } = figures(c, t.line) as Catalog['config']['capitalMarkets'], { fits, mean } = within(flow.sizes, flow.vary, room.carries), each = mean * partOf(t), equity = (room.carries * partOf(t)) / limits.issue;
  return { count: fits > 0 ? Math.floor(Math.min(asked * fits, (MONTHS_PER_YEAR * equity * limits.total) / (each * (1 + kept)))) : 0, each: Math.round(each) };
}

/** What a study of the desk counts in, beside what its signer's capital carries: whole issues, cents. */
export interface IssuesCounted {
  /** The issues it counts: all of one size, or for an investment bank the sizes among the rest of its work. */
  readonly least: number;
  readonly most: number;
  /** The part of each that is the desk's, zero to one. */
  readonly share: number;
  /** The largest issue the capital carries. */
  readonly carries: number;
  readonly company: boolean;
  readonly other: boolean;
}
/** `issue`: the size the study of a municipal desk was asked with. `capital`: its signer's, once the desk is set up. */
export function issuesCounted(c: Catalog, t: Signed, issue: number, capital: number, company: boolean): IssuesCounted {
  const other = isBanking(t.line), sizes = other ? firm(c, t.line).flatMap((kind) => kind.sizes.map((size) => size.par)) : [issue];
  return { least: Math.min(...sizes), most: Math.max(...sizes), share: partOf(t), carries: Math.max(0, Math.floor((capital * figures(c, t.line).limits.issue) / partOf(t))), company, other };
}
