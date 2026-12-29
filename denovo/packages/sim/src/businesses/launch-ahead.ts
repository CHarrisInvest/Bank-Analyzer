/**
 * What a launch would come to, projected to its opening and past it (Stage 35, B2). A launch signs the proposal alone: the
 * money that opens it is signed later, once it is approved, so a forecast of the proposal by itself holds it closed for ever.
 * Here the orders it calls for are signed on the forecast's own copy as each falls due: the board's approval renewed where it
 * runs out on the way, the first capital of a company, and the payment that sets it up. Each goes through the checks every
 * order meets, and what they were is told beside the figures, since none of them is signed in the game. The month is played
 * as always: nothing in it knows of this.
 */
import type { BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { openingPaid } from './companies';
import { submitBusiness } from './lifecycle';
import { exposure, profile } from './powers';
import { firstCapital } from './issue-room';
import { leastCapital } from './proposed-terms';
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

/** Whether the board's approval of a proposal has run out on the way to its opening, so that it is to be renewed for this month. */
export const renewable = (c: Catalog, b: BusinessCase, month: number): boolean => !b.pending && (b.status === 'expired' || (b.status === 'building' && b.earliest === month && b.consent + c.config.governance.expires <= month));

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
      // Its approval may be renewed in the month it could open, before it is found to have run out, or in any after.
      if (renewable(c, b, month)) return sign({ what: 'renew', month, amount: 0 }, submitBusiness(c, regional, s, { action: 'renew', id, month }));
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
    // What is signed for the month after the last one played is not in the figures.
    told: () => ({ orders: orders.filter((order) => order !== waiting), opens, refused, stops }),
  };
}

/** What an approved business still waits for to open: its owner's money, in the order it is signed for. Cents. */
export interface OpeningMoney {
  /** Whether it is a company, which is formed on its capital the month before it is set up. */
  readonly company: boolean;
  /** What its owner must at least form it on, and what the game proposes; nothing where it is formed already, or is a desk of the bank's own. */
  readonly least: number;
  readonly proposed: number;
  /** What holds the sum proposed under what would carry its first months, or under the least: the most the board lets its owner put in at once, or its cash. */
  readonly held: 'board' | 'cash' | null;
  /** The one payment that sets it up, exactly as signed. */
  readonly setup: number;
  /** The first month either may be signed in. */
  readonly from: number;
  /** The order that comes next, whether it is signed already for the month to be played, and why it would be refused if it were signed now. */
  readonly next: { readonly action: 'capitalize' | 'commit'; readonly amount: number; readonly signed: boolean; readonly why: string | null };
}
/** Null where a business is not approved yet, is set up already, or is on its way out. */
export function openingMoney(c: Catalog, regional: RegionalModel | null, s: GameState, id: number): OpeningMoney | null {
  const b = s.businesses.cases.find((x) => x.id === id), month = s.meta.monthIndex;
  if (!b || b.status !== 'effective' || b.effective === null || openingPaid(s, b)) return null;
  const p = profile(c, b.terms.line), company = p.entity !== 'bank', setup = exposure(b.terms.route);
  const forming = company && !s.entityBooks?.children.some((x) => x.scope === id), least = forming ? Math.max(1, setup + leastCapital(c, b.terms)) : 0;
  // No more than would be taken now, in whole dollars.
  const first = forming ? firstCapital(c, s, p, b.terms) : null, wanted = Math.max(least, first?.amount ?? 0), most = forming ? mostAtOnce(c, s, b) : null, limit = most ? Math.floor(Math.max(0, Math.min(most.board, most.cash)) / 100) * 100 : 0;
  const held = most && limit < wanted ? (most.board <= most.cash ? 'board' as const : 'cash' as const) : first?.held?.most === wanted ? first.held.by : null, proposed = held ? Math.max(least, limit) : wanted, action = forming ? 'capitalize' as const : 'commit' as const, amount = forming ? proposed : setup;
  const signed = s.entityBooks?.pending.some((o) => o.id === id && o.action === action) ?? false;
  return {
    company, least, proposed, held, setup, from: b.effective + 1,
    next: { action, amount, signed, why: signed ? null : (submitEntities(c, regional, { ...s }, [{ action, id, month, amount }])?.issues[0]?.reason ?? null) },
  };
}
