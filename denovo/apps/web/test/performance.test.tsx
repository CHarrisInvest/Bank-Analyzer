import { businessesUi, performanceUi } from '@denovo/config';
import type { Engine, EngineAssets, GameState, MonthRef, PerformanceCut, PerformanceFigures, PerformanceKind, PerformanceRequest, PerformanceSpan, PerformanceView } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { besideText } from '../src/components/BusinessEffect';
import { Beside, columnsOf, FIRST_VIEW, PartDetail, ServicesApart } from '../src/screens/businesses/Performance';
import { booksName, figureLines, gapText, kindText, methodText, missingText, periodText, pointsText, priceText, returnText, rowName, rowNames, seenText, unavailableText } from '../src/screens/businesses/performance-words';
import { BUSINESS_GAMES, marketAssets, type BusinessGame } from './business-games';

const CUTS = Object.keys(performanceUi.cuts) as PerformanceCut[], SPANS = Object.keys(performanceUi.spans) as PerformanceSpan[];
/** What a player must never read: a code name, a key, a blank left in a sentence, a mark the copy rules ban, a figure of nothing. */
const CODE = /[·→_{}]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*|\b(business|affiliate|partner)\.\d/;
const text = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();
const monthOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((s.meta.monthIndex + 6) / 12), monthOfYear: ((s.meta.monthIndex + 6) % 12) + 1 });
const need = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
};

let assets: EngineAssets;
const games: { readonly name: BusinessGame; readonly engine: Engine; readonly game: GameState }[] = [];
const seen = new Set<PerformanceKind>();
beforeAll(async () => {
  assets = await marketAssets();
  for (const name of Object.keys(BUSINESS_GAMES) as BusinessGame[]) games.push({ name, ...BUSINESS_GAMES[name](assets) });
}, 120_000);
const shown = (engine: Engine, game: GameState, request: Partial<PerformanceRequest>): PerformanceView => {
  const answer = engine.performance(game, { cut: 'line', span: 'month', books: 'company', ...request });
  if (answer.why !== null) throw new Error(answer.why);
  return answer;
};
const played = (name: BusinessGame) => need(games.find((one) => one.name === name));

describe('the parts of the company as the screen has them', () => {
  it.each(Object.keys(BUSINESS_GAMES) as BusinessGame[])('add up to the statement in every cut, scope and period, each part under a name of its own: %s', (name) => {
    const { engine, game } = played(name), now = monthOf(game), companies = shown(engine, game, {}).companies.map((one) => (one.entity === 2 ? ('parent' as const) : one.entity));
    for (const books of ['company', 'bank', ...companies] as const) for (const span of SPANS) for (const cut of CUTS) {
      const view = shown(engine, game, { books, span, cut }), at = [books, span, cut].join(' ');
      expect(view.rows.reduce((sum, row) => sum + row.figures.net, 0), at).toBe(view.statement);
      const names = rowNames(view, now);
      for (const one of names) expect(one, at).not.toMatch(CODE);
      expect(names, at).not.toContain(performanceUi.unknown);
      expect(new Set(names).size, `${at}: ${names.join(', ')}`).toBe(names.length);
      for (const row of view.rows) {
        seen.add(row.kind);
        expect(kindText(row, cut)).not.toMatch(CODE);
        const said = figureLines(row.figures, view).map((line) => `${line.label} ${line.value} ${line.how} ${line.inputs ?? ''}`).join(' ');
        expect(`${said} ${seenText(row, view, now) ?? ''}`, `${at} ${row.key}`).not.toMatch(CODE);
      }
      expect(periodText(view, span, now)).not.toMatch(CODE);
      expect(unavailableText(view.unavailable)).toHaveLength(view.unavailable.length);
    }
  }, 60_000);
  it('were of every kind there is', () => {
    expect([...seen].sort()).toEqual((Object.keys(performanceUi.kinds) as PerformanceKind[]).sort());
  });

  it('names a channel, a borrower, a depositor and each side of a business', () => {
    const { engine, game } = played('processing'), view = shown(engine, game, { cut: 'product', span: 'trailing' }), now = monthOf(game);
    const row = need(view.rows[0]), name = (part: Partial<typeof row>) => rowName({ ...row, line: null, business: null, part: null, ...part }, view, now);
    expect(name({ kind: 'channel', key: 'broker' })).toBe('Brokers');
    expect(name({ kind: 'segment', key: 'municipal' })).toBe('Public bodies, loans');
    expect(name({ kind: 'segment', key: 'consumerTime' })).toBe('Households, certificates');
    expect(name({ kind: 'business', key: 'referrals.4', line: 'ria', part: 'referrals' })).toBe(`${businessesUi.lines.ria?.name ?? ''}, customers sent to it`);
    expect(name({ kind: 'business', key: 'filing.4', line: 'brokerDealer', part: 'filing' })).toBe('Broker-dealer, its filing');
    // What nobody foresaw is told plainly, never by its key.
    for (const kind of ['product', 'segment', 'channel', 'unassigned'] as const) expect(name({ kind, key: 'newThing_1' })).toBe(performanceUi.unknown);
    expect(view.rows.map((one) => rowName(one, view, now))).toEqual(expect.arrayContaining(['Processing for other banks', 'Processing for other banks, the bank’s side', 'Common costs, by people', 'Debit cards and cash machines']));
  });

  it('tells a business from one of the same line that was closed before it', () => {
    const { engine, game } = played('processing'), view = shown(engine, game, { cut: 'product' }), now = monthOf(game);
    const own = need(view.rows.find((row) => row.kind === 'business' && row.part === null)), rows = [{ ...own, key: 'business.9', business: 9, rank: 2 }, own];
    const name = rowName(own, view, now);
    expect(rowNames({ ...view, rows }, now)).toEqual([`Second: ${name}`, `First: ${name}`]);
    expect([own.rank, rowNames({ ...view, rows: [own] }, now)]).toEqual([1, [name]]);
    // The first gone from the period, the second and the third keep their places.
    expect(rowNames({ ...view, rows: [{ ...own, business: 12, rank: 4 }, { ...own, business: 9, rank: 2 }] }, now)).toEqual([`Number 4: ${name}`, `Second: ${name}`]);
  });

  it('tells two companies of one line apart by when they were formed', () => {
    const now: MonthRef = { period: 40, year: 2029, monthOfYear: 11 }, one = { entity: 3, business: 1, line: 'swapOffice', since: 6 }, two = { ...one, entity: 4, business: 2, since: 24 };
    expect(booksName(one, [one], now)).toBe('Swap company of the bank');
    expect(booksName(two, [one, two], now)).toBe('Swap company of the bank, formed in July 2028');
  });

  it('says how long the period is, and why it is short', () => {
    const now: MonthRef = { period: 17, year: 2027, monthOfYear: 12 };
    const said = (from: number, to: number, span: PerformanceSpan) => periodText({ from, to }, span, now);
    expect(said(16, 16, 'month')).toBe('November 2027.');
    expect(said(15, 16, 'quarter')).toBe('October 2027 to November 2027, 2 months: the quarter is not over by then.');
    expect(said(6, 16, 'ytd')).toBe('January 2027 to November 2027, 11 months.');
    expect(said(5, 16, 'trailing')).toBe('December 2026 to November 2027, 12 months.');
    expect(said(0, 4, 'trailing')).toBe('July 2026 to November 2026, 5 months: there are no earlier months.');
    expect(said(0, 4, 'year')).toBe('July 2026 to November 2026, 5 months: the year is not over by then, and there are no earlier months.');
    expect(said(0, 5, 'year')).toBe('July 2026 to December 2026, 6 months: there are no earlier months.');
  });

  it('says how long a line was there within the period, and of one with nothing that it has nothing', () => {
    const { engine, game } = played('processing'), view = shown(engine, game, { span: 'trailing' }), now = monthOf(game);
    const closed = need(view.rows.find((row) => row.key === 'settlement'));
    expect(closed.seen).toBeLessThan(12);
    expect(seenText(closed, view, now)).toMatch(/^It is on the books in \d+ of these 12 months, from [A-Z][a-z]+ 20\d\d\. Its capital and balances are averaged over all 12\.$/);
    expect(seenText({ seen: 0, first: null }, view, now)).toBe('It has nothing on its books in these months.');
    expect(seenText({ seen: 12, first: view.from }, view, now)).toBeNull();
  });
});

describe('a figure that is missing', () => {
  it('has a word for why: no capital, only what is held for mishaps, no value put on the company, no balance, nothing counted', () => {
    const { missing } = performanceUi, none = { raroc: null, capital: 0 };
    expect(missingText('roe', none)).toBe(missing.noCapital);
    expect(missingText('roe', { raroc: 1, capital: 5 })).toBe(missing.mishaps);
    expect([missingText('raroc', none), missingText('spread', none), missingText('spread', { raroc: 0.1, capital: 5 })]).toEqual([missing.noCapital, missing.noCapital, missing.noCoe]);
    expect([missingText('realizedRate', none), missingText('price', none)]).toEqual([missing.noBalance, missing.noCount]);
  });
  it('is never a dash or a blank, in the table, in its total and in the file', () => {
    const { engine, game } = played('desks'), view = shown(engine, game, {}), now = monthOf(game), columns = columnsOf({ ...view, coe: null });
    const rows = view.rows.map((row) => ({ ...row, figures: { ...row.figures, spread: null }, name: rowName(row, view, now) }));
    for (const column of columns) {
      for (const row of rows) {
        const value = column.value(row), out = column.exportValue ? column.exportValue(row) : value;
        expect([column.id, out === null || out === '']).toEqual([column.id, false]);
        expect(column.render ? text(column.render(row)) : (column.format?.(value) ?? String(value)), column.id).not.toMatch(/^(—|)$|NaN|null/);
      }
      if (typeof column.total === 'function') {
        expect(column.total(rows)).toEqual(view.totals[column.id as keyof PerformanceFigures]);
        expect(column.format?.(column.total(rows.slice(1)))).toBe(performanceUi.missing.partial);
      }
    }
    // Every column the first view leaves out is there to be shown.
    for (const id of FIRST_VIEW.hidden) expect(columns.map((column) => column.id)).toContain(id);
  });
  it('is told of a whole period in a sentence', () => {
    const now: MonthRef = { period: 40, year: 2029, monthOfYear: 11 };
    expect(gapText({ why: 'before', since: 24, companies: [] }, now)).toBe('This company was formed in July 2028. Choose that month or a later one.');
    expect(gapText({ why: 'before', since: null, companies: [] }, now)).toBe(performanceUi.gaps.noParent);
    expect(gapText({ why: 'untied', since: null, companies: [] }, now)).toContain('no figure of them is shown');
    expect(gapText({ why: 'none', since: null, companies: [] }, now)).toBe(performanceUi.gaps.none);
  });
});

describe('how a figure is reckoned', () => {
  it('writes out the amounts that went into it, and they come to it', () => {
    const { engine, game } = played('desks'), view = shown(engine, game, { span: 'ytd' }), f = view.totals;
    const line = (id: string) => need(figureLines(f, view).find((one) => one.id === id));
    const amounts = (said: string | null) => [...(said ?? '').matchAll(/(−?)\$([\d,]+\.\d\d)/g)].map(([, sign, digits]) => Math.round(Number((digits ?? '').replace(/,/g, '')) * 100) * (sign ? -1 : 1));
    const [earned = 0, paid = 0, ...more] = amounts(line('revenue').inputs);
    expect(earned - paid + more.reduce((sum, value) => sum + value, 0)).toBe(f.revenue);
    const [revenue = 0, ...costs] = amounts(line('pretax').inputs);
    expect(revenue - costs.reduce((sum, value) => sum + value, 0)).toBe(f.pretax);
    const [pretax = 0, tax = 0] = amounts(line('net').inputs);
    expect(pretax - tax).toBe(f.net);
    const months = view.to - view.from + 1, [net = 0, capital = 1] = amounts(line('raroc').inputs);
    expect((net * 12) / months / capital).toBeCloseTo(need(f.raroc), 4);
    expect(line('raroc').inputs).toContain(`over ${String(months)} months, as a year`);
    expect(line('capital').how).toContain('10.5%');
    expect(line('spread').inputs).toMatch(/% less \d+\.\d%\.$/);
  });
  it('tells what clients pay a processor apart from the bank’s charge, which its line’s fees hold together', () => {
    const { engine, game } = played('processing'), view = shown(engine, game, {}), part = need(view.services[0]), row = need(view.rows.find((one) => one.key === 'processing'));
    expect(part.clients).toBeGreaterThan(0);
    const said = text(<ServicesApart parts={view.services} whole />);
    for (const cents of [part.clients, part.charge, row.figures.fees]) expect(said).toContain((cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }));
    expect(said).toContain(priceText(part.clients / part.transactions));
    expect(need(row.figures.price)).toBeGreaterThan(part.clients / part.transactions);
    expect(figureLines(row.figures, view).find((line) => line.id === 'price')?.inputs).toContain(performanceUi.services.price);
    expect(figureLines(need(view.rows.find((one) => one.key === 'consumerDeposits')).figures, view).find((line) => line.id === 'price')?.inputs).not.toContain(performanceUi.services.price);
    // In the books of one side alone no row holds both.
    expect(text(<ServicesApart parts={view.services} whole={false} />)).not.toContain('Fees of its line');
  });
  it('says which way overhead was shared', () => {
    expect([methodText(['revenue']), methodText(['rwa']), methodText(['revenue', 'rwa'])]).toEqual([performanceUi.methods.revenue, performanceUi.methods.rwa, performanceUi.methods.both]);
  });
  it('caps a return on next to no capital in the list, and gives small prices to the hundredth of a cent', () => {
    expect([returnText(-461.4), returnText(12), returnText(0.128), returnText(-0.03, pointsText)]).toEqual(['Under −1,000%', 'Over 1,000%', '12.8%', '−3.0 points']);
    expect([priceText(17.2), priceText(139), priceText(-5), pointsText(0.0123)]).toEqual(['$0.1720', '$1.39', '−$0.0500', '+1.2 points']);
  });
});

describe('the rest of the page', () => {
  it('compares whole banks alone, and says why there is nothing to compare', () => {
    const now: MonthRef = { period: 40, year: 2029, monthOfYear: 11 }, base = { roa: 0.0051, unavailable: [], companies: [], alone: false };
    const { peers } = performanceUi;
    const with_ = text(<Beside now={now} view={{ ...base, peer: { through: 38, published: 39, count: 412, medianRoa: 0.0109 } }} />);
    expect(with_).toContain('412 banks of its size, over the year to September 2029, as published in October 2029.');
    expect(with_).toContain('0.51%');
    expect(with_).toContain('1.09%');
    expect(text(<Beside now={now} view={{ ...base, peer: null }} />)).toContain(peers.none);
    expect(text(<Beside now={now} view={{ ...base, peer: null, alone: true }} />)).toContain(peers.books);
  });
  it('has the chart’s months as a table too, and no trend of a single month', () => {
    const { engine, game } = played('group'), now = monthOf(game), month = shown(engine, game, {}), year = shown(engine, game, { span: 'trailing' });
    expect(text(<PartDetail row={null} view={month} now={now} onBack={null} />)).toContain('A trend needs two months or more');
    const row = { ...need(year.rows.find((one) => one.key === 'swapOffice')), name: 'Swap company of the bank' };
    const html = renderToStaticMarkup(<PartDetail row={row} view={year} now={now} onBack={() => undefined} />);
    expect(html).toContain('Show data table');
    expect(html.match(/<tr>/g)?.length).toBeGreaterThan(12);
    expect(html).toContain(`href="#/play/businesses/line/${String(need(row.business))}"`);
    expect(text(<PartDetail row={{ ...need(year.rows.find((one) => one.kind === 'eliminated')), name: performanceUi.eliminated }} view={year} now={now} onBack={null} />)).toContain(performanceUi.notes.eliminated);
  });
});

describe('the lines of a projection beside the company’s income', () => {
  const line = (id: string, net: number, before: number) => ({ line: id, revenue: 0, net, before, years: [net] });
  const base = { months: 60, ahead: [] };
  it('gives what the other books change by, and the costs that only changed hands', () => {
    const lines = [line('swapOffice', -5_820_000, 0)];
    expect(besideText({ ...base, lines, whole: { total: -2_690_000, taken: 4_100_000 } }, lines)).toEqual([
      'The company’s other books change by +$3.13M. With the lines above that makes the change in net income, −$2.69M.',
      'Of the common costs the bank had already, $4.10M before tax now falls on these lines and no longer on those books: it only changes hands.',
    ]);
    expect(besideText({ ...base, lines, whole: { total: -5_820_010, taken: -90_000 } }, lines)).toEqual(['Of the common costs these lines carried, $90.0K before tax stays, and now falls on those books: it only changes hands.']);
    expect(besideText({ ...base, lines }, lines)).toEqual([]);
    expect(besideText({ ...base, lines: [], whole: { total: 5, taken: 0 } }, [])).toEqual([]);
  });
});
