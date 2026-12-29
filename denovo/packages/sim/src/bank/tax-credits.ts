/**
 * Federal tax credits on one return (17 §§2–4): one row for each tax year a credit was earned in.
 * Everything earned is used, still carried, lost or expired, and nothing is ever in two of them. Use
 * is worked again every month from the year's start, as use of losses is, so a later loss gives
 * credits back to their own row. No state is changed here: each function returns what follows.
 */
import { allocate, cents, roundHalfAway } from '../core/money';

export interface CreditYear {
  /** Calendar year earned. Rows run from the oldest. */
  year: number;
  earned: number;
  /** Used in tax years that have closed, and in this one so far. */
  used: number;
  now: number;
  /** Taken back before any use, and left unused when the carryforward ended. */
  lost: number;
  expired: number;
  /** Of `used`, what a failure has since taken back as tax. */
  back: number;
}

/** Credits held when the owners changed (17 §4): those of earlier years and `held` of that year's. `prior` was used in the year before the change, `used` all this year. */
export interface CreditLimit {
  year: number;
  held: number;
  prior: number;
  used: number;
  /** `held` less this year's use of it. */
  rest: number;
  /** Income, under the limit, that this year's use has taken since the change. */
  spent?: number;
}

/** What the funds bring the return in a month: credits earned and taken back, losses passed through, and what is written down and runs off of their cost. */
export interface CreditFlows {
  readonly earned: number;
  readonly taken: Taken;
  readonly losses: number;
  readonly impaired: number;
  readonly amortized: number;
  /** The same by desk, for whose row of the accounts bears what (20 §5.3). */
  readonly desks?: readonly DeskFlows[];
}
export interface DeskFlows {
  readonly id: number;
  readonly earned: number;
  readonly taken: Taken;
  readonly losses: number;
}
/** What of the return's credits a desk's own funds brought: by year earned, less what was taken back, and the losses of this tax year. `value` is what of them has been used or is recognized, `saved` what its losses saved this year, `expense` what it all did to last month's tax expense. */
export interface DeskCredits {
  id: number;
  rows: [year: number, amount: number][];
  losses: number;
  value: number;
  saved: number;
  expense: number;
}

/**
 * The return's credits: the table by year, and of this tax year what was taken back as tax, the losses passed
 * through and the tax they have saved so far, all cleared in December. `support` is what of the carried credits
 * the last review recognized, less what has left since.
 */
export interface CreditBook {
  rows: CreditYear[];
  back: number;
  losses: number;
  saved: number;
  support: number;
  /** What credits and those losses did to the last month's tax expense, beside the amortization of their cost. */
  expense: number;
  /** The same by desk: they add up to `expense` whenever the flows came by desk. */
  desks: DeskCredits[];
}

/** What a row has for this tax year, before this year's use. */
const open = (r: CreditYear) => r.earned - r.used - r.lost - r.expired;
export const carriedCredits = (rows: readonly CreditYear[]) => rows.reduce((n, r) => n + open(r) - r.now, 0);
export const usedNow = (rows: readonly CreditYear[]) => rows.reduce((n, r) => n + r.now, 0);

export function earnCredits(rows: readonly CreditYear[], year: number, amount: number): CreditYear[] {
  if (!amount) return rows.map((r) => ({ ...r }));
  const last = rows.at(-1);
  if (last && last.year > year) throw new Error('credits are earned in the order of their years');
  if (last?.year === year) return rows.map((r) => (r === last ? { ...r, earned: r.earned + amount } : { ...r }));
  return [...rows.map((r) => ({ ...r })), { year, earned: amount, used: 0, now: 0, lost: 0, expired: 0, back: 0 }];
}

/** Credits a failure takes back, by year earned. */
export type Taken = readonly (readonly [year: number, amount: number])[];

/**
 * What a failure takes back: first what its row has not used in a closed year, the rest as `tax` of this
 * year. Of a year in which the owners changed, credits earned since go first, and a limit never holds more
 * of its year than is left of it: what is earned later is free of it. No lapsed credit is ever taken back: the
 * config keeps the months a fund is watched under the years a credit is carried.
 */
export function takeBack(rows: readonly CreditYear[], taken: Taken, limits: readonly CreditLimit[] = []) {
  const out = rows.map((r) => ({ ...r }));
  let tax = 0;
  for (const [year, amount] of taken) {
    const r = out.find((x) => x.year === year);
    const lost = r ? Math.min(amount, open(r)) : 0;
    if (!r || amount < 0 || amount - lost > r.used - r.back) throw new Error('more credits taken back than were earned');
    r.lost += lost;
    r.back += amount - lost;
    tax += amount - lost;
  }
  return {
    rows: out,
    tax,
    limits: limits.map((l) => {
      const own = out.find((r) => r.year === l.year);
      const held = own ? Math.min(l.held, open(own)) : 0;
      return { ...l, held, rest: Math.min(l.rest, held) };
    }),
  };
}

/** The most of a year's federal tax that credits may pay, cents. */
export const creditRoom = (tax: number, limit: number) => roundHalfAway(Math.max(0, tax) * limit);

/** Income that a limit on losses still allows, as the credits it covers, and back: whole cents, never over. */
const TINY = 1e-6;
export const roomInCredits = (income: number, rate: number) => Math.floor(Math.max(0, income) * rate + TINY);
export const roomSpent = (credits: number, rate: number) => Math.ceil(credits / rate - TINY) + 0;

/** The credits held at a change of owners, from the rows as the year stands. */
export function restrictCredits(rows: readonly CreditYear[], year: number): CreditLimit {
  const own = rows.find((r) => r.year === year);
  const prior = usedNow(rows);
  const held = own ? open(own) : 0;
  return { year, held, prior, used: prior, rest: held - (own?.now ?? 0) };
}

/** Of what the rows have for the year, how much stands under a change of owners: always the oldest. */
function covered(rows: readonly CreditYear[], limit: Pick<CreditLimit, 'year'>, held: number) {
  return rows.reduce((n, r) => n + (r.year < limit.year ? open(r) : r.year === limit.year ? Math.min(open(r), held) : 0), 0);
}

/**
 * This year's use, afresh: at most `room`, oldest first. `rooms` gives for each limit, in cents of
 * credit, what its year still allows after losses. Limits nest, as those on losses do: whatever stands
 * under an earlier one stands under every later one, and credits earned since the last stay free.
 */
export function useCredits(rows: readonly CreditYear[], room: number, limits: readonly CreditLimit[] = [], rooms: readonly number[] = []) {
  const total = rows.reduce((n, r) => n + open(r), 0);
  const wanted = Math.min(Math.max(0, room), total);
  const taken: [from: number, to: number][] = [];
  let used = 0;
  let edge = 0;
  const after = limits.map((l, i) => {
    const allowed = Math.max(0, Math.min(...limits.slice(i).map((x, j) => (rooms[i + j] ?? 0) + x.prior)) - used);
    const through = Math.max(edge, covered(rows, l, l.held));
    const n = Math.min(allowed, wanted - used, through - edge);
    taken.push([edge, edge + n]);
    used += n;
    edge = through;
    return { ...l, used };
  });
  const free = Math.min(wanted - used, total - edge);
  taken.push([edge, edge + free]);
  /** Of the stretch from `a` to `b` of the queue, what is used. */
  const within = (a: number, b: number) => taken.reduce((n, [from, to]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
  const starts = new Map<number, number>();
  let start = 0;
  const next = rows.map((r) => {
    const from = start;
    starts.set(r.year, from);
    start += open(r);
    return { ...r, now: within(from, start) };
  });
  return {
    rows: next,
    used: used + free,
    limits: after.map((l) => {
      const from = starts.get(l.year);
      const row = rows.find((r) => r.year === l.year);
      const held = row ? Math.min(open(row), l.held) : 0;
      return { ...l, rest: from === undefined ? 0 : held - within(from, from + held) };
    }),
  };
}

/** December: this year's use is final, and what has been carried `forward` years ends. `spent` is what each limit gave up to credits, in cents of credit. */
export function closeCreditYear(rows: readonly CreditYear[], year: number, forward: number, limits: readonly CreditLimit[] = []) {
  return {
    rows: rows.map((r) => {
      const left = open(r) - r.now;
      return { ...r, used: r.used + r.now, now: 0, expired: r.expired + (r.year + forward <= year ? left : 0) };
    }),
    limits: limits.map((l) => ({ ...l, held: l.rest, prior: 0, used: 0 })),
    spent: limits.map((l) => Math.max(0, l.used - l.prior)),
  };
}

/** One month of the return's credits. `tax` is the year's federal tax so far after losses, `back` what was taken back as tax earlier this year. */
export interface CreditMonth {
  readonly year: number;
  readonly yearEnd: boolean;
  readonly earned: number;
  readonly taken: Taken;
  readonly tax: number;
  readonly back: number;
}

/**
 * The month in its order: what is taken back, what is earned, the year's use afresh, and in December the end
 * of the year with what lapses in it. `rows` and `limits` are as they stand after all of it, so that whatever
 * measures the deferred asset or its support counts no credit that has lapsed. `current` is the year's federal
 * tax so far: credits pay at most their share of `tax`, and never what is taken back. `standing` are the
 * limits before December closes them.
 */
export function creditMonth(rows: readonly CreditYear[], limits: readonly CreditLimit[], rooms: readonly number[], x: CreditMonth, rules: { readonly limit: number; readonly forward: number }) {
  const gone = takeBack(rows, x.taken, limits);
  const back = x.back + gone.tax;
  const use = useCredits(earnCredits(gone.rows, x.year, x.earned), creditRoom(x.tax, rules.limit), gone.limits, rooms);
  const end = x.yearEnd ? closeCreditYear(use.rows, x.year, rules.forward, use.limits) : use;
  return { rows: end.rows, limits: end.limits, standing: use.limits, used: use.used, back, current: x.tax - use.used + back };
}

/**
 * How much of the carried credits next year's tax supports (17 §4), cents: `spare` is the forward
 * income left after timing differences and losses. Credits held at a change of owners count only as far
 * as its `rooms` still allow.
 */
export function supportedCredits(rows: readonly CreditYear[], spare: number, rate: number, limit: number, limits: readonly CreditLimit[] = [], rooms: readonly number[] = []) {
  const carried = carriedCredits(rows);
  return withinLimits(Math.min(carried, creditRoom(roundHalfAway(Math.max(0, spare) * rate), limit)), rows, limits, rooms);
}

/** Support held to what each change of owners still allows: only the narrowest counts, since limits nest. */
export function withinLimits(support: number, rows: readonly CreditYear[], limits: readonly CreditLimit[], rooms: readonly number[]) {
  const carried = carriedCredits(rows);
  const after = rows.map((r) => ({ ...r, used: r.used + r.now, now: 0 }));
  let most = support;
  limits.forEach((l, i) => {
    const under = covered(after, l, l.rest);
    most = Math.min(most, carried - under + Math.min(under, rooms[i] ?? 0));
  });
  return most;
}

/** Between reviews support only falls, with what has left the pool. */
export const heldSupport = (support: number, before: number, carried: number) => Math.min(carried, Math.max(0, support - Math.max(0, before - carried)));

const split = (total: number, weights: readonly number[]) => (total && weights.some((w) => w > 0) ? allocate(cents(total), weights).map(Number) : weights.map(() => 0));
/** Of the credits a desk's funds earned, what has paid no tax yet, and what of that the books recognize already: shared among the desks as `shareCredits` does. For the screens alone. */
export function waitingCredits(book: Pick<CreditBook, 'rows' | 'desks' | 'support'>, id: number): { readonly carried: number; readonly counted: number } {
  const waiting = book.desks.map(() => 0), at = book.desks.findIndex((d) => d.id === id);
  for (const r of book.rows) split(open(r) - r.now, book.desks.map((d) => d.rows.find(([year]) => year === r.year)?.[1] ?? 0)).forEach((n, i) => (waiting[i] = (waiting[i] as number) + n));
  return { carried: waiting[at] ?? 0, counted: split(book.support, waiting)[at] ?? 0 };
}
/**
 * The month's tax effect by desk. What a year's credits have paid, net of what was taken back, is shared by what
 * of that year each desk's funds brought and kept; what is recognized of the carried ones by what each still has
 * waiting; and what losses saved by the year's losses. A desk whose funds brought nothing bears nothing, and the
 * shares add up to the return's own figure to the cent. `rows` are the table after the month.
 */
export function shareCredits(desks: readonly DeskCredits[], flows: readonly DeskFlows[], x: { readonly year: number; readonly yearEnd: boolean; readonly rows: readonly CreditYear[]; readonly support: number; readonly saved: number }): DeskCredits[] {
  const next = [...desks, ...flows.filter((f) => !desks.some((d) => d.id === f.id)).map((f) => ({ id: f.id, rows: [], losses: 0, value: 0, saved: 0, expense: 0 }))].map((d) => {
    const f = flows.find((y) => y.id === d.id);
    const rows = d.rows.map(([year, n]) => [year, n - (f?.taken.reduce((t, [y, a]) => (y === year ? t + a : t), 0) ?? 0)] as [number, number]);
    const own = rows.find(([year]) => year === x.year);
    if (own) own[1] += f?.earned ?? 0;
    else if (f?.earned) rows.push([x.year, f.earned]);
    return { ...d, rows: rows.filter(([, n]) => n > 0), losses: d.losses + (f?.losses ?? 0) };
  });
  const value = next.map(() => 0);
  const waiting = next.map(() => 0);
  for (const r of x.rows) {
    const brought = next.map((d) => d.rows.find(([year]) => year === r.year)?.[1] ?? 0);
    split(r.used + r.now - r.back, brought).forEach((n, i) => (value[i] = (value[i] as number) + n));
    split(open(r) - r.now, brought).forEach((n, i) => (waiting[i] = (waiting[i] as number) + n));
  }
  split(x.support, waiting).forEach((n, i) => (value[i] = (value[i] as number) + n));
  const saved = split(x.saved, next.map((d) => d.losses));
  return next.map((d, i) => ({
    ...d, value: value[i] as number, expense: d.value - (value[i] as number) + d.saved - (saved[i] as number),
    ...(x.yearEnd ? { losses: 0, saved: 0 } : { saved: saved[i] as number }),
  }));
}
