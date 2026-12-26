/**
 * What a company that is short of money lacks, for its owner who may pay it in as capital (Stage 35, corrections of parts A to
 * D). Money paid in this month pays bills in the next, the company goes on costing what it costs until then, and what it holds
 * already counts. None of that is reckoned here: the company is played forward on copies by the engine's own month, and the
 * sum told is the least that, paid in now, has it start again, or owe nothing, in the first month any sum could. Where the board or the
 * owner's cash lets no such sum in at once, the most they do is paid in month by month until it does.
 * A read model for the screens alone: nothing in the month knows of it.
 */
import { businessOrdersUi } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { openingPaid, owedBefore } from './companies';
import { moneyOf, restartOf, type Restart } from './restart';
import { submitBusiness } from './lifecycle';
import { mostAtOnce, submitEntities } from './settle';

export interface PayIn {
  /** Cents: what is past its date at the last close, what the company holds of its own, and what a month takes from its cash while it stands as it does; nothing where it earns that much. */
  readonly owes: number;
  readonly holds: number;
  readonly burns: number;
  /** Cents signed for it already, for the month to be played: what is told below counts it. */
  readonly signed: number;
  /** Orders for the group’s money are signed this month already, for this company or another: no more can be until the next. */
  readonly busy: boolean;
  /** Cents to pay in now: the least that does it, or the most that may be paid at once where that is less. Nothing where it needs no more. */
  readonly amount: number;
  /** Cents the order is drawn up on: the least with a little over, since what a month costs moves with the economy; or the most that may be paid. */
  readonly proposed: number;
  /** How many months running it is to be paid that way; nothing where no payment is needed, null where two years of them do not do it. */
  readonly payments: number | null;
  /** What holds one payment to less than it lacks. */
  readonly held: 'board' | 'cash' | null;
  /** The first month of the game money signed for now pays bills in. */
  readonly works: number;
  /** The first month of the game it owes nothing and holds the capital it must; null where that does not come. */
  readonly clears: number | null;
  /** Whether it may be started again in that month; if not, something else stands against it. Always false of one that is not stopped. */
  readonly restarts: boolean;
}
/** Plays the game forward on a copy, with nothing drawn: `follow` sees the copy after each month and may sign on it. True stops it. */
export type PlayOn = (state: GameState, months: number, follow: (copy: GameState) => boolean) => void;

const childOf = (books: GameState['entityBooks'], id: number) => books?.children.find((x) => x.scope === id);
const SHORT = new Set<Restart['stands'][number]['what']>(['unpaid', 'failed', 'missed', 'gap', 'arrears']);
/** Whether money is what stands against a restart: a bill, a call or a promise unpaid, or capital under what the company must hold. */
export const lacksMoney = (restart: Restart | null): boolean => !!restart?.stands.some((stand) => SHORT.has(stand.what) || /capital/i.test(stand.why));
/** Months one payment is followed for, and months of payments. */
const ONE = 6, MANY = 24;

export function payIn(c: Catalog, regional: RegionalModel | null, s: GameState, id: number, play: PlayOn): PayIn | null {
  const month = s.meta.monthIndex, business = (x: GameState) => x.businesses.cases.find((b) => b.id === id), b = business(s);
  if (!b || !['effective', 'suspended'].includes(b.status) || !childOf(s.entityBooks, id) || !openingPaid(s, b)) return null;
  const short = (x: GameState) => {
    const now = business(x);
    return !now || owedBefore(x, id, x.meta.monthIndex) > 0 || lacksMoney(restartOf(c, regional, x, now));
  };
  if (!short(s)) return null;
  const cash = (x: GameState) => moneyOf(c, x, id);
  /** What it holds over what it owes: a month it cannot pay for takes as much of this as one it can. */
  const over = (x: GameState) => cash(x) - owedBefore(x, id, x.meta.monthIndex);
  const sign = (x: GameState, amount: number) => amount <= 0 || submitEntities(c, regional, x, [{ action: 'capitalize', id, month: x.meta.monthIndex, amount }]) === null;
  const signed = (s.entityBooks?.pending ?? []).reduce((sum, o) => sum + (o.id === id && o.action === 'capitalize' ? o.amount : 0), 0);

  interface Done { readonly clears: number; readonly restarts: boolean; readonly left: number; readonly burns: number }
  /**
   * Plays on from a copy until it is short no longer. One that is stopped is then started again and played a month more: a
   * company whose capital is under its minimum again as that month closes was stopped as soon as it started, and has not been
   * helped. `each` is asked in every month it is still short.
   */
  function until(copy: GameState, months: number, each: (x: GameState) => void = () => undefined): Done | null {
    let done: Done | null = null, at: Omit<Done, 'burns'> | null = null;
    play(copy, months + 1, (x) => {
      const now = business(x);
      if (!now) return true;
      if (at) {
        if (!at.restarts || now.status === 'effective') {
          done = { ...at, burns: Math.max(0, at.left - over(x)) };
          return true;
        }
        at = null;
      }
      if (short(x)) each(x);
      else {
        const restarts = !!restartOf(c, regional, x, now)?.open;
        at = { clears: x.meta.monthIndex, restarts, left: over(x) };
        if (restarts) submitBusiness(c, regional, x, { action: 'restart', month: x.meta.monthIndex, id });
      }
      return x.meta.monthIndex - month > months;
    });
    return done;
  }
  const paid = (amount: number, months = ONE, each?: (x: GameState) => void): Done | null => {
    const copy = { ...s };
    return sign(copy, amount) ? until(copy, months, each) : null;
  };
  const about = { owes: owedBefore(s, id, month), holds: cash(s), signed, busy: !!s.entityBooks?.pending.length, works: month + 1 };
  const alone = paid(0), most = mostAtOnce(c, s, b), limit = Math.max(0, Math.min(most.board, most.cash));
  // What is signed already for the group is all that is signed this month.
  const all = about.busy || limit < 1 ? null : paid(limit);
  if (alone && (!all || alone.clears <= all.clears)) return { ...about, burns: alone.burns, amount: 0, proposed: 0, payments: 0, held: null, clears: alone.clears, restarts: alone.restarts };
  // Orders are signed, and do not do it: the rest is for the month after.
  if (about.busy) return { ...about, burns: 0, amount: 0, proposed: 0, payments: null, held: null, clears: null, restarts: false };
  if (!all) {
    // Paid the most there is to pay, month after month.
    let payments = 1;
    const done = limit < 1 ? null : paid(limit, MANY, (x) => {
      const next = mostAtOnce(c, x, business(x) ?? b), amount = Math.max(0, Math.min(next.board, next.cash));
      if (amount >= 1 && sign(x, amount)) payments++;
    });
    return { ...about, burns: done?.burns ?? 0, amount: limit, proposed: limit, payments: done && payments, held: most.board <= most.cash ? 'board' : 'cash', clears: done?.clears ?? null, restarts: done?.restarts ?? false };
  }
  // The least that does it as soon. What is over or short in that month is the next guess, and the engine's month says whether it holds.
  const months = all.clears - month;
  let low = 0, high = limit, guess = limit - all.left;
  while (high - low > 1) {
    if (guess <= low || guess >= high) guess = Math.floor((low + high) / 2);
    let short: number | null = null;
    const one = paid(guess, months, (x) => { if (x.meta.monthIndex === all.clears) short = over(x); });
    if (one) high = guess;
    else low = guess;
    guess = one ? (one.left ? guess - one.left : high - 1) : short === null ? low : guess - short;
  }
  // Wages and prices move in a month that is played, so the sum proposed is a little over the least.
  const { cushion } = businessOrdersUi.payIn;
  return { ...about, burns: all.burns, amount: high, proposed: Math.min(limit, Math.ceil((high + cushion.over * all.burns) / cushion.unit) * cushion.unit), payments: 1, held: null, clears: all.clears, restarts: all.restarts };
}
