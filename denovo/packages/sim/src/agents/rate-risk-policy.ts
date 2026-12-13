/**
 * The policy of interest-rate risk (26_automation_and_delegation.md §2; 09_securities_alm_irr.md
 * §5, §6): plain swaps added and removed to keep the bank inside the limits its board has set on
 * what a move in rates may cost its net interest income and the economic value of its equity,
 * and the share of what there is to hedge that is hedged kept inside a band.
 *
 * What a swap does to either measure is in proportion to its notional, so the swap that brings
 * the bank back inside a limit is reckoned, not searched for: a swap on which the bank receives a
 * fixed rate where a fall in rates is what would cost it, one on which it pays a fixed rate where
 * a rise is. A swap that works against the bank is closed before a new one is written.
 */
import { HEDGED_ITEMS, RATE_RISK_MEASURES, type HedgeInstrument, type RateRiskMeasure } from '@denovo/config';

/** The band and the term the rule works to: the player's in Policy, the house's when Delegated. */
export interface RateRiskRule {
  /** Of what there is to hedge, the rule hedges no more than `high`; and of what the bank holds at fixed rates, no less than `low`, as far as the limits allow. */
  readonly hedgeBand: { readonly low: number; readonly high: number };
  /** The term of the swaps it writes, months. */
  readonly swapMonths: number;
}

/** A figure with rates unmoved, and after a rise and a fall of each size the limits are set for. */
export interface Shocked {
  readonly base: number;
  readonly up: readonly number[];
  readonly down: readonly number[];
}

/** A swap the bank holds, as the rule reads it. */
export interface HeldSwap {
  readonly id: number;
  readonly instrument: HedgeInstrument;
  readonly notional: number;
  readonly opened: number;
}

/** Where the bank stood against the board's limits as last month left it. Cents. */
export interface RateRiskSignals {
  /** False while the limits are not judged: the rule then does nothing. */
  readonly judged: boolean;
  /** True where a dealer will write the bank a new hedge. */
  readonly open: boolean;
  /** By measure: the figure, and the most it may fall for a move of each size, as a share of it. */
  readonly figures: Readonly<Record<RateRiskMeasure, Shocked>>;
  readonly limits: Readonly<Record<RateRiskMeasure, readonly number[]>>;
  /** The size of the move each limit is set for, basis points. */
  readonly shocksBp: readonly number[];
  /** What a new swap of the rule's term would add to each figure for each cent of its notional. */
  readonly perCent: Readonly<Record<'payFixedSwap' | 'receiveFixedSwap', Readonly<Record<RateRiskMeasure, Shocked>>>>;
  /** By hedged item (`HEDGED_ITEMS`): what there is to hedge, and the notional of the hedges set against it. */
  readonly hedgeable: readonly number[];
  readonly hedged: readonly number[];
  /** The swaps the bank holds, oldest first. */
  readonly swaps: readonly HeldSwap[];
  /** The smallest hedge a dealer writes, which is also the step a swap's notional comes in; and how many more hedges the bank may hold. */
  readonly smallest: number;
  readonly slots: number;
}

/** Why the rule acted, with the figures it turned on. */
export interface HedgeCall {
  /** Hedges to strike and to close. */
  readonly open: { readonly instrument: 'payFixedSwap' | 'receiveFixedSwap'; readonly notional: number; readonly termMonths: number } | null;
  readonly close: readonly number[];
  readonly why: 'rateRiskOutside' | 'hedgeWorksAgainst' | 'hedgesOverBand' | 'hedgesUnderBand' | null;
  /** The limit at issue ("netInterestIncome.200.down": the measure, the move in basis points and its direction) with what such a move would do to the measure and the most the board allows; or the share hedged and the band's end. */
  readonly item?: string;
  readonly value?: number;
  readonly limit?: number;
}

export const NO_HEDGE_CALL: HedgeCall = { open: null, close: [], why: null };

const ITEM_OF = { payFixedSwap: HEDGED_ITEMS.indexOf('fixedAssets'), receiveFixedSwap: HEDGED_ITEMS.indexOf('floatingAssets') } as const;
const SIDES = ['up', 'down'] as const;
/** The swap that gains when rates move the given way. */
const HELPS = { up: 'payFixedSwap', down: 'receiveFixedSwap' } as const;
const OPPOSITE = { payFixedSwap: 'receiveFixedSwap', receiveFixedSwap: 'payFixedSwap' } as const;

/** One limit, one way: how far the figure after the move stands short of what the limit asks (above zero: outside it). */
interface Constraint {
  readonly measure: RateRiskMeasure;
  readonly at: number;
  readonly side: (typeof SIDES)[number];
  readonly short: number;
  /** As a share of the figure with rates unmoved: what the move would do, and the most allowed. */
  readonly change: number;
  readonly limit: number;
}

function constraints(signals: RateRiskSignals): Constraint[] {
  const list: Constraint[] = [];
  for (const measure of RATE_RISK_MEASURES) {
    const figure = signals.figures[measure];
    signals.limits[measure].forEach((limit, at) => {
      for (const side of SIDES) list.push({ measure, at, side, short: (1 - limit) * figure.base - (figure[side][at] as number), change: figure.base > 0 ? (figure[side][at] as number) / figure.base - 1 : 0, limit });
    });
  }
  return list;
}

/** For a limit and a swap: what each cent of the swap's notional takes off how far the bank stands short of the limit (below zero: adds to it). */
function relief(signals: RateRiskSignals, instrument: 'payFixedSwap' | 'receiveFixedSwap', c: Constraint): number {
  const per = signals.perCent[instrument][c.measure];
  return (per[c.side][c.at] as number) - (1 - c.limit) * per.base;
}

/** The most of a swap that could be added before some limit the bank is inside is passed, cents. */
function mostWithin(signals: RateRiskSignals, instrument: 'payFixedSwap' | 'receiveFixedSwap', all: readonly Constraint[]): number {
  let most = Number.POSITIVE_INFINITY;
  for (const c of all) {
    const each = relief(signals, instrument, c);
    if (c.short <= 0 && each < 0) most = Math.min(most, c.short / each);
  }
  return most;
}

/**
 * What the rule does at a review. In order: hedges that have come to more than the band allows of
 * what they are set against are closed, oldest first; where the bank is outside a limit, the swaps
 * that work against it are closed, or else a swap is written for what brings it back inside, as
 * far as the band and the other limits allow; and where it is inside them all, what it holds at
 * fixed rates is hedged up to the band's low end. One of these at a review.
 */
export function hedgeCall(rule: RateRiskRule, signals: RateRiskSignals): HedgeCall {
  const { smallest } = signals;
  const step = (amount: number, most: number) => Math.max(0, Math.min(Math.ceil(amount / smallest) * smallest, Math.floor(most / smallest) * smallest));
  // Over the band: swaps set against something that has shrunk under them.
  for (const instrument of ['payFixedSwap', 'receiveFixedSwap'] as const) {
    const item = ITEM_OF[instrument];
    const most = rule.hedgeBand.high * (signals.hedgeable[item] as number);
    let over = (signals.hedged[item] as number) - most;
    if (!(over > 0.5)) continue;
    const close: number[] = [];
    for (const swap of signals.swaps) {
      if (swap.instrument !== instrument || !(over > 0.5)) continue;
      close.push(swap.id);
      over -= swap.notional;
    }
    if (close.length > 0) return { open: null, close, why: 'hedgesOverBand', item: HEDGED_ITEMS[item] as string, value: (signals.hedgeable[item] as number) > 0 ? (signals.hedged[item] as number) / (signals.hedgeable[item] as number) : 1, limit: rule.hedgeBand.high };
  }
  if (!signals.judged) return NO_HEDGE_CALL;
  const all = constraints(signals);
  const outside = all.filter((c) => c.short > 0);
  if (outside.length > 0) {
    // The limit the bank is furthest outside, as a share of its figure, says which way it is exposed.
    const worst = outside.reduce((a, b) => (b.change + b.limit < a.change + a.limit ? b : a));
    const instrument = HELPS[worst.side];
    const told = { item: `${worst.measure}.${signals.shocksBp[worst.at] ?? 0}.${worst.side}`, value: worst.change, limit: worst.limit };
    let wanted = 0;
    for (const c of outside) {
      const each = relief(signals, instrument, c);
      if (c.side === worst.side && each > 0) wanted = Math.max(wanted, c.short / each);
    }
    if (!(wanted > 0)) return NO_HEDGE_CALL;
    // Swaps the other way work against the bank here: they go first.
    const against = signals.swaps.filter((swap) => swap.instrument === OPPOSITE[instrument]);
    if (against.length > 0) {
      const close: number[] = [];
      let closed = 0;
      for (const swap of against) {
        if (close.length > 0 && closed + swap.notional > wanted) break;
        close.push(swap.id);
        closed += swap.notional;
      }
      return { open: null, close, why: 'hedgeWorksAgainst', ...told };
    }
    if (!signals.open || signals.slots < 1) return NO_HEDGE_CALL;
    const item = ITEM_OF[instrument];
    const room = rule.hedgeBand.high * (signals.hedgeable[item] as number) - (signals.hedged[item] as number);
    const notional = step(wanted, Math.min(room, mostWithin(signals, instrument, all)));
    return notional >= smallest ? { open: { instrument, notional, termMonths: rule.swapMonths }, close: [], why: 'rateRiskOutside', ...told } : NO_HEDGE_CALL;
  }
  // Inside every limit: the standing hedge of what is held at fixed rates.
  const item = ITEM_OF.payFixedSwap;
  const least = rule.hedgeBand.low * (signals.hedgeable[item] as number);
  const under = least - (signals.hedged[item] as number);
  if (under > 0 && signals.open && signals.slots >= 1) {
    const notional = step(under, Math.min(rule.hedgeBand.high * (signals.hedgeable[item] as number) - (signals.hedged[item] as number), mostWithin(signals, 'payFixedSwap', all)));
    if (notional >= smallest) return { open: { instrument: 'payFixedSwap', notional, termMonths: rule.swapMonths }, close: [], why: 'hedgesUnderBand', item: HEDGED_ITEMS[item] as string, value: (signals.hedgeable[item] as number) > 0 ? (signals.hedged[item] as number) / (signals.hedgeable[item] as number) : 0, limit: rule.hedgeBand.low };
  }
  return NO_HEDGE_CALL;
}
