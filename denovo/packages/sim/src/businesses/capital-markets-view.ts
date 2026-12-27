/**
 * A municipal dealer or an investment bank as its own screen shows it (12 §4.6; Stage 35, E10): who asks and what each piece of
 * work would come to, what it holds and when that is gone, its limits and its team, and its months beside each other. Every
 * figure is the desk's own record or its own arithmetic (`capital-markets-book.ts`) on the market of its last close. Reads alone:
 * nothing in the month reads this file, and nothing of it is saved. Money in cents.
 */
import type { BusinessCase, BusinessTerms, ControlMode, Security, UnderwriterPolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { bankerStanding, bookOf, capitalOf, engagementsOf, handedTo, offersOf, payrollOf, taken, team, type Close, type Desk } from './capital-markets';
import { allotment, demand, executionOf, feeOf, held, marketYield, permits, type Kind } from './capital-markets-book';
import { agreementOf } from './restart';
import { closing, figures, isBanking, placeable } from './investment-bank';
import { issueRoom } from './issue-room';

export interface UnderwritingOffer {
  readonly issuer: number;
  readonly kind: Kind;
  readonly security: Security;
  /** The whole of what the client asks, and the desk's part of it where an outside dealer leads. */
  readonly par: number;
  readonly part: number;
  /** How long a bond runs or a sale takes; none for shares. */
  readonly months: number;
  readonly spread: number;
  readonly fee: number;
  /** Counsel and closing, and the part of the fee the team is paid. */
  readonly costs: number;
  /** What the desk buys with its own money: nothing of a placement or a sale. */
  readonly buys: number;
  /** In the market of the last close: the part investors would take at once, or the chance that a sale closes. */
  readonly likely: number;
  /** Whether the line may do such work as the bank stands: a word of the engine's where it may not. */
  readonly why: string | null;
}
export interface UnderwritingHolding {
  readonly issuer: number;
  readonly security: Security;
  readonly par: number;
  readonly value: number;
  /** The yearly rate of a bond; null for shares. */
  readonly coupon: number | null;
  readonly opened: number;
  /** The month by which all of it is sold for what it brings. */
  readonly gone: number;
}
export interface UnderwritingSale {
  readonly issuer: number;
  readonly price: number;
  readonly fee: number;
  readonly due: number;
  readonly chance: number;
}
/** One month of the desk. `asked` is what clients put before it for that month, and `market` how busy they were against an ordinary month: null where the month before is not kept. */
export interface UnderwritingMonth {
  readonly month: number;
  readonly market: number | null;
  readonly asked: number | null;
  readonly signed: number;
  readonly bought: number;
  /** Of what was bought, what investors took in the same month. */
  readonly sold: number;
  readonly placed: number;
  /** Companies sold on its advice, and what they fetched. */
  readonly closed: number;
  readonly companies: number;
  readonly fees: number;
  /** Gains and losses on what it bought and held, with the interest on it. */
  readonly trading: number;
  readonly office: number;
  readonly work: number;
  readonly result: number;
  readonly held: number;
  /** Pieces of work the team was at and could have been at. */
  readonly inHand: number;
  readonly places: number;
  /** Why it took nothing on, in the engine's word; empty where it was free to. */
  readonly reason: string;
}
export interface UnderwritingView {
  readonly family: 'underwriting';
  readonly id: number;
  readonly line: string;
  readonly banking: boolean;
  /** The outside dealer's lead: the desk has a part of each piece of work. */
  readonly partner: boolean;
  readonly winding: boolean;
  /** Why nothing can be signed for it beside what is signed; null where an order may be. */
  readonly closed: string | null;
  /** Why it takes on nothing new, whoever would sign. */
  readonly stopped: boolean;
  readonly policy: UnderwriterPolicy;
  /** The same once each mode decides (26 §1: no reset). */
  readonly handed: Readonly<Record<ControlMode, UnderwriterPolicy>>;
  /** How busy clients were as they asked for the coming month, against an ordinary one; null before its first close. */
  readonly market: number | null;
  readonly offers: readonly UnderwritingOffer[];
  readonly holdings: readonly UnderwritingHolding[];
  readonly sales: readonly UnderwritingSale[];
  /** What its limits are shares of at the last close, and what one issue and all of them may come to: nothing once that is used up. */
  readonly limits: { readonly capital: number; readonly issue: number; readonly total: number; readonly held: number; readonly company: boolean; /** The desk's part of the smallest issue clients bring: under it nothing can be taken on. */ readonly least: number };
  readonly netCapital: { readonly equity: number; readonly haircut: number; readonly required: number; readonly excess: number } | null;
  readonly team: { readonly directors: number; readonly associates: number; readonly analysts: number };
  readonly expires: number;
  /** The row of Partnerships its clearing agreement is renewed in. */
  readonly agreement: string | null;
  /** The month its people start, where they have not: a desk that is stopped hires nobody. */
  readonly joins: number | null;
  /** The oldest first: as many as two years. */
  readonly months: readonly UnderwritingMonth[];
}

const KEPT = 2 * MONTHS_PER_YEAR;
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
function monthOf(h: Close, prev: Close | undefined): UnderwritingMonth {
  const trading = h.trading + h.interest, work = h.execution + h.payout, closed = (h.advised ?? []).filter((x) => x.completed);
  const waiting = prev?.engagements?.length ?? 0;
  return {
    month: h.month, market: prev?.busy ?? null, asked: prev?.offers.length ?? null, signed: h.deals.length, bought: h.bought, sold: sum(h.placed, (x) => x.sold), placed: sum(h.placed, (x) => x.agent ?? 0),
    closed: closed.length, companies: sum(closed, (x) => x.par), fees: h.fee, trading, office: h.cost, work, result: h.fee + trading - h.cost - work, held: h.inventory,
    inHand: h.deals.length + waiting, places: h.physical, reason: h.evidence.reason,
  };
}

/** Null where it is not set up: it has no desk until its owner has paid for one. */
export function underwritingDetail(c: Catalog, s: GameState, b: BusinessCase): UnderwritingView | null {
  const d: Desk | undefined = s.entityBooks?.underwriters?.find((x) => x.id === b.id);
  if (!d) return null;
  const { line, route } = b.terms, partner = route.mode === 'partner', share = route.mode === 'partner' ? route.bankShare : 1, q = figures(c, line), last = d.history.at(-1);
  const well = !!s.bank.capital?.wellCapitalized, capital = capitalOf(c, s, b.id), book = bookOf(d), company = !!s.entityBooks?.children.some((x) => x.scope === b.id);
  const { issue, total } = q.limits, [directors = 0, associates = 0, analysts = 0] = team(c, partner, d.seats, line);
  const ages = c.config.investmentBank.distribution, age = (x: Security) => (x === 'corporate' ? ages.bonds.age : x === 'equity' ? ages.shares.age : c.config.capitalMarkets.distribution.age);
  const mode = (to: ControlMode) => handedTo(c, s, d, to);
  return {
    family: 'underwriting', id: b.id, line, banking: isBanking(line), partner, winding: d.exit !== undefined || b.status === 'runoff', closed: d.completed !== undefined ? 'It has wound down, and takes no more orders.' : d.exit !== undefined ? 'It is winding down: it sells all it holds, and takes no other order.' : taken(s, d), stopped: b.status === 'suspended',
    policy: { ...d.policy }, handed: { manual: mode('manual'), policy: mode('policy'), delegated: mode('delegated') },
    market: last?.busy ?? null,
    offers: !last ? [] : offersOf(d).map((x) => {
      const part = allotment(c, x, share), firm = x.kind === 'underwriting', fee = feeOf(c, x, part, partner), r = last.rates, index = r.equity ?? 1, allowed = permits(c, line, x.kind, x.security, well);
      // An issue is priced off the market it is signed in: nothing has moved against it yet. One the line may not sell has no price here.
      const deal = { mandate: x, allotment: part, by: 'order' as const, coupon: 0, ...(x.security === 'equity' ? { index } : {}) };
      const wanted = () => demand(c, r, x.security === 'equity' ? deal : { ...deal, coupon: marketYield(c, r, x, x.months) }, 0);
      return {
        issuer: x.issuer, kind: x.kind, security: x.security, par: x.par, part, months: x.months, spread: x.spread, fee, costs: executionOf(c, part, x) + Math.round(fee * q.payout), buys: firm ? part : 0,
        likely: !allowed ? 0 : x.kind === 'advice' ? closing(c, r, index) : x.kind === 'placement' ? placeable(c, r, 0) : wanted(),
        why: !part ? 'Below one denomination' : allowed ? null : isBanking(line) ? 'Outside the line’s authority' : c.config.capitalMarkets.eligible.wellCapitalized.some((y) => y === x.security) ? 'Revenue issue needs a well capitalized bank' : 'Not bank-eligible',
      };
    }),
    holdings: book.map((x) => ({ issuer: x.issuer, security: x.security, par: x.par, value: x.value, coupon: x.index === undefined ? x.coupon : null, opened: x.opened, gone: x.index === undefined ? Math.min(x.opened + age(x.security), x.due) : x.opened + age(x.security) })),
    sales: engagementsOf(d).map((x) => ({ issuer: x.issuer, price: x.par, fee: feeOf(c, { kind: 'advice', security: 'company', spread: x.spread }, x.par, partner), due: x.due, chance: last ? closing(c, last.rates, x.index) : 0 })),
    limits: { capital, issue: Math.max(0, Math.floor(capital * issue)), total: Math.max(0, Math.floor(capital * total)), held: held(book), company, least: Math.floor(issueRoom(c, b.terms, 0, company).least * share) },
    netCapital: bankerStanding(c, s, b), team: { directors, associates, analysts }, expires: d.expires, agreement: agreementOf(b), joins: d.seats || d.exit !== undefined || b.status !== 'effective' ? null : (d.hire ?? null),
    months: d.history.slice(-KEPT).map((h, i, rows) => monthOf(h, rows[i - 1] ?? (i === 0 ? d.history[d.history.length - rows.length - 1] : undefined))),
  };
}

export interface UnderwritingTeam {
  readonly family: 'underwriting';
  readonly people: number;
  /** What the team is paid a month, and what runs beside it, whatever is signed. */
  readonly payroll: number;
  readonly running: number;
  /** Pieces of work it can close in a month, or carry at once, at its full pace. */
  readonly places: number;
  /** The parts of the signer's capital one issue and all of them may take. */
  readonly issue: number;
  readonly total: number;
}
/** What a launch on these terms would pay for and could do. */
export function underwritingTeam(c: Catalog, { line, route }: BusinessTerms): UnderwritingTeam {
  const q = figures(c, line), partner = route.mode === 'partner', seats = 'producers' in route ? route.producers : 1;
  return { family: 'underwriting', people: sum(team(c, partner, seats, line), (n) => n), payroll: payrollOf(c, partner, seats, line), running: q.platform + q.review, places: seats * q.slots, issue: q.limits.issue, total: q.limits.total };
}
