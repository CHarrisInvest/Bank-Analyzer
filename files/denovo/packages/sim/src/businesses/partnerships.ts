/**
 * Every agreement the bank and its group have with an outside company (Stage 35, C2), in one shape for every family: who, for
 * what, the share, until when, what it earned, whether it can be renewed and what follows where it cannot; the offers that wait
 * for an answer; and the companies the bank relies on, with what stops where one fails and what must then be started again.
 * Each family keeps its dates in its own way, and `contractsOf` is the one place that knows them. Whether a renewal or an answer
 * would be taken is never reckoned here a second time: each is tried on a copy of the game by the engine that would take it.
 * Nothing in the month reads this file, and nothing of it is saved.
 */
import {
  bidFor, companyName, launchTerms, partnershipsUi, renewAgreement, renewProgram, type AgreementOrder, type BusinessCase, type kinds, type ProgramOrder, type ProgramTerms,
} from '@denovo/config';
import { brokeredAllowed } from '../bank/wholesale';
import type { Catalog } from '../bank/catalog';
import { MONTHS_PER_YEAR } from '../core/time';
import { waiverHeld } from '../game/applications';
import type { DecisionPatch } from '../game/decisions';
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { companiesOf, COUNTED, dealersFailed, openedIn } from '../shocks/companies';
import type { ShocksView } from '../shocks/selectors';
import { failureCost } from '../shocks/suppliers';
import { appointments, licenseExpiry } from './agency';
import { barOf, lineResults, NOT_SET_UP, SIGNED, type LineResult, type TryOut } from './desk-terms';
import { inForce, labelOf } from './insurer-cover';
import { agreedUntil, asksRestart } from './lifecycle';
import { agreedWith, endsIn, extendedNow } from './agreement';
import { profile } from './powers';
import { standing } from './standing';

/** What the outside company is to the bank. */
export type AgreementKind =
  | 'partner' | 'broker' | 'cardIssuer' | 'cardProcessor' | 'merchantProcessor' | 'vendor' | 'clearing' | 'carrier' | 'secondCarrier' | 'poolCompanies' | 'swapDealer' | 'panel' | 'communitySource'
  | 'titleInsurer' | 'licensor' | 'stormCover' | 'program' | 'lender';
export interface AgreementRow {
  readonly key: string;
  readonly kind: AgreementKind;
  /** The business it is signed for, and its line; null for a partner who sends loans, whose agreement is the bank's own. */
  readonly business: number | null;
  readonly line: string | null;
  /** The companies it is with, as it names them, the one that renews it first: some are kept by a key and no name. */
  readonly companies: readonly string[];
  /** What it brings, where that is not told by the line: a kind of program, or the loans a partner sends. */
  readonly subject: string | null;
  readonly stage: 'coming' | 'running' | 'stopped' | 'ending';
  /** Whose share it is and of what: kept by the bank of what customers pay, or of what is spent on cards; or the company's, of the fees, of new policies, or of each loan. Null where it is paid by the piece or not at all. */
  readonly share: { readonly of: 'income' | 'spending' | 'fees' | 'policies' | 'loans'; readonly part: number } | null;
  /** The month of the game it ends in; null where it runs as long as the business does. */
  readonly until: number | null;
  /** The month the state's license of the business ends in, where it has one. */
  readonly license: number | null;
  /** What follows its end if it is not renewed: nothing new is taken; the business winds down; another company takes over; its accounts leave; or the company bears its storms alone. Null where it has no end. */
  readonly atEnd: 'stops' | 'windsDown' | 'another' | 'leaves' | 'uncovered' | null;
  /** Whether the line may be started again on a new agreement once the business is wound down; null where there is no line. */
  readonly again: boolean | null;
  readonly renewal: Renewal;
  /** Cents: what the business earned after tax with its share of common costs; what a program paid the bank in fees after its partner's part; or what a partner lent through the bank, which is no income. Null where nothing is kept of it. */
  readonly earned: { readonly basis: 'business' | 'fees' | 'lent'; readonly last: number; /** Over the last twelve months, or as many as there are. */ readonly year: number | null; /** Since it began. */ readonly total: number | null } | null;
  /** How its failure would reach the game: a draw of its own as a company the bank relies on; the line's own; or none. */
  readonly failure: 'relied' | 'own' | 'none';
  /** It has failed, and nobody takes its place under this agreement. */
  readonly failed: boolean;
  /** The company has failed for another line, and its successor goes on with this agreement as it stands. */
  readonly succeeded: boolean;
  /** The month a successor is there, while one of its companies is down. */
  readonly back: number | null;
  /** Whether the business waits for the player to start it again after a failure or an interruption. */
  readonly restarts: boolean;
  /** A review by which the company may leave: the month, the client assets it asks for and those it holds, cents. */
  readonly review: { readonly month: number; readonly least: number; readonly now: number } | null;
  /** Cover against storms: what the insurer bears of each, what is borne over that, and the premium of the year, cents. */
  readonly cover: { readonly retention: number; readonly limit: number; readonly premium: number } | null;
}
export interface Renewal {
  /** By an order in any month; by one in the month it ends; by new cover once it has ended; or in no way. */
  readonly how: 'order' | 'atEnd' | 'newCover' | 'none';
  /** Why the order would not be taken now; null where it would, or where there is none. */
  readonly why: string | null;
  /** The month it will run to by an order signed for the month to be played; null where none is. */
  readonly signed: number | null;
  /** What the order is drawn up from, and the months it may be made to run to: the first and the last, and the one proposed. */
  readonly agreement: { readonly order: AgreementOrder; readonly least: number; readonly most: number; readonly proposed: number } | null;
  readonly program: ProgramProposal | null;
}
/** What the player answers a program with. */
export interface ProgramProposal {
  readonly order: ProgramOrder;
  /** The terms in force, or the usual ones for an offer. */
  readonly proposed: ProgramTerms;
  /** The most it pays for an active account, cents, and the least part of the fees it asks for. */
  readonly ceiling: number;
  readonly minimum: number;
}
export interface OfferRow {
  readonly key: string;
  readonly kind: 'program' | 'lender';
  readonly business: number | null;
  readonly line: string | null;
  readonly company: string;
  readonly subject: string;
  /** The last month it can be answered in. */
  readonly until: number;
  /** The answer signed for the month to be played. */
  readonly signed: 'taken' | 'declined' | null;
  /** Why an answer would not be taken now; null where it would. */
  readonly why: string | null;
  /** Why a bid would be turned down as the month is played, whatever its terms: the bank may take no brokered deposits, or its agreement carries no more programs. */
  readonly doubt: 'brokered' | 'full' | null;
  readonly program: (ProgramProposal & { readonly brokered: boolean }) | null;
  /** What a partner who sends loans expects to send a month, cents, and is paid of each. */
  readonly loans: { readonly volume: number; readonly fee: number } | null;
}
export interface ReliedRow {
  readonly name: string;
  /** The bank's platform it provides, or null. */
  readonly platform: string | null;
  /** The businesses that stop while it is down, by number: those that name it, and every one at work for the provider of the bank's core. */
  readonly stops: readonly number[];
  /** Those of them that must then be started again by the player, and those of these that wait for it now: stopped while it is down, and nothing but the player's order in their way once it is back. */
  readonly restarts: readonly number[];
  readonly waiting: readonly number[];
  /** The month its successor is there; null while it works. */
  readonly back: number | null;
  /** A swap dealer that failed by its line's own draw: its successor serves the lines named here. */
  readonly failed: boolean;
  /** What its failure would cost the bank once, cents. */
  readonly cost: number;
}
export interface OwnAgreement {
  readonly business: number;
  readonly until: number;
  readonly renewal: Renewal;
}
export interface PartnershipsView {
  readonly month: number;
  readonly agreements: readonly AgreementRow[];
  /** The agreements of businesses that no outside company is part of: each is made longer on the page of its business. */
  readonly own: readonly OwnAgreement[];
  readonly offers: readonly OfferRow[];
  readonly relied: readonly ReliedRow[];
  /** The businesses set up and at work, stopped ones among them, by number: what `relied` names. */
  readonly businesses: readonly { readonly id: number; readonly line: string; /** Stopped already: one that a failure or a storm will stop is so only once the month has been played. */ readonly stopped: boolean }[];
}

interface Contract extends Pick<AgreementRow, 'kind' | 'companies' | 'share' | 'until' | 'atEnd'> {
  /** The order that makes it longer. */
  readonly by?: AgreementOrder['by'];
}
/** What a business's signed terms say of each agreement they hold, with the date of each as it stands. The one place that knows how each family keeps it. */
function contractsOf(s: GameState, b: BusinessCase): Contract[] {
  const { terms: t } = b, { route } = t, month = s.meta.monthIndex;
  const partner = route.mode === 'partner' ? route : null, kept = partner && { of: 'income' as const, part: partner.bankShare };
  const contract = (kind: AgreementKind, companies: readonly (string | undefined)[], until: number | null, more: Partial<Contract> = {}): Contract =>
    ({ kind, companies: companies.filter((name): name is string => !!name), until, share: null, atEnd: until === null ? null : 'stops', ...more });
  const named: Contract[] = [];
  if (t.cards) named.push(contract('cardIssuer', [t.cards.issuer], endsIn(b) ?? null, { share: { of: 'spending', part: t.cards.bps / 10_000 }, by: 'business' }));
  if (t.issuing) named.push(contract('cardProcessor', [t.issuing.processor, t.issuing.coBrand], endsIn(b) ?? null, { share: kept, by: 'business' }));
  if (t.merchant) {
    const desk = s.entityBooks?.services?.desks.find((d) => d.id === b.id), renewed = desk?.merchant?.action === 'renew' ? desk.merchant.expires : undefined;
    named.push(contract('merchantProcessor', [t.merchant.processor, t.merchant.network], renewed ?? desk?.history.at(-1)?.merchant?.carry.expires ?? t.merchant.expires, { share: kept, by: 'merchant' }));
  }
  if (t.lease?.vendor) named.push(contract('vendor', [t.lease.vendor.name], t.lease.vendor.expires, { share: kept, atEnd: 'windsDown' }));
  if (t.wealth?.network && partner) named.push(contract('broker', [partner.counterparty], endsIn(b) ?? null, { share: kept, by: 'business' }));
  if (t.wealth?.dealer) named.push(contract('clearing', [t.wealth.dealer.clearing], endsIn(b) ?? null, { by: 'business' }));
  if (t.agency) {
    const { agency } = t, after = (end: number) => (appointments(agency, Math.max(end, month)).length ? 'another' : partner ? 'windsDown' : 'stops');
    named.push(contract('carrier', [agency.carrier], agency.appointmentEnd, { atEnd: after(agency.appointmentEnd) }));
    if (agency.alternate) named.push(contract('secondCarrier', [agency.alternate.carrier], agency.alternate.end, { share: { of: 'policies', part: agency.alternate.share }, atEnd: after(agency.alternate.end) }));
  }
  if (t.arranger) named.push(contract('poolCompanies', [t.arranger.trustee, t.arranger.rater, t.arranger.servicer], agreedUntil(s, b), { by: 'securitization' }));
  if (t.underwriter) named.push(contract('clearing', [t.underwriter.clearing], agreedUntil(s, b), { by: 'underwriting' }));
  if (t.swap) named.push(contract('swapDealer', [t.swap.dealer], agreedUntil(s, b), { by: 'swaps' }));
  if (t.syndication) named.push(contract('panel', [t.syndication.panel], agreedUntil(s, b), { by: 'syndications' }));
  if (t.community) named.push(contract('communitySource', [t.community.source], agreedUntil(s, b), { by: 'community' }));
  if (t.titleCompany?.insurer) named.push(contract('titleInsurer', [t.titleCompany.insurer], null));
  if (t.dataServices) named.push(contract('licensor', [t.dataServices.licensor], null));
  // A partner that is none of these runs the business with the bank. The lines that settle for others and the trust department have an end of their own; the rest run as long as the business.
  if (partner && !named.some((one) => one.companies.includes(partner.counterparty)))
    named.unshift(contract('partner', [partner.counterparty], (t.ndfi ?? t.abl ?? t.warehouse ?? t.correspondent)?.expires ?? endsIn(b) ?? null, { share: kept, ...(t.trust ? { by: 'business' } : {}) }));
  return named;
}

const STAGES: Partial<Record<BusinessCase['status'], AgreementRow['stage']>> = { effective: 'running', suspended: 'stopped', runoff: 'ending' };
const NO_ORDER: Renewal = { how: 'none', why: null, signed: null, agreement: null, program: null };
/** Kinds whose failure is drawn by their own line's month. */
const OWN: readonly AgreementKind[] = ['merchantProcessor', 'swapDealer', 'program', 'stormCover'];
const LONG_ENOUGH = 'It runs as long as an agreement can be made to run already.';
/** A processor's agreement is renewed against its last statement. */
const NOT_CLOSED = 'It can be renewed once the business has closed its first month.';
export const NOT_YET = 'It can be renewed only in the month it ends.';
const deskOf = (s: GameState, id: number) => s.entityBooks?.services?.desks.find((d) => d.id === id);
/** Where the desk of each renewable agreement keeps the order of the month. */
const BOOKS = { syndications: 'syndications', underwriting: 'underwriters', swaps: 'swaps', securitization: 'trusts', community: 'communities' } as const;
interface OwnDesk {
  readonly id: number;
  readonly pending?: { readonly renew?: { readonly expires: number } | undefined } | undefined;
}

function renewalOf(s: GameState, b: BusinessCase, { by, companies: [company = ''], until }: Pick<Contract, 'by' | 'companies' | 'until'>, opened: boolean, dated: (orders: object) => string | null): Renewal {
  if (!by) return NO_ORDER;
  const month = s.meta.monthIndex, service = deskOf(s, b.id), desk = by === 'merchant' || by === 'business' ? null : (s.entityBooks?.[BOOKS[by]] as readonly OwnDesk[] | undefined)?.find((d) => d.id === b.id);
  const signed = (by === 'business' ? extendedNow(b, month) : by === 'merchant' ? (service?.merchant?.action === 'renew' ? service.merchant.expires : undefined) : desk?.pending?.renew?.expires) ?? null;
  const least = Math.max(until ?? 0, month) + 1, most = month + partnershipsUi.longest, order: AgreementOrder = by === 'business' ? { by, id: b.id, company: agreedWith(b), policy: null } : { by, id: b.id, company, policy: service ? { ...service.policy } : null };
  const proposed = Math.min(most, Math.max(least, month + launchTerms.agreementMonths));
  const why = signed !== null || b.pending || desk?.pending || service?.merchant ? SIGNED : !opened ? NOT_SET_UP : (by === 'merchant' || by === 'business') && !service?.history.length ? NOT_CLOSED : least > most ? LONG_ENOUGH : dated(renewAgreement(order, proposed));
  return { how: 'order', why, signed, program: null, agreement: { order, least, most, proposed } };
}

/** A program of the desk's, as it stood at its last close. */
type Kind = (typeof kinds)[number];
const partnerName = (number: number) => `Program partner ${String(number)}`;

function programs(c: Catalog, s: GameState, b: BusinessCase, tryOut: TryOut): { readonly rows: AgreementRow[]; readonly offers: OfferRow[] } {
  const desk = deskOf(s, b.id), book = desk?.history.at(-1)?.program?.book, month = s.meta.monthIndex, { fees } = c.config.baas;
  if (!desk || !book || !b.terms.platform || desk.completed !== undefined) return { rows: [], offers: [] };
  const { maximum } = b.terms.platform, own = { business: b.id, line: b.terms.line }, order = (program: number): ProgramOrder => ({ id: b.id, program, policy: { ...desk.policy } });
  const why = (orders: object) => (desk.order ? SIGNED : barOf(tryOut(stamped(orders, month))));
  const recent = desk.history.slice(-MONTHS_PER_YEAR);
  const rows = book.programs.map((p): AgreementRow => {
    const months = recent.flatMap((h) => {
      const paid = h.program?.tape.find((row) => row.id === p.id);
      return paid && h.month > p.signed ? [{ month: h.month, net: paid.fees - Math.round(paid.fees * (h.program?.book.programs.find((one) => one.id === p.id)?.share ?? p.share)) }] : [];
    });
    const last = months.at(-1), asked = desk.order?.id === p.id && desk.order.action === 'renew', terms = { fee: p.fee, share: p.share };
    const proposal = { order: order(p.id), proposed: terms, ceiling: p.ceiling, minimum: p.minimum };
    return {
      ...own, key: `p${String(b.id)}.${String(p.id)}`, kind: 'program', companies: [partnerName(p.partner)], subject: p.kind satisfies Kind,
      stage: p.leaving ? 'ending' : p.held ? 'stopped' : p.signed < month - 1 ? 'running' : 'coming', share: { of: 'fees', part: p.share }, until: p.end, license: null, atEnd: 'leaves', again: null,
      renewal: p.leaving || p.failed ? NO_ORDER : {
        how: 'atEnd', signed: asked ? month + c.config.baas.term : null, agreement: null, program: proposal,
        why: p.end === month ? why(renewProgram(proposal.order, terms)) : NOT_YET,
      },
      earned: last ? { basis: 'fees', last: last.month === month - 1 ? last.net : 0, year: months.reduce((sum, one) => sum + one.net, 0), total: null } : null,
      failure: 'own', failed: p.failed, succeeded: false, back: null, restarts: false, review: null, cover: null,
    };
  });
  const { offer } = book, open = !!offer && offer.expires > month && b.status !== 'runoff';
  if (!offer || !open) return { rows, offers: [] };
  const usual = { fee: Math.min(offer.ceiling, fees.standard), share: offer.minimum }, mine = desk.order?.id === offer.id ? desk.order.action : null;
  return {
    rows,
    offers: [{
      ...own, key: `o${String(b.id)}.${String(offer.id)}`, kind: 'program', company: partnerName(offer.partner), subject: offer.kind satisfies Kind, until: offer.expires - 1,
      signed: mine === 'bid' ? 'taken' : mine === 'decline' ? 'declined' : null, why: why(bidFor(order(offer.id), usual)),
      doubt: offer.brokered && !brokeredAllowed(c, s.bank.capital, waiverHeld(s, month)) ? 'brokered' : book.programs.length >= maximum ? 'full' : null,
      program: { order: order(offer.id), proposed: usual, ceiling: offer.ceiling, minimum: offer.minimum, brokered: offer.brokered }, loans: null,
    }],
  };
}
/** The orders with the month they are signed in. */
const stamped = (orders: object, month: number): DecisionPatch => Object.fromEntries(Object.entries(orders).map(([key, order]) => [key, { ...(order as object), month }]));

const LENDER = { business: null, line: null, kind: 'lender' } as const;
/** The partners who send the bank loans (Lending > Programs): those it has, and those who ask. */
function lenders(c: Catalog, s: GameState): { readonly rows: AgreementRow[]; readonly offers: OfferRow[] } {
  const { programs: { partners }, settings: { partnerActions } } = s, month = s.meta.monthIndex, loans = (product: number) => c.loans[product]?.name ?? '';
  return {
    rows: partners.programs.map((p): AgreementRow => {
      const ends = partnerActions.some((action) => action.kind === 'end' && action.program === p.id);
      return {
        ...LENDER, key: `l${String(p.id)}`, companies: [p.name], subject: loans(p.product), stage: ends ? 'ending' : p.opens > month ? 'coming' : 'running', share: { of: 'loans', part: p.fee },
        until: null, license: null, atEnd: null, again: null, renewal: NO_ORDER, earned: { basis: 'lent', last: p.lastMonth, year: null, total: p.lent },
        failure: 'none', failed: false, succeeded: false, back: null, restarts: false, review: null, cover: null,
      };
    }),
    offers: partners.offers.filter((offer) => offer.expires >= month).map((offer): OfferRow => ({
      ...LENDER, key: `a${String(offer.id)}`, company: offer.name, subject: loans(offer.product), until: offer.expires, signed: partnerActions.some((action) => action.kind === 'accept' && action.offer === offer.id) ? 'taken' : null,
      why: null, doubt: null, program: null, loans: { volume: offer.volume, fee: offer.fee },
    })),
  };
}

export function partnerships(parts: EngineParts, s: GameState, suppliers: ShocksView['suppliers'], tryOut: TryOut): PartnershipsView {
  const { catalog: c, regional } = parts, month = s.meta.monthIndex, { cases } = s.businesses;
  const known = new Map(cases.map((b) => [b.id, standing(c, regional, s, b)]));
  const alive = cases.filter((b) => !known.get(b.id)?.finished && b.terms.route.mode !== 'buy');
  // What the lines earned is read once, and only where some agreement of a business asks for it.
  let results: readonly LineResult[] | null = null;
  const resultOf = (b: BusinessCase): AgreementRow['earned'] => {
    const host = cases.find((one) => one.id === known.get(b.id)?.host) ?? b, { line } = host.terms;
    // An addition to another business has no figures of its own; any other has them from the month it is paid for, which counts what that cost.
    if (host !== b || !(known.get(b.id)?.close || known.get(b.id)?.opened)) return null;
    const own = (results ??= lineResults(parts, s)).find((one) => one.line === line), last = own?.months.at(-1);
    return own && last ? { basis: 'business', last: last.month === month - 1 ? last.net : 0, year: own.net, total: null } : null;
  };
  const backOf = (names: readonly string[]) => s.shocks?.suppliers?.filter((row) => names.includes(row.name) && month < row.until).reduce<number | null>((most, row) => Math.max(most ?? 0, row.until), null) ?? null;
  // By the name the page shows: an agreement may keep a company by a key, another by its name.
  const shown = (name: string) => (/^[a-z]/.test(name) ? companyName(name) : name), failures = new Set([...dealersFailed(s)].map(shown)), gone = (name: string) => failures.has(shown(name));

  // One its state has taken over is wound up, whatever its status says until the next month: nothing starts it again, and its agreements end with it.
  const seized = (b: BusinessCase) => known.get(b.id)?.seized ?? false, startsAgain = (b: BusinessCase) => asksRestart(b) && !seized(b);
  const agreements: AgreementRow[] = [], offers: OfferRow[] = [], dated = (orders: object) => barOf(tryOut(stamped(orders, month)));
  const own = alive.flatMap((b): OwnAgreement[] => {
    const until = endsIn(b);
    return until === undefined || agreedWith(b) !== null || b.status === 'runoff' ? [] : [{ business: b.id, until, renewal: renewalOf(s, b, { by: 'business', companies: [], until }, !!known.get(b.id)?.opened, dated) }];
  });
  for (const b of alive) {
    const at = known.get(b.id), opened = !!at?.opened, { terms: t } = b;
    const license = t.agency || t.insurer || t.titleCompany ? licenseExpiry(b, month) : null, relied = companiesOf(s, b, month);
    const shared = { business: b.id, line: t.line, subject: null, license, again: true, restarts: startsAgain(b) };
    for (const one of contractsOf(s, b)) {
      const { kind, companies, share, until, atEnd } = one;
      const review = kind === 'broker' ? t.wealth?.network?.review : undefined, desk = review && deskOf(s, b.id), due = desk && review ? desk.paid + review.afterMonths + 1 : null;
      const lost = kind === 'swapDealer' && companies.some(gone);
      agreements.push({
        ...shared, key: `b${String(b.id)}.${kind}`, kind, companies, share, until, atEnd, renewal: lost || seized(b) ? NO_ORDER : renewalOf(s, b, one, opened, dated),
        stage: seized(b) ? 'ending' : opened || b.status !== 'effective' ? (STAGES[b.status] ?? 'coming') : 'coming', earned: resultOf(b),
        failure: OWN.includes(kind) ? 'own' : companies.some((name) => relied.includes(name)) ? 'relied' : 'none', failed: lost, succeeded: !lost && companies.some(gone),
        back: backOf(companies), review: review && due !== null && due >= month ? { month: due, least: review.minimumAssets, now: desk?.history.at(-1)?.wealth?.providerAssets ?? 0 } : null, cover: null,
      });
    }
    const insurer = t.insurer && s.entityBooks?.insurers?.find((d) => d.id === b.id);
    if (insurer?.cover && inForce(insurer.cover, month)) {
      const { reinsurer, retention, limit, premium, from } = insurer.cover;
      agreements.push({
        ...shared, key: `b${String(b.id)}.stormCover`, kind: 'stormCover', companies: [labelOf(reinsurer)], stage: seized(b) ? 'ending' : (STAGES[b.status] ?? 'running'), share: null, until: from + MONTHS_PER_YEAR, atEnd: 'uncovered', restarts: false,
        renewal: { ...NO_ORDER, how: 'newCover' }, earned: null, failure: 'own', failed: false, succeeded: false, back: null, review: null, cover: { retention, limit, premium },
      });
    }
    const { rows, offers: asked } = programs(c, s, b, tryOut);
    agreements.push(...rows);
    offers.push(...asked);
  }
  const sent = lenders(c, s);
  agreements.push(...sent.rows);
  offers.push(...sent.offers);

  const working = alive.filter((b) => COUNTED.includes(b.status) && openedIn(s, b.id) !== undefined);
  return {
    month, agreements, own, offers, businesses: working.map((b) => ({ id: b.id, line: b.terms.line, stopped: b.status === 'suspended' })),
    relied: suppliers.map(({ name, platform, lines, back, failed }): ReliedRow => {
      // Every line runs on the bank's core. A service that is part of another business stops with it, and is not named beside it.
      const stops = working.filter((b) => (platform === 'core' ? !profile(c, b.terms.line).addonOf : lines.includes(b.id))), restarts = stops.filter(startsAgain);
      return { name, platform, back, failed: !!failed || gone(name), stops: stops.map((b) => b.id), restarts: restarts.map((b) => b.id), waiting: restarts.filter((b) => b.status === 'suspended' && (back !== null || known.get(b.id)?.restart?.open)).map((b) => b.id), cost: failureCost(c, s, { name, lines, platform: platform as Parameters<typeof failureCost>[2]['platform'] }, month) };
    }),
  };
}
