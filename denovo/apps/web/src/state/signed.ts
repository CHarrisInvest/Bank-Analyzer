/**
 * Orders of a business are signed for one month and refused in any other. A screen drafts them without a date, and they are
 * stamped with the month about to be played as they are previewed and signed: `useSigned()` gives the one way to do it.
 *
 *   const signed = useSigned();
 *   const patch = useMemo(() => signed({ business: { id, action: 'runoff' } }), [signed, id]);
 */
import type { DecisionPatch } from '@denovo/sim';
import { useCallback } from 'react';
import { useGame } from './game';

type Dated = { readonly month: number };
/** The orders of a patch that carry the month they are signed in. */
type OrderKey = { [K in keyof DecisionPatch]-?: NonNullable<DecisionPatch[K]> extends Dated | readonly Dated[] ? K : never }[keyof DecisionPatch];
/** Takes the month out of an order, each kind of it by itself. */
type Undated<T> = T extends readonly (infer O)[] ? readonly Undated<O>[] : T extends Dated ? Omit<T, 'month'> : never;
export type UndatedOrders = { readonly [K in OrderKey]?: Undated<NonNullable<DecisionPatch[K]>> };

/** The same orders, signed in a month of the game. */
export function signedIn(month: number, orders: UndatedOrders): DecisionPatch {
  const stamp = (order: object) => ({ ...order, month });
  return Object.fromEntries(Object.entries(orders).map(([key, order]) => [key, Array.isArray(order) ? order.map(stamp) : stamp(order as object)])) as DecisionPatch;
}

/** Stamps orders with the month about to be played. The same function until that month changes. */
export function useSigned(): (orders: UndatedOrders) => DecisionPatch {
  const month = useGame((s) => s.shell?.month.period ?? 0);
  return useCallback((orders) => signedIn(month, orders), [month]);
}
