import { beforeAll, describe, expect, it } from 'vitest';
import type { GameState, HealthRow, HealthView, PerformanceSpan } from '../src/index';
import { changeOf, CHANGE_PARTS } from '../src/businesses/business-health';
import { exposure } from '../src/businesses/powers';
import { companyBench, lineOf, need } from '../bin/company-lines';

/** Each line against the months before it, and the two ways of sharing overhead (Stage 35, D2). */
const b = companyBench();
const { engine } = b;
const SPANS = ['month', 'quarter', 'ytd', 'trailing', 'year'] as const;
const health = (s: GameState, span: PerformanceSpan): HealthView => {
  const view = engine.businessHealth(s, span);
  if (view.why !== null) throw Error(view.why);
  return view;
};
const sum = <T>(xs: readonly T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
/** A game with a desk of the bank's, a company at work, and one opened and closed again. */
let s: GameState;
beforeAll(() => {
  s = b.opening();
  const treasury = { id: 'treasury', terms: need(engine.launchProposal(s, 'treasury', 'build')).terms, capital: 0 };
  const [adviser = 0, closings = 0, desk = 0] = b.authorize(s, lineOf('ria'), lineOf('settlement'), treasury);
  for (const id of [adviser, closings]) {
    b.form(s, id);
    b.open(s, id);
  }
  b.sign(s, b.batch(s, [desk, 'commit', exposure(b.caseOf(s, desk).terms.route)]));
  b.play(s, 5);
  b.wind(s, closings);
  b.play(s, 14);
}, 120_000);

describe('a line’s result', () => {
  it('is the same figure as on Performance and on Active businesses, for the same months', () => {
    const results = engine.lineResults(s);
    expect(results.length).toBeGreaterThan(1);
    for (const span of SPANS) {
      const view = health(s, span), told = engine.performance(s, { cut: 'line', span, books: 'company' });
      if (told.why !== null) throw Error(told.why);
      expect([view.from, view.to, view.totals.net, view.totals.pretax]).toEqual([told.from, told.to, told.totals.net, told.totals.pretax]);
      for (const row of told.rows) expect(view.rows.find((one) => one.key === row.key), row.key).toMatchObject(row);
    }
    for (const { line, net, months } of results) {
      expect(need(health(s, 'trailing').rows.find((row) => row.key === line)).figures.net, line).toBe(net);
      const last = months.at(-1);
      if (last) expect(need(health(s, 'month').rows.find((row) => row.key === line)).figures.net, line).toBe(last.net);
    }
  });
});

describe('what a result changed by', () => {
  it('is told in parts that add up to the change, by row and over all of them, in every span', () => {
    for (const span of SPANS) {
      const view = health(s, span), { change } = view.totals;
      expect(view.before === null, span).toBe(view.from < view.to - view.from + 1);
      if (view.before === null) {
        expect([change, view.rows.map((row) => row.change).find((one) => one !== null)], span).toEqual([null, undefined]);
        continue;
      }
      expect(view.before.to - view.before.from, span).toBe(view.to - view.from);
      expect(view.before.to, span).toBe(view.from - 1);
      // The months before are the statement's own too.
      const months = s.management.history.slice(view.before.from, view.before.to + 1).map((_, i) => engine.performance(s, { cut: 'line', span: 'month', to: need(view.before).from + i, books: 'company' }));
      const was = sum(months, (one) => (one.why === null ? one.totals.pretax : NaN));
      expect(need(change).pretax, span).toBe(view.totals.pretax - was);
      for (const row of view.rows) {
        const told = need(row.change), at = `${span} ${row.key}`;
        expect(sum(told.parts, (part) => part.cents), at).toBe(told.pretax);
        expect(told.parts.every((part) => Number.isSafeInteger(part.cents) && part.cents !== 0), at).toBe(true);
        const of = (...whats: string[]) => sum(told.parts.filter((part) => whats.includes(part.what)), (part) => part.cents);
        if (told.volume !== null) expect([told.volume, told.price], at).toEqual([of('balances', 'work'), of('rate', 'fee')]);
      }
      expect(sum(need(change).parts, (part) => part.cents), span).toBe(need(change).pretax);
      expect(sum(view.rows, (row) => need(row.change).pretax), span).toBe(need(change).pretax);
      expect(need(change).volume, span).toBe(sum(view.rows, (row) => row.change?.volume ?? 0));
    }
  });

  it('is told apart over one month as the accounts themselves do', () => {
    const { health: accounts } = engine.profitability(s, { dimension: 'line', span: 'month' }), view = health(s, 'month');
    let told = 0;
    for (const row of accounts) {
      const { change } = need(view.rows.find((one) => one.key === row.name)), part = (what: string) => need(change).parts.find((one) => one.what === what)?.cents ?? 0;
      expect(need(change).pretax, row.name).toBe(row.trend);
      if (row.volume !== null && row.rate !== null) {
        expect(Math.abs(part('balances') - row.volume), row.name).toBeLessThanOrEqual(0.500001);
        expect(Math.abs(part('rate') - row.rate), row.name).toBeLessThanOrEqual(0.500001);
        told++;
      }
      if (row.feeVolume !== null && row.feePrice !== null) {
        expect(Math.abs(part('work') - row.feeVolume), row.name).toBeLessThanOrEqual(0.500001);
        expect(Math.abs(part('fee') - row.feePrice), row.name).toBeLessThanOrEqual(0.500001);
        told++;
      }
    }
    expect(told).toBeGreaterThan(4);
  });

  it('holds by hand: a tenth more at the old price, the price on all of it, and each cost by its name', () => {
    const none = { interestIncome: 0, interestExpense: 0, fees: 0, gains: 0, ftp: 0, provision: 0, direct: 0, allocated: 0, overhead: 0, pretax: 0, net: 0, transactions: 0, balances: 0 };
    // $1,000 at 5% and $1,100 at 6%; 100 files at $2 and 90 at $3; costs $10 more, of which $4 are overhead.
    const was = { ...none, interestIncome: 5000, balances: 100000, fees: 20000, transactions: 100, direct: 3000, pretax: 22000 };
    const now = { ...none, interestIncome: 6600, balances: 110000, fees: 27000, transactions: 90, direct: 3600, overhead: 400, pretax: 29600 };
    expect(changeOf(was, now)).toEqual({
      pretax: 7600, net: 0, volume: 500 - 2000, price: 1100 + 9000,
      parts: [{ what: 'balances', cents: 500 }, { what: 'work', cents: -2000 }, { what: 'rate', cents: 1100 }, { what: 'fee', cents: 9000 }, { what: 'direct', cents: -600 }, { what: 'overhead', cents: -400 }],
    });
    // Nothing to be a price of: the income stands whole, under its own name.
    expect(changeOf(none, now)).toMatchObject({ volume: null, price: null, parts: [{ what: 'interest', cents: 6600 }, { what: 'fees', cents: 27000 }, { what: 'direct' }, { what: 'overhead' }] });
    expect(changeOf(none, none)).toEqual({ pretax: 0, net: 0, volume: null, price: null, parts: [] });
    expect(new Set(CHANGE_PARTS).size).toBe(CHANGE_PARTS.length);
  });

  it('counts a line that closed among the changes, and says there is nothing to compare where the books are too young', () => {
    const copy = b.opening(), first = engine.businessHealth(copy, 'month');
    expect(first.why === null || first.why === 'none').toBe(true);
    const views = SPANS.map((span) => health(s, span));
    // The settlement company has wound down within the year told, or in the year before it.
    expect(views.some((view) => view.rows.some((row: HealthRow) => row.key === 'settlement' && row.seen < view.to - view.from + 1))).toBe(true);
    const young = b.opening();
    b.play(young);
    const view = health(young, 'trailing');
    expect([view.before, view.totals.change]).toEqual([null, null]);
  });
});

describe('the two ways of sharing overhead', () => {
  it('give the company the same result, and each line its own', () => {
    for (const span of SPANS) {
      const view = health(s, span);
      for (const method of ['revenue', 'rwa'] as const) expect(sum(view.rows, (row) => row.either[method]), `${span} ${method}`).toBe(view.totals.pretax);
      for (const row of view.rows) expect(row.either[view.method], `${span} ${row.key}`).toBe(row.figures.pretax);
      expect(view.rows.some((row) => row.either.revenue !== row.either.rwa), span).toBe(true);
    }
  });

  it('move no money: the game is the same to the cent either way, and only what each line is shown to earn differs', () => {
    const [kept, changed] = [structuredClone(s), structuredClone(s)], month = s.meta.monthIndex;
    expect(health(changed, 'month')).toMatchObject({ method: 'revenue', signed: null });
    expect(engine.submitDecisions(changed, { allocation: { month, method: 'rwa' } }).ok).toBe(true);
    expect(health(changed, 'month')).toMatchObject({ method: 'revenue', signed: 'rwa' });
    // One order a month, and why.
    expect(engine.submitDecisions(changed, { allocation: { month, method: 'revenue' } })).toEqual({ ok: false, issues: [{ control: 'business.allocation', code: 'notAllowed', reason: 'A way of sharing overhead is signed for this month already. Withdraw it to sign another.' }] });
    for (const x of [kept, changed]) b.play(x, 3);
    // All of the game but the accounts of the lines and the list of what was decided.
    const rest = (x: GameState) => ({ ...x, management: null, changes: x.changes.filter((change) => change.control !== 'business.allocation') });
    expect(rest(changed)).toEqual(rest(kept));
    const [was, now] = [health(kept, 'month'), health(changed, 'month')];
    expect([now.method, now.signed, now.methods]).toEqual(['rwa', null, ['rwa']]);
    expect(now.totals.pretax).toBe(was.totals.pretax);
    expect(now.rows.map((row) => [row.key, row.either])).toEqual(expect.arrayContaining(was.rows.map((row) => [row.key, row.either])));
    for (const row of now.rows) expect(row.figures.pretax, row.key).toBe(row.either.rwa);
    // Months closed before are told as they were closed.
    expect(health(changed, 'trailing').methods).toEqual(['revenue', 'rwa']);
  });
});
