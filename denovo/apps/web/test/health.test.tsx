import { businessHealthUi, businessHealthUiSchema, businessCatalogUi } from '@denovo/config';
import type { BreakEvenRow, Engine, GameState, HealthRow, HealthView, MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { rowsOf } from '../src/screens/businesses/ActiveBusinesses';
import { Distances, LineHealth, Lines, SharingOf } from '../src/screens/businesses/Health';
import { againstText, cameOrWent, distanceShort, flipText, groupOf, isLine, movedExact, paceText, readingOf, readingOfRow, readingText, sorted, type HealthSpan } from '../src/screens/businesses/health-words';
import { rowNames } from '../src/screens/businesses/performance-words';
import { BUSINESS_GAMES, marketAssets, type BusinessGame } from './business-games';

const SPANS = Object.keys(businessHealthUi.spans) as HealthSpan[], GAMES = Object.keys(BUSINESS_GAMES) as BusinessGame[];
/** What a player must never read: a code name, a key, a blank left in a sentence, a mark the copy rules ban, a figure of nothing. */
const CODE = /[·→_{}—]|undefined|null|NaN|Infinity|\bcents\b|\b[a-z]+[A-Z]\w*/;
const text = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, '’').replace(/\s+/g, ' ').trim();
const monthOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((s.meta.monthIndex + 6) / 12), monthOfYear: ((s.meta.monthIndex + 6) % 12) + 1 });
const need = <T,>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error('missing');
  return value;
};
const games = new Map<BusinessGame, { readonly engine: Engine; readonly game: GameState; readonly studies: readonly BreakEvenRow[] }>();
beforeAll(async () => {
  const assets = await marketAssets();
  for (const name of GAMES) {
    const { engine, game } = BUSINESS_GAMES[name](assets);
    games.set(name, { engine, game, studies: engine.breakEvens(game) });
  }
}, 120_000);
const health = (name: BusinessGame, span: HealthSpan = 'month'): HealthView => {
  const { engine, game } = need(games.get(name)), view = engine.businessHealth(game, span);
  if (view.why !== null) throw new Error(view.why);
  return view;
};
const named = (name: BusinessGame, view: HealthView) => {
  const { game, studies } = need(games.get(name)), names = rowNames({ cut: 'line', companies: view.companies, rows: view.rows }, monthOf(game));
  return view.rows.map((row, i) => ({ ...row, name: names[i] ?? '', breakEven: studies.findLast((one) => one.line === row.line) }));
};

describe('the lines and how they do, as the screen has them', () => {
  it.each(GAMES)('say everything in words, in every period, line by line: %s', (name) => {
    const { game, studies } = need(games.get(name)), now = monthOf(game);
    for (const span of SPANS) {
      const view = health(name, span), rows = named(name, view);
      for (const by of ['contribution', 'trend'] as const) expect(text(<Lines view={view} rows={sorted(rows, by)} by={by} chosen={rows[0]?.key ?? null} pending={false} onChoose={() => undefined} />), `${span} ${by}`).not.toMatch(CODE);
      for (const row of rows) expect(text(<LineHealth row={row} view={view} now={now} pending={false} onBack={() => undefined} />), `${span} ${row.key}`).not.toMatch(CODE);
      expect(againstText(view, now)).not.toMatch(CODE);
    }
    if (studies.length > 0) expect(text(<Distances rows={studies} />)).not.toMatch(CODE);
  }, 60_000);

  it('are the same figures as on Active businesses, line by line', () => {
    for (const name of ['desks', 'group', 'processing'] as const) {
      const { engine, game } = need(games.get(name)), rows = rowsOf(engine.businesses(game), engine.deskTerms(game), engine.lineResults(game), monthOf(game));
      const [month, year] = [health(name, 'month'), health(name, 'trailing')];
      let compared = 0;
      for (const row of rows) {
        const line = need(engine.businesses(game).cases.find((one) => String(one.id) === row.id)).terms.line, of = (view: HealthView) => view.rows.find((one) => one.key === line)?.figures.net;
        if (row.month === null || row.year === null) continue;
        expect([of(month), of(year)], `${name} ${line}`).toEqual([Math.round(row.month * 100), Math.round(row.year * 100)]);
        if (row.trend !== null) expect(need(month.rows.find((one) => one.key === line)?.change).net, `${name} ${line}`).toBe(Math.round(row.trend * 100));
        compared++;
      }
      expect(compared, name).toBeGreaterThan(0);
    }
  });

  it('are sorted by what they bring in or by their trend, with what is no line under them and the common costs left out', () => {
    const view = health('desks');
    for (const by of ['contribution', 'trend'] as const) {
      const rows = sorted(view.rows, by), lines = rows.filter(isLine), value = (row: HealthRow) => (by === 'contribution' ? row.figures.pretax : need(row.change).pretax);
      expect(rows.slice(0, lines.length)).toEqual(lines);
      expect(lines.map(value)).toEqual(lines.map(value).sort((a, b) => b - a));
      expect(rows.map((row) => row.kind)).not.toContain('shared');
      expect(rows.reduce((sum, row) => sum + row.figures.pretax, 0)).toBe(view.totals.pretax);
    }
    expect(sorted(view.rows, 'contribution').map((row) => row.key)).not.toEqual(sorted(view.rows, 'trend').map((row) => row.key));
  });
});

describe('the reading of a line', () => {
  it('goes by its own costs first and its share of the common costs after', () => {
    expect([readingOf(5, 100), readingOf(0, 100), readingOf(-1, 100), readingOf(-100, 100), readingOf(-101, 100)]).toEqual(['pays', 'pays', 'ownOnly', 'ownOnly', 'loses']);
  });
  it('gives the sums it stands on, which come to the result', () => {
    const seen = new Set<string>();
    for (const name of GAMES) for (const row of health(name).rows.filter(isLine)) {
      const said = readingText(row), reading = readingOfRow(row);
      seen.add(reading);
      if (reading === 'none') {
        expect(said).toBe(businessHealthUi.readings.none);
        continue;
      }
      const amounts = [...said.matchAll(/(−?)\$([\d,]+\.\d\d)/g)].map(([, sign, digits]) => Math.round(Number((digits ?? '').replace(/,/g, '')) * 100) * (sign ? -1 : 1));
      const [revenue = NaN, own = NaN, left = NaN, common = NaN] = amounts;
      expect([revenue - own, left - common], said).toEqual([left, row.figures.pretax]);
    }
    expect([...seen].sort()).toEqual(['loses', 'none', 'ownOnly', 'pays']);
  });
  it('tells what would read otherwise with overhead shared the other way, and only that', () => {
    const base = need(health('desks').rows.find((row) => row.key === 'commercial')), figures = { ...base.figures, allocated: 100, overhead: 50, pretax: 10 };
    const row = (rwa: number, revenue = 10) => ({ seen: 1, figures, either: { revenue, rwa } });
    expect(flipText(row(-20), 'revenue', 'rwa')).toBe(businessHealthUi.flips.ownOnly);
    expect(flipText(row(20), 'revenue', 'rwa')).toBeNull();
    expect(flipText(row(-20), 'rwa', 'revenue')).toBe(businessHealthUi.flips.pays);
    expect(flipText({ ...row(-20), seen: 0 }, 'revenue', 'rwa')).toBeNull();
  });
});

describe('what a result changed by', () => {
  it('is written to the cent, part by part, and the parts written come to the change written', () => {
    const { game } = need(games.get('desks')), view = health('desks'), row = need(named('desks', view).find((one) => one.key === 'consumerDeposits')), change = need(row.change);
    const said = text(<LineHealth row={row} view={view} now={monthOf(game)} pending={false} onBack={() => undefined} />);
    for (const part of change.parts) expect(said).toContain(`${businessHealthUi.parts[part.what].name} ${groupOf(part.what)} ${movedExact(part.cents)}`);
    expect(said).toContain(`Change before tax ${movedExact(change.pretax)}`);
    expect([movedExact(120), movedExact(-120), movedExact(0)]).toEqual(['+$1.20', '−$1.20', '$0.00']);
  });
  it('says what it is set against, that there is nothing before, and that a line came or went', () => {
    const now: MonthRef = { period: 40, year: 2029, monthOfYear: 11 }, { change } = businessHealthUi;
    expect(againstText({ from: 37, to: 39, before: { from: 34, to: 36 } }, now)).toBe('August 2029 to October 2029, against May 2029 to July 2029.');
    expect(againstText({ from: 39, to: 39, before: { from: 38, to: 38 } }, now)).toBe('October 2029, against September 2029.');
    expect([againstText({ from: 28, to: 39, before: null }, now), againstText({ from: 0, to: 0, before: null }, now)]).toEqual([change.noBefore, change.first]);
    const some = { pretax: 1, net: 1, volume: null, price: null, parts: [] };
    expect([cameOrWent({ seen: 1, seenBefore: 0, change: some }), cameOrWent({ seen: 0, seenBefore: 2, change: some }), cameOrWent({ seen: 1, seenBefore: 1, change: some }), cameOrWent({ seen: 1, seenBefore: 0, change: null })]).toEqual([change.began, change.ended, null, null]);
  });
});

describe('the distance to where a business covers its costs', () => {
  const row = (part: Partial<BreakEvenRow>): BreakEvenRow => ({ id: 1, line: 'sba', host: null, measure: 'guaranteedLoans', now: { count: 12, cents: 3e8 }, reached: false, at: { count: 39, cents: 9.75e8 }, distance: { count: 27, cents: 6.75e8 }, most: { count: 60, cents: 1.5e9 }, why: null, over: null, common: true, ...part });
  it('is told in what its line is counted in, or in money where it is money, or by why there is none', () => {
    expect(distanceShort(row({}))).toEqual({ says: '27 more', unit: 'guaranteed loans a year' });
    expect(distanceShort(row({ measure: 'communityFunds', distance: { count: null, cents: 6.25e9 } }))).toEqual({ says: '$62.5M more', unit: 'paid in to tax credit funds' });
    expect(distanceShort(row({ reached: true }))).toEqual({ says: 'Reached', unit: null });
    expect(distanceShort(undefined)).toEqual({ says: businessHealthUi.breakEven.book, unit: null });
    for (const why of Object.keys(businessHealthUi.why) as NonNullable<BreakEvenRow['why']>[]) expect(distanceShort(row({ why, distance: null, at: null })).says).toBe(businessHealthUi.why[why].short);
  });
  it('says what a pace is taken from', () => {
    expect([paceText(row({})), paceText(row({ over: 1 })), paceText(row({ over: 5 })), paceText(row({ over: 12 })), paceText(row({ over: 5, measure: 'closings' }))]).toEqual([null, 'At the pace of its first month, as a year.', 'At the pace of its first 5 months, as a year.', 'At the pace of its last 12 months, as a year.', 'The average of its first 5 months.']);
  });
  it('has a word for each thing the lines are counted in', () => {
    for (const measure of ['communityLoans', 'communityDeposits'] as const) expect(businessCatalogUi.measures[measure]).toBeDefined();
  });
});

describe('the words of the page', () => {
  it('leave out no figure and no reason', () => {
    const without = (part: 'why' | 'parts' | 'readings', key: string) => ({ ...businessHealthUi, [part]: Object.fromEntries(Object.entries(businessHealthUi[part]).filter(([name]) => name !== key)) });
    expect(businessHealthUiSchema.safeParse(without('why', 'none of them')).success).toBe(true);
    for (const [part, key] of [['why', 'never'], ['parts', 'ftp'], ['readings', 'ownOnly']] as const) expect(businessHealthUiSchema.safeParse(without(part, key)).success, key).toBe(false);
    expect(businessHealthUiSchema.safeParse({ ...businessHealthUi, sums: 'It earned enough.' }).success).toBe(false);
  });
  it('set both ways of sharing overhead beside each other, with the same company under them', () => {
    const { game } = need(games.get('desks')), view = health('desks'), rows = named('desks', view);
    const said = text(<SharingOf view={view} rows={rows} now={monthOf(game)} period="May 2029" />);
    expect(said).not.toMatch(CODE);
    expect(said).toContain(businessHealthUi.sharing.money);
    expect(said).toContain('The same either way');
    expect(said).toContain('By what each earns In force');
    expect(said).toContain('By the risk each carries The other way');
  });
});
