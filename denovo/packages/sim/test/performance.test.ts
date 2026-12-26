import { beforeAll, describe, expect, it } from 'vitest';
import type { GameState, PerformanceRequest, PerformanceView } from '../src/index';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { paper } from '../bin/data-services';

/** The parts of the company against its statements, in every cut, scope and span (Stage 35, D1). */
const b = companyBench();
const { engine } = b;
const CUTS = ['line', 'entity', 'segment', 'product', 'channel', 'partner'] as const, SPANS = ['month', 'quarter', 'ytd', 'trailing', 'year'] as const;
const ADDS = {
  interestIncome: 'interestIncome', interestExpense: 'interestExpense', fees: 'noninterestIncome', gains: 'securitiesGains', provision: 'provision', direct: 'noninterestExpense',
  pretax: 'pretaxIncome', tax: 'incomeTax', net: 'netIncome', oci: 'otherComprehensiveIncome',
} as const;
const shown = (s: GameState, request: PerformanceRequest): PerformanceView => {
  const answer = engine.performance(s, request);
  if (answer.why !== null) throw Error(answer.why);
  return answer;
};
const booksOf = (s: GameState, to: number): PerformanceRequest['books'][] => [
  'company', 'bank', ...((s.organization.entities[1]?.since ?? Infinity) <= to ? (['parent'] as const) : []), ...(s.entityBooks?.children ?? []).filter((x) => x.since <= to).map((x) => x.id),
];
/** Holds every cut of these months to the income statement of the same books, and returns how many it tried. */
function hold(s: GameState, to: number) {
  let tried = 0;
  for (const books of booksOf(s, to)) for (const span of SPANS) {
    const { income, from } = typeof books === 'number' ? engine.entityStatements(s, books, span, to) : engine.statements(s, { scope: books, span, to });
    for (const cut of CUTS) {
      const view = shown(s, { cut, span, to, books }), at = [books, span, cut, to].join(' ');
      expect([view.from, view.to, view.statement], at).toEqual([from, to, income.totals.netIncome]);
      const sum = (key: keyof PerformanceView['totals']) => view.rows.reduce((n, row) => n + (row.figures[key] ?? 0), 0);
      for (const [figure, total] of Object.entries(ADDS) as [keyof typeof ADDS, (typeof ADDS)[keyof typeof ADDS]][]) expect([sum(figure), view.totals[figure]], `${at} ${figure}`).toEqual([income.totals[total], income.totals[total]]);
      // What only moves between the parts comes to nothing over all of them, and nothing is left out of the capital.
      expect([sum('ftp'), sum('allocated'), sum('overhead')], at).toEqual([0, 0, 0]);
      expect(sum('capital'), at).toBeCloseTo(view.totals.capital, 4);
      expect(new Set(view.rows.map((row) => row.key)).size, at).toBe(view.rows.length);
      // Each row's own months add up to it, and each month's rows to the month.
      for (const row of view.rows) expect(row.months.reduce((n, month) => n + month.net, 0), `${at} ${row.key}`).toBe(row.figures.net);
      view.months.forEach((month, i) => expect(view.rows.reduce((n, row) => n + need(row.months[i]).net, 0), `${at} month ${String(i)}`).toBe(month.net));
      // Income within the group is taken out in a row of its own, where more than one company's books are read.
      expect(view.rows.filter((row) => row.kind === 'eliminated').length, at).toBe(books === 'company' && booksOf(s, to).length > 2 ? 1 : 0);
      tried++;
    }
  }
  return tried;
}

/** Entered on the terms the game proposes. */
const proposed = (s: GameState, line: string, way: 'partner' | 'build') => ({ id: line, terms: need(engine.launchProposal(s, line, way)).terms, capital: 0 });
let s: GameState;
let swaps = 0, closings = 0, processor = 0, cards = 0, mortgages = 0;
/** The months in which the settlement company was set up and had wound down. */
let opened = 0, closed = 0;
beforeAll(() => {
  s = b.opening();
  [swaps = 0, closings = 0, processor = 0, cards = 0, mortgages = 0] = b.authorize(s, lineOf('swapOffice'), lineOf('settlement'), lineOf('processing'), proposed(s, 'agentCards', 'partner'), proposed(s, 'mortgage', 'build'));
  for (const id of [swaps, closings, processor]) b.form(s, id);
  b.play(s, (15 - (s.meta.monthIndex % 12)) % 12);
  opened = s.meta.monthIndex;
  for (const id of [swaps, closings, processor]) b.open(s, id);
  for (const id of [cards, mortgages]) {
    b.sign(s, b.batch(s, [id, 'commit', b.view(s, id).exposure]));
    b.play(s);
  }
  // The processor takes each bank that asks and that it has room for.
  for (let month = 0; month < 9; month++) {
    const [asked] = s.entityBooks?.dataServices?.[0]?.history.at(-1)?.offers ?? [];
    if (asked) engine.submitDecisions(s, { dataServices: { id: processor, month: s.meta.monthIndex, signs: [paper(asked)] } });
    b.play(s);
  }
  b.wind(s, closings);
  closed = s.meta.monthIndex - 1;
  b.play(s, 3);
}, 120_000);

describe('the parts of the company', () => {
  it('add up to the income statement to the cent, in every cut, scope and span, with a company opened within the span, one closed, and losses', () => {
    const last = s.meta.monthIndex - 1;
    expect(b.view(s, closings).standing.finished).toBe(true);
    for (const to of [0, opened - 1, opened + 1, closed, last]) expect(hold(s, to)).toBeGreaterThan(29);
    const year = shown(s, { cut: 'line', span: 'trailing', books: 'company' });
    expect(year.rows.some((row) => row.figures.net < 0)).toBe(true);
    // The rows say which are the company's businesses, its books, and what is no part's.
    const kinds = Object.fromEntries(year.rows.map((row) => [row.key, row.kind]));
    expect(kinds).toMatchObject({ swapOffice: 'business', settlement: 'business', processing: 'business', agentCards: 'business', consumerDeposits: 'book', alm: 'book', legacy: 'unassigned', shared: 'shared', parent: 'company', eliminations: 'eliminated' });
    // Common costs stand once as the bank paid them and are taken off as they are shared: nothing of them is left.
    expect(need(year.rows.find((row) => row.kind === 'shared')).figures).toMatchObject({ net: 0, pretax: 0 });
    expect(need(year.rows.find((row) => row.kind === 'shared')).figures.direct).toBeGreaterThan(0);
    expect(year.rows.slice(-1).map((row) => row.kind)).toEqual(['eliminated']);
  }, 120_000);

  it('say how many of the months a line was there, and from which', () => {
    const row = (to: number) => need(shown(s, { cut: 'line', span: 'trailing', books: 'company', to }).rows.find((one) => one.key === 'settlement'));
    const early = row(opened + 1);
    expect(early.seen).toBeLessThan(12);
    expect(early.first).toBeGreaterThan(opened - 12);
    expect(early.months).toHaveLength(12);
    // Its average capital is over the whole span, and so is the year its return is reckoned on.
    expect(early.figures.net).toBe(early.months.filter((month) => month.month >= need(early.first)).reduce((n, month) => n + month.net, 0));
  });

  it('show a company’s product with its own result, and what the group counts twice beside it, not in it', () => {
    const products = shown(s, { cut: 'product', span: 'trailing', books: 'company' }), lines = shown(s, { cut: 'line', span: 'trailing', books: 'company' });
    const of = (view: PerformanceView, key: string) => need(view.rows.find((row) => row.key === key));
    expect(of(products, `business.${String(swaps)}`).figures).toEqual(of(lines, 'swapOffice').figures);
    expect(of(products, `business.${String(swaps)}`)).toMatchObject({ kind: 'business', line: 'swapOffice', business: swaps, part: null });
    expect(of(products, `affiliate.${String(processor)}`)).toMatchObject({ kind: 'business', line: 'processing', part: 'affiliate' });
    expect(of(products, 'eliminations').figures.net).toBe(of(lines, 'eliminations').figures.net);
    const companies = shown(s, { cut: 'entity', span: 'trailing', books: 'company' });
    expect(companies.rows.filter((row) => row.kind === 'company').map((row) => row.entity).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(companies.rows.find((row) => row.line === 'settlement')).toMatchObject({ business: closings, since: need(b.child(s, closings)).since });
  });

  it('put home loans with their borrowers where rows are kinds of customer, and by channel where they are channels', () => {
    const month = need(s.management.history.find((h) => h.keys.some((key) => /^1\/mortgage\/[^/]+\/[a-z]+\//.test(key)))).month;
    const channels = shown(s, { cut: 'channel', span: 'month', to: month, books: 'company' });
    expect(channels.rows.filter((row) => row.kind === 'channel').length).toBeGreaterThan(0);
    const people = shown(s, { cut: 'segment', span: 'month', to: month, books: 'company' });
    for (const { key } of channels.rows) if (key !== 'eliminations') expect(people.rows.map((row) => row.key)).not.toContain(key);
    expect(people.rows.find((row) => row.key === 'consumer')?.kind).toBe('segment');
  });

  it('show each outside company’s part as the management accounts have it, and the rest as nobody’s', () => {
    const to = s.meta.monthIndex - 1, view = shown(s, { cut: 'partner', span: 'trailing', books: 'company' }), own = engine.profitability(s, { span: 'trailing' }).partners;
    const partners = view.rows.filter((row) => row.kind === 'partner');
    expect(partners.map((row) => [row.business, row.counterparty, row.figures.net])).toEqual(own.map((one) => [one.id, one.counterparty, one.net]));
    expect(partners.map((row) => row.line)).toContain('agentCards');
    expect(view.rows.filter((row) => row.kind === 'unassigned')).toHaveLength(1);
    expect(view.to).toBe(to);
  });

  it('put what clients pay a processor apart from what the bank charges it: the two are its line’s fees', () => {
    for (const span of ['month', 'trailing'] as const) {
      const view = shown(s, { cut: 'line', span, books: 'company' }), part = need(view.services[0]), line = need(view.rows.find((row) => row.key === 'processing'));
      expect([part.clients > 0, part.charge > 0]).toEqual([true, true]);
      expect(part.clients + part.charge).toBe(line.figures.fees);
      expect(part.margin).toBe(part.clients - part.direct);
    }
    const b2 = shown(s, { cut: 'line', span: 'month', books: need(b.child(s, processor)).id }), child = need(b2.rows[0]);
    expect([need(b2.services[0]).clients, b2.services.length]).toEqual([child.figures.fees, 1]);
    expect(shown(s, { cut: 'line', span: 'month', books: need(b.child(s, swaps)).id }).services).toEqual([]);
  });
});

describe('a span with nothing to show', () => {
  it('says that no month is closed, that a company was not formed yet, or that the rows do not add up', () => {
    expect(engine.performance(b.opening(), { cut: 'line', span: 'month', books: 'company', to: -1 })).toMatchObject({ why: 'none', since: null, companies: [{ entity: 2, business: null, line: null }] });
    const { id, since } = need(b.child(s, processor));
    expect(engine.performance(s, { cut: 'line', span: 'month', books: id, to: since - 1 })).toMatchObject({ why: 'before', since });
    const broken = structuredClone(s), month = need(broken.management.history.at(-2));
    // A dollar more of the first income there is: the pairs are a place in the month's grid of rows and figures, and an amount.
    const width = 21, at = month.data.findIndex((place, i) => i % 2 === 0 && place % width === 0);
    month.data[at + 1] = need(month.data[at + 1]) + 100;
    expect(engine.performance(broken, { cut: 'line', span: 'trailing', books: 'company' })).toMatchObject({ why: 'untied', since: null });
    // The month after it still adds up, and is shown.
    expect(engine.performance(broken, { cut: 'line', span: 'month', books: 'company' }).why).toBeNull();
  });
  it('reads the game and changes nothing of it', () => {
    const hash = engine.hash(s);
    for (const cut of CUTS) shown(s, { cut, span: 'year', books: 'company' });
    expect(engine.hash(s)).toBe(hash);
  });

  it('takes what a processor’s outages gave back off what its clients pay, and off what is left before the bank’s charge', () => {
    const { catalog } = engine, x = structuredClone(s), closes = need(x.entityBooks?.dataServices?.find((desk) => desk.id === processor)).history, month = need(closes.at(-1));
    expect(catalog.config.dataServices.outage.annual).toBeGreaterThan(0);
    const of = (game: GameState) => need(shown(game, { cut: 'line', span: 'month', books: 'company' }).services.find((one) => one.id === processor)), was = of(x);
    month.credit += 12_345;
    const now = of(x);
    expect(now).toEqual({ ...was, credits: was.credits + 12_345, clients: was.clients - 12_345, margin: was.margin - 12_345 });
    expect(now.clients).toBe(now.billed - now.credits);
  });
});
