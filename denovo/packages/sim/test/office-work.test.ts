import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { exposure } from '../src/businesses/powers';
import type { GameState, OfficeWork, PerformanceRequest, PerformanceRow, PerformanceView } from '../src/index';
import { companyBench, lineOf, need, type Line } from '../bin/company-lines';

/**
 * The holding company's mortgage office (12 §1; STATUS item 157): the bank makes, funds and sells the loans it finds, so its people, fees
 * and gains stand in the bank's row of mortgage banking. They are told as the office's own from its months, once, and move no total. On an
 * invented bank whose first mortgage business is the office and whose second, after that has wound down, is a desk of its own.
 */
const b = companyBench(), { engine } = b, office = lineOf('mortgageOffice');
const desk: Line = { id: 'mortgage', terms: { ...office.terms, line: 'mortgage' }, capital: 0 };
const told = (s: GameState, request: Partial<PerformanceRequest> = {}): PerformanceView => {
  const view = engine.performance(s, { cut: 'line', span: 'trailing', books: 'company', ...request });
  if (view.why !== null) throw Error(view.why);
  return view;
};
const rowOf = (view: { readonly rows: readonly PerformanceRow[] }, key: string) => need(view.rows.find((one) => one.key === key));
const brings = ({ fees, interest, direct }: OfficeWork) => [fees, interest, direct];
const inRow = ({ figures: f }: PerformanceRow) => [f.fees, f.interestIncome, f.direct];
const sell = { modes: { mortgageSales: 'manual' }, loanSales: { mortgageShare: { res_1st_fixed30: 1 } } } as const;

const s = b.opening(), [first = 0] = b.authorize(s, office);
b.form(s, first);
b.open(s, first);
const paid = s.meta.monthIndex - 1;
b.sign(s, sell);
b.play(s, 9);
const working = engine.save(s);
b.wind(s, first);
const [second = 0] = b.authorize(s, desk);
b.sign(s, b.batch(s, [second, 'commit', exposure(b.caseOf(s, second).terms.route)]));
b.play(s);
/** The month the bank's own desk is paid for: the office's last months and that opening are within one year. */
const both = engine.save(s);

describe('the work of the holding company’s mortgage office', () => {
  it('is the bank’s row to the cent in each month and over the year, by the office’s own records, and earns there', () => {
    const at = engine.load(working), last = at.meta.monthIndex - 1;
    for (let to = paid + 1; to <= last; to++) {
      const view = told(at, { span: 'month', to }), [work, ...more] = view.offices, row = rowOf(view, 'mortgage');
      expect(more).toEqual([]);
      expect(work).toMatchObject({ id: first, entity: b.child(at, first).id, line: 'mortgageOffice', row: 'mortgage', months: 1, others: [] });
      expect([to, ...brings(need(work))]).toEqual([to, ...inRow(row)]);
      // Nothing else of a mortgage business's own kind is in the row: what is left out here is the price of money and the common costs.
      expect(need(work).left + row.figures.ftp - row.figures.allocated - row.figures.overhead).toBe(row.figures.pretax);
    }
    const year = told(at), [work] = year.offices;
    expect(brings(need(work))).toEqual(inRow(rowOf(year, 'mortgage')));
    expect(need(work).months).toBe(last - paid);
    expect(Math.min(need(work).fees, need(work).interest, need(work).direct)).toBeGreaterThan(0);
    // The desk's journal at the bank says the same of its costs, and the office's own ledger has none of them after its setup.
    const own = b.child(at, first).ledger.journal.filter((entry) => entry.period > paid);
    expect(own.flatMap((entry) => entry.lines).filter((line) => /^[4-8]/.test(need(b.c.chart.leaves[line.account]).code))).toEqual([]);
  });
  it('is counted once: the rows and the totals are the statement’s, the office’s own row has its setup alone, and no order of the lines moves', () => {
    const at = engine.load(working), year = told(at), own = rowOf(year, 'mortgageOffice');
    expect(year.rows.reduce((sum, row) => sum + row.figures.net, 0)).toBe(engine.statements(at, { span: 'trailing', scope: 'company' }).income.totals.netIncome);
    expect(year.totals.net).toBe(year.statement);
    expect(told(at, { span: 'month' }).rows.find((row) => row.key === 'mortgageOffice')?.figures).toMatchObject({ fees: 0, interestIncome: 0, direct: 0, pretax: 0, net: 0 });
    expect(own.months.filter((month) => month.pretax !== 0).map((month) => month.month)).toEqual([paid].filter((month) => month >= year.from));
    const health = engine.businessHealth(at, 'trailing');
    if (health.why !== null) throw Error(health.why);
    expect(health.offices).toEqual(year.offices);
    expect(health.totals).toMatchObject({ pretax: year.totals.pretax, net: year.totals.net });
    expect(health.rows.map((row) => [row.key, row.figures.pretax])).toEqual(year.rows.map((row) => [row.key, row.figures.pretax]));
  });
  it('is told in the books that have it and in the office’s own, and in no others; its row at the bank is no one business’s', () => {
    const at = engine.load(working), { entity } = need(told(at).offices[0]);
    for (const [books, has] of [['company', 1], ['bank', 1], [entity, 1], ['parent', 0]] as const) expect([books, told(at, { books }).offices.length]).toEqual([books, has]);
    for (const cut of ['entity', 'product', 'segment', 'channel'] as const) expect(told(at, { cut }).offices).toEqual(told(at).offices);
    expect(rowOf(told(at), 'mortgage')).toMatchObject({ business: null, rank: null });
    expect(rowOf(told(at), 'mortgageOffice')).toMatchObject({ business: first, rank: 1 });
    expect(engine.lineResults(at).find((one) => one.line === 'mortgageOffice')?.within).toBe('mortgage');
  });
  it('is told apart from the bank’s own desk where a year has both, by the records of each', () => {
    const at = engine.load(both), view = told(at), work = need(view.offices[0]), row = rowOf(view, 'mortgage'), opening = exposure(b.caseOf(at, second).terms.route);
    expect(view.offices).toHaveLength(1);
    expect(work).toMatchObject({ id: first, others: [{ id: second, line: 'mortgage' }] });
    expect(work.months).toBeGreaterThan(0);
    expect(opening).toBeGreaterThan(0);
    expect(inRow(row)).toEqual([work.fees, work.interest, work.direct + opening]);
    expect(row.business).toBeNull();
    // A year on nothing of the office is left in the row: it is the desk's, and no office is told of.
    b.play(at, 12);
    const later = told(at);
    expect(later.offices).toEqual([]);
    expect(rowOf(later, 'mortgage')).toMatchObject({ business: second, rank: 1 });
    expect(engine.profitability(at, { span: 'trailing' })).not.toHaveProperty('offices');
    expect(engine.lineResults(at).every((one) => one.within === undefined)).toBe(true);
  });
  it('is the row to the cent too where loans are written down, hedges lose and Ginnie Mae’s come back, and is in no other company’s books', () => {
    const homes = { ...bankConfig, standin: { ...bankConfig.standin, loans: { ...bankConfig.standin.loans, annualDemandShareOfDeposits: { res_fha_va: 0.1 } } } };
    const g = companyBench(homes), at = g.opening(), ginnie: Line = { ...office, terms: { ...office.terms, mortgage: { product: 'res_fha_va', agency: 'ginnie', rural: false } } };
    g.sign(at, { approvals: ['fhaVaLender'] });
    g.play(at, 6);
    at.supervision.ratings.fill(1);
    at.supervision.nextExam = 999;
    at.supervision.reportDue = -1;
    const [id = 0, closings = 0] = g.authorize(at, ginnie, lineOf('settlement'));
    g.form(at, closings);
    g.form(at, id);
    g.open(at, id);
    g.sign(at, { modes: { mortgageSales: 'manual' }, mortgageForwardShare: 0, loanOffered: { res_fha_va: true }, loanSales: { mortgageShare: { res_fha_va: 1 } } });
    g.sign(at, { mortgage: { id, month: at.meta.monthIndex, policy: { channel: 'retail', execution: 'ginnie', hedge: 0.5, limit: 640_000_000, processors: 2 } } });
    g.play(at, 7);
    // Rates move under it: the loans that wait for a buyer are written down, and the hedge gains and then loses.
    for (const up of [0.02, 0.01, -0.01]) {
      at.rates = { ...at.rates, mortgage30y: at.rates.mortgage30y + up };
      g.play(at);
    }
    g.play(at, 2);
    const months = need(at.mortgages?.[0]).history, view = (request: Partial<PerformanceRequest>) => {
      const answer = g.engine.performance(at, { cut: 'line', span: 'month', books: 'company', ...request });
      if (answer.why !== null) throw Error(answer.why);
      return answer;
    };
    expect([months.some((h) => h.marked > 0), months.some((h) => h.loss > 0), months.some((h) => h.tba < 0), months.some((h) => h.tba > 0)]).toEqual([true, true, true, true]);
    for (const { month } of months) {
      const told = view({ to: month });
      if (told.offices[0]) expect([month, ...brings(told.offices[0])]).toEqual([month, ...inRow(rowOf(told, 'mortgage'))]);
      else expect([month, ...inRow(rowOf(told, 'mortgage'))]).toEqual([month, 0, 0, 0]);
    }
    expect(view({ span: 'trailing', books: g.child(at, id).id }).offices).toHaveLength(1);
    expect(view({ span: 'trailing', books: g.child(at, closings).id }).offices).toEqual([]);
  });
});
