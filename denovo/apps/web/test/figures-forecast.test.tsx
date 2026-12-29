import { bankConfig, INDUSTRY_FAMILIES, linesBeyondUi } from '@denovo/config';
import { closeOf, FAMILIES, forecastView, type Engine, type GameState } from '@denovo/sim';
import { formatMoney } from '@denovo/ui';
import { beforeAll, describe, expect, it } from 'vitest';
import { need } from '../../../packages/sim/bin/company-lines';
import { bench } from '../../../packages/sim/bin/industry-lines';
import { setup } from '../../../packages/sim/bin/treasury';
import { ForecastLines } from '../src/screens/ForecastLines';
import { IndustryBusinesses } from '../src/screens/IndustryBusinesses';
import { lineName } from '../src/screens/businesses/words';
import type { BusinessGame } from './business-games';
import { copyOf, gamesOf, go, monthText, nowOf, rowsOf, words } from './figure-table';

/** Plan > Forecast by line of business, and Industry > Businesses: every cell beside the months' own books, summed here (Stage 35, F3; the full review's finding on figures no test held). */
let play: Awaited<ReturnType<typeof gamesOf>>;
beforeAll(async () => { play = await gamesOf(); });
const ahead = (engine: Engine, s: GameState, months: number) => { const forecast = engine.forecast(s, { months }); return { forecast, view: forecastView(engine.catalog, engine.calendar, s, forecast) }; };

describe('the forecast by line of business', () => {
  /** Each line's row, period by period, from the result every month of the forecast gave it: a quarter is three months of it, a year twelve. */
  const check = (engine: Engine, s: GameState, months: number) => {
    const { forecast, view: { lines: view, periods } } = ahead(engine, s, months), first = s.meta.monthIndex, known = new Set(bankConfig.authority.profiles.map((one) => one.id));
    const ends = periods.map((one) => one.end.month.period - first), within = (p: number) => ({ from: p === 0 ? 0 : Number(ends[p - 1]) + 1, to: Number(ends[p]) });
    expect(ends.at(-1)).toBe(months - 1);
    const of = (p: number, line: string) => forecast.profitability.slice(within(p).from, within(p).to + 1).flat().filter((row) => row.line === line);
    const net = (p: number, line: string) => of(p, line).reduce((sum, row) => sum + row.net, 0) / 100;
    const lines = [...new Set(forecast.profitability.flat().map((row) => row.line))].filter((line) => known.has(line));
    for (const one of view.lines) periods.forEach((_, p) => {
      expect([one.line, p, one.periods[p]?.net ?? 0]).toEqual([one.line, p, expect.closeTo(net(p, one.line), 6)]);
      // What it brought in is told in dollars too: by it a period with nothing in it is told from one that came out even.
      const income = of(p, one.line).reduce((sum, row) => sum + row.interestIncome - row.interestExpense + row.noninterestIncome + row.securitiesGains + row.ftp, 0) / 100;
      expect([one.line, p, one.periods[p]?.revenue ?? 0]).toEqual([one.line, p, expect.closeTo(income, 6)]);
    });
    const told = lines.filter((line) => periods.some((_, p) => Math.abs(net(p, line)) >= 0.5));
    expect(view.lines.map((one) => one.line)).toEqual(expect.arrayContaining(told));
    // And the table says them, the whole of the bank under them.
    const rows = rowsOf(<ForecastLines lines={view} periods={periods} now={nowOf(s)} />, 'The lines of business on this path');
    if (view.lines.length > 0) {
      // A period with nothing in it says so, and once every business of the line has closed its last month that it is over.
      const { over, nothing, rest } = linesBeyondUi.forecast, gone = (line: string) => {
        const ends = s.businesses.cases.filter((one) => one.terms.line === line && !['refused', 'cancelled', 'marketplace'].includes(one.status) && one.terms.route.mode !== 'buy').map((one) => {
          const path = forecast.businesses.map((month) => month.find((x) => x.id === one.id)), last = path.findLastIndex((x, i) => x !== undefined && closeOf(x) === first + i), done = path.findIndex((x) => x?.over);
          return last >= 0 && last < path.length - 1 ? last : done >= 0 ? done : Infinity;
        });
        return Math.max(...ends);
      };
      const cell = (line: string, p: number) => { const mine = of(p, line), income = mine.reduce((sum, row) => sum + row.interestIncome - row.interestExpense + row.noninterestIncome + row.securitiesGains + row.ftp, 0) / 100; return Math.abs(net(p, line)) >= 0.5 || Math.abs(income) >= 0.5 ? formatMoney(net(p, line)) : within(p).from > gone(line) ? over : nothing; };
      for (const line of told) expect(rows).toContainEqual([lineName(line), ...periods.map((_, p) => cell(line, p))]);
      // Every other book of the bank's: the whole less the lines, by the months' own results.
      const others = periods.map((_, p) => forecast.profitability.slice(within(p).from, within(p).to + 1).flat().filter((row) => !known.has(row.line)).reduce((sum, row) => sum + row.net, 0) / 100), shown = view.lines.map((one) => one.line);
      expect(rows.at(-2)).toEqual([rest, ...others.map((sum, p) => formatMoney(sum + lines.filter((line) => !shown.includes(line)).reduce((n, line) => n + net(p, line), 0)))]);
      const whole = periods.map((_, p) => forecast.profitability.slice(within(p).from, within(p).to + 1).flat().reduce((sum, row) => sum + row.net, 0) / 100);
      expect(rows.at(-1)?.slice(1)).toEqual(whole.map((sum) => formatMoney(sum)));
    }
    // A row of a business carries one close of one month, whichever family it is of.
    for (const row of forecast.businesses.flat()) {
      const closed = Object.values(row).flatMap((x) => (typeof x === 'object' && x !== null && 'month' in x && typeof x.month === 'number' ? [x.month] : []));
      expect(new Set(closed).size).toBeLessThan(2);
      expect(closeOf(row)).toBe(closed[0] ?? null);
    }
    return { view, periods, text: words(<ForecastLines lines={view} periods={periods} now={nowOf(s)} />) };
  };
  it.each<[BusinessGame, number]>([['served', 24], ['insured', 36], ['desks', 12], ['windingDown', 24], ['fiduciary', 24], ['collateral', 12]])('has each line’s result in its own row and its own period: %s', (name, months) => {
    const { engine, game } = play(name);
    expect(check(engine, game, months).view.lines.length).toBeGreaterThan(0);
  }, 30_000);
  it('says when a business told to close begins to, as the game then has it, and when it is over', () => {
    const { engine, game: s } = play('desks'), id = need(s.businesses.cases.find((one) => one.terms.line === 'settlement')).id, first = s.meta.monthIndex;
    expect(engine.submitDecisions(s, { business: { id, month: first, action: 'runoff' } }).ok).toBe(true);
    const { view, text } = check(engine, s, 24), turn = need(view.turns.find((one) => one.id === id)), game = copyOf(engine, s);
    // Told to close in this month, it winds down from this month on.
    expect(turn).toMatchObject({ begins: 'effective', ends: 'runoff', closes: first });
    expect(text).toContain(`begins to wind down in ${monthText(first)}.`);
    go(engine, game);
    expect(need(game.businesses.cases.find((one) => one.id === id)).status).toBe('runoff');
    // It is over after the last month of the forecast in which it closed a month of its own.
    const own = engine.forecast(s, { months: 24 }).businesses.map((month) => need(month.find((one) => one.id === id))), last = Math.max(...own.map((one) => closeOf(one) ?? -1));
    expect([last > first, last < first + 23, own.filter((one) => closeOf(one) === last).length > 1]).toEqual([true, true, true]);
    expect(turn.last).toBe(last);
    expect(text).toContain(`over after ${monthText(last)}`);
  }, 30_000);
  it('says when a business stops, in the month the game stops it in', () => {
    const { engine, game: s } = play('insured'), { view, text } = check(engine, s, 24), stops = view.turns.filter((one) => one.stops !== null), first = s.meta.monthIndex;
    expect(stops.length).toBeGreaterThan(0);
    // By the months of the forecast themselves: the first in which its own record has it stopped.
    const months = engine.forecast(s, { months: 24 }).businesses;
    for (const { id, stops: told } of stops) {
      const at = months.findIndex((month) => month.find((one) => one.id === id)?.status === 'suspended');
      expect(at).toBeGreaterThanOrEqual(0);
      expect(told).toBe(first + at);
      expect(text).toContain(`stopped in ${monthText(first + at)}`);
    }
  }, 30_000);
});

it('and says of a business closed long before the forecast ends that it is over, and of one not open yet that it has nothing', () => {
  const { engine, game: s } = play('desks'), id = need(s.businesses.cases.find((one) => one.terms.line === 'settlement')).id;
  expect(engine.submitDecisions(s, { business: { id, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
  const { view, forecast } = ahead(engine, s, 36), rows = rowsOf(<ForecastLines lines={view.lines} periods={view.periods} now={nowOf(s)} />, 'The lines of business on this path'), { over } = linesBeyondUi.forecast;
  const mine = need(rows.find((row) => row[0] === lineName('settlement'))), last = Math.max(...forecast.businesses.map((month) => closeOf(need(month.find((one) => one.id === id))) ?? -1));
  view.periods.forEach((_, p) => { const from = p === 0 ? s.meta.monthIndex : need(view.periods[p - 1]).end.month.period + 1; expect([p, mine[p + 1] === over]).toEqual([p, from > last]); });
  expect(mine).toContain(over);
}, 30_000);

/** Where the pay of the nation stands among the industry's indexes of costs (`industry/state.ts`). */
const PAY = 0;

describe('the other banks’ businesses', () => {
  it('are the banks’ own books added up: how many, what they earn, what they filed and what is left of it', () => {
    const engine = bench(), s = engine.newGame(setup), model = need(engine.industry), config = bankConfig.industryBusinesses.families;
    for (let k = 0; k < 9; k++) {
      engine.advanceMonth(s);
      if (k % 4 !== 0) continue;
      const { businesses, costIndex } = need(s.industry), book = need(businesses), view = need(engine.industryBusinesses(s)), pct = (x: number) => `${String(Math.round(x * 100) + 0)}%`;
      const rows = rowsOf(<IndustryBusinesses view={view} />, 'What the other banks’ businesses bring them');
      INDUSTRY_FAMILIES.forEach((family, f) => {
        const at = (list: ArrayLike<number>) => Array.from({ length: model.count }, (_, b) => Number(list[b * FAMILIES + f])), sum = (xs: readonly number[]) => xs.reduce((n, x) => n + x, 0);
        const income = sum(at(book.income)), paid = sum(at(book.income).map((x, b) => x * config[family].payout * Number(at(book.load)[b]))), people = sum(at(book.team)) * Number(costIndex[PAY]), row = need(view.families[f]);
        expect(row).toMatchObject({ banks: at(book.income).filter((x, b) => x > 0 || Number(at(book.team)[b]) > 0).length });
        expect(row.income).toBeCloseTo(income, 2);
        expect(row.paid).toBeCloseTo(paid, 2);
        const cells = need(rows[f]), left = paid + people > 0 && income > 0 ? pct((income - paid - people) / income) : 'Not reckoned';
        // What the banks filed for a year, where a bank has a year behind it and earned on something.
        const column = model.column(config[family].column), filed = sum(at(book.income).map((x, b) => (x > 0 ? Math.max(0, Number(column[b])) : 0))), since = Math.round(1000 * (income / filed - 1)) / 10;
        if (k === 0) expect(row.filed).toBeCloseTo(filed, 2);
        expect([cells[1], cells[2], cells[4]]).toEqual([String(row.banks), formatMoney(income), left]);
        expect(Number((cells[3] ?? '').replace('−', '-').replace(/[+%]/g, ''))).toBeCloseTo(since, 0);
      });
    }
  }, 30_000);
  it('and the rest of their fees, which is no business, come together to all each bank earns in fees on what it owns now, a closed bank left out', () => {
    const engine = bench(), s = engine.newGame(setup), model = need(engine.industry);
    engine.advanceMonth(s);
    const state = need(s.industry), { sheet } = model, earned = model.rates.noninterestIncome, view = () => need(engine.industryBusinesses(s));
    const owns = (b: number) => Array.from(sheet.assetSign).reduce((sum, sign, line) => sum + sign * Number(state.sheet[b * sheet.count + line]), 0), fees = (b: number) => Number(earned[b]) * owns(b);
    const all = Array.from({ length: model.count }, (_, b) => b), whole = all.reduce((sum, b) => sum + fees(b), 0), { families, rest } = view(), businesses = families.reduce((sum, one) => sum + one.income, 0);
    expect([rest > 0.05 * whole, businesses > 0.05 * whole]).toEqual([true, true]);
    expect(words(<IndustryBusinesses view={view()} />)).toContain(formatMoney(rest));
    expect(Math.abs((rest + businesses) / whole - 1)).toBeLessThan(0.01);
    const parts = all.map((b) => { state.closed[b] = 0; const without = view().rest; state.closed[b] = -1; return rest - without; });
    parts.forEach((part, b) => { expect(part).toBeGreaterThanOrEqual(-1e-6); expect(part).toBeLessThanOrEqual(fees(b) + 1e-6); });
    expect(parts.reduce((sum, part) => sum + part, 0)).toBeCloseTo(rest, 2);
  }, 30_000);
  it('win the share of clients who change provider in a year, as the markets have it, and of them what the outside providers do not', () => {
    const engine = bench(), s = engine.newGame(setup);
    engine.advanceMonth(s);
    const text = words(<IndustryBusinesses view={need(engine.industryBusinesses(s))} />), rate = need(need(engine.markets).assets.loanTam.meta.fees?.find((one) => one.id === 'wealth')).switchRate, book = need(need(s.industry).businesses), pct = (x: number) => `${String(Math.round(x * 100))}%`;
    expect(rate).toBeLessThan(0.4);
    expect(text).toContain(`Trust and wealth About ${pct(rate)} of clients change provider in a year.`);
    // The clients of trust departments: those of the banks beside those of everybody else, place by place.
    const at = INDUSTRY_FAMILIES.indexOf('trust'), banks = Array.from({ length: need(engine.industry).count }, (_, b) => Number(book.stock[b * FAMILIES + at])).reduce((sum, x) => sum + x, 0), places = need(engine.markets).counties + 1, outside = Array.from(book.outside.slice(0, places)).reduce((sum, x) => sum + x, 0);
    expect(text).toContain(`The banks have ${pct(banks / (banks + outside))} of it, and outside providers ${pct(outside / (banks + outside))}.`);
  }, 30_000);
  it('are counted in the column of what each does: growing one, losing money on it, closing it', () => {
    const engine = bench(), s = engine.newGame(setup);
    for (let k = 0; k < 3; k++) engine.advanceMonth(s);
    // Three banks start one, two have lost money, and one that did closes its own: a bank that closes is told as that alone.
    const book = need(need(s.industry).businesses), trust = INDUSTRY_FAMILIES.indexOf('trust'), set = (list: Record<number, number>, ...banks: number[]) => { for (const b of banks) list[b * FAMILIES + trust] = 5; };
    set(book.ramp as never, 0, 1, 2); set(book.losing as never, 0, 1, 2); set(book.closing as never, 2);
    const rows = rowsOf(<IndustryBusinesses view={need(engine.industryBusinesses(s))} />, 'How many start and close');
    expect(rows[trust]?.slice(1)).toEqual(['3', '2', '1']);
    expect(rows[INDUSTRY_FAMILIES.indexOf('mortgageBanking')]?.slice(1)).toEqual(['None', 'None', 'None']);
  }, 30_000);
});
