import { bankConfig, reportsUi, reportsUiFrom, type BankConfig } from '@denovo/config';
import type { Engine, GameState, MonthRef, PerformanceView } from '@denovo/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import * as say from '../src/screens/corporate/report-words';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame, type Played } from './business-games';

/** Reports (Stage 35, G1): the statements of the company and of each company of its group, on games with businesses at work, in a group, closing, and with a share of a tax credit fund. */
const need = <T,>(value: T | null | undefined): T => { if (value === null || value === undefined) throw new Error('missing'); return value; };
const GAMES = ['development', 'group', 'insured', 'fiduciary', 'windingDown', 'licensed'] as const satisfies readonly BusinessGame[];
const SPANS = ['month', 'quarter', 'ytd', 'trailing', 'year'] as const;
const games = new Map<string, Played>();
beforeAll(async () => { for (const name of GAMES) games.set(name, BUSINESS_GAMES[name](await marketAssets(WITH_CLIENTS.has(name)))); }, 110_000);
const nowOf = (s: GameState): MonthRef => ({ year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1, period: s.meta.monthIndex });
const booksOf = (engine: Engine, s: GameState) => need(engine.performance(s, { cut: 'entity', span: 'month', books: 'company' })).companies;
/** Every set of books of a game, each with the statements of every span up to a month. */
function* all(name: string, back = 0) {
  const { engine, game: s } = need(games.get(name)), companies = booksOf(engine, s), to = s.meta.monthIndex - 1 - back, holding = s.organization.entities[1]?.since ?? Infinity;
  const scopes: say.Scope[] = ['company', 'bank', ...(to >= holding ? (['parent', 'consolidated'] as const) : []), ...companies.filter((one) => one.entity > 2 && one.since <= to).map((one) => one.entity)];
  for (const scope of scopes) for (const span of SPANS) {
    const read = (until: number): say.Statements => (typeof scope === 'number' ? say.ofCompany(engine.entityStatements(s, scope, span, until)) : say.ofWhole(engine.statements(s, { scope, span, to: until, shareDate: to })));
    const r = read(to), since = typeof scope === 'number' ? need(companies.find((one) => one.entity === scope)).since : scope === 'parent' || scope === 'consolidated' ? holding : 0;
    yield { engine, s, companies, scope, span, r, b: r.from > since ? read(r.from - 1) : null, tag: `${name} ${String(scope)} ${span}` };
  }
}
const sum = (table: say.ReportTable, column: string) => table.rows.reduce((n, row) => n + Number(row[column] ?? 0), 0), cell = (table: say.ReportTable, line: string, column = 'Current') => need(table.rows.find((row) => row.Line === line))[column];
/** What a table says, but for the codes of the chart and of the forms, which are their own names. */
const said = (tables: readonly say.ReportTable[]) => tables.flatMap((one) => [one.title, ...Object.keys(one.rows[0] ?? {}).filter((key) => key !== 'MDRM'), ...one.rows.flatMap((row) => Object.entries(row).flatMap(([key, value]) => (typeof value === 'string' && key !== 'MDRM' && key !== 'Account' && !/^(RC|RI|HC|HI)\b/.test(value) ? [value] : [])))]);

describe('the statements of each set of books', () => {
  it.each(GAMES)('have a return for each company, and all of them add up to the income tax: %s', (name) => {
    const written = new Set<number>();
    for (const back of [0, 1, 5]) for (const { r, companies, s, tag } of all(name, back)) {
      const [table, ...each] = say.returnTables(r, (entity) => say.entityText(entity, companies, nowOf(s))), { incomeTax } = r.income.totals;
      expect([tag, sum(need(table), 'Income tax'), say.taxSum(r)]).toEqual([tag, incomeTax, incomeTax]);
      expect(sum(need(table), 'Current tax') + sum(need(table), 'Deferred tax') + sum(need(table), 'Tax credit funds')).toBe(incomeTax);
      expect(say.returnsSay(r).join(' ')).toContain('as the income statement of the same books and months has it');
      written.add(sum(need(table), 'Tax credit funds'));
      // Every company has a return for each month it was there.
      for (const { entity } of companies) { const mine = r.returns.filter((one) => one.entity === entity).map((one) => one.period), first = Math.max(r.from, need(companies.find((one) => one.entity === entity)).since); if (mine.length > 0) expect([tag, entity, mine]).toEqual([tag, entity, Array.from({ length: r.to - first + 1 }, (_, i) => first + i)]); }
      expect(each).toHaveLength(2 * new Set(r.returns.map((one) => one.entity)).size);
    }
    // The bank with a share of a homes fund writes its cost off in its tax, and no other does.
    expect([...written].some((n) => n > 0)).toBe(name === 'development');
  });
  it.each(GAMES)('add up line by line, against the period before: %s', (name) => {
    for (const { r, b, tag, scope } of all(name)) {
      const [sheet] = say.balanceTables(r, b), [totals] = say.incomeTables(r, b), [equity, held] = say.equityTables(r, b), [flows] = say.flowTables(r, b), { balance } = r;
      expect([tag, cell(need(sheet), 'Assets')]).toEqual([tag, balance.totalAssets]);
      expect(Number(cell(need(sheet), 'Liabilities')) + Number(cell(need(sheet), 'Equity'))).toBe(balance.totalAssets);
      if (b) expect(cell(need(sheet), 'Assets', 'Previous')).toBe(b.balance.totalAssets);
      expect(cell(need(totals), 'Net income')).toBe(r.income.totals.netIncome);
      for (const column of b ? ['Current', 'Previous'] : ['Current']) {
        const end = Number(cell(need(equity), reportsUi.equity.end as string, column)), at = (line: string) => Number(cell(need(flows), line, column)), { flows: names } = reportsUi;
        expect([tag, column, sum(need(equity), column) - end]).toEqual([tag, column, end]);
        expect(at(names.opening) + at(names.operating) + at(names.investing) + at(names.financing)).toBe(at(names.closing));
        expect([names.netIncome, names.provision, names.depreciation, names.deferred, names.equityMethod, names.gains, names.accruals, names.other].reduce((n, line) => n + at(line), 0)).toBe(at(names.operating));
      }
      expect(cell(need(held), reportsUi.equity.end as string, 'Total')).toBe(balance.totalEquity);
      expect(say.pagesOf(scope).includes('forms')).toBe(typeof scope !== 'number');
    }
  });
  it.each(GAMES)('tell each line’s result, down to the net income of the statement: %s', (name) => {
    let told = 0;
    for (const { engine, s, scope, span, r, tag } of all(name)) {
      const view = engine.performance(s, { cut: 'line', span, books: scope === 'consolidated' ? 'company' : scope, to: r.to });
      expect([tag, view.why]).toEqual([tag, null]);
      if (view.why !== null) continue;
      // The group’s own first months may begin within a span: the page then says so and shows no table.
      if (view.statement !== r.income.totals.netIncome) { expect([scope, view.from < r.from]).toEqual(['consolidated', true]); continue; }
      const [table] = say.lineTables(view as PerformanceView, nowOf(s));
      expect([tag, sum(need(table), 'Net income')]).toEqual([tag, r.income.totals.netIncome]);
      told++;
    }
    expect(told).toBeGreaterThan(9);
  });
  it.each(GAMES)('say everything in words, and nothing in cents: %s', (name) => {
    for (const { r, b, s, companies } of all(name)) {
      const { whole } = r, tables = [...say.balanceTables(r, b), ...say.incomeTables(r, b), ...say.equityTables(r, b), ...say.flowTables(r, b), ...say.returnTables(r, (entity) => say.entityText(entity, companies, nowOf(s)))];
      if (whole) tables.push(...say.supervisionTables(whole, () => 'May 2030'), ...say.formTables(whole), ...say.commonTables(whole, b?.whole ?? null), ...say.measureTables(whole, b?.whole ?? null), ...(whole.schedules ? say.scheduleTables(whole.schedules) : []));
      for (const text of [...said(tables), ...(whole ? [say.formSays(whole, () => 'May 2030') ?? ''] : [])]) expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*|\w\.\w+[A-Za-z]{3}/);
      // Two tables of one name on a page would export over each other.
      expect(new Set(tables.map((one) => one.title)).size).toBe(tables.length);
    }
  });
});

describe('the holding company’s record with its supervisor', () => {
  it('stands beside its schedules in words, for the group and the holding company alone', () => {
    const month = (at: number | null) => `month ${String(at)}`, stands = (r: say.Report, line: string) => cell(need(say.supervisionTables(r, month)[0]), line, 'How it stands');
    const { engine, game: s } = need(games.get('group')), to = s.meta.monthIndex - 1, of = (scope: 'company' | 'bank' | 'parent' | 'consolidated') => engine.statements(s, { scope, span: 'month', to, shareDate: to });
    expect(say.supervisionTables(of('bank'), month)).toEqual([]);
    const own = of('parent'), review = need(own.supervision), { supervision: words } = reportsUi, table = need(say.supervisionTables(own, month)[0]);
    expect(say.supervisionTables(of('consolidated'), month)).toEqual([table]);
    expect(cell(table, words.capacity, 'Amount')).toBe(review.capacity);
    expect(cell(table, words.single, 'Amount')).toBe(review.affiliate.single);
    expect([words.payouts, words.growth, words.order, words.debt, words.liquidity, words.bills].map((line) => stands(own, line))).toEqual(['Not held back', 'Not held back', 'None', 'Within the limit', 'Enough', 'Paid on time']);
    // The same record in trouble says each thing that is wrong.
    const worse = { supervision: { ...review, payoutRestricted: true, restricted: true, order: true, since: 30, due: 42, liquidityShort: true, input: { ...review.input, overdue: true }, debt: { ...review.debt, excessive: true }, affiliate: { ...review.affiliate, breach: true }, request: { need: 5_000_000, due: 36, status: 'settled' } } } as unknown as say.Report;
    expect([words.payouts, words.growth, words.order, words.asked, words.used, words.debt, words.liquidity, words.bills].map((line) => stands(worse, line))).toEqual(['Held back', 'Held back', 'In force since month 30, to be met by month 42', 'Paid, due by month 36', 'Over the limit', 'Over the limit', 'Under the floor asked', 'Past due']);
  });
});

describe('what the lines report beside the accounts', () => {
  it('is there for a line that has it, in its own figures, and not for one that has not', () => {
    const rows = (name: string) => { const r = need([...all(name)].find((one) => one.scope === 'company' && one.span === 'year')).r; return { form: need(need(r.whole).schedules), rows: say.scheduleTables(need(need(r.whole).schedules)).flatMap((one) => one.rows) }; };
    const trust = rows('fiduciary'), community = rows('development'), of = (list: typeof trust.rows, line: string, business: string) => need(list.find((row) => row.Line === line && row.Business === business));
    const { fiduciary, community: funds } = reportsUi.schedules, held = need((trust.form as { fiduciary?: { managed: number; accounts: number; income: number } }).fiduciary);
    expect(held.managed).toBeGreaterThan(0);
    expect(of(trust.rows, fiduciary.items.managed, fiduciary.title)).toMatchObject({ Amount: held.managed, Number: null, When: reportsUi.when.end });
    expect(of(trust.rows, fiduciary.items.accounts, fiduciary.title)).toMatchObject({ Amount: null, Number: Math.round(held.accounts * 10) / 10 });
    expect(of(trust.rows, fiduciary.items.income, fiduciary.title)).toMatchObject({ Amount: held.income, When: reportsUi.when.span });
    expect(of(community.rows, funds.items.funds, funds.title).Amount).toBeGreaterThan(0);
    expect(community.rows.some((row) => row.Business === fiduciary.title)).toBe(false);
    expect(rows('group').rows.filter((row) => row.Business !== reportsUi.schedules.community.title)).toEqual([]);
  });
});

describe('the words of Reports', () => {
  it('take the rates of tax from the config', () => {
    const { tax } = bankConfig, other: BankConfig = { ...bankConfig, tax: { ...tax, federalRate: 0.25, stateRate: 0.045 } };
    expect(reportsUi.notes.returns).toContain('at 21% federal and 6% state tax');
    expect(reportsUiFrom(other).notes.returns).toContain('at 25% federal and 4.5% state tax');
  });
  it('name every entry made straight to equity that the engine has a name for', () => {
    // What the ledgers of these games hold, and any other told in plain words.
    const r = need([...all('group')][0]).r, table = say.equityTables({ ...r, equity: { ...r.equity, rows: [...r.equity.rows.slice(0, -1), { key: 'something.new', amounts: r.equity.accounts.map(() => 0) as never, total: 0 as never }, ...r.equity.rows.slice(-1)] } }, null);
    expect(need(table[0]).rows.map((row) => row.Line)).toContain(reportsUi.equity.other);
  });
});
