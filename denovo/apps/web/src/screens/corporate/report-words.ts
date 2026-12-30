/**
 * The tables of Reports (`ui/reports.json`; Stage 35, G1): each statement of the company, of the bank, of its holding company and of
 * each company of the group, as rows with their names, their units and what they add up to. The amounts are the engine's, in cents.
 * Pure, so that each table is held to the income statement by a test.
 */
import { CAPITAL_LINES, CREDIT_LINES, PARENT_LINES, REPORT_AMOUNTS, REPORT_RATIOS, reportsUi, RETURN_LINES, TAX_ASSETS } from '@denovo/config';
import type { EngineApi } from '../../engine/api';
import type { MonthRef, PerformanceBooks, PerformanceView } from '@denovo/sim';
import { nameOf } from '../../names';
import { formatMoneyFull } from '@denovo/ui/format';
import { booksName, exact, rowNames } from '../businesses/performance-words';

const words = reportsUi;
export type Page = keyof typeof words.pages;
export type Span = keyof typeof words.spans;
export type Report = ReturnType<EngineApi['statements']>;
export type EntityReport = ReturnType<EngineApi['entityStatements']>;
/** Whose books: one of the four views of the company, or one company of the group by its number. */
export type Scope = keyof typeof words.scopes | number;

/** What the statements of one company of the group and those of the bank and its holding company have alike. */
export interface Statements {
  readonly from: number;
  readonly to: number;
  readonly balance: Pick<Report['balance'], 'assets' | 'liabilities' | 'equity' | 'totalAssets' | 'totalLiabilities' | 'totalEquity'>;
  readonly income: Report['income'];
  readonly equity: Report['equity'];
  readonly cashFlow: Readonly<Record<'opening' | 'operating' | 'investing' | 'financing' | 'closing', number>> & Pick<Report['cashFlow'], 'detail'>;
  readonly returns: readonly TaxReturn[];
  /** What only the four views have. */
  readonly whole: Report | null;
}
export type TaxReturn = Omit<Report['returns'][number], 'credits'> & { readonly credits?: Report['returns'][number]['credits'] };
export const ofCompany = (r: EntityReport): Statements => ({ ...r, returns: r.rows.map((row) => ({ ...row.tax, period: row.period, entity: r.id, settlement: row.settlement })), whole: null });
export const ofWhole = (r: Report): Statements => ({ ...r, whole: r });

type Cell = string | number | null;
export type Unit = 'money' | 'percent' | 'date' | 'number' | 'text';
export interface ReportTable {
  readonly title: string;
  readonly rows: readonly Readonly<Record<string, Cell>>[];
  readonly units: Readonly<Record<string, Unit>>;
  readonly totals?: readonly string[];
  /** Columns whose headings are longer than most, in px with text at its usual size: the heading, its unit and the arrow of a sort. */
  readonly wide?: Readonly<Record<string, number>>;
}

/** How wide a column of these tables is, in px with text at its usual size: by what it holds, and wider where `wide` says so. */
export const columnWidth = (name: string, kind: Unit, wide: Readonly<Record<string, number>> = {}): number =>
  Math.max(wide[name] ?? 0, name === 'Field' ? 410 : name === 'Value' || name === 'Line' ? 330 : kind === 'text' ? 208 : kind === 'money' ? 175 : kind === 'date' ? 136 : 128);

/** The pages there are for these books. A company of the group files no schedule of a bank and has no shares of the market's. */
export function pagesOf(scope: Scope): Page[] {
  const own: Page[] = ['balance', 'income', 'equity', 'flows', 'returns', 'lines'];
  return typeof scope === 'number' ? own : scope === 'parent' ? [...own, 'common', 'forms', 'metrics'] : [...own, 'businesses', 'common', 'forms', 'metrics'];
}
/** The companies of the group beside the bank and its holding company, by name. */
export const companiesOf = (all: readonly PerformanceBooks[], now: MonthRef) => all.filter((one) => one.entity > 2).map((one) => ({ id: one.entity, since: one.since, name: booksName(one, all, now) }));
export function entityText(entity: number, all: readonly PerformanceBooks[], now: MonthRef): string {
  if (entity === 1) return 'Bank';
  if (entity === 2) return 'Holding company';
  const one = all.find((x) => x.entity === entity);
  return one ? booksName(one, all, now) : 'A company of the group';
}

type Line = Report['balance']['assets'][number];
/** The lines of two periods beside each other: an account that has nothing in either is left out, but never a heading's own sum. */
function beside(title: string, now: readonly Line[], prior: readonly Line[] | null): ReportTable {
  const before = new Map((prior ?? []).map((line) => [line.code, line.amount])), seen = new Set(now.map((line) => line.code));
  // An account of the period before that is no longer there is told too.
  const all = [...now, ...(prior ?? []).filter((line) => !seen.has(line.code)).map((line) => ({ ...line, amount: 0 }))];
  const rows = all.filter((line) => line.depth === 0 || line.amount !== 0 || (before.get(line.code) ?? 0) !== 0);
  return {
    title, units: { Current: 'money', Previous: 'money' },
    rows: rows.map((line) => ({ Line: `${'\u2003'.repeat(line.depth)}${line.name}`, Account: line.leaf ? line.code : null, Current: line.amount, Previous: prior ? (before.get(line.code) ?? 0) : null })),
  };
}
const INCOME = ['interestIncome', 'interestExpense', 'provision', 'noninterestIncome', 'securitiesGains', 'noninterestExpense', 'incomeTax', 'otherComprehensiveIncome'] as const;
const TOTALS: readonly (readonly [keyof Report['income']['totals'], string])[] = [
  ['interestIncome', 'Interest income'], ['interestExpense', 'Interest expense'], ['netInterestIncome', 'Net interest income'], ['provision', 'Provision for credit losses'], ['noninterestIncome', 'Noninterest income'], ['securitiesGains', 'Gains on securities'],
  ['noninterestExpense', 'Noninterest expense'], ['pretaxIncome', 'Income before tax'], ['incomeTax', 'Income tax'], ['netIncome', 'Net income'], ['otherComprehensiveIncome', 'Other comprehensive income'], ['comprehensiveIncome', 'Comprehensive income'],
];
const named = (title: string, rows: readonly { readonly name: string; readonly now: number; readonly was: number | null }[]): ReportTable => ({ title, units: { Current: 'money', Previous: 'money' }, rows: rows.map((row) => ({ Line: row.name, Current: row.now, Previous: row.was })) });

export function balanceTables(r: Statements, b: Statements | null): ReportTable[] {
  const lines = ({ balance: { assets, liabilities, equity } }: Statements) => [...assets, ...liabilities, ...equity];
  return [beside('Balance sheet', lines(r), b && lines(b))];
}
export function incomeTables(r: Statements, b: Statements | null): ReportTable[] {
  const lines = ({ income }: Statements) => INCOME.flatMap((part) => income[part]);
  return [named('Income and OCI', TOTALS.map(([key, name]) => ({ name, now: r.income.totals[key], was: b ? b.income.totals[key] : null }))), beside('Income by account', lines(r), b && lines(b))];
}
const moveName = (key: string): string => words.equity[key] ?? (words.equity.other as string);
export function equityTables(r: Statements, b: Statements | null): ReportTable[] {
  const { accounts, rows } = r.equity, was = new Map<string, number>();
  for (const row of b?.equity.rows ?? []) was.set(moveName(row.key), (was.get(moveName(row.key)) ?? 0) + row.total);
  // Two sources of one name are one line, so that no line stands twice.
  const names = [...new Set([...rows.slice(0, -1), ...(b?.equity.rows.slice(0, -1) ?? []), ...rows.slice(-1)].map((row) => moveName(row.key)))], held = accounts.flatMap((account, i) => (rows.some((row) => row.amounts[i] !== 0) ? [{ ...account, i }] : []));
  const sum = (name: string, f: (row: (typeof rows)[number]) => number) => rows.filter((row) => moveName(row.key) === name).reduce((n, row) => n + f(row), 0);
  return [
    named('Changes in equity', names.map((name) => ({ name, now: sum(name, (row) => row.total), was: b ? (was.get(name) ?? 0) : null }))),
    {
      title: 'Equity by account', units: Object.fromEntries([...held.map((one) => [one.name, 'money'] as const), ['Total', 'money'] as const]),
      rows: names.filter((name) => rows.some((row) => moveName(row.key) === name)).map((name) => ({ Line: name, ...Object.fromEntries(held.map((one) => [one.name, sum(name, (row) => row.amounts[one.i] ?? 0)])), Total: sum(name, (row) => row.total) })),
    },
  ];
}
export function flowTables(r: Statements, b: Statements | null): ReportTable[] {
  const read = ({ cashFlow: { opening, operating, investing, financing, closing, detail }, income }: Statements) => {
    const { adjustments: a, investing: i, financing: f } = detail;
    return {
      opening, netIncome: income.totals.netIncome, provision: a.provision, depreciation: a.depreciation, deferred: a.deferred, equityMethod: a.equityMethod, gains: a.gains, accruals: a.accruals, other: a.other, operating,
      loans: i.loans, securitiesAndPlacements: i.securitiesAndPlacements, premisesAndSoftware: i.premisesAndSoftware, subsidiary: i.subsidiary, investing, deposits: f.deposits, borrowings: f.borrowings, capitalAndDistributions: f.capitalAndDistributions, financing, closing,
    };
  };
  const now = read(r), was = b && read(b);
  return [named('Cash flows', (Object.keys(now) as (keyof typeof now)[]).map((key) => ({ name: words.flows[key], now: now[key], was: was && was[key] })))];
}

/** The part of a return's tax that is the cost of tax credit funds, written off. */
export const fundsOf = (one: TaxReturn): number => one.credits?.amortized ?? 0;
/** Each return by month: what of the income tax is for now, what for later, and what is the cost of tax credit funds. The last column adds up to the income tax. */
export function returnTables(r: Statements, name: (entity: number) => string): ReportTable[] {
  const { returns } = r, entities = [...new Set(returns.map((one) => one.entity))];
  const last = (entity: number) => returns.filter((one) => one.entity === entity).at(-1);
  return [
    {
      title: 'Tax returns', units: { Month: 'date', 'Current tax': 'money', 'Deferred tax': 'money', 'Tax credit funds': 'money', 'Income tax': 'money' }, totals: ['Current tax', 'Deferred tax', 'Tax credit funds', 'Income tax'],
      rows: returns.map((one) => ({ Company: name(one.entity), Month: one.period, 'Current tax': one.current, 'Deferred tax': one.deferred, 'Tax credit funds': fundsOf(one), 'Income tax': one.current + one.deferred + fundsOf(one), 'In reserve': one.reserved ? 'Yes' : 'No' })),
    },
    ...entities.flatMap((entity): ReportTable[] => {
      const one = last(entity);
      if (!one) return [];
      const { federal, state, settlement, credits } = one;
      const get = (side: 'federal' | 'state', key: (typeof RETURN_LINES)[number]) => (key === 'paid' || key === 'refunded' ? settlement[side][key] : (side === 'federal' ? federal : state)[key]);
      return [
        { title: `${name(entity)}, return as it stands`, units: { Federal: 'money', State: 'money' }, rows: RETURN_LINES.map((key) => ({ Line: words.returns[key], Federal: get('federal', key), State: get('state', key) })) },
        {
          title: `${name(entity)}, tax on the balance sheet`, units: { Amount: 'money' },
          rows: [...TAX_ASSETS.map((key) => ({ Line: words.assets[key], Amount: one[key] })), ...(credits ? CREDIT_LINES.map((key) => ({ Line: words.credits[key], Amount: credits[key] })) : [])],
        },
      ];
    }),
  ];
}
export const taxSum = (r: Statements): number => r.returns.reduce((n, one) => n + one.current + one.deferred + fundsOf(one), 0);
export const returnsSay = (r: Statements): string[] => [words.notes.returns, words.notes.sums.replace('{tax}', exact(r.income.totals.incomeTax)), ...(r.returns.some((one) => fundsOf(one) !== 0) ? [words.notes.funds] : [words.notes.noFunds])];

export function lineTables(view: PerformanceView, now: MonthRef): ReportTable[] {
  const names = rowNames(view, now), MONEY = { 'Net income': 'net', Revenue: 'revenue', 'Direct costs': 'direct', 'Shared costs': 'allocated', Overhead: 'overhead', Provision: 'provision', 'Before tax': 'pretax', Tax: 'tax' } as const;
  return [{
    title: 'Line results', units: Object.fromEntries(Object.keys(MONEY).map((key) => [key, 'money'])), totals: Object.keys(MONEY),
    rows: view.rows.map((row, i) => ({ Line: names[i] ?? '', ...Object.fromEntries(Object.entries(MONEY).map(([header, key]) => [header, row.figures[key]])) })),
  }];
}

type Forms = NonNullable<Report['schedules']>;
type Group = keyof typeof words.schedules;
/** Stocks stand at the end of the period, and flows over it. */
const FLOWS: Readonly<Record<Group, readonly string[]>> = { fiduciary: ['income'], wealth: ['advisory', 'networking'], community: ['chargedOff', 'recovered', 'provision'], servicing: [], insurance: ['income', 'annuities'] };
const COUNTS = ['accounts', 'participants'];
/** What the lines report beside the accounts: whose assets they look after, what they hold, what they were paid. A line that was nowhere has no rows. */
export function scheduleTables(form: Forms): ReportTable[] {
  const at = (line: string) => form.lines.find((one) => one.line.endsWith(line))?.amount ?? 0, commissions = { income: at(' 5.d.(5)'), annuities: at(' 5.d.(3)') };
  const has: Readonly<Partial<Record<Group, object | undefined>>> = {
    fiduciary: 'fiduciary' in form ? form.fiduciary : undefined, wealth: 'wealth' in form ? form.wealth : undefined, community: 'community' in form ? form.community : undefined,
    servicing: form.servicing.rights > 0 ? form.servicing : undefined, insurance: commissions.income || commissions.annuities ? commissions : undefined,
  };
  const rows = (Object.keys(words.schedules) as Group[]).flatMap((group) => {
    const values = has[group] as Readonly<Record<string, number>> | undefined, { title, items } = words.schedules[group];
    return values ? Object.entries(items).map(([key, name]) => { const count = COUNTS.includes(key), value = values[key] ?? 0; return { Business: title, Line: name, When: words.when[FLOWS[group].includes(key) ? 'span' : 'end'], Amount: count ? null : value, Number: count ? Math.round(value * 10) / 10 : null }; }) : [];
  });
  return rows.length > 0 ? [{ title: 'Schedules of the businesses', units: { Amount: 'money', Number: 'number' }, rows }] : [];
}

const formName = (form: string) => words.forms[form === 'y9c' ? 'y9c' : 'callReport'];
export const formSays = (r: Report, at: (month: number) => string): string | null => {
  const form = r.filed ?? r.schedules;
  return form ? `${formName(form.form)}. ${r.filed ? words.notes.filed : words.notes.managed}, ${form.from === form.to ? '' : `${at(form.from)} to `}${at(form.to)}.` : null;
};
/** What the companies carry as loans, or hold against them, that no schedule has. Null where all of it is counted. */
export const uncountedSays = (r: Report): string | null => {
  const form = r.filed ?? r.schedules, left = form && 'uncounted' in form ? form.uncounted : undefined;
  return left ? words.notes.uncounted.replace('{loans}', formatMoneyFull(left.loans / 100)).replace('{allowance}', formatMoneyFull(left.allowance / 100)) : null;
};
export function formTables(r: Report): ReportTable[] {
  const form = r.filed ?? r.schedules, { parent, parentFiled } = r;
  const RATIOS = ['doubleLeverage', 'debtToEquity'];
  const tables: ReportTable[] = [];
  if (form) {
    const behind = new Map<string, string[]>();
    for (const one of form.detail) behind.set(one.line, [...(behind.get(one.line) ?? []), one.name]);
    tables.push(
      { title: 'Regulatory lines', units: { Amount: 'money' }, rows: form.lines.map((one) => ({ Line: one.line, Amount: one.amount, 'Balances in it': behind.get(one.line)?.join(', ') ?? null, MDRM: one.mdrm.join(', ') })) },
      {
        title: 'Capital', units: { Bank: 'money', Group: 'money', 'Bank ratio': 'percent', 'Group ratio': 'percent' },
        rows: CAPITAL_LINES.map((key) => { const ratio = key.endsWith('Ratio'), own = form.bankCapital[key], held = form.holdingCapital?.[key] ?? null; return { Line: words.capital[key], Bank: ratio ? null : own, 'Bank ratio': ratio ? own : null, ...(form.holdingCapital ? { Group: ratio ? null : held, 'Group ratio': ratio ? held : null } : {}) }; }),
      },
      {
        title: 'Credit by product', units: { 'One payment behind': 'money', 'Two behind': 'money', 'Three or more': 'money', Nonaccrual: 'money', 'Charged off': 'money', Recovered: 'money', Provision: 'money', Allowance: 'money' }, totals: ['One payment behind', 'Two behind', 'Three or more', 'Nonaccrual', 'Charged off', 'Recovered', 'Provision', 'Allowance'],
        rows: form.credit.filter((one) => [one.days30, one.days60, one.days90, one.nonaccrual, one.chargedOff, one.recovered, one.provision, one.allowance].some((n) => n !== 0)).map((one) => ({ Product: nameOf(one.id), 'One payment behind': one.days30, 'Two behind': one.days60, 'Three or more': one.days90, Nonaccrual: one.nonaccrual, 'Charged off': one.chargedOff, Recovered: one.recovered, Provision: one.provision, Allowance: one.allowance })),
      },
    );
  }
  if (parent) tables.push({
    title: 'Schedule of the holding company', units: { Amount: 'money', Ratio: 'percent', 'Since January': 'money', 'Ratio since January': 'percent' },
    rows: PARENT_LINES.map((key) => { const ratio = RATIOS.includes(key); return { Line: words.parentLines[key], Amount: ratio ? null : parent[key], Ratio: ratio ? parent[key] : null, ...(parentFiled ? { 'Since January': ratio ? null : parentFiled[key], 'Ratio since January': ratio ? parentFiled[key] : null } : {}) }; }),
  });
  return tables;
}
/** The holding company's record with the Federal Reserve at the end of the period, in words: what is held back and why, what was asked of it, and the limits it stands within. */
export function supervisionTables(r: Pick<Report, 'supervision'>, at: (month: number | null) => string): ReportTable[] {
  const s = r.supervision, say = words.supervision;
  if (!s) return [];
  const line = (name: string, amount: number | null, stands: string | null = null) => ({ Line: name, Amount: amount, 'How it stands': stands });
  const { request, affiliate, debt } = s;
  return [{
    title: say.title, units: { Amount: 'money' },
    rows: [
      line(say.payouts, null, s.payoutRestricted ? say.held : say.free),
      line(say.growth, null, s.restricted ? say.held : say.free),
      line(say.order, null, s.order ? say.since.replace('{month}', at(s.since)).replace('{due}', at(s.due)) : say.none),
      line(say.asked, request?.need ?? null, request ? say.until.replace('{status}', say[request.status === 'settled' ? 'done' : request.status]).replace('{due}', at(request.due)) : say.none),
      line(say.settled, s.settled),
      line(say.capacity, s.capacity),
      line(say.single, affiliate.single),
      line(say.aggregate, affiliate.aggregate),
      line(say.used, affiliate.all, affiliate.breach ? say.over : say.within),
      line(say.debt, debt.debt, debt.excessive ? say.over : debt.late ? say.late : say.within),
      line(say.liquidity, null, s.liquidityShort ? say.short : say.enough),
      line(say.bills, null, s.input.overdue ? say.overdue : say.paid),
    ],
  }];
}
export function commonTables(r: Report, b: Report | null): ReportTable[] {
  return [{
    title: 'Per share', units: { Through: 'date', 'Net income for common stock': 'money', 'Preferred dividends': 'money', 'Average shares': 'number', 'Earnings per share': 'money', 'Tangible book value per share': 'money', 'Dividends per share': 'money', 'Dividends declared': 'money', 'Dividends paid': 'money', 'Paid out of earnings': 'percent', 'Kept in the company': 'money' },
    rows: [r, ...(b ? [b] : [])].map((x) => ({
      Through: x.to, 'Net income for common stock': x.availableToCommon, 'Preferred dividends': x.preferred, 'Average shares': x.common.weighted, 'Earnings per share': x.common.eps, 'Tangible book value per share': x.common.tbvps, 'Dividends per share': x.distributions.dps,
      'Dividends declared': x.distributions.declared, 'Dividends paid': x.distributions.paid, 'Paid out of earnings': x.distributions.payout, 'Kept in the company': x.distributions.retained,
    })),
  }];
}
export function measureTables({ measures: now }: Report, before: Report | null): ReportTable[] {
  const was = before?.measures ?? null;
  return [
    { title: 'Performance measures', units: { Current: 'percent', Previous: 'percent' }, rows: REPORT_RATIOS.map((key) => ({ Line: words.measures[key], Current: now[key] ?? null, Previous: was?.[key] ?? null })) },
    named('Averages and losses', REPORT_AMOUNTS.map((key) => ({ name: words.measures[key], now: now[key], was: was && was[key] }))),
  ];
}
