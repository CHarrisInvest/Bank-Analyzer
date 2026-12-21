/**
 * Catalog 20 (12 §3; 07 §§10–11): the arithmetic of a credit the bank leads. The bank keeps one
 * piece, which stays a loan in its own book, and places the rest with participants it then
 * services. What the participants hold is never kept as a running figure that could drift: it is
 * a function of what the retained piece owes, so every dollar the borrower pays, and every dollar
 * lost, is shared in the proportion the credit closed at, to the cent. Integer cents throughout.
 */
import { roundHalfAway as round } from '../core/money';

/** One participant's part of a credit, as it closed. `member` is its place in the panel. */
export interface Part {
  readonly member: number;
  readonly original: number;
}

/** A credit the desk leads. `loan` is the retained piece among the loans kept one by one. */
export interface Credit {
  readonly loan: number;
  readonly borrower: string;
  readonly product: number;
  readonly tier: number;
  readonly opened: number;
  /** Cents the borrower asked for, kept by the bank and placed with others the day it closed. */
  readonly asked: number;
  readonly retained: number;
  readonly placed: number;
  readonly parts: readonly Part[];
  /** What the retained piece owed, whether it paid and its yearly rate at the last close. */
  balance: number;
  paying: boolean;
  rate: number;
}

/** What happened to a retained piece inside a month, in the order it happened. Cents of the bank's piece. */
export interface AgentEvent {
  readonly loan: number;
  /** Caught up after `months` missed; written down; collateral sold for cash; property taken; forgiven in a workout. */
  readonly kind: 'cured' | 'charged' | 'sold' | 'taken' | 'forgiven';
  /** What the piece owed before the event, and what the event took off it (nothing for a cure). */
  readonly before: number;
  readonly amount: number;
  readonly months?: number;
  /** The monthly rate missed interest is caught up at. */
  readonly monthly?: number;
}

const big = (n: number) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('A syndicated amount must be whole cents');
  return BigInt(n);
};
/** floor(a × b / c), exactly. */
export function mulDivFloor(a: number, b: number, c: number): number {
  if (!(c > 0)) throw new RangeError('A share needs a positive whole');
  return Number((big(a) * big(b)) / big(c));
}
/** ceil(a × b / c), exactly. */
export function mulDivCeil(a: number, b: number, c: number): number {
  if (!(c > 0)) throw new RangeError('A share needs a positive whole');
  const n = big(a) * big(b), d = big(c);
  return Number((n + d - 1n) / d);
}

/** What all the participants hold while the retained piece owes `balance`. */
export function others(credit: Pick<Credit, 'placed' | 'retained'>, balance: number): number {
  if (balance > credit.retained) throw new RangeError('A retained piece cannot owe more than it closed at');
  return mulDivFloor(credit.placed, balance, credit.retained);
}

/** What each participant holds then: cumulative floors, so the parts always add up to `others`. */
export function held(credit: Pick<Credit, 'parts' | 'retained'>, balance: number): number[] {
  let before = 0, cumulative = 0;
  return credit.parts.map((part) => {
    cumulative += part.original;
    const upTo = mulDivFloor(cumulative, balance, credit.retained);
    const mine = upTo - before;
    before = upTo;
    return mine;
  });
}

/** An amount shared over the parts in the proportion they closed at; the shares add up to it exactly. */
export function shared(credit: Pick<Credit, 'parts' | 'placed'>, amount: number): number[] {
  let before = 0, cumulative = 0;
  return credit.parts.map((part) => {
    cumulative += part.original;
    const upTo = mulDivFloor(cumulative, amount, credit.placed);
    const mine = upTo - before;
    before = upTo;
    return mine;
  });
}

/** The panel's parts of `placed` cents: as few participants as the largest ticket allows, equal but for the odd cents. */
export function allocate(placed: number, panel: { readonly members: number; readonly ticket: number }): Part[] {
  if (!Number.isSafeInteger(placed) || placed <= 0) throw new RangeError('Nothing to place');
  const n = Math.min(panel.members, Math.max(1, Math.ceil(placed / panel.ticket)));
  const each = Math.floor(placed / n), odd = placed % n;
  return Array.from({ length: n }, (_, j) => ({ member: j + 1, original: each + Number(j < odd) }));
}

const PPM = 1_000_000;
export interface LeadLimits {
  /** The legal limit on one borrower and the bank's own, cents (`lendingLimits`). */
  readonly legal: number;
  readonly house: number;
  /** The share of the legal limit the desk keeps of a credit it leads, and the least share of a credit an agent keeps. */
  readonly hold: number;
  readonly skin: number;
  /** What the panel will still take this month, cents, and whether the desk can take on another credit. */
  readonly room: number;
  readonly slots: number;
}
export type LeadTerms =
  | { readonly led: true; readonly retained: number; readonly placed: number }
  | { readonly led: false; readonly reason: 'Within the hold' | 'Lending limit' | 'Panel' | 'Capacity' };

/**
 * Whether the desk leads a credit of `asked` cents, and on what terms. The bank keeps exactly what
 * it may and will hold: the lesser of its own limit and its hold out of the legal limit. A credit
 * that fits inside that is an ordinary loan. A larger one is led only where the piece kept is at
 * least the agent's share of the whole and the panel takes all the rest: what is placed is no
 * exposure of the bank's, and nothing above the limit is ever kept.
 */
export function leadTerms(asked: number, l: LeadLimits): LeadTerms {
  const limit = Math.min(l.house, l.legal, Math.floor(l.legal * Math.min(1, Math.max(0, l.hold))));
  if (asked <= limit) return { led: false, reason: 'Within the hold' };
  const least = mulDivCeil(asked, Math.round(l.skin * PPM), PPM);
  if (!(limit > 0) || least > limit) return { led: false, reason: 'Lending limit' };
  const placed = asked - limit;
  if (placed > l.room) return { led: false, reason: 'Panel' };
  if (!(l.slots > 0)) return { led: false, reason: 'Capacity' };
  return { led: true, retained: limit, placed };
}

/** A month of one credit for its participants. Cents; the arrays are by part. */
export interface Serviced {
  readonly loan: number;
  /** Repaid by the borrower, paid as interest, and brought by collateral sold: cash collected for the participants. */
  readonly principal: number;
  readonly interest: number;
  readonly proceeds: number;
  /** Written off their parts, forgiven in a workout, and their share of property taken, which is theirs in kind: no cash. */
  readonly loss: number;
  readonly forgiven: number;
  readonly inKind: number;
  /** The agent's servicing fee, kept out of the interest collected. */
  readonly skim: number;
  /** What they hold at the close, and by part what each was sent and holds. */
  readonly outstanding: number;
  readonly remitted: readonly number[];
  readonly holding: readonly number[];
  /** The retained piece at the close. */
  readonly balance: number;
  readonly paying: boolean;
  readonly rate: number;
}

/**
 * Services one credit for a month. `events` are what happened to the retained piece, in order;
 * between them, and after the last, whatever else the piece fell by was repaid by the borrower.
 * Interest is on the average of what the participants held at the open and the close of a month
 * the loan paid through, at the rate known at the open; a loan that catches up pays what it
 * missed instead. The agent keeps `servicingFee` a year of the same base, never more than the
 * interest. Returns what to collect, keep and remit, and the credit as it now stands.
 */
export function service(credit: Credit, events: readonly AgentEvent[], close: { balance: number; paying: boolean; rate: number }, servicingFee: number): Serviced {
  let balance = credit.balance;
  let holding = held(credit, balance);
  const sums = { principal: 0, proceeds: 0, loss: 0, forgiven: 0, inKind: 0 };
  const byPart = credit.parts.map(() => 0);
  const open = holding.reduce((a, b) => a + b, 0);
  let interest = 0, skim = 0, caughtUp = false;
  const move = (to: number, into: keyof typeof sums, cash: boolean) => {
    if (to > balance || to < 0) throw new RangeError('A retained piece moved the wrong way');
    const next = held(credit, to);
    next.forEach((now, j) => {
      const fell = (holding[j] as number) - now;
      sums[into] += fell;
      if (cash) byPart[j] = (byPart[j] as number) + fell;
    });
    holding = next;
    balance = to;
  };
  for (const e of events) {
    if (e.loan !== credit.loan) throw new RangeError('An event of another loan');
    if (e.before < balance) move(e.before, 'principal', true);
    else if (e.before > balance) throw new RangeError('A retained piece grew');
    if (e.kind === 'cured') {
      const base = (holding.reduce((a, b) => a + b, 0) * (e.months ?? 0)) / 12;
      const paid = round(base * (e.monthly ?? 0) * 12);
      interest += paid;
      skim += Math.min(paid, round(base * servicingFee));
      caughtUp = true;
    } else move(e.before - e.amount, e.kind === 'charged' ? 'loss' : e.kind === 'forgiven' ? 'forgiven' : e.kind === 'sold' ? 'proceeds' : 'inKind', e.kind === 'sold');
  }
  if (close.balance !== balance) move(close.balance, 'principal', true);
  const outstanding = holding.reduce((a, b) => a + b, 0);
  // A month paid through: paying at the open, and at the close or paid off in full without a loss.
  const through = credit.paying && !caughtUp && !sums.loss && !sums.inKind && !sums.proceeds && !sums.forgiven && (close.paying || close.balance === 0);
  if (through) {
    const base = (open + outstanding) / 24;
    const paid = round(base * credit.rate);
    interest += paid;
    skim += Math.min(paid, round(base * servicingFee));
  }
  // Interest net of the agent's fee goes to the parts in the proportion they closed at.
  shared(credit, interest - skim).forEach((x, j) => (byPart[j] = (byPart[j] as number) + x));
  return { loan: credit.loan, ...sums, interest, skim, outstanding, remitted: byPart, holding, balance, paying: close.paying, rate: close.rate };
}
