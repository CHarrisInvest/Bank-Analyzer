/**
 * The group's insurer as its own page shows it (12 §4.5; Stage 35, E11): the first payment and what the board allows, the terms it
 * works on and why an order is not open, cover to ask for, its storms, its open claims by the year they happened in, and its months
 * beside each other. Its capital, counties, bonds and room are on the view of the businesses already (`insurerView`). Every figure is
 * the company's own record: what a claim will come to is told as the company sees it, never as it was drawn. Reads alone: nothing in
 * the month reads this file, and nothing of it is saved. Money in cents.
 */
import { type BusinessCase, type BusinessTerms, type ControlMode, type InsuredLine, type InsurerInvestments, type InsurerPolicy } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import { netAssets } from '../bank/measures';
import { monthIndex } from '../core/ids';
import { createCalendar, MONTHS_PER_YEAR } from '../core/time';
import { parentCatalog } from '../corporate/books';
import type { GameState } from '../game/state';
import type { MarketModel } from '../markets/model';
import type { RegionalModel } from '../regional/model';
import { discharged } from './companies';
import { companyLicense, ownerMoney, type CompanyLicense, type OwnerMoney } from './company-license';
import { coverBar, handedTo, insurerTeam, shortfall, stopsOf, taken, type Close, type Desk } from './insurer';
import { bears, estimate, sum, ticketOf } from './insurer-book';
import { statutoryAt, type Level } from './insurer-capital';
import { labelOf } from './insurer-cover';
import { investing } from './insurer-float';
import { appointmentBar, basisOf } from './insurer-policies';
import { exposure } from './powers';
import { deskCash } from './service';
import { ownerBills } from '../corporate/ratings';

const KEPT_MONTHS = 2 * MONTHS_PER_YEAR;

/** The payment that forms the company, and what the board lets its owner pay at once: a share of the holding company's worth, less while its confidence is low. */
export interface FirstPayment {
  readonly amount: number;
  readonly surplus: number;
  readonly setup: number;
  readonly share: number;
  /** What the holding company is worth once the month's own bills are paid, and what it must be worth for the board to allow it with confidence to spare. */
  readonly equity: number;
  readonly needs: number;
  /** The board's confidence under which it allows less than its share, and what it is now. */
  readonly calm: number;
  readonly confidence: number;
}
export function firstPayment(c: Catalog, s: GameState, { route }: Pick<BusinessTerms, 'route'>): FirstPayment | null {
  const { costLimit, concern, remove } = c.config.governance, { surplus } = c.config.insurer.license, { parent } = s.organization, setup = exposure(route);
  return route.mode === 'buy' || !parent ? null : {
    amount: surplus + setup, surplus, setup, share: costLimit, equity: netAssets(parentCatalog(c), parent.ledger.balances) - ownerBills(c, s), needs: Math.ceil((surplus + setup) / costLimit), calm: concern + remove, confidence: s.governance.sentiment,
  };
}

export interface InsurerMonth {
  readonly month: number;
  /** Why it took nobody on, in the engine's word; empty where it was open. */
  readonly reason: string;
  readonly policies: number;
  /** A year's premium of the policies in force. */
  readonly force: number;
  readonly renewed: number;
  readonly won: number;
  /** Placed by the group's agency. */
  readonly placed: number;
  readonly ended: number;
  readonly offered: number;
  readonly refused: number;
  readonly earned: number;
  /** What cover cost, what reinsurers bear of the claims, less what one that failed left unpaid. */
  readonly ceded: number;
  readonly borne: number;
  /** Claims of the month as first estimated, and what was learned of older ones. */
  readonly fresh: number;
  readonly learned: number;
  readonly paid: number;
  readonly reserves: number;
  readonly selling: number;
  readonly interest: number;
  /** What bonds sold before their time brought over or under what was paid for them. */
  readonly realized: number;
  readonly office: number;
  readonly result: number;
  readonly unpaid: number;
  readonly surplus: number | null;
  readonly required: number | null;
  readonly level: Level;
}
export interface InsurerStorm {
  readonly month: number;
  /** As first put, and as the company sees it now; what a reinsurer bears of it and has paid; what has been paid to customers. */
  readonly first: number;
  readonly now: number;
  readonly borne: number;
  readonly kept: number;
  readonly received: number;
  readonly paid: number;
  readonly by: string | null;
}
/** Claims not settled yet of one line, by the calendar year they happened in, storms among them. */
export interface ClaimYear {
  readonly year: number;
  readonly line: InsuredLine;
  readonly first: number;
  readonly now: number;
  readonly paid: number;
  readonly reserve: number;
}
export interface InsurerView {
  readonly family: 'insurer';
  readonly id: number;
  readonly line: string;
  readonly partner: boolean;
  /** Where the company stands: `forming` until its first capital is paid, `funded` until its setup is. */
  readonly stage: 'forming' | 'funded' | 'open' | 'stopped' | 'closing' | 'seized' | 'over';
  readonly first: FirstPayment | null;
  readonly owner: OwnerMoney;
  readonly license: CompanyLicense;
  /** Why nothing can be signed for it, why its terms cannot, why no cover can; null where an order may be. */
  readonly closed: string | null;
  readonly cover: string | null;
  readonly policy: InsurerPolicy | null;
  /** The same once each mode decides (26 §1: no reset). */
  readonly handed: Readonly<Record<ControlMode, InsurerPolicy>> | null;
  /** The bonds its terms have it buy in the coming month: fewer while its capital is under a level that asks for a plan and it is not run by hand. */
  readonly buys: InsurerInvestments | null;
  /** Officers, underwriters and claims adjusters of the last month closed, and where the underwriters of one that ends have had their notice, or get it now. */
  readonly people: readonly [number, number, number];
  readonly notice: 'given' | 'go' | null;
  /** The month its underwriting teams start, where they have not and nothing stands in their way; and what does. */
  readonly joins: number | null;
  readonly held: 'stopped' | 'freeze' | null;
  /** What one team may have in force at standard rates, a year's premium, and how many it has. */
  readonly each: number;
  readonly teams: number;
  /** The property premium a year of cover would be priced for, the storm of a hundred years on it, and the company's cash for the first quarter. */
  readonly layer: { readonly basis: number; readonly worst: number; readonly retention: number; readonly limit: number; readonly cash: number } | null;
  readonly agencies: readonly { readonly id: number; readonly line: string; readonly share: number; readonly why: string | null }[];
  readonly storms: readonly InsurerStorm[];
  readonly claims: readonly ClaimYear[];
  /** What handing all of it to the state's fund came to, once its state wound it up. */
  readonly estate: number | null;
  /** The oldest first: as many as two years. */
  readonly months: readonly InsurerMonth[];
}

function monthOf(c: Catalog, s: GameState, id: number, h: Close): InsurerMonth {
  const w = h.work, x = w?.cession, f = w?.float, two = (pair: readonly [number, number] | undefined) => (pair ? pair[0] + pair[1] : 0), at = statutoryAt(c, s.entityBooks, id, h.month);
  const flows = { earned: w?.earned ?? 0, ceded: x?.cost ?? 0, borne: x ? x.borne - x.lost : 0, fresh: two(w?.incurred), learned: two(w?.developed), selling: w ? w.commission + w.tax : 0, interest: two(f?.coupons), realized: f ? f.sold[1] - f.sold[0] : 0, office: h.cost };
  return {
    month: h.month, reason: h.reason, policies: h.stock, force: w?.force ?? 0, renewed: w?.renewed ?? 0, won: w?.won ?? 0, placed: w?.placed ?? 0, ended: 0, offered: w?.offered ?? 0, refused: w?.refused ?? 0,
    ...flows, paid: two(w?.paid), reserves: two(w?.reserves), result: flows.earned - flows.ceded + flows.borne - flows.fresh - flows.learned - flows.selling + flows.interest + flows.realized - flows.office,
    unpaid: h.unpaid + (w?.late ?? 0), surplus: at?.surplus ?? null, required: at?.required ?? null, level: at?.level ?? '',
  };
}
/** To the next hundred thousand dollars. */
const round = (cents: number) => Math.max(1, Math.ceil(cents / 1e7)) * 1e7;
/** The layer a usual company buys: over a tenth of a year's property premium, up to the storm of a hundred years (`insurer.study.cover`). */
function layerOf(c: Catalog, s: GameState, d: Desk): InsurerView['layer'] {
  if (!d.book) return null;
  const basis = basisOf(c, d.history.at(-1)?.work), worst = Math.round((d.book.worst ?? 0) * basis), retention = round(c.config.insurer.study.cover.retention * basis);
  return { basis, worst, retention, limit: round(Math.max(worst - retention, retention)), cash: Math.max(0, deskCash(c, s, d)) };
}

export function insurerDetail(c: Catalog, s: GameState, b: BusinessCase, _: MarketModel | null, regional: RegionalModel | null): InsurerView | null {
  if (!b.terms.insurer) return null;
  const d = s.entityBooks?.insurers?.find((x) => x.id === b.id), book = d?.book, month = s.meta.monthIndex, calendar = createCalendar(c.config.game.startDate), last = d?.history.at(-1), { policies } = c.config.insurer;
  const stage = !d ? 'forming' : d.completed !== undefined ? 'over' : d.seized !== undefined ? 'seized' : d.exit !== undefined || b.status === 'runoff' ? 'closing' : d.paid === undefined ? 'funded' : b.status === 'suspended' ? 'stopped' : 'open';
  const mode = (to: ControlMode) => handedTo(c, s, d as Desk, to), warned = !!d && !!statutoryAt(c, s.entityBooks, d.id, month - 1)?.level;
  const years = new Map<string, ClaimYear>();
  for (const a of book?.accidents ?? []) {
    const year = calendar.year(monthIndex(a.month)), key = `${String(year)}.${a.line}`, was = years.get(key), now = estimate(c.config, a, month - 1), first = estimate(c.config, a, a.month);
    years.set(key, { year, line: a.line, first: (was?.first ?? 0) + first, now: (was?.now ?? 0) + now, paid: (was?.paid ?? 0) + a.paid, reserve: (was?.reserve ?? 0) + now - a.paid });
  }
  const closing = ['closing', 'seized', 'over'].includes(stage), waited = !!d && d.paid !== undefined && !d.seats && !closing;
  // As the coming lock has it: a company that is stopped, or about to be, hires nobody, nor does one while hiring is frozen.
  const held = !waited ? null : b.status !== 'effective' || stopsOf(c, s, b.id).length ? 'stopped' as const : s.settings.modes.staffing !== 'delegated' && s.settings.staffing.hiringFreeze ? 'freeze' as const : null;
  const team = !last || last.estate !== undefined ? [0, 0, 0] as const : insurerTeam(c, b.terms.route.mode === 'partner', last.officers, last.seats, Number(d?.exit ?? Infinity) < last.month);
  const rows = d?.history.filter((h) => h.estate === undefined) ?? [];
  const months = rows.slice(-KEPT_MONTHS).map((h, i, all): InsurerMonth => {
    const one = monthOf(c, s, b.id, h), before = i > 0 ? all[i - 1] : rows[rows.length - all.length - 1];
    // Those whose year was up, those who gave a policy up, and those the group's agency placed elsewhere.
    return { ...one, ended: (before?.work?.force ?? 0) + one.renewed + one.won + one.placed - one.force };
  });
  return {
    family: 'insurer', id: b.id, line: b.terms.line, partner: b.terms.route.mode === 'partner', stage, first: d ? null : firstPayment(c, s, b.terms), owner: ownerMoney(c, regional, s, b, d ? shortfall(c, s, b.id, month) : 0),
    license: companyLicense(c, regional, s, b, ['closing', 'seized', 'over'].includes(stage)), closed: taken(s, d) ?? (d?.exit !== undefined ? coverBar(s, d) : null), cover: d ? taken(s, d) ?? coverBar(s, d) : null,
    policy: d ? { ...d.policy } : null, handed: d ? { manual: mode('manual'), policy: mode('policy'), delegated: mode('delegated') } : null, buys: d ? investing(d.policy, warned) ?? null : null,
    people: team, notice: !closing || team[1] === 0 ? null : d?.exit === last?.month ? 'go' : 'given', held,
    joins: waited && !held ? Math.max(month, d?.hire ?? month + (b.terms.route.mode === 'partner' ? 0 : c.config.staffing.hiring.producerMonths)) : null, each: policies.team * ticketOf(c.config), teams: d?.seats ?? 0, layer: d ? layerOf(c, s, d) : null,
    agencies: d ? s.businesses.cases.filter((x) => x.terms.agency && !['cancelled', 'refused', 'marketplace'].includes(x.status) && !discharged(s, x, s.meta.monthIndex)).map((x) => ({ id: x.id, line: x.terms.line, share: d.appointment?.agency === x.id ? d.appointment.share : 0, why: appointmentBar(s, d, { agency: x.id, share: 1 }) })) : [],
    storms: (book?.accidents ?? []).filter((a) => a.storm).map((a) => {
      const now = estimate(c.config, a, month - 1), borne = a.cover ? bears(a.cover, now) : 0;
      return { month: a.month, first: estimate(c.config, a, a.month), now, borne, kept: now - borne, received: a.cover?.received ?? 0, paid: a.paid, by: a.cover ? labelOf(a.cover.reinsurer) : null };
    }),
    claims: [...years.values()].sort((x, y) => x.year - y.year || (x.line < y.line ? 1 : -1)), estate: last?.estate ?? null, months,
  };
}

export interface InsurerTeam {
  readonly family: 'insurer';
  readonly people: number;
  readonly officers: number;
  readonly underwriters: number;
  readonly adjusters: number;
  /** Paid a month for its people, and for systems and the outside check, whoever is covered. */
  readonly payroll: number;
  readonly running: number;
  /** Policies its teams can look after, their premium a year at standard rates, and the agencies that may bring customers. */
  readonly policies: number;
  readonly premium: number;
  readonly agencies: number;
  readonly first: FirstPayment | null;
}
export function insurerLaunch(c: Catalog, terms: BusinessTerms, s: GameState): InsurerTeam {
  const q = c.config.insurer, { route } = terms, partner = route.mode === 'partner', seats = 'producers' in route ? route.producers : 1;
  const [officers, underwriters, adjusters] = insurerTeam(c, partner, (partner ? q.team.partner : q.team.own)[0], seats);
  return {
    family: 'insurer', people: officers + underwriters + adjusters, officers, underwriters, adjusters, payroll: Math.round((officers * q.team.officer + underwriters * q.team.underwriter + adjusters * q.team.adjuster) * c.config.staffing.pay.loading / MONTHS_PER_YEAR),
    running: (partner ? q.platform.partner : q.platform.own) + q.review, policies: seats * q.policies.team, premium: seats * q.policies.team * ticketOf(c.config), agencies: route.mode === 'partner' ? q.agents.partner * route.bankShare : seats * q.agents.own, first: firstPayment(c, s, terms),
  };
}
export const insurerPeople = (c: Catalog, terms: BusinessTerms, seats: number, officers: number, closing: boolean): number => sum(insurerTeam(c, terms.route.mode === 'partner', officers, seats, closing), (n) => n);
