/**
 * What a company that is short of money lacks, for its owner who may pay it in as capital (Stage 35, corrections of parts A to
 * D). Money paid in this month pays bills in the next, the company goes on costing what it costs until then, and what it holds
 * already counts. None of that is reckoned here: the company is played forward on copies by the engine's own month, and the
 * sum told is the least that, paid in now, has it start again, or owe nothing, in the first month any sum could. Where the board or the
 * owner's cash lets no such sum in at once, the most they do is paid in month by month until it does.
 * A read model for the screens alone: nothing in the month knows of it.
 */
import { businessOrdersUi, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { costAt, openingPaid, owedBefore, woundDown } from './companies';
import { wanting } from './community';
import { seizedAt } from './insurer';
import { moneyOf, restartOf, type Restart } from './restart';
import { handOn, serves } from './hand-on';
import { submitBusiness } from './lifecycle';
import { mostAtOnce, submitEntities } from './settle';
import { dueOf } from './title-company';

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
  /** It winds down: what it owes may be paid in and no more, and there is nothing to start again. */
  readonly winding: boolean;
  /** The first month of the game nothing is left of one that winds down, once it is paid so; null where that is further off than is followed, and for every other. */
  readonly ends: number | null;
  /** The payments that follow the one now, each in its month, as they would come to: of one that winds down. */
  readonly later: readonly { readonly month: number; readonly amount: number }[];
  /** Whether it still serves somebody as it winds down, and the month those can be handed to a successor by its page's own order; null where its line has none, or it is never taken. */
  readonly serves: boolean;
  readonly hands: number | null;
  /** What it serves ends with loans of the bank, which no projection follows: no month is told. */
  readonly tied: boolean;
}
/** Plays the game forward on a copy, with nothing drawn: `follow` sees the copy after each month and may sign on it. True stops it. */
export type PlayOn = (state: GameState, months: number, follow: (copy: GameState) => boolean) => void;

const childOf = (books: GameState['entityBooks'], id: number) => books?.children.find((x) => x.scope === id);
const SHORT = new Set<Restart['stands'][number]['what']>(['unpaid', 'failed', 'missed', 'gap', 'arrears']);
/** Whether money is what stands against a restart: a bill, a call or a promise unpaid, or capital under what the company must hold. */
export const lacksMoney = (restart: Restart | null): boolean => !!restart?.stands.some((stand) => SHORT.has(stand.what) || /capital/i.test(stand.why));
/** Months one payment is followed for, months of payments, and months a closing is given to pay its way by itself. */
const ONE = 6, MANY = 24, ALONE = 8;

export function payIn(c: Catalog, regional: RegionalModel | null, s: GameState, id: number, play: PlayOn, submit: (copy: GameState, patch: DecisionPatch) => boolean): PayIn | null {
  const month = s.meta.monthIndex, business = (x: GameState) => x.businesses.cases.find((b) => b.id === id), b = business(s);
  if (!b || !['effective', 'suspended', 'runoff'].includes(b.status) || seizedAt(s, id) !== undefined || woundDown(s, b, month) || !childOf(s.entityBooks, id) || !openingPaid(s, b)) return null;
  const winding = b.status === 'runoff', { community, titleCompany } = b.terms;
  /** What is past its date, as each line's own rule counts it: in a closing its owner may pay in that and not a cent more. */
  const lacks = (x: GameState) => (winding && community ? wanting(c, x, id) : winding && titleCompany ? dueOf(x, id, x.meta.monthIndex) : owedBefore(x, id, x.meta.monthIndex));
  const short = (x: GameState) => {
    const now = business(x);
    return !now || lacks(x) > 0 || lacksMoney(restartOf(c, regional, x, now));
  };
  // One that winds down and owes nothing is told of its end only where it would come to owe again unless those it serves are handed on.
  if (!short(s) && (!winding || !serves(s, id))) return null;
  const cash = (x: GameState) => moneyOf(c, x, id);
  /** What it holds over what it owes: a month it cannot pay for takes as much of this as one it can. */
  const over = (x: GameState) => cash(x) - lacks(x);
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
  /**
   * One that winds down, played to its end. A payment pays bills in the month after, and no more is taken than is past its date: so what
   * is owed is paid now, and the bills of the months until that works in the next. Its bills once paid, those it still serves are
   * handed to a successor where its line has an order for that, as soon as it would be taken; elsewhere they are served to their end.
   */
  interface Closing { readonly payments: readonly { readonly month: number; readonly amount: number }[]; readonly clears: number | null; readonly hands: number | null; readonly ends: number | null; readonly burns: number; /** What is over at the end. */ readonly left: number }
  function closed(sum: (x: GameState, bill: number, paid: number, handing: number) => number, usual = 0, months = MANY, handed = true): Closing {
    const copy = { ...s }, payments: { month: number; amount: number }[] = [];
    let clears: number | null = null, hands: number | null = null, ends: number | null = null, sent: number | null = null, bill = usual, burns = 0, left = 0, before = over(s), put = signed;
    const act = (x: GameState, first: boolean) => {
      const now = business(x), handing = handed && now ? handOn(c, x, now) : null;
      // An order signed is carried out only where the money for it is there: the one before was, once nobody is left to hand on.
      if (sent !== null && !handing) hands ??= sent;
      if (handing && submit(x, handing.order)) sent = x.meta.monthIndex;
      const most = mostAtOnce(c, x, now ?? (b as BusinessCase)), amount = first && about.busy ? 0 : Math.floor(Math.max(0, Math.min(most.board, most.cash, lacks(x), sum(x, bill, payments.length, handing?.cost ?? 0))));
      put = amount >= 1 && sign(x, amount) ? amount : 0;
      if (put) payments.push({ month: x.meta.monthIndex, amount: put });
      before = over(x);
    };
    act(copy, true);
    put += signed;
    play(copy, months, (x) => {
      const now = business(x);
      if (!now) return true;
      left = over(x);
      bill = Math.max(0, before + put - over(x));
      burns = Math.max(burns, x.meta.monthIndex === month + 1 ? bill : 0);
      clears = lacks(x) > 0 ? null : (clears ?? x.meta.monthIndex);
      if (woundDown(x, now, x.meta.monthIndex)) {
        ends = x.meta.monthIndex;
        hands ??= sent;
        return true;
      }
      act(x, false);
      return false;
    });
    return { payments, clears, hands, ends, burns, left };
  }
  function closing(): PayIn | null {
    const base = { ...about, restarts: false, serves: serves(s, id) };
    const tell = ({ payments, clears, hands, ends, burns }: Closing, more: Partial<PayIn> = {}): PayIn => {
      const [now, ...later] = payments, mine = now?.month === month ? now.amount : 0;
      return { ...base, burns, amount: mine, proposed: mine, later: mine ? later : payments, payments: clears === null ? null : payments.length, held: null, clears, hands, ends, ...more };
    };
    // Credit insurance ends with the loans it is on, which a projection does not follow: what is owed is paid as it comes, and no month is told.
    if (base.serves && b?.terms.agency?.loans) {
      const most = mostAtOnce(c, s, b), amount = about.busy || about.holds >= about.owes ? 0 : Math.max(0, Math.min(about.owes, most.board, most.cash));
      return about.owes === 0 ? null : { ...base, tied: true, burns: costAt(s.entityBooks, id), amount, proposed: amount, payments: null, ...limited(), clears: null };
    }
    const soon = closed(() => 0, 0, ALONE), alone = soon.clears !== null && soon.ends === null ? closed(() => 0) : soon;
    if (about.owes === 0 && closed(() => 0, 0, ALONE, false).clears === month + 1) return null;
    if (alone.clears !== null) return tell(alone);
    // Two ways to pay what is owed past what it holds, the bills of so many months and the handing on: in the first months one after another, as far as each
    // may take, or only where the coming month would leave it short. Of all of them the fewest payments that see it to its end, and of those the soonest.
    const { cushion } = businessOrdersUi.payIn;
    const plan = (months: number, ahead: boolean, wait = 0) => closed((x, bill, _, handing) => (x.meta.monthIndex < month + wait || (!ahead && over(x) - bill >= 0) ? 0 : bill * months + handing - over(x)), alone.burns);
    const better = (a: Closing, one: Closing) => (rank(one) < rank(a) ? one : a);
    let best = ([[3, true], [5, true], [8, true], [4, false], [16, false]] as const).map(([months, ahead]) => plan(months, ahead)).reduce(better);
    // No more is taken than is owed: where that is too little to carry it past the handing on, its owner waits until it owes more, and pays then.
    for (const wait of [1, 2, 3, 4]) if (best.ends === null || best.payments.length > 4) best = better(best, plan(5, true, wait));
    if (best.ends === null || !best.payments.length) return tell(best, limited());
    // The last payment is the least that ends it as soon, with a little over: wages and prices move, and what is over comes home.
    const last = best.payments.length - 1, sums = best.payments.map((one) => one.amount), with_ = (amount: number) => closed((x, _, paid) => (x.meta.monthIndex === best.payments[paid]?.month ? (paid === last ? amount : (sums[paid] ?? 0)) : 0));
    const does = (one: Closing) => one.ends !== null && one.ends <= (best.ends ?? 0) && one.payments.length <= best.payments.length;
    let low = 0, high = sums[last] ?? 0, found = best, guess = high - best.left;
    const fine = best.burns > 0 ? cushion.unit : 1;
    for (let k = 0; k < 24 && high - low > fine && found.left > 0; k++) {
      if (guess <= low || guess >= high) guess = Math.floor((low + high) / 2);
      const one = with_(guess);
      if (does(one)) [high, found] = [guess, one];
      else low = guess;
      guess = high - found.left;
    }
    const more = Math.ceil((high + cushion.over * found.burns * ((found.ends ?? month) - month)) / cushion.unit) * cushion.unit;
    const drawn = found.burns > 0 ? with_(Math.min(more, sums[last] ?? 0, last === 0 ? about.owes : Infinity)) : found;
    return tell(does(drawn) ? drawn : found, limited());
  }
  /** What holds a payment now to less than it lacks. */
  function limited(): Partial<PayIn> {
    const most = mostAtOnce(c, s, b as BusinessCase);
    return !about.busy && Math.min(most.board, most.cash) < about.owes - about.holds ? { held: most.board <= most.cash ? 'board' : 'cash' } : {};
  }
  /** The plans that come to an end before those that do not, the fewest payments of those, and then the soonest end. */
  const rank = ({ ends, payments }: Closing) => (ends === null ? 1e6 : 0) + payments.length * 1e3 + (ends ?? 0) - month;
  const about = { winding, later: [], hands: null, tied: false, held: null, serves: false, ends: null, owes: lacks(s), holds: cash(s), signed, busy: !!s.entityBooks?.pending.length, works: month + 1 };
  if (winding) return closing();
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
