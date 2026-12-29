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
import { deskAt, endedIn, openingPaid } from './companies';
import { profitability } from './health';
import { profile } from './powers';
import { proposedTerms } from './proposed-terms';
import { worded } from './refusals';
import { isOutsourced, isStressed, type Team } from './service';
import { finished, hostOf } from './standing';
import { priceOf, type Desk as TitleDesk } from './title-company';
import { handed, LINES, ruleHolds, serviceHanded, takenBack, type Line } from './who-decides';

/** Signs a patch on a copy of the game: what the game itself would answer. */
export type TryOut = (patch: DecisionPatch) => ValidationResult;
/** The same with the copy it was signed on, to read what then stands. */
export type SignOn = (patch: DecisionPatch) => { readonly result: ValidationResult; readonly copy: GameState };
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
  return terms ? worded(c, s, barOf(tryOut({ business: { action: 'convert', month: s.meta.monthIndex, id: b.id, ...handoverOf(terms) } }))) : NO_PARTNER;
}

/** What is open to a business, whatever it stands at. Null where the bank has no such business. */
export function ordersOpen(c: Catalog, s: GameState, id: number, tryOut: TryOut): OrdersOpen | null {
  const b = s.businesses.cases.find((x) => x.id === id), month = s.meta.monthIndex;
  if (!b) return null;
  const terms = handoverTerms(c, s, b), ask = (business: BusinessCommand) => worded(c, s, barOf(tryOut({ business })));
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
/** A business taken by hand with staffing is the hand's for that month, whatever is signed beside it (26 §1; `followHand`): the order would be answered and come to nothing. */
const TAKEN_BACK = 'Staffing was taken by hand this month, and every business with it. A policy or a department head may be given this one from next month.';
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
    const { policy } = service, outside = isOutsourced(b, service), last = service.history.at(-1);
    // A rule takes nobody after a close that found trouble.
    const held = (policy.mode !== 'manual' && ruleHolds(last)) || (policy.mode === 'delegated' && isStressed(s, b, last));
    const set = { pricing: policy.pricing, growth: policy.growth, posture: outside ? null : policy.posture };
    return {
      ...none, mode: policy.mode, set,
      inForce: { pricing: policy.pricing, growth: held ? 0 : policy.growth, posture: outside ? null : policy.mode !== 'manual' && lean() ? 'lean' : policy.posture },
      takes: exit ? same(ENDING) : { mode: takenBack(s) ? TAKEN_BACK : null, pricing: null, growth: null, posture: outside ? OUTSIDE_TEAM : null },
      service: {
        pool: service.pool, policy: { ...policy }, outside,
        handed: { manual: serviceHanded(s, service, 'manual'), policy: serviceHanded(s, service, 'policy'), delegated: serviceHanded(s, service, 'delegated') },
        team: { ...service.team }, joining: service.hires.filter((h) => h.due >= s.meta.monthIndex).map((h) => ({ month: h.due, people: h.team.producers + h.team.support + h.team.managers })),
      },
    };
  }
  if (own && kind) {
    const title = kind === 'titleCompanies' ? (own as unknown as TitleDesk) : null, wait = exit ? ENDING : own.pending ? SIGNED : null, ordered = own.pending?.policy;
    // What is signed for the month, as the hand has it where staffing was taken back this month: what the lock makes of it (`followHand`).
    const policy = !ordered ? own.policy : ordered.mode !== 'manual' && takenBack(s) ? handed(c, s, kind, own, 'manual', ordered) : ordered, closing = title && (policy as TitleCompanyPolicy);
    return {
      ...none, mode: policy.mode,
      set: { ...NOTHING, pricing: closing?.price ?? null }, inForce: { ...NOTHING, pricing: closing && title ? priceOf(c, closing, title.history) : null },
      takes: exit ? same(ENDING) : { mode: wait ?? (takenBack(s) ? TAKEN_BACK : null), pricing: title ? wait : OWN_PRICE, growth: OWN_LIMIT, posture: OWN_TEAM },
    };
  }
  const follows = line === 'sba' || b.terms.lease ? 'loanPricing' as const : b.terms.mortgage || b.terms.servicing ? 'mortgageSales' as const : null;
  const opened = !!deskAt(s.entityBooks, id) || !!s.mortgages?.some((d) => d.id === id);
  if (follows && opened) return { ...none, follows, takes: exit ? same(ENDING) : { mode: FOLLOWS[follows], pricing: OWN_PRICE, growth: OWN_LIMIT, posture: OWN_TEAM } };
  return { ...none, takes: same(finished(s, b) ? FINISHED : exit ? ENDING : hostOf(c, s, b) ? PART_OF : NOT_SET_UP) };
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
/** One term of a business before a change and with it: what the player has set, and what the coming month runs on, which a rule or a department head may keep closer. */
export interface ChangedTerm {
  readonly what: DeskControl;
  readonly from: { readonly set: string | number; readonly runs: string | number };
  readonly to: { readonly set: string | number; readonly runs: string | number };
}
export interface ChangedLine {
  readonly id: number;
  readonly line: string;
  readonly pool: ServicePool | null;
  /** Every term that is set or runs otherwise with it, asked for or not: taking a business by hand sets what was in force. */
  readonly changes: readonly ChangedTerm[];
  /** What is asked, is set so already, and does not run so: a rule keeps something else in force, and goes on to. */
  readonly kept: readonly ChangedTerm[];
  /** Who decides with it, where the business has a mode of its own. */
  readonly mode: ControlMode | null;
  /** What is asked and it cannot take, with the reason. */
  readonly cannot: readonly { readonly what: DeskControl; readonly why: string }[];
}
export interface TermsPlan {
  /** All of it as one order; null where nothing would change. */
  readonly patch: DecisionPatch | null;
  readonly lines: readonly ChangedLine[];
}
const MOST_GROWTH = 1_000_000;

const valuesOf = (row: DeskTerms, what: DeskControl) => {
  const set = what === 'mode' ? row.mode : row.set[what], runs = what === 'mode' ? row.mode : row.inForce[what];
  return set === null || runs === null ? null : { set, runs };
};
/** What stands of a business once a patch is signed, before the month is played; null where the game would not take it. */
export function termsAfter(c: Catalog, id: number, patch: DecisionPatch, lean: () => boolean, signOn: SignOn): DeskTerms | null {
  const { result, copy } = signOn(patch), b = copy.businesses.cases.find((x) => x.id === id);
  return result.ok && b ? termsOf(c, copy, b, lean) : null;
}

/**
 * The change made to those businesses that take it, as one patch, with what each would have and what it cannot take and why.
 * Each is tried alone, and then with those before it. What is told as changed is read from the copy it was signed on, set
 * beside what stood before: what is asked is signed even where the player has set it so already, since a rule may keep
 * another term in force, and taking the business by hand would otherwise make the rule's the player's own (26 §1).
 */
export function changeTerms(c: Catalog, s: GameState, ids: readonly number[], change: TermsChange, lean: () => boolean, signOn: SignOn): TermsPlan {
  const month = s.meta.monthIndex, rows = deskTerms(c, s, lean).filter((row) => ids.includes(row.id));
  let patch: DecisionPatch = {};
  const lines = rows.map((row): ChangedLine => {
    const cannot: { what: DeskControl; why: string }[] = [], { id, line, set, takes } = row, about = { id, line, pool: row.service?.pool ?? null };
    const asked: { mode?: ControlMode; pricing?: Pricing; posture?: StaffPosture; growth?: number } = {
      ...(change.mode ? { mode: change.mode } : {}), ...(change.pricing ? { pricing: change.pricing } : {}), ...(change.posture ? { posture: change.posture } : {}),
      ...(change.growth ? { growth: 'to' in change.growth ? change.growth.to : Math.min(MOST_GROWTH, Math.round((set.growth ?? 0) * change.growth.times)) } : {}),
    };
    // A business the hand has already stays the hand's: that is no order that would come to nothing.
    if (asked.mode === row.mode) delete asked.mode;
    const wanted = DESK_CONTROLS.filter((what) => asked[what] !== undefined), taken = wanted.filter((what) => takes[what] === null);
    for (const what of wanted) if (takes[what] !== null) cannot.push({ what, why: takes[what] });
    const left = (more: readonly DeskControl[], why: string): ChangedLine => ({ ...about, mode: row.mode, changes: [], kept: [], cannot: [...cannot, ...more.map((what) => ({ what, why }))] });
    if (!taken.length) return { ...about, mode: row.mode, changes: [], kept: [], cannot };
    const mode = taken.includes('mode') ? asked.mode : undefined, pricing = taken.includes('pricing') ? asked.pricing : undefined, desk = s.entityBooks?.services?.desks.find((d) => d.id === id);
    const kind = desk ? undefined : LINES.find((key) => s.entityBooks?.[key]?.some((d) => d.id === id));
    let one: DecisionPatch, all: DecisionPatch;
    if (kind) {
      const own = (s.entityBooks?.[kind] as readonly OwnDesk[]).find((d) => d.id === id) as OwnDesk, key = ORDERS[kind], terms = mode ? handed(c, s, kind, own, mode) : own.policy;
      if (patch[key]) return left(taken, ONE_OF_A_KIND);
      one = { [key]: { month, id, policy: { ...terms, ...(pricing ? { price: pricing satisfies TitleCompanyPolicy['price'] } : {}) } } };
      all = { ...patch, ...one };
    } else {
      // Given away, or taken by hand by itself, it has the terms it was set to where nothing else is asked, and a lean posture stays (`serviceHanded`).
      const base = (mode ? serviceHanded(s, desk as NonNullable<typeof desk>, mode) : (desk as NonNullable<typeof desk>).policy);
      const policy: ServicePolicy = { ...base, ...(pricing ? { pricing } : {}), ...(taken.includes('growth') ? { growth: Number(asked.growth) } : {}), ...(taken.includes('posture') && asked.posture ? { posture: asked.posture } : {}) };
      one = { service: { month, lines: [{ id, policy }] } };
      all = { ...patch, service: { month, lines: [...(patch.service?.lines ?? []), { id, policy }] as unknown as NonNullable<DecisionPatch['service']>['lines'] } };
    }
    const why = barOf(signOn(one).result) ?? barOf(signOn(all).result);
    if (why !== null) return left(taken, why);
    const then = termsAfter(c, id, one, lean, signOn) as DeskTerms, changes: ChangedTerm[] = [], kept: ChangedTerm[] = [];
    for (const what of DESK_CONTROLS) {
      const from = valuesOf(row, what), to = valuesOf(then, what);
      if (!from || !to) continue;
      if (from.set !== to.set || from.runs !== to.runs) changes.push({ what, from, to });
      else if (taken.includes(what) && to.runs !== to.set) kept.push({ what, from, to });
    }
    if (changes.length) patch = all;
    return { ...about, mode: then.mode, changes, kept, cannot };
  });
  return { patch: Object.keys(patch).length ? patch : null, lines };
}

/** What a line of business came to after tax over the months of the last year it has been there, cents: its share of the bank's common costs is in it. */
export interface LineResult {
  readonly line: string;
  /** The months closed, the last one last. */
  readonly months: readonly { readonly month: number; readonly net: number }[];
  readonly net: number;
  /** The line in whose row at the bank its work is counted, where that is not its own (`office-work.ts`). */
  readonly within?: string;
}
export function lineResults(parts: EngineParts, s: GameState): LineResult[] {
  if (!s.management.history.length || !s.businesses.cases.length) return [];
  const lines = new Set(s.businesses.cases.map((b) => b.terms.line));
  const { health, offices } = profitability(parts, s, { dimension: 'line', span: 'trailing' });
  return health.filter((row) => lines.has(row.name)).map((row) => {
    // The months before it was there say nothing of it, nor do those of one the bank had in the line before it.
    const mine = s.businesses.cases.filter((b) => b.terms.line === row.name && openingPaid(s, b)), ended = Math.max(-1, ...mine.slice(0, -1).map((b) => endedIn(s, b) ?? -1));
    const first = row.monthly.findIndex((m) => m.month > ended && (m.net !== 0 || m.revenue !== 0 || m.direct !== 0 || m.allocated !== 0 || m.overhead !== 0));
    const months = first < 0 ? [] : row.monthly.slice(first).map(({ month, net }) => ({ month, net }));
    const office = offices?.find((one) => one.line === row.name);
    return { line: row.name, net: ended < 0 ? row.net : months.reduce((all, one) => all + one.net, 0), months, ...(office ? { within: office.row } : {}) };
  });
}
