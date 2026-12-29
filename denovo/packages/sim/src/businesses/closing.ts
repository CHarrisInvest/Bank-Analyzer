/**
 * What the owner of a company that winds down has to do, month by month (Stage 35, unit F1). `stepOf` says what to do in one
 * month, from the company as that month finds it and nothing else: put right what stands in the way, hand on those it still
 * serves, and pay in what it lacks. `followed` plays the game forward on a copy by the engine's own month and does in each
 * month what `stepOf` says then. So what is foretold is what comes of doing as the page says, and an end is named only where
 * that came to one.
 */
import { businessOrdersUi, type BusinessCase } from '@denovo/config';
import type { Catalog } from '../bank/catalog';
import type { DecisionPatch } from '../game/decisions';
import type { GameState } from '../game/state';
import { pow } from '../core/dmath';
import { interrupted } from '../shocks/interrupted';
import { deskAt, discharged } from './companies';
import { billsOf, drainOf, handOn, held, serves, settleOf } from './hand-on';
import { moneyOf } from './restart';
import { mostAtOnce } from './settle';
import { severanceOf } from './standing';

export type Submit = (copy: GameState, patch: DecisionPatch) => boolean;
/** What is owed that its owner may pay in, by the line's own rule: `owes`. */
export interface Closing { readonly c: Catalog; readonly id: number; readonly owes: (x: GameState) => number; readonly submit: Submit }
export interface Step {
  /** An order that comes first: the processor's held statement is to be settled. */
  readonly settle: DecisionPatch | null;
  /** Those it serves can be handed to a successor now, and it can pay for that. */
  readonly hand: DecisionPatch | null;
  /** Cents to pay in now; nothing where it needs no more, where none may be paid, or where it `waits`. */
  readonly pay: number;
  /** Why those it serves are not handed on: customers still wait to be served, who come first; or, though it owes nothing, too few people or too little cash for it. */
  readonly lacks: 'service' | 'people' | 'cash' | null;
  /** It owes too little for a payment to carry it through: no more is taken than it owes. */
  readonly waits: boolean;
  /** What holds the payment to less than it lacks. */
  readonly held: 'board' | 'cash' | null;
}
const { cushion: { over, unit }, closing: { followed: REACH, ahead: AHEAD } } = businessOrdersUi.payIn;
export function stepOf({ c, id, owes, submit }: Closing, x: GameState): Step {
  const b = x.businesses.cases.find((one) => one.id === id), idle: Step = { settle: null, hand: null, pay: 0, lacks: null, waits: false, held: null };
  if (!b) return idle;
  const owed = owes(x), holds = moneyOf(c, x, id), down = interrupted(x, id) || x.runs.player.months > 0, serving = serves(x, id), order = handOn(c, x, b), none: Step = { ...idle, lacks: order?.queue ? 'service' : null };
  const first = !down && held(x, id) ? settleOf(x, b) : null, settle = first && submit({ ...x }, first) ? first : null;
  // What a month takes from it, as the last one did; those it serves grow fewer as they did in it; and what its people are paid as they leave.
  const [before, last] = (deskAt(x.entityBooks, id)?.history.slice(-2) ?? []) as { readonly stock?: number; readonly payroll?: number }[];
  const month = drainOf(x, id), stays = Math.min(1, (last?.stock ?? 1) / (before?.stock || Infinity) || 1), leaving = severanceOf(c, b.terms) * (last?.payroll ?? 0);
  // What handing them on in so many months takes, and what the month itself costs once nobody pays it any more.
  const cost = (months: number) => (order?.cost ?? 0) * pow(stays, months), bills = billsOf(x, id), needs = (months: number) => (order ? order.needs - order.cost + cost(months) : 0);
  // Money may go in only against what it owes: owing nothing, it hands them on, or its month goes by.
  if (owed === 0) {
    const open = !!order && !down && submit({ ...x }, order.order), lacks = !open ? none.lacks : order.ready !== 0 ? 'people' : order.needs > holds ? 'cash' : null;
    return { ...none, settle, hand: open && !lacks ? order.order : null, lacks };
  }
  const most = mostAtOnce(c, x, b), limit = Math.max(0, Math.min(most.board, most.cash)), cap = Math.floor(Math.min(owed, limit)), limited = limit < owed ? (most.board <= most.cash ? 'board' : 'cash') : null;
  const asks = (wanted: number, waits = false): Step => ({ ...none, settle, pay: waits ? 0 : Math.max(0, Math.min(cap, Math.ceil(wanted))), waits, held: !waits && wanted > cap ? limited : null });
  const up = (sum: number) => Math.ceil(sum / unit) * unit;
  // Nobody is served any more: what it lacks, with the last pay of those who still work there.
  if (!serving) return asks(owed - holds + (x.entityBooks?.services?.desks.some((d) => d.id === id) ? leaving * (1 + over) : 0));
  // Nobody can be handed on: its bills go on until the last has left, and are paid as they come, with those of some months to come.
  if (!order) return asks(holds >= owed + month ? 0 : up(owed + AHEAD * month - holds));
  // Money pays bills in the month after it is paid in. The first month nothing is owed is reckoned from the bills alone, with nothing paid now, or as much as may be.
  const net = (months: number) => bills - (bills - month) * pow(stays, months), clear = (now: number) => {
    let debt = owed, cash = holds, months = 0;
    for (let put = now; debt > 0 && months < REACH; put = Math.min(debt, limit)) {
      const due = debt + net(months + 1);
      [debt, cash] = [Math.max(0, due - cash), Math.max(0, cash - due) + put];
      months++;
    }
    return { months, cash };
  };
  const paid = clear(cap), { months } = paid, sums = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => net(from + k + 1)).reduce((all, one) => all + one, 0);
  // With too few people it hires as soon as its own money covers a month, and they take their months to come, and one more where customers wait, whom they serve first: its bills are paid for until then.
  const { producerMonths, staffMonths } = c.config.staffing.hiring, reach = (clears: number) => Math.max(clears, order.ready ?? clears + Math.max(producerMonths, staffMonths) + Number(order.queue));
  const after = bills * (b.terms.merchant ? 2 : 1) + leaving, alone = clear(0), soon = reach(alone.months), then = reach(months), least = needs(then) + sums(months, then);
  if (alone.months === 1 && alone.cash >= sums(1, soon) + cost(soon) + after) return asks(0);
  // Too little is owed yet: what may be paid would leave it a month behind for good, and those it serves with it. Nor is any paid towards a month nobody can foretell, or long before its people are there.
  // Once a payment is on its way the next is not held back for the margin the first had to have.
  const flying = holds >= month;
  if (limit >= owed && (flying ? paid.cash < least : down || (order.ready ?? 0) > months || paid.cash < least + over * (sums(0, months) + least))) return asks(0, true);
  return asks(up(owed - holds + (sums(0, then) + cost(then) + after) * (1 + over)));
}

/** The step signed on a copy, as its page's orders sign it: whether the handing over was, and what was paid. */
export function sign(step: Step, x: GameState, { submit, id }: Closing) {
  if (step.settle) submit(x, step.settle);
  const hands = !!step.hand && submit(x, step.hand);
  const pays = step.pay > 0 && submit(x, { entityOrders: [{ action: 'capitalize', id, month: x.meta.monthIndex, amount: step.pay }] });
  return { hands, pays: pays ? step.pay : 0 };
}
export interface Followed {
  readonly payments: readonly { readonly month: number; readonly amount: number }[];
  /** The month those it serves are handed on; null where they are not, or the order is signed already. */
  readonly hands: number | null;
  /** The first month nothing is left of it; null where that did not come in the months followed. */
  readonly ends: number | null;
  /** Where none came: whether its owner could not pay in what it lacked. */
  readonly short: boolean;
}
type Play = (state: GameState, months: number, follow: (copy: GameState) => boolean) => void;
/** Of one that is not closing: whether it comes to an end with what its owner has, closed this month and carried on by the same steps from the next. Null where it cannot be closed now. */
export function closesNow(way: Closing, s: GameState, play: Play): boolean | null {
  const copy = { ...s };
  if (!way.submit(copy, { business: { action: 'runoff', id: way.id, month: s.meta.monthIndex } })) return null;
  return followed(way, copy, null, play).ends !== null;
}
/** `first`: the step of this month, or null where there is none beside what is signed on the state already. */
export function followed(way: Closing, s: GameState, first: Step | null, play: Play): Followed {
  const { id } = way, copy = { ...s }, payments: { month: number; amount: number }[] = [];
  let ends: number | null = null, hands: number | null = null, short = false;
  const act = (x: GameState, step: Step) => {
    const { hands: handed, pays } = sign(step, x, way);
    if (handed) hands = x.meta.monthIndex;
    short = step.held !== null;
    if (pays) payments.push({ month: x.meta.monthIndex, amount: pays });
  };
  if (first) act(copy, first);
  play(copy, REACH, (x) => {
    const b = x.businesses.cases.find((one) => one.id === id);
    if (!b || discharged(x, b as BusinessCase, x.meta.monthIndex)) {
      ends = x.meta.monthIndex;
      return true;
    }
    act(x, stepOf(way, x));
    return false;
  });
  return { payments, hands, ends, short };
}
