/**
 * The order that hands the customers a closing company still serves to a successor, as its own page draws it up, at what it
 * usually costs (Stage 35, corrections of part E, round 2): for a projection of the closing, which signs it on a copy as soon as it
 * would be taken. Null for a line whose customers go by no order, or where none are left.
 */
import { cardsUi, companyKey, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import { MONTHS_PER_YEAR } from '../core/time';
import { costAt, deskAt } from './companies';
import { crewed } from './service';

/** Cents a month takes from a company's own money, as the last one closed did, but for what it pays once as contracts end and people leave; nothing where it earned. */
export const drainOf = (s: GameState, id: number): number => Math.max(0, -(s.entityBooks?.children.find((child) => child.scope === id)?.ledger.periods.at(-1)?.netIncome ?? 0) - onceOf(s, id));
/** Cents a month costs it with nobody left to pay it anything. */
export const billsOf = (s: GameState, id: number): number => Math.max(drainOf(s, id), costAt(s.entityBooks, id) - onceOf(s, id));
const onceOf = (s: GameState, id: number) => {
  const { termination = 0, severance = 0 } = (deskAt(s.entityBooks, id)?.history.at(-1) ?? {}) as { readonly termination?: number; readonly severance?: number };
  return termination + severance;
};
const SUCCESSOR = 'successor 1';
export interface HandingOn {
  readonly order: DecisionPatch;
  /** Cents the company itself pays for it in the month. */
  readonly cost: number;
  /** Cents of its own it must hold as the month opens for the order to be carried out: the cost, and the month's own bills before it. */
  readonly needs: number;
  /** In how many months nothing but money stands in the way, by what is known now: once those it has hired have come, and nobody waits to be served any more. Null where it has too few people and has hired none. */
  readonly ready: number | null;
  /** Whether customers still wait to be served: they come first, and the order is refused until none do. */
  readonly queue: boolean;
}
export function handOn(c: Catalog, s: GameState, b: BusinessCase): HandingOn | null {
  const { agency, wealth, merchant, servicing } = b.terms, { id } = b, month = s.meta.monthIndex;
  if (servicing) {
    const d = s.entityBooks?.servicing?.find((x) => x.id === id);
    return d?.cohorts.length ? { order: { servicing: { id, month, transfer: true } }, cost: Math.round((d.history.at(-1)?.files ?? 0) * c.config.servicing.transfer), needs: 0, ready: 0, queue: false } : null;
  }
  const d = s.entityBooks?.services?.desks.find((x) => x.id === id), h = d?.history.at(-1);
  if (!d || !h?.stock) return null;
  // The month sets aside its people, its systems and the next step of its work before it lets the money for this go.
  const needs = (cost: number) => cost + billsOf(s, id) + Math.round(c.config.service.pools[d.pool].step * s.staff.prices);
  if (merchant) {
    const cost = Math.ceil(h.stock) * cardsUi.handover.merchant, [counterparty = ''] = ['1', '2'].map((n) => companyKey(`${cardsUi.handover.processor} ${n}`)).filter((name) => name !== merchant.processor);
    return { order: { service: { month, lines: [{ id, policy: { ...d.policy }, merchant: { action: 'transfer', counterparty, cost } }] } }, cost, needs: needs(cost), ready: 0, queue: false };
  }
  const { producerMonths, staffMonths } = c.config.staffing.hiring, by = Array.from({ length: Math.max(producerMonths, staffMonths) + 1 }, (_, k) => k).find((k) => crewed(c, d, b, month + k));
  // Those who wait go first: as many a month as last month, or for longer than is reckoned with where they grew more.
  const before = d.history.at(-2)?.queue ?? 0, waiting = !h.queue ? 0 : before > h.queue ? Math.ceil(h.queue / (before - h.queue)) : MONTHS_PER_YEAR, ready = by === undefined ? null : Math.max(by, waiting), queue = !!h.queue;
  const order = (clients: number, each: number) => ({ action: 'transfer' as const, id, month, counterparty: SUCCESSOR, cost: Math.ceil(clients) * each, clientConsent: true as const, successorQualified: true as const });
  if (agency) { const o = order(h.agency?.accounts ?? 0, c.config.agency.study.replacement); return { order: { agencyTransfer: o }, cost: o.cost, needs: needs(o.cost), ready, queue }; }
  if (wealth) { const o = order(h.wealth?.accounts ?? 0, c.config.trust.referralCost); return { order: { wealthTransfer: o }, cost: o.cost, needs: needs(o.cost), ready, queue }; }
  return null;
}
/** Whether a closing company still serves somebody, by what the last close of its line's own desk counts. */
export function serves(s: GameState, id: number): boolean {
  const desk = deskAt(s.entityBooks, id) as { readonly deals?: readonly unknown[]; readonly cohorts?: readonly unknown[]; readonly book?: { readonly pairs?: readonly unknown[] }; readonly history: readonly { readonly stock?: number; readonly accounts?: number; readonly merchant?: { readonly outstanding: boolean } }[] } | undefined;
  const h = desk?.history.at(-1);
  return !!h?.stock || !!h?.accounts || !!h?.merchant?.outstanding || !!desk?.deals?.length || !!desk?.cohorts?.length || !!desk?.book?.pairs?.length;
}
type Signed = { readonly merchant?: { readonly action: string }; readonly transfer?: { readonly month: number }; readonly pending?: { readonly transfer?: boolean } } | undefined;
const deskOf = (s: GameState, id: number) => s.entityBooks?.services?.desks.find((d) => d.id === id);
/** Whether the order that hands them on, or the one that settles a held statement, is signed for the month to be played. */
export function handsSigned(s: GameState, id: number): boolean {
  const d = (deskOf(s, id) ?? s.entityBooks?.servicing?.find((x) => x.id === id)) as Signed;
  return d?.merchant?.action === 'transfer' || d?.transfer?.month === s.meta.monthIndex || !!d?.pending?.transfer;
}
export const settleSigned = (s: GameState, id: number): boolean => deskOf(s, id)?.merchant?.action === 'reconcile';
/** Whether a card processor's last statement is held: until it is settled no money moves and nobody can be handed on. */
export const held = (s: GameState, id: number): boolean => !!deskOf(s, id)?.history.at(-1)?.merchant?.carry.held;
/** The order that settles it on the sum the bank's own records show, as its page signs it. */
export function settleOf(s: GameState, b: BusinessCase): DecisionPatch | null {
  const d = deskOf(s, b.id), sum = d?.history.at(-1)?.merchant?.restricted, { merchant } = b.terms;
  return d && merchant && sum !== undefined ? { service: { month: s.meta.monthIndex, lines: [{ id: b.id, policy: { ...d.policy }, merchant: { action: 'reconcile', held: sum, processor: merchant.processor, verified: true } }] } } : null;
}
