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
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import type { RegionalModel } from '../regional/model';
import { interrupted } from '../shocks/interrupted';
import { closesNow, followed, stepOf, type Submit } from './closing';
import { openingPaid, owedBefore, woundDown } from './companies';
import { wanting } from './community';
import { seizedAt } from './insurer';
import { moneyOf, restartOf, type Restart } from './restart';
import { drainOf, handOn, handsSigned, held, serves, settleSigned } from './hand-on';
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
  /** Whose money it is: the bank's own, or its holding company's. */
  readonly owner: 'bank' | 'parent';
  /** Why the game would take no payment, or let none go as the month is played, in its own word; null where it would. Beside orders signed this month, only why the board would let nothing in. */
  readonly shut: string | null;
  /** Of one no payment helps: whether closing it instead comes to an end with what its owner has, followed as its page would then tell it. Null of every other, and where it cannot be closed now. */
  readonly closes: boolean | null;
  /** Where nothing can be paid in now, since the month's orders for the group's money are signed, none is taken or its owner has no cash: whether as much as may be paid each month from the next one does it. */
  readonly next: boolean | null;
  /** Where the month's orders for the group's money are signed: whether one payment next month can be made and does it by itself, with a little less than may be paid then. Never where the money is the bank's own, since what it has over its board's floor on liquid assets moves with its customers' money, nor of a board that would let nothing in now. */
  readonly nextMonth: boolean;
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
  /** The payments that follow the one now, each in its month, as they would come to: of one that winds down. None where no end was reached (`ends`): what was tried did not do it. */
  readonly later: readonly { readonly month: number; readonly amount: number }[];
  /** Whether it still serves somebody as it winds down, and the month those can be handed to a successor by its page's own order; null where that is signed already, its line has none, or it never came; and where no end was reached, unless it is this month. */
  readonly serves: boolean;
  readonly hands: number | null;
  /** What it serves ends with loans of the bank, which no projection follows: no month is told. */
  readonly tied: boolean;
  /** Of one that winds down: what to do this month beside a payment, and why no end can be told. */
  readonly way: ClosingWay | null;
}
export interface ClosingWay {
  /** A card processor's held statement: to be settled now, its settling signed, or held by something that has to pass first. */
  readonly settle: 'now' | 'signed' | 'later' | null;
  /** The order that hands on those it serves: to be signed now, or signed. */
  readonly hand: 'now' | 'signed' | null;
  /** Why they cannot be handed on this month: customers still wait to be served, who come first; or, though it owes nothing, too few people or too little cash for it. */
  readonly lacks: 'service' | 'people' | 'cash' | null;
  /** Nothing is to be paid now because it owes too little for a payment to carry it through. */
  readonly waits: boolean;
  /** Why no end can be told: an incident that stops it or a run on the bank, which end when they end, its owner is not seen to have the money for it, or none came in the months followed. */
  readonly untold: 'incident' | 'run' | 'owner' | 'far' | null;
}
/** Plays the game forward on a copy, with nothing drawn: `follow` sees the copy after each month and may sign on it. True stops it. `daily`: orders of the months after the first draw on the bank's money of their own day, and not on what it had to spare as the first month opened. */
export type PlayOn = (state: GameState, months: number, follow: (copy: GameState) => boolean, daily?: boolean) => void;

const childOf = (books: GameState['entityBooks'], id: number) => books?.children.find((x) => x.scope === id);
const SHORT = new Set<Restart['stands'][number]['what']>(['unpaid', 'failed', 'missed', 'gap', 'arrears']);
/** Whether money is what stands against a restart: a bill, a call or a promise unpaid, or capital under what the company must hold. */
export const lacksMoney = (restart: Restart | null): boolean => !!restart?.stands.some((stand) => SHORT.has(stand.what) || /capital/i.test(stand.why));
/** Months one payment is followed for, and months of payments. */
const ONE = 6, MANY = 24;
/** The least an order is for, cents. */
const LEAST = 100;

/** Why nothing can be paid in: the board's own word; and one for a confidence under which it lets no sum in, however small, where its own word would be of a sum too large. */
const LOW = 'Restore capital, cash or board confidence before expanding';
export const DOUBT = 'Board confidence allows no payment';

/** `brief`: only whether anything is to be paid in at all (`payments` is 0 where nothing is), without how: what a run of months asks of every month. */
export function payIn(c: Catalog, regional: RegionalModel | null, s: GameState, id: number, play: PlayOn, submit: Submit, /** Why an order would not be taken now, in the engine's own word; null where it would. */ refusal: (patch: DecisionPatch) => string | null, brief = false): PayIn | null {
  const month = s.meta.monthIndex, business = (x: GameState) => x.businesses.cases.find((b) => b.id === id), b = business(s);
  const child = childOf(s.entityBooks, id);
  if (!b || !child || !['effective', 'suspended', 'runoff'].includes(b.status) || seizedAt(s, id) !== undefined || woundDown(s, b, month) || !openingPaid(s, b)) return null;
  const winding = b.status === 'runoff', { community, titleCompany } = b.terms;
  /** What is past its date, as each line's own rule counts it: in a closing its owner may pay in that and not a cent more. */
  const owedOf = (closing: boolean) => (x: GameState) => (closing && community ? wanting(c, x, id) : closing && titleCompany ? dueOf(x, id, x.meta.monthIndex) : owedBefore(x, id, x.meta.monthIndex)), lacks = owedOf(winding);
  const short = (x: GameState) => {
    const now = business(x);
    return !now || lacks(x) > 0 || lacksMoney(restartOf(c, regional, x, now));
  };
  if (!winding && !short(s)) return null;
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
    }, true);
    return done;
  }
  const paid = (amount: number, months = ONE, each?: (x: GameState) => void): Done | null => {
    const copy = { ...s };
    return sign(copy, amount) ? until(copy, months, each) : null;
  };
  const about = { winding, owner: child.owner === 2 ? 'parent' as const : 'bank' as const, shut: null, closes: null, next: null, nextMonth: false, later: [], hands: null, tied: false, way: null, held: null, serves: false, ends: null, owes: lacks(s), holds: cash(s), signed, busy: !!s.entityBooks?.pending.length, works: month + 1 };
  if (winding) {
    const closing = { c, id, owes: lacks, submit }, step = stepOf(closing, s), still = serves(s, id), order = handOn(c, s, b), tied = still && !!b.terms.agency?.loans;
    // What cannot be told: an incident or a run on the bank ends when it ends, and nobody is handed on before; and no projection follows the loans credit insurance is on.
    const down = still && interrupted(s, id) ? 'incident' : order && s.runs.player.months ? 'run' : null;
    const { payments, hands, ends, short: poor } = down || tied ? { payments: step.pay ? [{ month, amount: step.pay }] : [], hands: null, ends: null, short: false } : followed(closing, s, step, play);
    const settling = settleSigned(s, id), handing = handsSigned(s, id), amount = about.busy ? 0 : step.pay;
    // Nothing to do, now or later: it ends by itself, and its panels say what it still serves.
    if (about.owes === 0 && !signed && !settling && !handing && !step.settle && !payments.length && hands === null && !down && !(order && ends === null)) return null;
    // Where the play came to no end, what it did after this month was not the way to one: none of it is told.
    const told = ends !== null;
    return {
      ...about, amount, proposed: amount, payments: told ? payments.length : null, held: about.busy ? null : step.held, clears: null, restarts: false, serves: still, tied, hands: told || hands === month ? hands : null, ends, burns: drainOf(s, id), later: told ? payments.filter((one) => one.month > month) : [],
      way: { settle: settling ? 'signed' : step.settle ? 'now' : still && held(s, id) ? 'later' : null, hand: handing ? 'signed' : step.hand ? 'now' : null, lacks: tied ? null : step.lacks, waits: step.waits, untold: down ?? (!told && !tied ? (poor ? 'owner' : 'far') : null) },
    };
  }
  const alone = paid(0), unmet = { burns: 0, amount: 0, proposed: 0, payments: null, held: null, clears: null, restarts: false };
  if (brief && !alone) return { ...about, ...unmet };
  const most = mostAtOnce(c, s, b), limit = Math.max(0, Math.min(most.board, most.cash));
  /** Closed now and carried on as its page would then tell it: whether that comes to an end with what its owner has. */
  const closes = (): boolean | null => closesNow({ c, id, owes: owedOf(true), submit }, s, (x, months, follow) => { play(x, months, follow, true); });
  /** Why the board would let nothing in, however small; null where it would. */
  const barred = most.board >= LEAST ? null : s.governance.sentiment <= c.config.governance.concern ? DOUBT : most.bar || LOW;
  /** Why the most there is to pay would not be taken, or would not go through as the month is played. No cash at all is told by itself, unless the board’s confidence is too low as well. */
  const shut = (): string | null => (barred !== DOUBT && most.cash < LEAST ? null : barred ?? refusal({ entityOrders: [{ action: 'capitalize', id, month, amount: limit }] }));
  // What is signed already for the group is all that is signed this month.
  const all = about.busy || limit < 1 ? null : paid(limit);
  if (alone && (!all || alone.clears <= all.clears)) return { ...about, burns: alone.burns, amount: 0, proposed: 0, payments: 0, held: null, clears: alone.clears, restarts: alone.restarts };
  let payments = 1;
  /** The most there is to pay, in a month it is still short. */
  const put = (x: GameState) => {
    const next = mostAtOnce(c, x, business(x) ?? b), amount = Math.max(0, Math.min(next.board, next.cash));
    if (amount >= 1 && sign(x, amount)) payments++;
  };
  /** Nothing paid now, and as much as may be in each month from the next one. */
  const laterOn = () => until({ ...s }, MANY, put) !== null;
  /** One payment next month and none after it: whether it can be signed then and does it. A little less than may be paid is tried, since a month played moves what it costs and what its owner has. */
  const oneNext = (): boolean => {
    let made = false;
    const done = until({ ...s }, ONE, (x) => {
      if (x.meta.monthIndex !== month + 1) return;
      const { board, cash: free } = mostAtOnce(c, x, business(x) ?? b), amount = Math.floor(Math.min(board, free) - businessOrdersUi.payIn.cushion.over * drainOf(x, id));
      made = amount >= LEAST && submit(x, { entityOrders: [{ action: 'capitalize', id, month: x.meta.monthIndex, amount }] });
    });
    return made && done !== null;
  };
  // Orders are signed, and do not do it.
  if (about.busy) {
    const nextMonth = about.owner === 'parent' && barred === null && oneNext(), next = nextMonth || laterOn();
    return { ...about, ...unmet, shut: barred, next, nextMonth, held: next || most.board > most.cash || most.cash < LEAST ? null : 'board', closes: next ? null : closes() };
  }
  if (!all) {
    // Paid the most there is to pay, month after month.
    const why = shut();
    if (why !== null || limit < LEAST) {
      const next = laterOn();
      return { ...about, ...unmet, shut: why, next, held: next || why !== null ? null : 'cash', closes: next ? null : closes() };
    }
    const done = paid(limit, MANY, put);
    return { ...about, burns: done?.burns ?? 0, amount: limit, proposed: limit, payments: done && payments, held: most.board <= most.cash ? 'board' : 'cash', clears: done?.clears ?? null, restarts: done?.restarts ?? false, closes: done ? null : closes() };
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
