/**
 * Federal tax credits on one return (17 §§2–4): one row for each tax year a credit was earned in.
 * Everything earned is used, still carried, lost or expired, and nothing is ever in two of them. Use
 * is worked again every month from the year's start, as use of losses is, so a later loss gives
 * credits back to their own row. No state is changed here: each function returns what follows.
 */
import { roundHalfAway } from '../core/money';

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

/** Credits a failure takes back, by year earned: first what their row has not used in a closed year, the rest as `tax` of this year. */
export function takeBack(rows: readonly CreditYear[], taken: readonly (readonly [year: number, amount: number])[]) {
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
  return { rows: out, tax };
}

/** The most of a year's federal tax that credits may pay, cents. */
export const creditRoom = (tax: number, limit: number) => roundHalfAway(Math.max(0, tax) * limit);

/** Income that a limit on losses still allows, as the credits it covers, and back: whole cents, never over. */
const TINY = 1e-6;
export const roomInCredits = (income: number, rate: number) => Math.floor(Math.max(0, income) * rate + TINY);
export const roomSpent = (credits: number, rate: number) => Math.ceil(credits / rate - TINY);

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

/**
 * How much of the carried credits next year's tax supports (17 §4), cents: `spare` is the forward
 * income left after timing differences and losses. Credits held at a change of owners count only as far
 * as its `rooms` still allow.
 */
export function supportedCredits(rows: readonly CreditYear[], spare: number, rate: number, limit: number, limits: readonly CreditLimit[] = [], rooms: readonly number[] = []) {
  const carried = carriedCredits(rows);
  const after = rows.map((r) => ({ ...r, used: r.used + r.now, now: 0 }));
  let most = Math.min(carried, creditRoom(roundHalfAway(Math.max(0, spare) * rate), limit));
  limits.forEach((l, i) => {
    const under = covered(after, l, l.rest);
    most = Math.min(most, carried - under + Math.min(under, rooms[i] ?? 0));
  });
  return most;
}

/** Between reviews support only falls, with what has left the pool. */
export const heldSupport = (support: number, before: number, carried: number) => Math.min(carried, Math.max(0, support - Math.max(0, before - carried)));
