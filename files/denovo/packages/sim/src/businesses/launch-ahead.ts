/**
 * What a launch would come to, projected to its opening and past it (Stage 35, B2). A launch signs the proposal alone: the
 * money that opens it is signed later, once it is approved, so a forecast of the proposal by itself holds it closed for ever.
 * Here the orders it calls for are signed on the forecast's own copy as each falls due: the board's approval renewed where it
 * runs out on the way, the first capital of a company, and the payment that sets it up. Each goes through the checks every
 * order meets, and what they were is told beside the figures, since none of them is signed in the game. The month is played
 * as always: nothing in it knows of this.
 */
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { openingPaid } from './companies';
import { submitBusiness } from './lifecycle';
import { exposure, profile } from './powers';
import { mostAtOnce, submitEntities } from './settle';

export const LAUNCH_ORDERS = ['renew', 'capital', 'setup'] as const;
export interface LaunchOrder {
  readonly what: (typeof LAUNCH_ORDERS)[number];
  /** The month of the game it is signed for. */
  readonly month: number;
  /** Cents; nothing for a renewal. */
  readonly amount: number;
}
export interface LaunchAhead {
  /** What the projection takes for granted and the player has yet to sign, in the order it falls due. */
  readonly orders: readonly LaunchOrder[];
  /** The month its owner's payment sets it up; null where the projection does not come that far. */
  readonly opens: number | null;
  /** Why an order it called for was refused at the end, where that keeps it closed. */
  readonly refused: string | null;
  /** The first month after it opened in which it was stopped, and what the engine writes of it then: it takes nothing new from there on, since the projection signs no restart. */
  readonly stops: { readonly month: number; readonly event: string } | null;
}

/** Follows the business `id` through a forecast: `follow` is called with the forecast's copy after each month it plays. `capital`: what its owner is to put into its company in all, cents: never less than setting it up costs. */
export function launchAhead(c: Catalog, regional: RegionalModel | null, id: number, capital: number): { readonly follow: (copy: GameState, played: number) => void; readonly told: () => LaunchAhead } {
  const orders: LaunchOrder[] = [];
  let opens: number | null = null, stops: LaunchAhead['stops'] = null, refused: string | null = null, waiting: LaunchOrder | null = null;
  const paidIn = (s: GameState) => orders.filter((o) => o.what === 'capital' && o.month < s.meta.monthIndex).reduce((sum, o) => sum + o.amount, 0);
  return {
    follow(s, played) {
      const b = s.businesses.cases.find((x) => x.id === id), month = s.meta.monthIndex;
      if (!b) return;
      // An order the month did not settle was never paid: it is signed again.
      if (waiting?.month === played) {
        const child = s.entityBooks?.children.find((x) => x.scope === id);
        const settled = waiting.what === 'renew' || (waiting.what === 'setup' ? openingPaid(s, b) : child?.history.at(-1)?.order?.action === 'capitalize' && child.history.at(-1)?.period === played);
        if (!settled) orders.splice(orders.indexOf(waiting), 1);
      }
      waiting = null;
      if (openingPaid(s, b)) {
        opens ??= played;
        if (b.status === 'suspended') stops ??= { month: played, event: s.businesses.events.findLast((e) => e.id === id && e.month === played)?.message ?? '' };
        return;
      }
      const cost = exposure(b.terms.route), wanted = Math.max(capital, cost, 1), sign = (order: LaunchOrder, issue: { readonly issues: readonly { readonly reason?: string | undefined }[] } | null) => {
        refused = issue ? (issue.issues[0]?.reason ?? '') : null;
        if (!issue) orders.push((waiting = order));
      };
      if (b.status === 'expired') return sign({ what: 'renew', month, amount: 0 }, submitBusiness(c, regional, s, { action: 'renew', id, month }));
      if (b.status !== 'effective' || b.effective === null || b.effective >= month) return;
      const company = profile(c, b.terms.line).entity !== 'bank', left = company ? Math.max(0, wanted - paidIn(s)) : 0;
      if (left > 0 || (company && !s.entityBooks?.children.some((x) => x.scope === id))) {
        // The board lets an owner put so much in at once: what it does not goes in the months after.
        const most = mostAtOnce(c, s, b), amount = Math.min(left, Math.max(1, Math.min(most.board, most.cash)));
        const issue = submitEntities(c, regional, s, [{ action: 'capitalize', id, month, amount }]);
        // What is less than a company may be formed on is asked for whole, so that the reason is the board's or the owner's.
        if (!issue || amount === left) return sign({ what: 'capital', month, amount }, issue);
        return sign({ what: 'capital', month, amount: left }, submitEntities(c, regional, s, [{ action: 'capitalize', id, month, amount: left }]));
      }
      sign({ what: 'setup', month, amount: cost }, submitEntities(c, regional, s, [{ action: 'commit', id, month, amount: cost }]));
    },
    told: () => ({ orders: [...orders], opens, refused, stops }),
  };
}
