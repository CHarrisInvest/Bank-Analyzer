/**
 * Where a business stands, in one shape for every line: what bars it, whether its opening is paid for, whether it has
 * finished, its next date and its last close. A read model for the screens alone (Stage 35): nothing in the month reads it.
 */
import { endsIn } from './agreement';
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { downFor, interrupted, stopped } from '../shocks/interrupted';
import { licenseExpiry } from './agency';
import { team } from './capital-markets';
import { seizedAt } from './insurer';
import { team as communityTeam } from './community';
import { insurerPeople } from './insurer-view';
import { deskAt, discharged, openingPaid } from './companies';
import { AGREEMENTS, agreedUntil, barsNow } from './lifecycle';
import { holdsOf, type Hold } from './holds';
import { barMet, hostOf, refusalOf, servicesOpen, type Refusal } from './line-history';
export { hostOf };
import { restartOf, type Restart } from './restart';

export interface NextDate {
  readonly what: 'filing' | 'review' | 'opening' | 'license' | 'agreement';
  /** The month of the game it falls in. */
  readonly month: number;
  /** Whose review it is; null for any other date. */
  readonly review: BusinessCase['reviews'][number]['kind'] | null;
}
/** The last month a business closed. Money in cents. */
export interface LastClose {
  readonly month: number;
  /** What stopped it from taking new business in that month, as its line records it; empty where nothing did, or where its line keeps no such word. */
  readonly reason: string;
  readonly people: number;
  readonly unpaid: number;
  /** Whether the bank's systems and its compliance programs carry it; null for a line that does not ask. */
  readonly systems: boolean | null;
  readonly compliance: boolean | null;
  /** What had stopped its work in that month, where its line keeps that and no reason: the head office was shut, a company it relies on was down, or an incident of the bank's own. */
  readonly halted?: 'headOffice' | 'company' | 'incident';
}
export interface Standing {
  readonly bars: readonly string[];
  /** The opening cost is paid, so there is a desk, or it is part of one. */
  readonly opened: boolean;
  /** Refused, withdrawn, or wound down with nobody left to serve. */
  readonly finished: boolean;
  /** The business at work whose desk an add-on is part of, by its number. */
  readonly host: number | null;
  /** Nothing new is taken this month, for a failure of the bank's own or of a company it relies on, named in `down`. */
  readonly interrupted: boolean;
  /** Among those: nothing it relies on is down, and the head office is shut. */
  readonly away: boolean;
  readonly down: readonly string[];
  readonly next: NextDate | null;
  readonly close: LastClose | null;
  /** For one that is stopped: whether it may be started again now, and everything that stands against it. */
  readonly restart: Restart | null;
  /** For a proposal that was refused: who refused it, what it cost, and from when it may be made again. */
  readonly refusal: Refusal | null;
  /** For one that is closed: its services that are not, nor withdrawn, by their numbers. Until they are, its line is not open to a new one. */
  readonly services: readonly number[];
  /** What keeps an open one from taking on anything new in the coming month, though nothing is wrong with it: the bank's standing, its owner's, or what is set. */
  readonly holds: readonly Hold[];
  /** Its state has taken it over: it never starts again, and nothing goes into it or comes home. */
  readonly seized: boolean;
  /** How many months its people are paid for once their work there is over. */
  readonly severance: number;
  /** The month the first people hired for it start in, while nobody works there. */
  readonly joins: number | null;
}

/** What the lines' own closes have in common. */
interface Close {
  readonly month: number;
  readonly reason?: string;
  readonly evidence?: { readonly reason: string };
  readonly input?: { readonly reason?: string };
  readonly seats?: number;
  /** An insurer's officers, beside its underwriting teams. */
  readonly officers?: number;
  /** Its end was signed before this month: those who bring in new customers have gone. */
  readonly ended?: boolean;
  readonly processors?: number;
  readonly team?: { readonly producers: number; readonly support: number; readonly managers: number };
  readonly book?: { readonly people?: number };
  readonly unpaid?: number;
  readonly technology?: boolean;
  readonly compliance?: boolean;
  readonly cards?: { readonly disrupted: boolean };
  readonly issuing?: { readonly disrupted: boolean };
  readonly agency?: { readonly inputs?: { readonly interrupted: boolean } };
  readonly trust?: { readonly inputs?: { readonly incident: boolean } };
  readonly wealth?: { readonly inputs?: { readonly incident: boolean } };
}
/** The desks that share the service desks' books write down that a month was interrupted, and by what the shocks of that month say: they are kept until their month is over. */
function haltedBy(state: GameState, id: number, { month, cards, issuing, agency, trust, wealth }: Close): Pick<LastClose, 'halted'> {
  if (!(cards?.disrupted || issuing?.disrupted || agency?.inputs?.interrupted || trust?.inputs?.incident || wealth?.inputs?.incident)) return {};
  return { halted: downFor(state, id, month).length > 0 ? 'company' : stopped(state, id, month) ? 'headOffice' : 'incident' };
}

/**
 * How many people a family's teams come to, by the part of its terms that names it, where its desk counts teams and not people
 * (Stage 35, E): one line for each such family.
 */
const TEAMS: Readonly<Partial<Record<keyof BusinessCase['terms'], (catalog: Catalog, terms: BusinessCase['terms'], seats: number, close: Close) => number>>> = {
  underwriter: (catalog, { line, route }, seats) => team(catalog, route.mode === 'partner', seats, line).reduce((all, n) => all + n, 0),
  community: (catalog, { route }, seats) => communityTeam(catalog.config.community, route.mode === 'partner', seats).reduce((all, n) => all + n, 0),
  lease: (_, __, seats, close) => seats + ((close as { readonly support?: number }).support ?? 0),
  insurer: (catalog, terms, seats, close) => insurerPeople(catalog, terms, seats, close.officers ?? 0, !!close.ended),
};
const peopleOf = (catalog: Catalog, { terms }: BusinessCase, seats: number, close: Close): number =>
  Object.entries(TEAMS).find(([part]) => terms[part as keyof typeof terms])?.[1](catalog, terms, seats, close) ?? seats;

function lastClose(catalog: Catalog, state: GameState, c: BusinessCase): LastClose | null {
  const { id } = c;
  const close = (state.mortgages?.find((desk) => desk.id === id)?.history.at(-1) ?? deskAt(state.entityBooks, id)?.history.at(-1)) as Close | undefined;
  if (!close) return null;
  const { team: people } = close;
  return {
    month: close.month,
    reason: close.reason ?? close.evidence?.reason ?? close.input?.reason ?? '',
    people: people ? people.producers + people.support + people.managers : ((close.seats === undefined ? undefined : peopleOf(catalog, c, close.seats, { ...close, ended: Number((deskAt(state.entityBooks, id) as { readonly exit?: number } | undefined)?.exit ?? Infinity) < close.month })) ?? close.processors ?? close.book?.people ?? 0),
    unpaid: close.unpaid ?? 0,
    systems: close.technology ?? null,
    compliance: close.compliance ?? null,
    ...haltedBy(state, id, close),
  };
}

/** The month the first of its people start in, where they are hired and nobody is there yet: never one that is past. */
function joining(state: GameState, id: number): number | null {
  const due = firstDue(state, id);
  return due !== null && due >= state.meta.monthIndex ? due : null;
}
function firstDue(state: GameState, id: number): number | null {
  const service = state.entityBooks?.services?.desks.find((desk) => desk.id === id), office = state.mortgages?.find((desk) => desk.id === id);
  const own = deskAt(state.entityBooks, id) as { readonly seats?: number; readonly hire?: number; readonly change?: { readonly due: number; readonly target?: number } } | undefined;
  if (service) return service.team.producers > 0 ? null : (service.hires.filter((hire) => hire.team.producers > 0).map((hire) => hire.due).sort((a, b) => a - b)[0] ?? null);
  if (office) return office.processors > 0 ? null : (office.change?.target ? office.change.due : null);
  // A processor keeps its people, and those on their way, in its book.
  const staff = (own as { readonly book?: { readonly people?: number; readonly hires?: readonly { readonly due: number }[] } } | undefined)?.book;
  if (staff?.hires) return staff.people ? null : (staff.hires.map((hire) => hire.due).sort((a, b) => a - b)[0] ?? null);
  return own?.seats ? null : (own?.hire ?? own?.change?.due ?? null);
}

/** When its license or its agreement with an outside company runs out, as signed or as renewed since; null for a line that has neither. */
function runsOut(state: GameState, c: BusinessCase): NextDate | null {
  const { terms } = c;
  if (terms.agency) {
    // It sells for as long as one insurer still appoints it, and stops with the last, or with its license.
    const license = licenseExpiry(c, state.meta.monthIndex), appointed = Math.max(terms.agency.appointmentEnd, terms.agency.alternate?.end ?? 0);
    return appointed < license ? { what: 'agreement', month: appointed, review: null } : { what: 'license', month: license, review: null };
  }
  if (terms.insurer || terms.titleCompany) return { what: 'license', month: licenseExpiry(c, state.meta.monthIndex), review: null };
  const agreement = (month: number | undefined): NextDate | null => (month === undefined ? null : { what: 'agreement', month, review: null });
  if (AGREEMENTS.some((key) => terms[key])) return agreement(agreedUntil(state, c));
  if (terms.merchant) {
    const desk = state.entityBooks?.services?.desks.find((one) => one.id === c.id);
    return agreement((desk?.merchant?.action === 'renew' ? desk.merchant.expires : undefined) ?? desk?.history.at(-1)?.merchant?.carry.expires ?? terms.merchant.expires);
  }
  return agreement((terms.ndfi ?? terms.abl ?? terms.warehouse ?? terms.correspondent ?? terms.lease?.vendor)?.expires ?? endsIn(c));
}

function nextDate(state: GameState, c: BusinessCase): NextDate | null {
  const month = state.meta.monthIndex;
  const waiting = c.reviews.filter((review) => review.granted === null).sort((a, b) => a.due - b.due)[0];
  switch (c.status) {
    case 'queued':
      return { what: 'filing', month, review: null };
    case 'review':
      return waiting ? { what: 'review', month: waiting.due, review: waiting.kind } : null;
    case 'building':
      return c.earliest === null ? null : { what: 'opening', month: Math.max(month, c.earliest), review: null };
    case 'effective':
    case 'suspended': {
      const filed = c.relicensing?.at(-1);
      const ends = runsOut(state, c);
      return filed?.granted === null && (!ends || filed.due <= ends.month || ends.month < month) ? { what: 'review', month: filed.due, review: 'license' } : ends;
    }
    default:
      return null;
  }
}

/** How many months more its people are paid for as they leave: a team paid from the staffing plan's figures by its severance, the rest by `leavingMonths` of profit.json, as each line's own closing pays them. */
export const severanceOf = (catalog: Catalog, t: BusinessCase['terms']): number => (t.lease || t.arranger || t.swap || t.syndication ? catalog.config.profit.leavingMonths : catalog.config.staffing.hiring.severanceMonths);

/** Whether nothing of it is left: refused, withdrawn, or closed and over by its own books. */
export const finished = (state: GameState, c: BusinessCase): boolean => c.status === 'refused' || c.status === 'cancelled' || discharged(state, c, state.meta.monthIndex);

export function standing(catalog: Catalog, regional: RegionalModel | null, state: GameState, c: BusinessCase): Standing {
  const host = hostOf(catalog, state, c);
  const done = finished(state, c);
  return {
    bars: done ? [] : [...new Set(barsNow(catalog, regional, state, c).map((bar) => barMet(catalog, state, c, bar)))],
    opened: openingPaid(state, c),
    finished: done,
    host: host?.id ?? null,
    interrupted: c.effective !== null && !done && interrupted(state, c.id),
    away: !done && !!state.shocks?.headOffice?.length && stopped(state, c.id) && downFor(state, c.id).length === 0,
    down: done ? [] : downFor(state, c.id),
    next: done ? null : nextDate(state, c),
    close: lastClose(catalog, state, host ?? c),
    restart: done ? null : restartOf(catalog, regional, state, c),
    refusal: refusalOf(catalog, state, c),
    services: c.status === 'runoff' ? servicesOpen(catalog, state, c).map((one) => one.id) : [],
    holds: done || !openingPaid(state, c) ? [] : holdsOf(state, host ?? c, catalog),
    seized: seizedAt(state, c.id) !== undefined,
    severance: severanceOf(catalog, (host ?? c).terms),
    joins: done || c.status !== 'effective' ? null : joining(state, host?.id ?? c.id),
  };
}
