/**
 * What the player may do with each business, for the screens (Stage 35, B3): which orders are open to it and why the rest are
 * not, the terms its desk works on beside those the player has set, one change of terms made to several of them, and what each
 * line earned month by month. What is open is never reckoned here a second time: each order is tried on a copy of the game by
 * the engine that would take it, and its own reason is given. Nothing in the month reads this file, and nothing of it is saved.
 */
import {
  handoverOf, type BusinessCase, type BusinessCommand, type BusinessTerms, type ControlMode, type ServicePolicy, type ServicePool, type StaffPosture, type TitleCompanyPolicy,
} from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch, ValidationResult } from '../game/decisions';
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { deskAt, deskDone } from './companies';
import { profitability } from './health';
import { profile } from './powers';
import { proposedTerms } from './proposed-terms';
import { isOutsourced, isStressed, type Team } from './service';
import { hostOf } from './standing';
import { priceOf, type Desk as TitleDesk } from './title-company';
import { handed, LINES, serviceHanded, type Line } from './who-decides';

/** Signs a patch on a copy of the game: what the game itself would answer. */
export type TryOut = (patch: DecisionPatch) => ValidationResult;
export const NO_REASON = 'It is not open to the business as it stands.';
const OVER = 'The bank is closed, or the board has removed you. Nothing more can be signed.';
/** Why the game would not take it; null where it would. */
export const barOf = ({ ok, issues }: ValidationResult): string | null =>
  ok ? null : (issues.find((issue) => issue.reason)?.reason ?? (issues.some((issue) => issue.control === 'career') ? OVER : NO_REASON));

export const BUSINESS_ACTS = ['renew', 'restart', 'cancel', 'runoff', 'convert', 'offer'] as const;
export type BusinessAct = (typeof BUSINESS_ACTS)[number];
export interface OpenAct {
  readonly action: BusinessAct;
  /** Why it cannot be signed now; null where it can. An order that names a sum or a partner is asked on the terms proposed. */
  readonly why: string | null;
}
export interface OrdersOpen {
  readonly acts: readonly OpenAct[];
  /** The terms an outside company would take the business over on, as the game proposes them; null where none could. */
  readonly handover: BusinessTerms | null;
}

const WITH_US = 'An outside company runs it for the bank already.';
const CARDS = 'A card business cannot be handed over while it is at work. It can be closed instead.';
const PART = 'It is part of another business, and has no desk of its own to hand over.';
const NO_PARTNER = 'No outside company runs this line for a bank.';
/** The terms a business would be handed over on: those of its own line with an outside company, or of referrals where it advises on wealth. */
function handoverTerms(c: Catalog, s: GameState, b: BusinessCase): BusinessTerms | null {
  return proposedTerms(c, s, profile(c, b.terms.wealth ? 'networking' : b.terms.line), 'partner')?.terms ?? null;
}
function handoverBar(c: Catalog, s: GameState, b: BusinessCase, terms: BusinessTerms | null, tryOut: TryOut): string | null {
  if (b.terms.route.mode === 'partner') return WITH_US;
  if (b.terms.cards || b.terms.issuing) return CARDS;
  if (profile(c, b.terms.line).addonOf) return PART;
  return terms ? barOf(tryOut({ business: { action: 'convert', month: s.meta.monthIndex, id: b.id, ...handoverOf(terms) } })) : NO_PARTNER;
}

/** What is open to a business, whatever it stands at. Null where the bank has no such business. */
export function ordersOpen(c: Catalog, s: GameState, id: number, tryOut: TryOut): OrdersOpen | null {
  const b = s.businesses.cases.find((x) => x.id === id), month = s.meta.monthIndex;
  if (!b) return null;
  const terms = handoverTerms(c, s, b), ask = (business: BusinessCommand) => barOf(tryOut({ business }));
  const why = (action: BusinessAct) =>
    action === 'convert' ? handoverBar(c, s, b, terms, tryOut) : action === 'offer' ? ask({ action, month, id, share: 1, askingCents: 1 }) : ask({ action, month, id });
  return { acts: BUSINESS_ACTS.map((action) => ({ action, why: why(action) })), handover: terms };
}

type Pricing = ServicePolicy['pricing'];
export const DESK_CONTROLS = ['mode', 'pricing', 'growth', 'posture'] as const;
export type DeskControl = (typeof DESK_CONTROLS)[number];
/** The terms every kind of desk is asked for alike; null where a line has no such term. */
export interface CommonTerms {
  readonly pricing: Pricing | null;
  /** The most customers it takes in a month, in what its kind counts. */
  readonly growth: number | null;
  readonly posture: StaffPosture | null;
}
export interface DeskTerms {
  readonly id: number;
  readonly line: string;
  /** Who decides on it; null where it is not set up, is part of another business, or follows an area of the bank's. */
  readonly mode: ControlMode | null;
  /** The area whose mode it follows, for the lines that have none of their own. */
  readonly follows: 'loanPricing' | 'mortgageSales' | null;
  /** What the player has set for it. */
  readonly set: CommonTerms;
  /** What the coming month would run on, as things stand: a rule or a department head may keep it closer than it is set. */
  readonly inForce: CommonTerms;
  /** Why each of its terms cannot be changed now; null where it can. */
  readonly takes: Readonly<Record<DeskControl, string | null>>;
  /** The rest of what a service desk is run on; null for every other kind. */
  readonly service: {
    readonly pool: ServicePool;
    readonly policy: ServicePolicy;
    /** The same once each mode decides: taken back or given away, a desk goes on with what is in force (26 §1). */
    readonly handed: Readonly<Record<ControlMode, ServicePolicy>>;
    /** An outside company brings the people: the bank sets no number of them. */
    readonly outside: boolean;
    readonly team: Team;
    /** Those hired and not there yet, by the month of the game they start in. */
    readonly joining: readonly { readonly month: number; readonly people: number }[];
  } | null;
}

const NOTHING: CommonTerms = { pricing: null, growth: null, posture: null };
export const NOT_SET_UP = 'It is not set up yet. Its terms can be changed once it is.';
const ENDING = 'It is winding down, and takes nobody new on any terms.';
const FINISHED = 'It is over.';
const PART_OF = 'It is part of another business, and works on the terms of that one.';
export const SIGNED = 'An order of its own is signed this month, and it takes one a month. Change its terms next month.';
const OWN_PRICE = 'It charges by a figure of its own, not by a step under or over a usual price.';
const OWN_LIMIT = 'It is held by a limit of its own kind, not by a number of new customers a month.';
const OWN_TEAM = 'Its team is set by its own terms, and has no posture.';
const OUTSIDE_TEAM = 'The outside company brings the people: how many is not the bank’s to set.';
const ONE_OF_A_KIND = 'One change can hold the order of one business of this kind. Change this one by itself.';
const FOLLOWS = {
  loanPricing: 'It has no mode of its own: whoever decides loan pricing decides on it.',
  mortgageSales: 'It has no mode of its own: whoever decides mortgage sales decides on it.',
} as const;

/** The orders by which each kind of company desk is told its terms. */
const ORDERS: Readonly<Record<Line, 'syndications' | 'underwriting' | 'insurer' | 'community' | 'titleCompany' | 'dataServices' | 'swaps' | 'securitization'>> = {
  syndications: 'syndications', underwriters: 'underwriting', insurers: 'insurer', communities: 'community', titleCompanies: 'titleCompany', dataServices: 'dataServices', swaps: 'swaps', trusts: 'securitization',
};
type OwnDesk = Parameters<typeof handed>[3] & { readonly id: number; readonly pending?: object | undefined };
const same = (why: string) => ({ mode: why, pricing: why, growth: why, posture: why });

function termsOf(c: Catalog, s: GameState, b: BusinessCase, lean: () => boolean): DeskTerms {
  const { id, terms: { line } } = b, service = s.entityBooks?.services?.desks.find((d) => d.id === id);
  const none = { id, line, mode: null, follows: null, set: NOTHING, inForce: NOTHING, service: null };
  const kind = LINES.find((key) => s.entityBooks?.[key]?.some((d) => d.id === id)), own = kind && (s.entityBooks?.[kind] as readonly OwnDesk[] | undefined)?.find((d) => d.id === id);
  const exit = (service ?? own)?.exit !== undefined || b.status === 'runoff';
  if (service) {
    const { policy } = service, outside = isOutsourced(b, service), held = policy.mode === 'delegated' && isStressed(s, b, service.history.at(-1));
    const set = { pricing: policy.pricing, growth: policy.growth, posture: outside ? null : policy.posture };
    return {
      ...none, mode: policy.mode, set,
      inForce: { pricing: policy.pricing, growth: held ? 0 : policy.growth, posture: outside ? null : policy.mode !== 'manual' && lean() ? 'lean' : policy.posture },
      takes: exit ? same(ENDING) : { mode: null, pricing: null, growth: null, posture: outside ? OUTSIDE_TEAM : null },
      service: {
        pool: service.pool, policy: { ...policy }, outside,
        handed: { manual: serviceHanded(s, service, 'manual'), policy: serviceHanded(s, service, 'policy'), delegated: serviceHanded(s, service, 'delegated') },
         team: { ...service.team }, joining: service.hires.map((h) => ({ month: h.due, people: h.team.producers + h.team.support + h.team.managers })),
      },
    };
  }
  if (own && kind) {
    const { mode } = own.policy, title = kind === 'titleCompanies' ? (own as unknown as TitleDesk) : null, wait = exit ? ENDING : own.pending ? SIGNED : null;
    const policy = title && (title.pending?.policy ?? title.policy);
    return {
      ...none, mode: own.pending?.policy?.mode ?? mode,
      set: { ...NOTHING, pricing: policy?.price ?? null }, inForce: { ...NOTHING, pricing: policy && title ? priceOf(c, policy, title.history) : null },
      takes: exit ? same(ENDING) : { mode: wait, pricing: title ? wait : OWN_PRICE, growth: OWN_LIMIT, posture: OWN_TEAM },
    };
  }
  const follows = line === 'sba' || b.terms.lease ? 'loanPricing' as const : b.terms.mortgage || b.terms.servicing ? 'mortgageSales' as const : null;
  const opened = !!deskAt(s.entityBooks, id) || !!s.mortgages?.some((d) => d.id === id);
  if (follows && opened) return { ...none, follows, takes: exit ? same(ENDING) : { mode: FOLLOWS[follows], pricing: OWN_PRICE, growth: OWN_LIMIT, posture: OWN_TEAM } };
  const over = b.status === 'refused' || b.status === 'cancelled' || (exit && deskDone(s, b, s.meta.monthIndex));
  return { ...none, takes: same(over ? FINISHED : exit ? ENDING : hostOf(c, s, b) ? PART_OF : NOT_SET_UP) };
}
/** Every business's terms, in the order they were proposed. `lean`: whether a rule has the bank's functions run lean in the coming month; asked at most once. */
export function deskTerms(c: Catalog, s: GameState, lean: () => boolean): DeskTerms[] {
  let known: boolean | null = null;
  return s.businesses.cases.map((b) => termsOf(c, s, b, () => (known ??= lean())));
}

/** One change of terms for several businesses: what is left out stays as each has it. */
export interface TermsChange {
  readonly mode?: ControlMode;
  readonly pricing?: Pricing;
  readonly posture?: StaffPosture;
  /** The most new customers a month: one figure for all, or each its own times so much. */
  readonly growth?: { readonly to: number } | { readonly times: number };
}
export interface ChangedTerm {
  readonly what: DeskControl;
  readonly from: string | number;
  readonly to: string | number;
}
export interface ChangedLine {
  readonly id: number;
  readonly line: string;
  readonly pool: ServicePool | null;
  readonly changes: readonly ChangedTerm[];
  /** What is asked and it cannot take, with the reason. */
  readonly cannot: readonly { readonly what: DeskControl; readonly why: string }[];
}
export interface TermsPlan {
  /** All of it as one order; null where nothing would change. */
  readonly patch: DecisionPatch | null;
  readonly lines: readonly ChangedLine[];
}
const MOST_GROWTH = 1_000_000;

/** The change made to those businesses that take it, as one patch, with what each would have and what it cannot take and why. Each is tried alone, and then with those before it. */
export function changeTerms(c: Catalog, s: GameState, ids: readonly number[], change: TermsChange, lean: () => boolean, tryOut: TryOut): TermsPlan {
  const month = s.meta.monthIndex, rows = deskTerms(c, s, lean).filter((row) => ids.includes(row.id));
  let patch: DecisionPatch = {};
  const lines = rows.map((row): ChangedLine => {
    const changes: ChangedTerm[] = [], cannot: { what: DeskControl; why: string }[] = [], { id, line, set, takes } = row, pool = row.service?.pool ?? null;
    const asked: Partial<Record<DeskControl, string | number>> = {
      ...(change.mode ? { mode: change.mode } : {}), ...(change.pricing ? { pricing: change.pricing } : {}), ...(change.posture ? { posture: change.posture } : {}),
      ...(change.growth ? { growth: 'to' in change.growth ? change.growth.to : Math.min(MOST_GROWTH, Math.round((set.growth ?? 0) * change.growth.times)) } : {}),
    };
    const now = { mode: row.mode, ...set };
    for (const what of DESK_CONTROLS) {
      const to = asked[what], from = now[what];
      if (to === undefined) continue;
      if (takes[what] !== null) cannot.push({ what, why: takes[what] });
      else if (from !== null && from !== to) changes.push({ what, from, to });
    }
    const refuse = (why: string): ChangedLine => ({ id, line, pool, changes: [], cannot: [...cannot, ...changes.map(({ what }) => ({ what, why }))] });
    if (!changes.length) return { id, line, pool, changes, cannot };
    const taken = Object.fromEntries(changes.map(({ what, to }) => [what, to])) as { mode?: ControlMode; pricing?: Pricing; growth?: number; posture?: StaffPosture };
    const { mode, ...rest } = taken, desk = s.entityBooks?.services?.desks.find((d) => d.id === id);
    let one: DecisionPatch, all: DecisionPatch;
    if (desk) {
      // Taken back or given away, it goes on with what is in force where nothing else is asked (26 §1).
      const policy: ServicePolicy = { ...(mode ? serviceHanded(s, desk, mode) : desk.policy), ...rest };
      one = { service: { month, lines: [{ id, policy }] } };
      all = { ...patch, service: { month, lines: [...(patch.service?.lines ?? []), { id, policy }] as unknown as NonNullable<DecisionPatch['service']>['lines'] } };
    } else {
      const kind = LINES.find((key) => s.entityBooks?.[key]?.some((d) => d.id === id)) as Line, own = (s.entityBooks?.[kind] as readonly OwnDesk[]).find((d) => d.id === id) as OwnDesk;
      const key = ORDERS[kind], terms = mode ? handed(c, s, kind, own, mode) : own.policy;
      if (patch[key]) return refuse(ONE_OF_A_KIND);
      one = { [key]: { month, id, policy: { ...terms, ...(rest.pricing ? { price: rest.pricing satisfies TitleCompanyPolicy['price'] } : {}) } } };
      all = { ...patch, ...one };
    }
    const why = barOf(tryOut(one)) ?? barOf(tryOut(all));
    if (why !== null) return refuse(why);
    patch = all;
    return { id, line, pool, changes, cannot };
  });
  return { patch: Object.keys(patch).length ? patch : null, lines };
}

/** What a line of business came to after tax over the months of the last year it has been there, cents: its share of the bank's common costs is in it. */
export interface LineResult {
  readonly line: string;
  /** The months closed, the last one last. */
  readonly months: readonly { readonly month: number; readonly net: number }[];
  readonly net: number;
}
export function lineResults(parts: EngineParts, s: GameState): LineResult[] {
  if (!s.management.history.length || !s.businesses.cases.length) return [];
  const lines = new Set(s.businesses.cases.map((b) => b.terms.line));
  return profitability(parts, s, { dimension: 'line', span: 'trailing' }).health.filter((row) => lines.has(row.name)).map((row) => {
    // The months before it was there say nothing of it.
    const first = row.monthly.findIndex((m) => m.net !== 0 || m.revenue !== 0 || m.direct !== 0 || m.allocated !== 0 || m.overhead !== 0);
    return { line: row.name, net: row.net, months: first < 0 ? [] : row.monthly.slice(first).map(({ month, net }) => ({ month, net })) };
  });
}
