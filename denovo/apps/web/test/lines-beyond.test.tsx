import { bankConfig, businessesUi, linesBeyondUi, linesBeyondUiFrom, performanceUi } from '@denovo/config';
import { closeOf, FAMILIES, forecastView, type Engine, type EngineAssets, type GameState, type LineTurn, type MonthRef } from '@denovo/sim';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { bench } from '../../../packages/sim/bin/industry-lines';
import { setup } from '../../../packages/sim/bin/treasury';
import { ForecastLines, periodText, turnTexts } from '../src/screens/ForecastLines';
import { clientTexts, IndustryBusinesses, leftOf, namesOf, WithoutBusinesses } from '../src/screens/IndustryBusinesses';
import { BUSINESS_GAMES, marketAssets, WITH_CLIENTS, type BusinessGame } from './business-games';

/** Plan > Forecast with the lines of business, and the other banks' businesses (Stage 35, F3). */
let assets: EngineAssets, clientAssets: EngineAssets;
beforeAll(async () => { [assets, clientAssets] = await Promise.all([marketAssets(), marketAssets(true)]); });
const play = (name: BusinessGame) => BUSINESS_GAMES[name](WITH_CLIENTS.has(name) ? clientAssets : assets);
const textOf = (node: React.ReactNode) => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', '’').replace(/\s+/g, ' ').trim();
const plain = (text: string) => { expect(text).not.toMatch(/[·→_{}]|undefined|null|NaN|\bcents\b|\b[a-z]+[A-Z]\w*/); return text; };
const nowOf = (s: GameState): MonthRef => ({ period: s.meta.monthIndex, year: 2026 + Math.floor((6 + s.meta.monthIndex) / 12), monthOfYear: ((6 + s.meta.monthIndex) % 12) + 1 });
const ahead = (engine: Engine, s: GameState, months: number) => { const forecast = engine.forecast(s, { months }); return { forecast, view: forecastView(engine.catalog, engine.calendar, s, forecast) }; };

describe('the lines of business in a forecast', () => {
  it.each<[BusinessGame, number]>([['group', 24], ['windingDown', 24], ['ended', 12], ['expired', 24], ['mandates', 36], ['suspended', 24], ['insured', 24], ['atWork', 60], ['bankers', 24], ['served', 24], ['proposing', 12], ['owing', 24]])('and all the other books are the income statement of the game %s, period by period', (name, months) => {
    const { engine, game } = play(name), before = engine.hash(game), { forecast, view: { lines: view, periods } } = ahead(engine, game, months);
    expect(engine.hash(game)).toBe(before);
    expect(view.whole).toEqual(periods.map((period) => period.net));
    periods.forEach((period, p) => expect(view.lines.reduce((sum, one) => sum + (one.periods[p]?.net ?? 0), view.rest[p] ?? 0)).toBeCloseTo(period.net, 4));
    // The rest is reckoned apart here too: every book that is no line of the catalog, from the months' own allocation.
    const known = new Set(engine.catalog.config.authority.profiles.map((one) => one.id)), rest = forecast.profitability.flat().reduce((sum, row) => sum + (known.has(row.line) ? 0 : row.net), 0) / 100;
    const small = 0.5 * known.size * periods.length;
    expect(Math.abs(view.rest.reduce((sum, one) => sum + one, 0) - rest)).toBeLessThan(small);
    plain(textOf(<ForecastLines lines={view} periods={periods} now={nowOf(game)} />));
  }, 30_000);
  it('counts nothing of a company once it is over, though a forecast repeats its last month', () => {
    const { engine, game } = play('windingDown'), { forecast, view: { lines: view, periods } } = ahead(engine, game, 24), over = need(view.turns.find((turn) => turn.last !== null)), rows = forecast.businesses.map((month) => need(month.find((one) => one.id === over.id)));
    // The repeated row is there, of a month long gone.
    expect(rows.filter((row) => closeOf(row) === over.last).length).toBeGreaterThan(3);
    const months = forecast.profitability.map((all) => all.reduce((sum, row) => sum + (row.line === over.line ? Math.abs(row.net) : 0), 0));
    months.forEach((net, i) => { if (game.meta.monthIndex + i > need(over.last)) expect(net).toBe(0); });
    const text = textOf(<ForecastLines lines={view} periods={periods} now={nowOf(game)} />);
    expect(text).toContain('it is over after');
    expect(text).toMatch(/Settlement company .*?( Over){3}/);
    // What it says, the game then does.
    while (game.meta.monthIndex <= need(over.last) + 1) engine.advance(game, { target: { months: 1 }, stopOn: [] });
    expect(need(engine.businesses(game).cases.find((one) => one.id === over.id)).standing.finished).toBe(true);
  }, 30_000);
  it('tells of a business that is stopped on the way in the month it is, and what must go well for one that is not open', () => {
    const { engine, game } = play('insured'), { forecast, view: { lines: view } } = ahead(engine, game, 24), stopped = need(view.turns.find((turn) => turn.stops !== null)), at = need(stopped.stops) - game.meta.monthIndex;
    expect([forecast.businesses[at - 1], forecast.businesses[at]].map((month) => need(month?.find((one) => one.id === stopped.id)).status)).toEqual(['effective', 'suspended']);
    const other = play('atWork'), told = ahead(other.engine, other.game, 24).view;
    expect(told.lines.ahead.map((one) => one.line)).toEqual(['communityDesk']);
    expect(textOf(<ForecastLines lines={told.lines} periods={told.periods} now={nowOf(other.game)} />)).toContain('is not open yet');
  }, 30_000);
  it('has a sentence for each way a business may go, and none for one that goes on', () => {
    const now: MonthRef = { period: 20, year: 2028, monthOfYear: 3 }, turn = (more: Partial<LineTurn>) => turnTexts({ id: 1, line: 'abl', there: true, begins: 'effective', ends: 'effective', stops: null, closes: null, last: null, ...more }, now);
    expect(turn({})).toEqual([]);
    expect(turn({ there: false, begins: 'review', ends: 'expired' })).toEqual([]);
    expect(turn({ ends: 'suspended', stops: 25 })).toEqual([expect.stringContaining('It is stopped in August 2028') as string]);
    expect(turn({ begins: 'suspended', ends: 'suspended' })).toEqual([linesBeyondUi.forecast.stopped]);
    expect(turn({ begins: 'suspended', ends: 'effective' })).toEqual([]);
    expect(turn({ begins: 'runoff', ends: 'runoff' })).toEqual([linesBeyondUi.forecast.closing]);
    expect(turn({ ends: 'runoff', closes: 21, last: 30 })).toEqual(['It begins to wind down in April 2028.', 'It is over after January 2029: nothing of it is counted from then on.']);
    expect([periodText(null, null, 20), periodText({ net: 0, revenue: 0 }, 25, 26), periodText({ net: 0, revenue: 0 }, 25, 25), periodText({ net: 0, revenue: 900 }, null, 20)]).toEqual(['Nothing', 'Over', 'Nothing', '$0']);
    expect(businessesUi.projection).toContain('no other banks in it');
  });
});

describe('the other banks’ businesses', () => {
  const at = (months: number) => { const engine = bench(), s = engine.newGame(setup); for (let k = 0; k < months; k++) engine.advanceMonth(s); return { engine, s }; };
  it('are counted from the banks’ own books, and read plainly from the first month on', () => {
    const { engine, s } = at(0);
    // Before the first month there are banks, and no figures of their businesses yet: the page may not say that there are none.
    expect([engine.industryBusinesses(s), engine.industry !== null]).toEqual([null, true]);
    expect(textOf(<WithoutBusinesses banks />)).toContain(linesBeyondUi.industry.early);
    engine.advanceMonth(s);
    for (let k = 0; k < 20; k++) {
      const view = need(engine.industryBusinesses(s)), book = s.industry?.businesses;
      if (k % 5 === 0) plain(textOf(<IndustryBusinesses view={view} />));
      if (book) view.families.forEach((row, f) => {
        const of = (list: ArrayLike<number>) => Array.from({ length: list.length / FAMILIES }, (_, b) => Number(list[b * FAMILIES + f]));
        expect([row.starting, row.closing, row.losing]).toEqual([of(book.ramp).filter((n) => n > 0).length, of(book.closing).filter((n) => n > 0).length, of(book.losing).filter((n, b) => n > 0 && !(of(book.closing)[b] ?? 0)).length]);
      });
      engine.advanceMonth(s);
    }
  }, 30_000);
  it('say who starts, who loses money and who closes as the banks do, and how fast clients move', () => {
    const { engine, s } = at(3), book = need(s.industry?.businesses);
    book.ramp[2 * FAMILIES + 1] = 9; book.losing[FAMILIES + 1] = 1; book.losing[FAMILIES + 3] = 2; book.closing[FAMILIES + 3] = 7;
    const [accounts, trust, , homes, trading] = need(engine.industryBusinesses(s)).families;
    expect([trust?.starting, trust?.losing, trust?.closing, homes?.losing, homes?.closing]).toEqual([1, 1, 0, 0, 1]);
    expect([accounts?.moves, trading?.moves]).toEqual([null, null]);
    expect(need(trust).moves).toBeCloseTo(need(engine.markets?.assets.loanTam.meta.fees.find((fee) => fee.id === 'wealth')).switchRate, 10);
    expect(clientTexts(need(accounts))).toEqual([]);
    expect(clientTexts(need(trust)).join(' ')).toContain('of clients change provider in a year');
    expect(clientTexts({ ...need(trust), share: null }).join(' ')).not.toMatch(/and the outside providers|The banks have/);
    expect(clientTexts({ ...need(trust), share: 0.002 }).join(' ')).toContain('The banks have under 1% of it, and outside providers over 99%.');
    expect(clientTexts(need(homes)).join(' ')).toContain(linesBeyondUi.industry.yoursLoans);
    expect([leftOf({ income: 100, paid: 15, people: 35 }), leftOf({ income: 100, paid: 0, people: 0 }), leftOf({ income: 0, paid: 0, people: 5 })]).toEqual([0.5, null, null]);
  });
  it('name a line of the catalog, or a book of the bank’s, as every other screen does', () => {
    const { catalog } = bankConfig.industryBusinesses, known = new Set([...Object.values(businessesUi.lines).map((one) => one.name), ...Object.values(performanceUi.lines)]), of = (id: number) => namesOf(need(catalog.find((one) => one.id === id)));
    for (const [id, lines] of Object.entries(linesBeyondUi.industry.named)) { expect(of(Number(id))).toHaveLength(lines.length); for (const name of of(Number(id))) expect(known.has(name), `${id}: ${name}`).toBe(true); }
    expect([of(6), of(15), of(40), of(36), of(9)]).toEqual([['Own card issuing'], ['Guaranteed lending desk'], ['Processing for other banks'], ['Prepaid and payroll cards', 'Health savings custody'], ['Home loans kept']]);
    // What has no name of its own there is none of the player's lines.
    expect(catalog.filter((one) => !linesBeyondUi.industry.named[String(one.id)]).map((one) => one.line)).toEqual(['FHA, VA and USDA lending, Ginnie Mae issuer', 'Annuities', 'Merchant banking', 'Bank-owned life insurance', 'Safe deposit boxes, checks and ATM surcharges']);
    const all = catalog.flatMap(namesOf);
    expect(new Set(all).size).toBe(all.length);
  });
  it('follow the figures of the config', () => {
    const { industryBusinesses: own } = bankConfig, changed = { ...bankConfig, industryBusinesses: { ...own, entry: { ...own.entry, ramp: 30 }, families: { ...own.families, trust: { ...own.families.trust, payout: 0.21 } } } };
    expect([linesBeyondUi.industry.waysNote, linesBeyondUi.industry.costs].map((text) => /over 24 months|pays away 15%/.test(text))).toEqual([true, true]);
    expect([linesBeyondUiFrom(changed).industry.waysNote, linesBeyondUiFrom(changed).industry.costs].map((text) => /over 30 months|pays away 21%/.test(text))).toEqual([true, true]);
  });
});
