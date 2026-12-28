/**
 * Treasury management as its own page shows it (12 §4.1; Stage 35, E1): each of its services with its price, what it did in the last
 * month and what holds it back, the terms its clients have beside those in force, the cash swept overnight, and what stands
 * against each of its orders. And the safe boxes of the bank's branches, which are of no line. Every figure is the desk's own record or
 * its price list. Reads alone; money in cents.
 */
import { treasuryModules, type BoxTerms, type BusinessCase, type TreasuryModule, type TreasuryTerms } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import { commercialCards } from './powers';
import { recent, serviceMonth, type ServiceMonth } from './service-view';
import { hostOf } from './standing';
import { blockedModule, boxesBar, clientsBusy, clientTermsBar, handoverBar, liveModules, moduleName, type BoxClose } from './treasury';
import { boxTermsByHand, termsByHand } from './who-decides';

export type TreasuryWait = 'remoteDeposit' | 'domesticWire' | 'businessCards';
export interface TreasuryServiceRow {
  readonly name: TreasuryModule;
  /** The business it is, where the bank has it or has proposed it. */
  readonly business: number | null;
  readonly stands: 'none' | 'coming' | 'working' | 'stopped' | 'closing';
  /** What an item is charged as the desk's price and the concession have it, and what one costs the bank. */
  readonly price: number;
  readonly cost: number;
  /** How many a small customer has in a month. */
  readonly items: number;
  /** Paid in money whatever the customer's balances; the rest may be paid with the earnings credit on them. */
  readonly hard: boolean;
  /** What it lacks to do anything. */
  readonly waits: TreasuryWait | null;
  /** Its last month; null where it was not at work. */
  readonly last: { readonly items: number; readonly charged: number; readonly cost: number } | null;
}
export interface TreasuryMonth extends ServiceMonth {
  /** Customers who paid for a service by the item. */
  readonly paying: number;
  readonly concession: number;
  /** Charges paid with the credit on balances, and not in money. */
  readonly offset: number;
  /** Cash swept overnight that the bank borrows back, what it paid for it, and cash sent to money funds. */
  readonly repo: number;
  readonly fund: number;
  readonly interest: number;
  /** The checking balances of those customers left with the bank. */
  readonly balances: number;
}
export interface TreasuryView {
  readonly family: 'treasury';
  /** The desk, and the one of its services whose page asks; null on the desk's own. */
  readonly id: number;
  readonly service: TreasuryModule | null;
  readonly winding: boolean;
  readonly services: readonly TreasuryServiceRow[];
  readonly terms: TreasuryTerms;
  /** What the last month ran on: a rule stops sweeps and concessions while work waits or the bank is under stress. */
  readonly ran: TreasuryTerms | null;
  readonly automatic: boolean;
  readonly sweeps: boolean;
  /** Why its terms for clients cannot be set now, and why its clients cannot be handed over; null where they can. */
  readonly termsClosed: string | null;
  readonly handoverClosed: string | null;
  readonly customers: number;
  /** In the last month: what customers asked to have swept, the rate they were paid, and the securities pledged for it. */
  readonly swept: { readonly requested: number; readonly rate: number; readonly pledge: number } | null;
  readonly months: readonly TreasuryMonth[];
}

const NO_TERMS = (c: Catalog): TreasuryTerms => ({ middle: 0, adoption: c.config.treasury.adoption, concession: 0, sweep: 'none', fraction: 0, spread: 0 });
const ALL: readonly TreasuryModule[] = [...treasuryModules, 'integratedPayables'];

export function treasuryDetail(c: Catalog, s: GameState, b: BusinessCase): TreasuryView | null {
  const service = moduleName(b.terms.line) ?? null, desks = s.entityBooks?.services?.desks.filter((x) => x.pool === 'treasury') ?? [];
  const d = service ? desks.find((x) => x.modules?.some((m) => m.id === b.id)) : desks.find((x) => x.id === b.id), host = d && s.businesses.cases.find((x) => x.id === d.id);
  if (!d || !host) return null;
  const q = c.config.treasury, terms = termsByHand(s, d).terms ?? d.terms ?? NO_TERMS(c), last = d.history.at(-1), live = liveModules(s, d), over = host.status === 'runoff' || d.exit !== undefined;
  const scanner = s.settings.features[c.config.fees.features.findIndex((x) => x.id === 'remoteDeposit')] === true, domestic = live.some((m) => m.name === 'domesticWire'), cards = commercialCards(s);
  const charged = c.config.service.pricing[d.policy.pricing] * (1 - terms.concession);
  return {
    family: 'treasury', id: d.id, service, winding: over, terms, ran: last?.terms ?? null, automatic: d.policy.mode !== 'manual', sweeps: live.some((m) => m.name === 'sweep'),
    termsClosed: clientsBusy(s, host, d) ?? clientTermsBar(s, host, d, false), handoverClosed: clientsBusy(s, host, d) ?? handoverBar(s, host, d, '', null), customers: last?.stock ?? 0,
    services: ALL.map((name): TreasuryServiceRow => {
      const own = s.businesses.cases.findLast((x) => x.terms.line === name && !['cancelled', 'refused'].includes(x.status) && hostOf(c, s, x)?.id === host.id), tariff = name === 'integratedPayables' ? q.payables : q.modules[name], use = last?.treasury?.uses.find((x) => x.name === name);
      const there = own && d.modules?.some((m) => m.id === own.id);
      const waits = !blockedModule(name, scanner, domestic, cards) ? null : name === 'remoteCapture' ? 'remoteDeposit' as const : name === 'internationalWire' ? 'domesticWire' as const : 'businessCards' as const;
      return {
        name, business: own?.id ?? null, stands: !own || (own.status === 'runoff' && !use) ? 'none' : !there ? (over ? 'none' : 'coming') : own.status === 'effective' ? 'working' : own.status === 'runoff' ? 'closing' : 'stopped',
        price: tariff.price * charged, cost: tariff.cost, items: tariff.units, hard: tariff.hard, waits, last: use ? { items: use.units, charged: use.charge, cost: use.cost } : null,
      };
    }),
    swept: last?.treasury ? { requested: last.treasury.requested, rate: last.treasury.yieldRate, pledge: last.treasury.pledge } : null,
    months: recent(d).map((h): TreasuryMonth => {
      const t = h.treasury;
      return {
        ...serviceMonth(d, h, { running: (t?.processing ?? 0) + (t?.interfaces ?? 0) + (h.notice ?? 0) }), paying: t?.clients ?? 0, concession: t?.concession ?? 0, offset: t?.offset ?? 0, repo: t?.repo ?? 0, fund: t?.fund ?? 0, interest: t?.interest ?? 0, balances: t?.retained ?? 0,
      };
    }),
  };
}

export interface BoxOffice {
  /** The office, by its number among the bank's. */
  readonly office: number;
  /** Why an order for its boxes cannot be signed now; null where it can. */
  readonly closed: string | null;
  /** The boxes it has, as set; null where it rents out none. */
  readonly terms: BoxTerms | null;
  readonly occupied: number;
  readonly months: readonly BoxClose[];
}
/** The safe boxes of each branch that has or may have some, in the order of the offices. */
export function boxOffices(s: GameState): readonly BoxOffice[] {
  const books = s.entityBooks?.boxes ?? [];
  return s.premises.offices.filter((x) => books.some((b) => b.terms.office === x.id) || (x.kind === 'branch' && x.closes < 0 && x.modularUntil < 0)).map(({ id }) => {
    const book = books.find((b) => b.terms.office === id);
    return { office: id, closed: boxesBar(s, id, 1), terms: book ? { ...boxTermsByHand(s, book) } : null, occupied: book?.occupied ?? 0, months: book?.history.slice(-12) ?? [] };
  });
}
