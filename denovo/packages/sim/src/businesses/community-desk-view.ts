/**
 * A community development desk or corporation as its own screen shows it (12 §4.7; Stage 35, E12): what funds and banks ask for and
 * what is wrong with a paper, what it holds and has still to pay out, how much of the public welfare limit is used and by what, the
 * tax credits still to come by year, and its months beside each other. Every figure is the desk's own record, or its own arithmetic
 * (`community-view.ts`, `community-book.ts`). Reads alone: nothing in the month reads this file, and nothing of it is saved. Cents.
 */
import type { BusinessCase, BusinessTerms, CommunityKind, CommunityPolicy, ControlMode, FundTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { treasuryYield } from '../bank/market-rates';
import { waitingCredits } from '../bank/tax-credits';
import { MONTHS_PER_YEAR } from '../core/time';
import type { GameState } from '../game/state';
import { agreement, bookOf, communityTaken, costOf, fundRulesOf, handedTo, holderOf, slotsOf, staffOf, team, type Close, type Desk } from './community';
import { due, unfunded, type Holding } from './community-book';
import { isFund, monthOf } from './community-funds';
import { communityView } from './community-view';
import { DESK_ENDING, DESK_OVER } from './desk-bar';
import { agreementOf } from './restart';

export interface CommunityOffer {
  readonly offer: number;
  readonly kind: CommunityKind;
  /** The whole of what is asked, and the desk's part of it where a partner leads. */
  readonly amount: number;
  readonly part: number;
  readonly rate: number;
  /** Over (or under) what the Treasury pays for the same months, at the last close. */
  readonly over: number;
  readonly months: number;
  readonly draws: number;
  /** A tax credit fund's own terms, what the part should bring, and what is wrong with its paper: nothing where it is good. */
  readonly fund: (FundTerms & { readonly credits: number; readonly losses: number; readonly fault: string }) | null;
}
export interface CommunityHolding {
  readonly id: number;
  readonly kind: CommunityKind;
  readonly opened: number;
  /** Promised in all, still to be paid out, and carried in the books. */
  readonly amount: number;
  readonly unfunded: number;
  readonly balance: number;
  readonly rate: number;
  /** The last month it runs. */
  readonly until: number;
  /** Months since its borrower stopped paying. */
  readonly late: number;
  /** The next payment out of the promise: the month and how much. */
  readonly next: { readonly month: number; readonly amount: number } | null;
  /** A share of a tax credit fund: the first month that brings anything, what it should still bring, and what it has brought, less those lost. */
  readonly fund: { readonly service: number; readonly credits: number; readonly losses: number; readonly had: number } | null;
}
export interface CommunityMonth {
  readonly record: Omit<Close, 'book' | 'offers' | 'luck' | 'means'>;
  /** Interest, what was lost or set aside, the desk's costs, and what a fund was written down: before tax. */
  readonly interest: number;
  readonly losses: number;
  readonly costs: number;
  readonly result: number;
  /** What the desk's credits and tax losses took off the bank's tax expense, by the bank's own return (`state.closes`), less credits taken back; and the cost of its shares that ran off in it, below zero. */
  readonly saved: number;
  readonly shares: number;
}
export interface CommunityDeskView {
  readonly family: 'community';
  readonly id: number;
  readonly line: string;
  readonly holder: 'bank' | 'bankSub' | 'parentSub';
  readonly partner: boolean;
  readonly winding: boolean;
  readonly stopped: boolean;
  /** Why nothing can be signed for it now; null where an order may be. */
  readonly closed: string | null;
  /** What was signed for the month and is dropped by a closing signed beside it: how many offers. */
  readonly dropped: number;
  readonly policy: CommunityPolicy;
  readonly handed: Readonly<Record<ControlMode, CommunityPolicy>>;
  readonly offers: readonly CommunityOffer[];
  readonly holdings: readonly CommunityHolding[];
  /** The public welfare limit: the bank's own desk, its corporation, what is left, and the share of capital it is. `binds`: whether it holds this line. */
  readonly limit: { readonly cap: number; readonly direct: number; readonly within: number; readonly total: number; readonly room: number; readonly share: number; readonly binds: boolean };
  /** Holdings it may still take on in the coming month, by its people. */
  readonly places: number;
  /** Counted toward the development the act asks of the bank. */
  readonly development: number;
  /** What a corporation lacks to pay what it owes and has promised. */
  readonly lacks: number;
  /** Credits still to come, by calendar year, as things stand. */
  readonly ahead: readonly { readonly year: number; readonly credits: number; readonly losses: number }[];
  /** Credits its shares have earned that have paid no tax yet, and what of them the books count on; null where none was ever earned. */
  readonly carried: { readonly carried: number; readonly counted: number } | null;
  readonly breakEven: { readonly monthly: number; readonly margin: number; readonly balance: number | null };
  readonly team: { readonly officers: number; readonly analysts: number };
  readonly joins: number | null;
  readonly expires: number;
  /** The row of Partnerships its agreement is renewed in. */
  readonly agreement: string | null;
  readonly months: readonly CommunityMonth[];
}

const KEPT = 2 * MONTHS_PER_YEAR;
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
/** A desk's own part of what credits did to the bank's tax expense in a month, turned round: what they saved. */
const savedIn = (s: GameState, id: number, month: number): number => -(s.closes[month]?.bank.tax.credits?.desks.find(([desk]) => desk === id)?.[1] ?? 0);
function monthOfDesk({ book: _book, offers: _offers, luck: _luck, means: _means, ...record }: Close, saved: number): CommunityMonth {
  const { work: w } = record, interest = w.loanInterest + w.depositInterest, losses = record.provision + w.impaired;
  return { record, interest, losses, costs: record.cost, result: interest - losses - record.cost, saved: saved || 0, shares: -w.amortized || 0 };
}
function nextOf(c: Catalog, h: Holding, month: number): CommunityHolding['next'] {
  if (!unfunded(h) || h.late) return null;
  for (let m = month; m < h.opened + h.months; m++) { const amount = due(c.config.community, h, m); if (amount > 0) return { month: m, amount }; }
  return null;
}
/** What the funds held should still bring, month by month to the last, added up by calendar year. */
function aheadOf(c: Catalog, book: readonly Holding[], month: number): CommunityDeskView['ahead'] {
  const { credits: law, year } = fundRulesOf(c), rows = new Map<number, { credits: number; losses: number }>();
  for (const h of book) if (h.fund && isFund(h.kind)) {
    const p = law[h.kind];
    let { credits, losses } = h.fund;
    for (let m = month; m < h.fund.service + p.compliance && (credits || losses); m++) {
      const got = monthOf(p, m - h.fund.service + 1, credits, losses), row = rows.get(year(m)) ?? { credits: 0, losses: 0 };
      credits -= got.credit; losses -= got.loss;
      rows.set(year(m), { credits: row.credits + got.credit, losses: row.losses + got.loss });
    }
  }
  return [...rows].sort(([a], [b]) => a - b).map(([at, row]) => ({ year: at, ...row }));
}

/** Null where it is not set up: it has no desk until its owner has paid for one. */
export function communityDetail(c: Catalog, s: GameState, b: BusinessCase): CommunityDeskView | null {
  const d: Desk | undefined = s.entityBooks?.communities?.find((x) => x.id === b.id), month = s.meta.monthIndex;
  if (!d) return null;
  const all = communityView(c, s, b), { route } = agreement(s, b.id), partner = route.mode === 'partner', book = bookOf(d), holder = holderOf(b.terms.line), mode = (to: ControlMode) => handedTo(c, s, d, to), { credits } = s.bank.tax;
  const [officers = 0, analysts = 0] = all.team, { cap, direct, within, total, room, share, binds } = all.limit;
  return {
    family: 'community', id: b.id, line: b.terms.line, holder, partner, winding: d.exit !== undefined || b.status === 'runoff', stopped: b.status === 'suspended',
    closed: d.completed !== undefined ? DESK_OVER : d.exit !== undefined ? DESK_ENDING : communityTaken(s, d), dropped: b.pending === 'runoff' ? (d.pending?.takes?.length ?? 0) : 0,
    policy: { ...d.policy }, handed: { manual: mode('manual'), policy: mode('policy'), delegated: mode('delegated') },
    offers: all.offers.map((x) => ({
      offer: x.offer, kind: x.kind, amount: x.amount, part: x.part, rate: x.rate, over: x.fund ? 0 : x.rate - treasuryYield(s.rates, x.months), months: x.months, draws: x.draws,
      fund: x.fund && 'fault' in x ? { ...x.fund, credits: x.credits ?? 0, losses: x.losses ?? 0, fault: x.fault } : null,
    })),
    holdings: book.map((h) => ({
      id: h.id, kind: h.kind, opened: h.opened, amount: h.amount, unfunded: unfunded(h), balance: h.balance, rate: h.rate, until: h.opened + h.months, late: h.late, next: nextOf(c, h, month),
      fund: h.fund ? { service: h.fund.service, credits: h.fund.credits, losses: h.fund.losses, had: sum(h.fund.got, ([, n]) => n) } : null,
    })),
    limit: { cap, direct, within, total, room, share, binds }, places: d.exit === undefined ? slotsOf(c.config.community, route, d, month, d.seats, book.length) : 0, development: all.developmentHeld, lacks: all.lacks,
    ahead: aheadOf(c, book, month), carried: credits?.desks.some((one) => one.id === b.id) ? waitingCredits(credits, b.id) : null, breakEven: { monthly: all.breakEven.monthlyCost, margin: all.breakEven.margin, balance: all.breakEven.balance },
    team: { officers, analysts }, joins: d.seats || d.exit !== undefined ? null : (d.hire ?? null), expires: d.expires, agreement: agreementOf(b), months: d.history.slice(-KEPT).map((h) => monthOfDesk(h, savedIn(s, b.id, h.month))),
  };
}

export interface CommunityTeam {
  readonly family: 'community';
  readonly people: number;
  readonly officers: number;
  readonly analysts: number;
  readonly payroll: number;
  /** Systems and the monthly review. */
  readonly running: number;
  /** New holdings a month, and holdings in hand, at full pace. */
  readonly closes: number;
  readonly span: number;
}
export function communityTeam(c: Catalog, { route }: BusinessTerms): CommunityTeam {
  const q = c.config.community, partner = route.mode === 'partner', seats = staffOf(route), { payroll, cost } = costOf(c, partner, seats, true, [], 'open'), [officers = 0, analysts = 0] = team(q, partner, seats);
  return { family: 'community', people: officers + analysts, officers, analysts, payroll, running: cost - payroll, closes: seats * q.team.closes, span: seats * q.team.span };
}
