/**
 * Why a trust department, an adviser, a broker-dealer or an insurance agency may not hand its clients to a successor now
 * (12_business_lines.md §7; Stage 35, E7 and E8). `editTreasury` takes and refuses the order; this says why, by the same conditions in
 * the same order, for the refusal and for the screens that tell it beforehand. A test holds the two to each other: a reason exactly
 * where the order is refused. Reads alone.
 */
import { trustRelease, type TrustRelease } from '@denovo/config';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import { interrupted } from '../shocks/interrupted';
import { ANOTHER_MONTH, firstOf, NOT_FILLED_IN, NOT_YET_OPEN } from './refusals';

export const TRANSFERS = ['agencyTransfer', 'trustTransfer', 'wealthTransfer'] as const;
export type TransferKey = (typeof TRANSFERS)[number];

/** Null where the order would be taken, or where the patch holds none of the three. */
export function transferBar(s: GameState, p: Pick<DecisionPatch, TransferKey | 'cardTransfer' | 'treasury'>): string | null {
  const given = TRANSFERS.filter((key) => p[key] !== undefined), [key] = given, order = key && (p[key] as TrustRelease);
  if (!key || !order) return null;
  const month = s.meta.monthIndex, d = s.entityBooks?.services?.desks.find((x) => x.id === order.id), b = s.businesses.cases.find((x) => x.id === order.id), h = d?.history.at(-1);
  const kind = !d ? null : d.pool === 'insurance' ? 'agencyTransfer' : d.fiduciary ? 'trustTransfer' : d.pool === 'wealth' ? 'wealthTransfer' : null;
  const network = b?.terms.wealth?.network, route = b?.terms.route;
  return firstOf([
    [() => given.length > 1 || p.cardTransfer !== undefined || p.treasury !== undefined, 'One business hands on its clients at a time.'],
    [() => !trustRelease.safeParse(order).success, NOT_FILLED_IN],
    [() => order.month !== month, ANOTHER_MONTH],
    [() => !s.decisions, NOT_YET_OPEN],
    [() => !d || !b || kind !== key, 'The bank has no such business set up.'],
    [() => d?.changed === month, 'A successor is already named for its clients this month.'],
    [() => b?.pending, 'It has an order of its own signed this month. Give this one next month.'],
    [() => key === 'agencyTransfer' && b?.terms.agency?.loans, 'Its policies are tied to the bank’s own loans, and stay with them.'],
    [() => key === 'agencyTransfer' && !b?.terms.agency, 'It has no agreement with an insurer, and no policies to hand on.'],
    [() => network && !network.brokerage, 'The clients are the outside broker’s own. The bank has none to hand on.'],
    [() => b?.status !== 'runoff', 'Clients are handed on only once the business is winding down. Close it first.'],
    [() => key === 'agencyTransfer' && h?.agency?.claim, 'Insurers still owe it commissions. They have to be paid first.'],
    [() => b?.terms.wealth?.dealer && h?.dealer?.margin, 'Clients still owe it money lent against their securities. That is called in first.'],
    [() => b?.terms.wealth?.dealer && h?.dealer?.sweep, 'Clients’ cash is still in deposits at the bank. It goes back to their accounts first.'],
    [() => b?.terms.wealth?.dealer && (h?.dealer?.pending || h?.dealer?.charged), 'Trades or losses of the last month are still to be settled.'],
    [() => d && interrupted(s, d.id), 'Its work is interrupted this month, and nothing can be handed on until it goes on again.'],
    [() => network && h?.custody?.outstanding, 'Clients’ cash or loans are still on the bank’s books. They have to be settled first.'],
    [() => network && route?.mode === 'partner' && order.counterparty === route.counterparty, 'The outside broker serves them already. Name another company.'],
    [() => !h?.stock, 'It has no clients left to hand on.'],
    [() => h?.queue, 'Work is still waiting for its people. It has to be done first.'],
    [() => h?.unpaid, 'It owes money it could not pay. That has to be paid first.'],
  ]);
}
