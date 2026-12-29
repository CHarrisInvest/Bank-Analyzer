/**
 * Catalog 20 (12 §3; 07 §§10–11): the arithmetic of a credit the bank leads. The bank keeps one
 * piece, which stays a loan in its own book, and places the rest with participants it then
 * services. What the participants hold is never kept as a running figure that could drift: it is
 * a function of what the retained piece owes, so every dollar the borrower pays, and every dollar
 * lost, is shared in the proportion the credit closed at, to the cent. Integer cents throughout.
 */
import { cents, roundHalfAway as round } from '../core/money';

/** One participant's part of a credit, as it closed. `member` is its place in the panel. */
export interface Part {
  readonly member: number;
  readonly original: number;
}

/**
 * What is still to be collected of an amount written off a led credit in a workout (an A/B note,
 * 07 §8.4): the month it was written off, the bank's own collectible share of its piece then, and
 * what of that has come due since. The participants' share of each collection is theirs.
 */
export interface Note {
  readonly month: number;
  readonly back: number;
  readonly collected: number;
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
  /** Real primary placement. Parts are permanent slots in original bank id order. */
  readonly primary?: true;
  /** Dated sell-downs from the original retained piece. The parts above
   * and both issue amounts remain those of the original subscription. */
  readonly placements?: readonly {
    readonly month: number;
    readonly placed: number;
    readonly retained: number;
    readonly parts: readonly Part[];
  }[];
  /** What the retained piece owed, whether it paid and its yearly rate at the last close. */
  balance: number;
  paying: boolean;
  rate: number;
  /** Amounts written off in a workout that are still being collected; absent where there is none. A credit stays on the desk's book until they are, even after its piece is gone. */
  notes?: readonly Note[];
}

/** A credit just led, what of its fee went to the participants, and what of it is left after them. Cents. */
export interface Left {
  readonly credit: Credit;
  readonly passed: number;
  readonly net: number;
}
/** What of the fee on a credit just led is put off, and the product it is earned with. */
export interface PutOff {
  readonly loan: number;
  readonly product: number;
  readonly amount: number;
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
  /** The interest the piece missed in them and paid on catching up, in cents not yet rounded. */
  readonly interest?: number;
  /** For `forgiven`: what of the amount written off the piece the bank still expects to collect (the second note of an A/B split). */
  readonly back?: number;
}

const big = (n: number) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('A syndicated amount must be whole cents');
  return BigInt(n);
};
/** Below this a quotient found in doubles is within one of the exact, and what it leaves over is whole. */
const EXACT = 1125899906842624;
const HALVES = 134217729;
/** a × b less p, its product as rounded: exact, by splitting each side into halves whose products are. */
function lostIn(a: number, b: number, p: number): number {
  const u = HALVES * a, v = HALVES * b;
  const high = u - (u - a), top = v - (v - b), low = a - high, end = b - top;
  return low * end - (p - high * top - low * top - high * end);
}
/** What is left of a × b once q × c is taken, exact where q is within one of the quotient and c under 2^50. */
function leftOver(a: number, b: number, q: number, c: number): number {
  const p = a * b, s = q * c;
  return p - s + (lostIn(a, b, p) - lostIn(q, c, s));
}

const isWhole = (n: number) => Number.isSafeInteger(n) && n >= 0;
/** floor(a × b / c), exactly. */
export function mulDivFloor(a: number, b: number, c: number): number {
  if (!(c > 0)) throw new RangeError('A share needs a positive whole');
  if (isWhole(a) && isWhole(b) && Number.isSafeInteger(c) && c < EXACT) {
    // Big integers cost most of a month's splits: use them only past a double's reach.
    const p = a * b;
    if (p <= Number.MAX_SAFE_INTEGER) return (p - p % c) / c;
    const q = Math.floor(p / c);
    if (q < EXACT) {
      const left = leftOver(a, b, q, c);
      return left < 0 ? q - 1 : left >= c ? q + 1 : q;
    }
  }
  return Number((big(a) * big(b)) / big(c));
}
/** ceil(a × b / c), exactly. */
export function mulDivCeil(a: number, b: number, c: number): number {
  if (!(c > 0)) throw new RangeError('A share needs a positive whole');
  const n = big(a) * big(b), d = big(c);
  return Number((n + d - 1n) / d);
}

// Nearest cent, half away from zero, including products beyond binary64.
export function basisPortion(basis: number, part: number, whole: number): number {
  const size = Math.abs(basis);
  if (isWhole(size) && isWhole(part) && Number.isSafeInteger(whole) && whole > 0 && whole < EXACT) {
    const down = mulDivFloor(size, part, whole);
    if (down < EXACT) {
      const up = leftOver(size, part, down, whole) >= whole - Math.floor(whole / 2);
      return cents(Math.sign(basis) * (up ? down + 1 : down));
    }
  }
  const numerator = BigInt(Math.abs(basis)) * BigInt(part);
  const divisor = BigInt(whole);
  return cents(Math.sign(basis) * Number((numerator + divisor / 2n) / divisor));
}

/** The participants' share of `amount` cents of the bank's own piece, in the proportion the credit closed at: whole cents, never more than the exact share. */
export function alongside(credit: Pick<Credit, 'placed' | 'retained' | 'placements'>, amount: number): number {
  let gross = amount;
  const groups = credit.placements ?? [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const p = groups[i];
    if (!p) throw new RangeError('Missing participation');
    gross = cents(gross + mulDivFloor(p.placed, gross, p.retained));
  }
  return cents(gross - amount + mulDivFloor(credit.placed, gross, credit.retained));
}

/**
 * What the agent puts off of the fees on the credits it led this month (ASC 310-20). Where the
 * participants were paid some of the fee they earn more on their parts than the loan's rate, and
 * the same rate on the bank's own piece is no pay for arranging: it is earned over the piece's
 * life. To the nearest cent, and never more than the bank has left of the fee on that credit once
 * its partner has its share. The partner's share of the month is divided in the order the credits
 * were led, so that what the bank has left of each adds up to what it has left of all.
 */
export function putOff(left: readonly Left[], share: number): PutOff[] {
  let net = 0, theirs = 0;
  return left.flatMap(({ credit, passed, net: mine }) => {
    net = cents(net + mine);
    const upTo = partnerShare(net, share), own = cents(mine - (upTo - theirs));
    theirs = upTo;
    const amount = Math.min(own, basisPortion(passed, credit.retained, credit.placed));
    return amount > 0 ? [{ loan: credit.loan, product: credit.product, amount }] : [];
  });
}
/** A partner's share of what is left of the fees once the participants are made whole; `share` is the bank's. */
export const partnerShare = (net: number, share: number) => round(net * (1 - share));

/** What the participants are still to be paid on the amounts written off in a workout: their share of what the bank has yet to collect. */
export function claims(credit: Pick<Credit, 'placed' | 'retained' | 'placements' | 'notes'>): number {
  return (credit.notes ?? []).reduce((n, note) => n + alongside(credit, note.back) - alongside(credit, note.collected), 0);
}

/** What all the participants hold while the retained piece owes `balance`. */
export function others(credit: Pick<Credit, 'placed' | 'retained' | 'placements'>, balance: number): number {
  if (balance > credit.retained) throw new RangeError('A retained piece cannot owe more than it closed at');
  return alongside(credit, balance);
}

/** Exact proportional split with residual cents. Nested floors, so a
 * falling balance cannot increase ANY share by a cent (a difference of
 * independent rounded prefixes can). Divide in halves to bound rounding
 * depth. Apply to the original rights, never rebase after each receipt.
 */
export function divideParts(weights: readonly number[], value: number) {
  const prefix = [0], out: number[] = [];
  let total = 0;
  for (const face of weights) {
    if (face < 0) throw new RangeError('Negative loan share');
    total = cents(total + cents(face));
    prefix.push(total);
  }
  if (!total) throw new RangeError('Missing loan shares');
  if (value < 0) throw new RangeError('Negative amount to divide');
  assign(prefix, 0, weights.length, cents(value), out);
  return out;
}
function assign(prefix: readonly number[], lo: number, hi: number, n: number, out: number[]): void {
  if (hi - lo === 1) {
    out.push(n);
    return;
  }
  const mid = Math.floor((lo + hi) / 2);
  const base = Number(prefix[lo]);
  const left = n ? mulDivFloor(Number(prefix[mid]) - base, n, Number(prefix[hi]) - base) : 0;
  assign(prefix, lo, mid, left, out);
  assign(prefix, mid, hi, n - left, out);
}

/** Each earlier contract sees the sum of retained cents and all
 * subsequent placements. For notes, use the affected slots as weights
 * within each placement instead of redistributing across all buyers. */
export function groupedParts(credit: Pick<Credit, 'parts' | 'retained' | 'placements'>,
  balance: number, weights?: readonly number[]): number[] {
  const groups = [credit, ...(credit.placements ?? [])];
  const out: number[][] = [];
  let end = weights?.length ?? 0;
  let gross = balance;
  for (let i = groups.length - 1; i >= 0; i--) {
    const group = groups[i];
    if (!group) throw new RangeError('Missing placement group');
    const original = group.parts.map(p => p.original);
    const placed = original.reduce((n, value) => cents(n + value), 0);
    const owed = others({ placed, retained: group.retained }, gross);
    const from = end - original.length;
    const slots = weights ? weights.slice(from, end) : original;
    if (slots.length !== original.length) throw new RangeError('Missing participation slots');
    out[i] = owed ? divideParts(slots, owed) : slots.map(() => 0);
    gross = cents(gross + owed);
    end = from;
  }
  if (weights && end !== 0) throw new RangeError('Unexpected participation slots');
  return out.flat();
}

/** Use nested floors within the exact aggregate on real placements.
 * Keep the original cumulative floors on historical panel closes. */
export function held(credit: Pick<Credit, 'parts' | 'retained' | 'primary' | 'placements'>, balance: number): number[] {
  if (credit.placements) return groupedParts(credit, balance);
  if (credit.primary) {
    const weights = credit.parts.map((part) => part.original);
    const placed = weights.reduce((sum, x) => cents(sum + x), 0);
    return divideParts(weights, others({ retained: credit.retained, placed }, balance));
  }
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
export function shared(credit: Pick<Credit, 'parts' | 'placed' | 'placements'>, amount: number): number[] {
  if (credit.placements) throw new RangeError('A later sale requires dated service');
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
/** Same minimum, on original principal at closing and outstanding debt at resale. */
export function minimumRetained(whole: number, skin: number) {
  return mulDivCeil(whole, Math.round(skin * PPM), PPM);
}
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
  const least = minimumRetained(asked, l.skin);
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
  /** Written off their parts, forgiven in a workout for good, and their share of property taken, which is theirs in kind: no cash. */
  readonly loss: number;
  readonly forgiven: number;
  readonly inKind: number;
  /**
   * Of what a workout wrote off their parts this month, their share of what is still to be
   * collected (no cash yet, and not a loss); cash collected for them this month on such amounts;
   * and what they are still to be paid on them at the close.
   */
  readonly noted: number;
  readonly recovered: number;
  readonly claims: number;
  /** The agent's servicing fee, collected with the interest and kept: on top of the loan's rate, but out of it on a part sold after the loan was made. */
  readonly skim: number;
  /** What they hold at the close, and by part what each was sent and holds. */
  readonly outstanding: number;
  readonly remitted: readonly number[];
  readonly holding: readonly number[];
  /** The retained piece at the close, and the amounts written off it that are still being collected. */
  readonly balance: number;
  readonly paying: boolean;
  readonly rate: number;
  readonly notes: readonly Note[];
}

/** The month being serviced, and what comes due in it of an amount written off `age` months before (`recoveryDue`). */
export interface Collections {
  readonly month: number;
  readonly due: (amount: number, age: number) => number;
}

/**
 * Services one credit for a month. `events` are what happened to the retained piece, in order;
 * between them, and after the last, whatever else the piece fell by was repaid by the borrower.
 * Interest is on the average of what the participants held at the open and the close of a month
 * the loan paid through, at the rate known at the open; a loan that catches up pays what it
 * missed instead. The borrower pays the agent `servicingFee` a year of the same base on top, so
 * the participants have the loan's rate whole. Returns what to collect, keep and remit, and the
 * credit as it now stands.
 *
 * A workout that writes part of the credit off and expects some of it back (an A/B note) is
 * shared as everything else is: of what comes off the participants' parts, their share of what
 * is still to be collected is a claim, not a loss, and as the bank's own share comes due month
 * by month (`collections.due`) theirs is collected for them and remitted, to the cent: at any
 * time they have been paid floor(placed × what has come due of the bank's ÷ the piece kept).
 */
export function service(credit: Credit, events: readonly AgentEvent[], close: { balance: number; paying: boolean; rate: number }, servicingFee: number, collections?: Collections): Serviced {
  if (credit.primary || credit.placements) throw new RangeError('A real placement requires its matched service record');
  let balance = credit.balance;
  let holding = held(credit, balance);
  const sums = { principal: 0, proceeds: 0, loss: 0, forgiven: 0, inKind: 0 };
  const byPart = credit.parts.map(() => 0);
  const open = holding.reduce((a, b) => a + b, 0);
  let interest = 0, skim = 0, caughtUp = false, eased = false, noted = 0, recovered = 0;
  // What came due this month of the amounts written off earlier: the participants' share is collected for them.
  const notes: Note[] = [];
  for (const note of credit.notes ?? []) {
    if (!collections) throw new RangeError('A credit with an amount still to be collected needs the month it is serviced in');
    const collected = note.collected + collections.due(note.back, collections.month - note.month);
    if (collected > note.back || collected < note.collected) throw new RangeError('More was collected than was written off');
    recovered += alongside(credit, collected) - alongside(credit, note.collected);
    if (collected < note.back) notes.push({ ...note, collected });
  }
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
      // The borrower paid the bank all its piece had missed: the parts are paid the same on every dollar they hold.
      const theirs = holding.reduce((a, b) => a + b, 0);
      const paid = round(theirs * ((e.interest ?? 0) / e.before));
      const fee = round(((theirs * (e.months ?? 0)) / 12) * servicingFee);
      interest += paid + fee;
      skim += fee;
      caughtUp = true;
    } else move(e.before - e.amount, e.kind === 'charged' ? 'loss' : e.kind === 'forgiven' ? 'forgiven' : e.kind === 'sold' ? 'proceeds' : 'inKind', e.kind === 'sold');
    if (e.kind === 'forgiven') {
      eased = true;
      const back = e.back ?? 0;
      if (back > 0) {
        if (!collections || back > e.amount) throw new RangeError('More is expected back than was written off');
        // Their share of what is still to be collected is no loss: floor(a) − floor(b) ≥ floor(a − b), so it is never more than came off their parts.
        const claim = alongside(credit, back);
        sums.forgiven -= claim;
        noted += claim;
        notes.push({ month: collections.month, back, collected: 0 });
      }
    }
  }
  if (close.balance !== balance) move(close.balance, 'principal', true);
  const outstanding = holding.reduce((a, b) => a + b, 0);
  // A month paid through: paying at the open, and at the close or paid off in full without a loss.
  const through = credit.paying && !caughtUp && !eased && !sums.loss && !sums.inKind && !sums.proceeds && (close.paying || close.balance === 0);
  if (through) {
    const base = (open + outstanding) / 24;
    const fee = round(base * servicingFee);
    interest += round(base * credit.rate) + fee;
    skim += fee;
  }
  // Interest net of the agent's fee, and what was collected on amounts written off, go to the parts in the proportion they closed at.
  shared(credit, interest - skim).forEach((x, j) => (byPart[j] = (byPart[j] as number) + x));
  if (recovered > 0) shared(credit, recovered).forEach((x, j) => (byPart[j] = (byPart[j] as number) + x));
  const standing = { placed: credit.placed, retained: credit.retained, notes };
  return { loan: credit.loan, ...sums, noted, recovered, claims: claims(standing), interest, skim, outstanding, remitted: byPart, holding, balance, paying: close.paying, rate: close.rate, notes };
}
