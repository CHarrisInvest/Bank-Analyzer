/**
 * The order that hands the customers a closing company still serves to a successor, as its own page draws it up, at what it
 * usually costs (Stage 35, corrections of part E, round 2): for a projection of the closing, which signs it on a copy as soon as it
 * would be taken. Null for a line whose customers go by no order, or where none are left.
 */
import { cardsUi, companyKey, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import { deskAt } from './companies';

const SUCCESSOR = 'successor 1';
export interface HandingOn {
  readonly order: DecisionPatch;
  /** Cents the company itself pays for it in the month. */
  readonly cost: number;
}
export function handOn(c: Catalog, s: GameState, b: BusinessCase): HandingOn | null {
  const { agency, wealth, merchant, servicing } = b.terms, { id } = b, month = s.meta.monthIndex;
  if (servicing) {
    const d = s.entityBooks?.servicing?.find((x) => x.id === id);
    return d?.cohorts.length ? { order: { servicing: { id, month, transfer: true } }, cost: Math.round((d.history.at(-1)?.files ?? 0) * c.config.servicing.transfer) } : null;
  }
  const d = s.entityBooks?.services?.desks.find((x) => x.id === id), h = d?.history.at(-1);
  if (!d || !h?.stock) return null;
  if (merchant) {
    const cost = Math.ceil(h.stock) * cardsUi.handover.merchant, [counterparty = ''] = ['1', '2'].map((n) => companyKey(`${cardsUi.handover.processor} ${n}`)).filter((name) => name !== merchant.processor);
    return { order: { service: { month, lines: [{ id, policy: { ...d.policy }, merchant: { action: 'transfer', counterparty, cost } }] } }, cost };
  }
  const order = (clients: number, each: number) => ({ action: 'transfer' as const, id, month, counterparty: SUCCESSOR, cost: Math.ceil(clients) * each, clientConsent: true as const, successorQualified: true as const });
  if (agency) { const o = order(h.agency?.accounts ?? 0, c.config.agency.study.replacement); return { order: { agencyTransfer: o }, cost: o.cost }; }
  if (wealth) { const o = order(h.wealth?.accounts ?? 0, c.config.trust.referralCost); return { order: { wealthTransfer: o }, cost: o.cost }; }
  return null;
}
/** Whether a closing company still serves somebody, by what the last close of its line's own desk counts. */
export function serves(s: GameState, id: number): boolean {
  const desk = deskAt(s.entityBooks, id) as { readonly deals?: readonly unknown[]; readonly cohorts?: readonly unknown[]; readonly book?: { readonly pairs?: readonly unknown[] }; readonly history: readonly { readonly stock?: number; readonly accounts?: number; readonly merchant?: { readonly outstanding: boolean } }[] } | undefined;
  const h = desk?.history.at(-1);
  return !!h?.stock || !!h?.accounts || !!h?.merchant?.outstanding || !!desk?.deals?.length || !!desk?.cohorts?.length || !!desk?.book?.pairs?.length;
}
