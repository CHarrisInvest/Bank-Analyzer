/**
 * What a company that is short of money lacks, for its owner who may pay it in as capital (Stage 35, corrections of parts A to
 * D). Money paid in this month pays bills in the next, the company goes on costing what it costs until then, and what it holds
 * already counts. None of that is reckoned here: the company is played forward on copies by the engine's own month, and the
 * sum told is the least that, paid in now, has it owe nothing by the first month any sum could. Where the board or the
 * owner's cash lets no such sum in at once, the most they do is paid in month by month until it does.
 * A read model for the screens alone: nothing in the month knows of it.
 */
import { businessOrdersUi } from '@denovo/config';
import { ledgerBalance } from '../bank/bank';
import type { Catalog } from '../bank/catalog';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { openingPaid, owedBefore } from './companies';
import { restartOf, type Restart } from './restart';
import { mostAtOnce, submitEntities } from './settle';

export interface PayIn {
  /** Cents: what is past its date at the last close, what the company holds, and what a month takes from its cash while it stands as it does; nothing where it earns that much. */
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
  const cash = (x: GameState) => { const child = childOf(x.entityBooks, id); return child ? ledgerBalance(c, child.ledger, c.roles.cash) : 0; };
  const sign = (x: GameState, amount: number) => amount <= 0 || submitEntities(c, regional, x, [{ action: 'capitalize', id, month: x.meta.monthIndex, amount }]) === null;
  const signed = (s.entityBooks?.pending ?? []).reduce((sum, o) => sum + (o.id === id && o.action === 'capitalize' ? o.amount : 0), 0);

  /** The month it is short no longer with this much paid in now, what it holds then, and what the month after that takes. */
  const paid = (amount: number, beyond = false): { readonly clears: number; readonly restarts: boolean; readonly left: number; readonly burns: number } | null => {
    const copy = { ...s };
    if (!sign(copy, amount)) return null;
    let found: { clears: number; restarts: boolean; left: number; burns: number } | null = null;
    play(copy, ONE, (x) => {
      if (found) {
        found.burns = Math.max(0, found.left - cash(x));
        return true;
      }
      const now = business(x);
      if (short(x) || !now) return false;
      found = { clears: x.meta.monthIndex, restarts: !!restartOf(c, regional, x, now)?.open, left: cash(x), burns: 0 };
      return !beyond;
    });
    return found;
  };
  const about = { owes: owedBefore(s, id, month), holds: cash(s), signed, busy: !!s.entityBooks?.pending.length, works: month + 1 };
  const alone = paid(0, true), most = mostAtOnce(c, s, b), limit = Math.max(0, Math.min(most.board, most.cash));
  // What is signed already for the group is all that is signed this month.
  const all = about.busy || limit < 1 ? null : paid(limit, true);
  if (alone && (!all || alone.clears <= all.clears)) return { ...about, burns: alone.burns, amount: 0, proposed: 0, payments: 0, held: null, clears: alone.clears, restarts: alone.restarts };
  // Orders are signed, and do not do it: the rest is for the month after.
  if (about.busy) return { ...about, burns: 0, amount: 0, proposed: 0, payments: null, held: null, clears: null, restarts: false };
  if (!all) {
    // Paid the most there is to pay, month after month.
    let payments = 1, clears: number | null = null, restarts = false;
    const copy = { ...s }, open = limit >= 1 && sign(copy, limit);
    if (open) play(copy, MANY, (x) => {
      const now = business(x);
      if (!now) return true;
      if (!short(x)) {
        clears = x.meta.monthIndex;
        restarts = !!restartOf(c, regional, x, now)?.open;
        return true;
      }
      const next = mostAtOnce(c, x, now), amount = Math.max(0, Math.min(next.board, next.cash));
      if (amount >= 1 && sign(x, amount)) payments++;
      return false;
    });
    return { ...about, burns: 0, amount: open ? limit : 0, proposed: open ? limit : 0, payments: clears === null ? null : payments, held: most.board <= most.cash ? 'board' : 'cash', clears, restarts };
  }
  // The least that does it as soon. What is over or short in that month is the next guess, and the engine's month says whether it holds.
  const by = all.clears, tried = (amount: number) => {
    const copy = { ...s };
    let over: number | null = null, does = false;
    if (sign(copy, amount)) play(copy, by - month, (x) => {
      if (x.meta.monthIndex < by) return false;
      over = cash(x) - owedBefore(x, id, by);
      does = !short(x);
      return true;
    });
    return { over, does };
  };
  let low = 0, high = limit, guess = limit - all.left;
  while (high - low > 1) {
    if (guess <= low || guess >= high) guess = Math.floor((low + high) / 2);
    const { over, does } = tried(guess);
    if (does) high = guess;
    else low = guess;
    guess = over === null ? low : does && over === 0 ? high - 1 : guess - over;
  }
  // Wages and prices move in a month that is played, so the sum proposed is a little over the least.
  const { over, unit } = businessOrdersUi.payIn.cushion;
  return { ...about, burns: all.burns, amount: high, proposed: Math.min(limit, Math.ceil((high + over * all.burns) / unit) * unit), payments: 1, held: null, clears: all.clears, restarts: all.restarts };
}
