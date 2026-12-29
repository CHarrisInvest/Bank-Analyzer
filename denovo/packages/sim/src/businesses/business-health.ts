/**
 * How each line of the company does (Stage 35, D2; 12_business_lines.md §6): what it earned over a span of closed months, as
 * Performance has it, against the same number of months just before, what of the change came from volume and what from price, and
 * what it would have earned with the bank's overhead shared the other way. Volume and price are told apart as `profitability` does
 * for one month against the last, over as many months as are asked for; each is a whole number of cents, and what is neither has a
 * name of its own, so that the parts of a change are the change. Money in cents. Nothing in the month reads this file.
 */
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { roundHalfAway as round } from '../core/money';
import { contribution, profitability, UntiedError } from './health';
import { describer, performanceWith, slim, something, type PerformanceGap, type PerformanceRow, type PerformanceSpan, type PerformanceView } from './performance';
import type { Method } from './profit';

type Sums = Pick<ReturnType<typeof contribution>, 'interestIncome' | 'interestExpense' | 'fees' | 'gains' | 'ftp' | 'provision' | 'direct' | 'allocated' | 'overhead' | 'pretax' | 'net' | 'transactions'> & {
  /** The balance of each month, added up over them. */
  readonly balances: number;
};
/** What moves the income of a line before tax. The first two are volume, the next two price; `interest` and `fees` stand whole where nothing tells the two apart. */
export const CHANGE_PARTS = ['balances', 'work', 'rate', 'fee', 'interest', 'fees', 'gains', 'ftp', 'provision', 'direct', 'allocated', 'overhead'] as const;
export type ChangePart = (typeof CHANGE_PARTS)[number];
export interface HealthChange {
  /** The change of its income before tax: the sum of `parts`. */
  readonly pretax: number;
  readonly net: number;
  /** What it did more or less of, at the prices of the earlier months; and what the prices moved on what it does now. Null where nothing tells them apart. */
  readonly volume: number | null;
  readonly price: number | null;
  /** Each part that is not nothing, as it moves the income: a cost that rose is below zero. */
  readonly parts: readonly { readonly what: ChangePart; readonly cents: number }[];
}
export interface HealthRow extends PerformanceRow {
  /** Null where there are no months to set it against. */
  readonly change: HealthChange | null;
  /** The months it was on the books in, of those it is set against. */
  readonly seenBefore: number;
}
export interface HealthView {
  readonly why: null;
  readonly companies: PerformanceView['companies'];
  readonly from: number;
  readonly to: number;
  /** The months it is set against, as many as are told; null where the books do not reach back so far. */
  readonly before: { readonly from: number; readonly to: number } | null;
  readonly rows: readonly HealthRow[];
  /** As Performance has it. */
  readonly offices: PerformanceView['offices'];
  readonly totals: { readonly pretax: number; readonly net: number; readonly change: HealthChange | null };
  /** The way of sharing overhead in force, the one signed for the month to be played, and those the months told and set against were closed under. */
  readonly method: Method;
  readonly signed: Method | null;
  readonly methods: readonly Method[];
}

const sumsOf = (months: readonly ReturnType<typeof contribution>[]): Sums => {
  const sum = (key: Exclude<keyof Sums, 'balances'> | 'averageBalance') => months.reduce((n, one) => n + one[key], 0);
  return {
    interestIncome: sum('interestIncome'), interestExpense: sum('interestExpense'), fees: sum('fees'), gains: sum('gains'), ftp: sum('ftp'), provision: sum('provision'), direct: sum('direct'), allocated: sum('allocated'),
    overhead: sum('overhead'), pretax: sum('pretax'), net: sum('net'), transactions: sum('transactions'), balances: sum('averageBalance'),
  };
};
/** One income over a volume, told as what the volume brought at the earlier price and what the price brought on the volume of now; null where either has no volume to be a price of. */
function split(was: number, now: number, volumeWas: number, volumeNow: number): readonly [volume: number, price: number] | null {
  if (!(volumeWas > 0) || !(volumeNow > 0)) return null;
  const volume = round((volumeNow - volumeWas) * (was / volumeWas));
  return [volume, now - was - volume];
}
export function changeOf(was: Sums, now: Sums): HealthChange {
  const interest = [was, now].map((x) => x.interestIncome - x.interestExpense) as [number, number];
  const balances = split(...interest, was.balances, now.balances), fees = split(was.fees, now.fees, was.transactions, now.transactions);
  const parts: Partial<Record<ChangePart, number>> = {
    ...(balances ? { balances: balances[0], rate: balances[1] } : { interest: interest[1] - interest[0] }),
    ...(fees ? { work: fees[0], fee: fees[1] } : { fees: now.fees - was.fees }),
    gains: now.gains - was.gains, ftp: now.ftp - was.ftp, provision: was.provision - now.provision, direct: was.direct - now.direct, allocated: was.allocated - now.allocated, overhead: was.overhead - now.overhead,
  };
  return {
    pretax: now.pretax - was.pretax, net: now.net - was.net,
    volume: balances || fees ? (balances?.[0] ?? 0) + (fees?.[0] ?? 0) : null, price: balances || fees ? (balances?.[1] ?? 0) + (fees?.[1] ?? 0) : null,
    parts: CHANGE_PARTS.flatMap((what) => (parts[what] ? [{ what, cents: parts[what] }] : [])),
  };
}

/** The changes of every row as one: a balance of one line and of another are no volume together, so each is told apart by itself first. */
function together(changes: readonly HealthChange[]): HealthChange {
  const sum = (of: (one: HealthChange) => number) => changes.reduce((n, one) => n + of(one), 0);
  const parts = CHANGE_PARTS.flatMap((what) => {
    const cents = sum((one) => one.parts.find((part) => part.what === what)?.cents ?? 0);
    return cents ? [{ what, cents }] : [];
  });
  return { pretax: sum((one) => one.pretax), net: sum((one) => one.net), volume: sum((one) => one.volume ?? 0), price: sum((one) => one.price ?? 0), parts };
}

/** The whole company's lines over the last closed months of a span. */
export function businessHealth(parts: EngineParts, s: GameState, span: PerformanceSpan): HealthView | PerformanceGap {
  const answer = performanceWith(parts, s, { cut: 'line', span, books: 'company' });
  if (answer.why !== null) return answer;
  const { view, report: now } = answer, { companies, from, to, coe } = view, count = to - from + 1;
  let earlier: ReturnType<typeof profitability> | null = null;
  if (from >= count) {
    try {
      earlier = profitability(parts, s, { dimension: 'line', span: 'trailing', to: from - 1 });
    } catch (error) {
      if (error instanceof UntiedError) return { why: 'untied', since: null, companies };
      throw error;
    }
  }
  const monthsOf = (report: typeof now | null, key: string) => report?.health.find((row) => row.name === key)?.monthly.slice(-count) ?? [];
  const about = describer(parts, s, 'line', companies, earlier ? from - count : from, () => false);
  // A line that has closed since is a line still, with nothing in the months told: its going is a part of the change.
  const gone = (earlier?.health ?? []).filter((row) => !view.rows.some((one) => one.key === row.name) && row.monthly.slice(-count).some(something)).map((row): PerformanceRow => ({
    key: row.name, ...about(row.name), figures: slim(contribution([], count, coe)), either: { revenue: 0, rwa: 0 }, seen: 0, first: null, months: view.months.map(({ month }) => ({ month, revenue: 0, pretax: 0, net: 0 })),
  }));
  const rows = [...view.rows, ...gone].map((row): HealthRow => {
    const was = monthsOf(earlier, row.key);
    return { ...row, change: earlier ? changeOf(sumsOf(was), sumsOf(monthsOf(now, row.key))) : null, seenBefore: was.filter(something).length };
  });
  return {
    why: null, companies, from, to, before: earlier ? { from: from - count, to: from - 1 } : null, rows, offices: view.offices,
    totals: { pretax: view.totals.pretax, net: view.totals.net, change: earlier ? together(rows.flatMap((row) => row.change ?? [])) : null },
    method: s.management.method, signed: s.management.pending?.method ?? null,
    methods: [...new Set(s.management.history.slice(earlier ? from - count : from, to + 1).map((one) => one.method))],
  };
}
