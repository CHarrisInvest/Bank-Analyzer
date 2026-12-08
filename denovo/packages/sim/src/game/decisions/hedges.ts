/**
 * Hedges (09 §6): the swaps, caps and floors to strike, and those to close, in the coming month.
 * An order is the player's own in every control mode. While interest-rate risk is not run by hand
 * its rule adds its own (26 §2): plain swaps written and closed to keep the bank inside the
 * board's limits, and the share hedged inside its band.
 */
import { HEDGE_INSTRUMENTS, type HedgeInstrument } from '@denovo/config';
import { decideHedges } from '../../agents/assemble';
import type { ChangeReason } from '../state';
import type { ControlSet } from './types';

/** A one-off order for the coming month. */
export type HedgeOrder =
  /** Strike a hedge: its notional in cents and its term in months; a cap or a floor at `strike`, or at the swap rate for its term where none is given. */
  | { readonly kind: 'open'; readonly instrument: HedgeInstrument; readonly notional: number; readonly termMonths: number; readonly strike?: number }
  /** Close the hedge of this number before its end. */
  | { readonly kind: 'close'; readonly hedge: number };

export interface HedgeSettings {
  /** Orders queued for the coming month; cleared when it resolves. */
  hedgeOrders: HedgeOrder[];
}

export interface HedgeDecisions {
  readonly hedgeOrders: readonly HedgeOrder[];
  /** What the rule for interest-rate risk orders this month, and why; nothing by hand, or in a month the position is not reviewed. */
  readonly ruledHedgeOrders: readonly HedgeOrder[];
  readonly ruledHedgeReason: ChangeReason | null;
}

export interface HedgePatch {
  /** Replaces the orders queued. */
  readonly hedgeOrders?: readonly HedgeOrder[];
}

const CENTS = 100;

export const hedgeControls: ControlSet<HedgeSettings, HedgeDecisions> = {
  defaults: () => ({ hedgeOrders: [] }),
  queued: ['hedgeOrders'],
  patch({ catalog, patch, next, standing, issues, inRange, whole }) {
    if (!patch.hedgeOrders) return;
    const config = catalog.config.hedges;
    next.hedgeOrders = [];
    const closing = new Set<number>();
    patch.hedgeOrders.forEach((order, i) => {
      const control = `hedgeOrders.${i}`;
      if (order === null || typeof order !== 'object') {
        issues.push({ control, code: 'unknown' });
      } else if (order.kind === 'open') {
        const terms = (HEDGE_INSTRUMENTS as readonly string[]).includes(order.instrument) ? config.instruments[order.instrument] : null;
        if (!terms) {
          issues.push({ control: `${control}.instrument`, code: 'unknown' });
          return;
        }
        // A dealer writes a hedge for a bank with the capital to stand behind it.
        if (standing !== undefined && !standing.hedges.open) {
          issues.push({ control, code: 'undercapitalized' });
          return;
        }
        const okNotional = whole(`${control}.notional`, order.notional, Math.round(config.smallestNotional * CENTS), Number.MAX_SAFE_INTEGER);
        const okTerm = whole(`${control}.termMonths`, order.termMonths, terms.shortestMonths, terms.longestMonths);
        const option = order.instrument === 'cap' || order.instrument === 'floor';
        // A swap is struck at the market's rate: only an option has a strike to choose.
        if (order.strike !== undefined && !option) issues.push({ control: `${control}.strike`, code: 'notAllowed' });
        const okStrike = order.strike === undefined ? true : option && inRange(`${control}.strike`, order.strike, config.strike.lowest, config.strike.highest);
        if (okNotional && okTerm && okStrike) next.hedgeOrders.push({ kind: 'open', instrument: order.instrument, notional: order.notional, termMonths: order.termMonths, ...(order.strike !== undefined ? { strike: order.strike } : {}) });
      } else if (order.kind === 'close') {
        if (!Number.isInteger(order.hedge) || (standing !== undefined && !standing.hedges.held.includes(order.hedge))) issues.push({ control: `${control}.hedge`, code: 'unknown' });
        else if (!closing.has(order.hedge)) {
          closing.add(order.hedge);
          next.hedgeOrders.push({ kind: 'close', hedge: order.hedge });
        }
      } else {
        issues.push({ control, code: 'unknown' });
      }
    });
  },
  decide: ({ catalog, settings, rateRisk }) => {
    const call = decideHedges(catalog, settings.modes.rateRisk, settings, rateRisk);
    const ruled: HedgeOrder[] = call.close.map((hedge) => ({ kind: 'close', hedge }));
    if (call.open) ruled.push({ kind: 'open', ...call.open });
    return {
      hedgeOrders: settings.hedgeOrders.map((order) => ({ ...order })),
      ruledHedgeOrders: ruled,
      ruledHedgeReason: call.why && ruled.length > 0 ? { code: call.why, ...(call.item !== undefined ? { item: call.item } : {}), ...(call.value !== undefined ? { value: call.value } : {}), ...(call.limit !== undefined ? { limit: call.limit } : {}) } : null,
    };
  },
};
