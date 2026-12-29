/**
 * What each part of the company earned (Stage 35, D1; 12_business_lines.md §6, 20_reports_metrics_analytics.md §5): the rows of
 * `profitability` for one cut of the books and one span of months, each with what it is, and what stands beside them. Every
 * figure is the management accounts' own, which add up to the statements to the cent; nothing is reckoned here. A span whose
 * accounts do not add up is told as such, and none of its figures is given. Money in cents. Nothing in the month reads this file.
 */
import type { EngineParts } from '../game/month/parts';
import type { GameState } from '../game/state';
import { openPeriod } from '../accounting/ledger';
import { endedIn, openingPaid } from './companies';
import type { Method } from './profit';
import { contribution, profitability, UntiedError, type ProfitRequest } from './health';
import type { OfficeWork } from './office-work';

export type PerformanceCut = NonNullable<ProfitRequest['dimension']>;
export type PerformanceSpan = NonNullable<ProfitRequest['span']>;
export interface PerformanceRequest {
  readonly cut: PerformanceCut;
  readonly span: PerformanceSpan;
  /** The last month told; the last one closed where none is named. */
  readonly to?: number;
  /** Whose books: the whole company's, the bank's or its holding company's alone, or those of one company by its number in the group. */
  readonly books: 'company' | 'bank' | 'parent' | number;
}
/**
 * What a row is: a line of business the bank or its group entered (`business`); a book every bank has (`book`); a legal entity; a
 * kind of customer; a product; a channel; an outside company's agreement; the common costs before they are shared out, which the
 * other rows carry and this one takes off again (`shared`); what no part is given (`unassigned`); and what is taken out so that
 * nothing within the group counts twice.
 */
export type PerformanceKind = 'business' | 'book' | 'company' | 'segment' | 'product' | 'channel' | 'partner' | 'shared' | 'unassigned' | 'eliminated';
const FIGURES = [
  'interestIncome', 'interestExpense', 'fees', 'gains', 'ftp', 'revenue', 'provision', 'direct', 'allocated', 'overhead', 'pretax', 'tax', 'net', 'payout', 'oci', 'cash',
  'capital', 'operational', 'rwa', 'roe', 'raroc', 'spread', 'expected', 'averageBalance', 'originations', 'transactions', 'accounts', 'realizedRate', 'price',
] as const;
/** As `contribution` reckons them; `spread` is the return on capital beyond what the company's owners ask. A ratio is null where it has nothing to stand on. */
export type PerformanceFigures = Readonly<Pick<ReturnType<typeof contribution>, (typeof FIGURES)[number]>>;
export interface PerformanceRow {
  /** The key of the management accounts, one to a row. */
  readonly key: string;
  readonly kind: PerformanceKind;
  /** The line of the catalog or the book it belongs to, where it is one's. */
  readonly line: string | null;
  /** The business it is, by its number; null where it is none, or several. */
  readonly business: number | null;
  /**
   * Which of all the bank has proposed in its line that one is, the first of them 1; null where it is none, or several. Every proposal counts, one
   * withdrawn or refused as well: a filing alone gives a row, and so a place is given with the proposal, never changes and is no other's.
   */
  readonly rank: number | null;
  /** What it is of that business, where it is not its own books: the bank's side of a processor's charge, what sending it customers cost, its filing. */
  readonly part: 'affiliate' | 'referrals' | 'filing' | null;
  /** The company it is, by its number in the group (1 the bank, 2 its holding company), and the month it was formed in. */
  readonly entity: number | null;
  readonly since: number | null;
  readonly counterparty: string | null;
  readonly figures: PerformanceFigures;
  /** Its income before tax with the overhead shared either way in every month told, whichever was in force in it. */
  readonly either: { readonly revenue: number; readonly rwa: number };
  /** The months of the span in which it had anything at all: a line opened in the middle of a span has fewer than the span. */
  readonly seen: number;
  readonly first: number | null;
  readonly months: readonly { readonly month: number; readonly revenue: number; readonly pretax: number; readonly net: number }[];
}
/** A processor's month apart: what its clients pay it, and what the bank charges it. Both stand in its line's fees. */
export interface ServicesPart {
  readonly id: number;
  readonly line: string;
  /** Bills and fees, before the credits its outages gave back. */
  readonly billed: number;
  readonly credits: number;
  readonly clients: number;
  /** Its own costs, and what is left of what clients pay before the bank's charge. */
  readonly direct: number;
  readonly margin: number;
  /** The bank's charge for people and platform it shares: a cost of the processor's and income of the bank's, and none of the group's. */
  readonly charge: number;
  readonly transactions: number;
  readonly accounts: number;
}
/** A company of the group whose books can be read alone. */
export interface PerformanceBooks {
  /** Its number in the group: 2 is the bank's holding company. */
  readonly entity: number;
  readonly business: number | null;
  readonly line: string | null;
  readonly since: number;
}
export interface PerformanceView {
  readonly why: null;
  readonly companies: readonly PerformanceBooks[];
  /** The first and the last month told: fewer than the span has where the quarter or the year is not over, or the books began later. */
  readonly from: number;
  readonly to: number;
  readonly cut: PerformanceCut;
  readonly rows: readonly PerformanceRow[];
  readonly totals: PerformanceFigures;
  readonly months: PerformanceRow['months'];
  /** Net income as the income statement of the same books and months has it: the rows' sum. */
  readonly statement: number;
  /** What the company's owners ask on their capital a year, by the last month's valuation. */
  readonly coe: number | null;
  /** How the bank's overhead was shared in these months, and the share of risk-weighted assets held as capital, each once. */
  readonly methods: readonly Method[];
  readonly targets: readonly number[];
  readonly services: readonly ServicesPart[];
  /** What the work of a holding company's mortgage office brought, which the bank's row of mortgage banking has in it. It is told beside the rows and is in no total of its own. */
  readonly offices: readonly OfficeWork[];
  /** Whole banks alone: no other bank publishes what a line earns. */
  readonly peer: { readonly through: number; readonly published: number; readonly count: number; readonly medianRoa: number | null } | null;
  /** The company's own return on assets beside it; null for one company's books, whose statements give none. */
  readonly roa: number | null;
  /** What the management accounts do not tell apart. */
  readonly unavailable: readonly string[];
}
/** Why there is nothing to show: no month closed, a company not formed yet, or a span that does not add up to its statements. */
export interface PerformanceGap {
  readonly why: 'none' | 'before' | 'untied';
  /** The month the company was formed in, where it is that; null where there is none. */
  readonly since: number | null;
  readonly companies: readonly PerformanceBooks[];
}

const UNASSIGNED = ['legacy', 'tax'];
const PART = /^(business|affiliate|referrals|filing)\.(\d+)$/;
const MONEY = ['interestIncome', 'interestExpense', 'fees', 'gains', 'ftp', 'provision', 'direct', 'allocated', 'overhead', 'pretax', 'tax', 'net', 'oci', 'cash', 'capital', 'rwa', 'averageBalance'] as const;
export const slim = (figures: PerformanceFigures): PerformanceFigures => Object.fromEntries(FIGURES.map((key) => [key, figures[key]])) as PerformanceFigures;
export const something = (figures: PerformanceFigures) => MONEY.some((key) => figures[key] !== 0);

/** What a row of the management accounts is, by its key. `from`: the first month told. `isPool`: whether the key is one of the pools of common costs, where the rows are products. */
export function describer({ catalog: c }: EngineParts, s: GameState, cut: PerformanceCut, companies: readonly PerformanceBooks[], from: number, isPool: (key: string) => boolean) {
  const caseOf = (id: number) => s.businesses.cases.find((one) => one.id === id);
  const profiles = new Set(c.config.authority.profiles.map((profile) => profile.id));
  const products = new Set([...c.loans, ...c.deposits].map((product) => product.id));
  const segments = new Set<string>([...c.loans.map((product) => product.segment), ...c.depositSegments.map((segment) => segment.id)]);
  const lineKind = (line: string): PerformanceKind => (profiles.has(line) ? 'business' : line === 'parent' ? 'company' : line === 'shared' ? 'shared' : UNASSIGNED.includes(line) ? 'unassigned' : 'book');
  const none = { line: null, business: null, rank: null, part: null, entity: null, since: null, counterparty: null };
  const ranked = (id: number) => ({ business: id, rank: s.businesses.cases.filter((one) => one.id <= id && one.terms.line === caseOf(id)?.terms.line).length });
  return (key: string): Omit<PerformanceRow, 'key' | 'figures' | 'either' | 'seen' | 'first' | 'months'> => {
    if (key === 'eliminations') return { ...none, kind: 'eliminated' };
    if (cut === 'entity') return { ...none, kind: 'company', entity: Number(key), ...companies.find((one) => one.entity === Number(key)) };
    if (cut === 'channel') return { ...none, kind: key === 'unassigned' ? 'unassigned' : 'channel' };
    if (cut === 'partner') {
      const agreement = key === 'unassigned' ? undefined : caseOf(Number(key.slice('partner.'.length)));
      const route = agreement?.terms.route;
      return agreement && route?.mode === 'partner' ? { ...none, kind: 'partner', ...ranked(agreement.id), line: agreement.terms.line, counterparty: route.counterparty } : { ...none, kind: 'unassigned' };
    }
    if (cut === 'segment' && segments.has(key)) return { ...none, kind: 'segment' };
    if (cut === 'product') {
      const own = PART.exec(key);
      if (own) return { ...none, kind: 'business', ...ranked(Number(own[2])), line: caseOf(Number(own[2]))?.terms.line ?? null, part: own[1] === 'business' ? null : (own[1] as NonNullable<PerformanceRow['part']>) };
      if (products.has(key)) return { ...none, kind: 'product' };
      // The pools of common costs, by what each is shared by.
      if (isPool(key)) return { ...none, kind: 'shared' };
    }
    // A line's row is one business's, unless the bank had more than one of the line at work in the months told: one that was over before them is no part of it.
    const all = s.businesses.cases.filter((one) => one.terms.line === key), [first, ...others] = all.length < 2 ? all : all.filter((one) => openingPaid(s, one) && (endedIn(s, one) ?? from) >= from);
    return { ...none, kind: lineKind(key), line: key, ...(first && others.length === 0 ? ranked(first.id) : {}) };
  };
}

/** The view and the accounts it is taken from, for a reader who needs a month's every figure (`business-health.ts`). */
export function performanceWith(parts: EngineParts, s: GameState, { cut, span, books, to = openPeriod(s.bank.ledger) - 1 }: PerformanceRequest): { readonly why: null; readonly view: PerformanceView; readonly report: ReturnType<typeof profitability> } | PerformanceGap {
  const caseOf = (id: number) => s.businesses.cases.find((one) => one.id === id);
  const holding = s.organization.entities[1]?.since ?? null;
  const companies: PerformanceBooks[] = [
    ...(holding === null ? [] : [{ entity: 2, business: null, line: null, since: holding }]),
    ...(s.entityBooks?.children ?? []).map((one) => ({ entity: one.id, business: one.scope, line: caseOf(one.scope)?.terms.line ?? null, since: one.since })),
  ];
  if (to < 0) return { why: 'none', since: null, companies };
  const alone = books === 'parent' ? 2 : typeof books === 'number' ? books : null, company = companies.find((one) => one.entity === alone);
  if (alone !== null && (!company || to < company.since)) return { why: 'before', since: company?.since ?? null, companies };
  let report: ReturnType<typeof profitability>;
  try {
    report = profitability(parts, s, { dimension: cut, span, to, ...(typeof books === 'number' ? { entity: books } : { scope: books }) });
  } catch (error) {
    if (error instanceof UntiedError) return { why: 'untied', since: null, companies };
    throw error;
  }
  const { from, totals, health, series, statement } = report, count = to - from + 1;
  const about = describer(parts, s, cut, companies, from, (key) => series.some((h) => h.rows.some((row) => row.driver === key)));
  const brief = ({ month, revenue, pretax, net }: { month: number; revenue: number; pretax: number; net: number }) => ({ month, revenue, pretax, net });
  const rows = health.map((row): PerformanceRow => {
    const { name, monthly } = row, there = monthly.filter(something);
    // A row with an office's work in it is no one business's of its own line.
    const holds = cut === 'line' && (report.offices ?? []).some((one) => one.row === name);
    return { key: name, ...about(name), ...(holds ? { business: null, rank: null } : {}), figures: slim(row), either: { revenue: row.byRevenue, rwa: row.byRwa }, seen: there.length, first: there[0]?.month ?? null, months: monthly.map(brief) };
  }).filter((row) => row.seen > 0 || row.kind === 'business' || row.kind === 'company');
  const last = (kind: PerformanceKind) => (kind === 'eliminated' ? 3 : kind === 'unassigned' ? 2 : kind === 'shared' ? 1 : 0);
  rows.sort((a, b) => last(a.kind) - last(b.kind));
  const bySelf = (kept: readonly { readonly id: number }[]) => [...new Set(kept.map((one) => one.id))];
  const closes = ('dataServices' in report ? report.dataServices : undefined) ?? [];
  const services = bySelf(closes).filter((id) => alone === null || company?.business === id).map((id): ServicesPart => {
    const own = closes.filter((one) => one.id === id), sum = (of: (one: (typeof own)[number]) => number) => own.reduce((n, one) => n + of(one), 0);
    const billed = sum((one) => one.service.revenue), credits = sum((one) => one.service.credits);
    return {
      id, line: caseOf(id)?.terms.line ?? '', billed, credits, clients: billed - credits, direct: sum((one) => one.service.direct), margin: sum((one) => one.service.margin), charge: sum((one) => one.service.charge),
      transactions: sum((one) => one.transactions), accounts: sum((one) => one.accounts) / count,
    };
  });
  const peer = alone === null ? report.peer : null;
  const view: PerformanceView = {
    why: null, companies, from, to, cut, rows, totals: slim(totals),
    months: series.map((h) => brief({ month: h.month, ...contribution(h.rows, 1, null) })),
    statement: statement.income.totals.netIncome,
    coe: totals.coe,
    methods: [...new Set(series.map((h) => h.method))],
    targets: [...new Set(s.management.history.slice(from, to + 1).map((h) => h.target))],
    services,
    offices: report.offices ?? [],
    peer: peer ? { through: peer.through, published: peer.published, count: peer.count, medianRoa: peer.medianRoa } : null,
    roa: 'measures' in statement ? statement.measures.returnOnAssets : null,
    unavailable: report.unavailable,
  };
  return { why: null, view, report };
}
export function performance(parts: EngineParts, s: GameState, request: PerformanceRequest): PerformanceView | PerformanceGap {
  const answer = performanceWith(parts, s, request);
  return answer.why === null ? answer.view : answer;
}
