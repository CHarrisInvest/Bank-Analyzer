import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { markets as template } from '../bin/treasury';
import { credit, debit, openPeriod, post } from '../src/accounting/ledger';
import { exposure } from '../src/businesses/powers';
import { cents } from '../src/core/money';
import type { GameState } from '../src/index';
import { group, GROUPS } from './every-line-groups';
import { industryFixture } from './industry-fixture';
import { fixtureAssets } from './macro-fixture';

/**
 * A bank with some equity left, but less than its rules take off for a financial company it owns: its total capital is under nothing, and it is
 * not closed that month (10 §10; Phase 9, Stage 36, fault B-1). Every line of the catalog is at work in such a bank, and the game goes on, is
 * saved, loaded and forecast. A desk that lends within a share of that capital has a limit of nothing: it takes nobody new, and what it has stays.
 */
type Bench = ReturnType<typeof companyBench>;
/** One loss as the month opens, paid in cash. */
function lose({ c }: Bench, s: GameState, loss: number) {
  post(c.chart, s.bank.ledger, { period: openPeriod(s.bank.ledger), phase: 'opex', source: 'test.loss', lines: [debit(c.roles.operationalLosses, cents(loss)), credit(c.roles.cash, cents(loss))] });
}
const capital = (s: GameState) => need(s.bank.capital);
/** What must be lost in the coming month for `of` to come to `want` at its end, to the cent. */
function lossFor(b: Bench, s: GameState, of: (s: GameState) => number, want: number) {
  let loss = 0;
  for (let k = 0; k < 12; k++) {
    const trial = structuredClone(s);
    lose(b, trial, loss);
    b.engine.advanceMonth(trial);
    const off = of(trial) - want;
    if (!off) return loss;
    loss += off;
  }
  throw Error('No such loss');
}
/** The month played and the one after it, from the game itself and from its save, with a forecast from the whole game and from its packet beside them. */
function goesOn({ engine }: Bench, s: GameState, months = 2) {
  for (let k = 0; k < months; k++) {
    const again = engine.load(engine.save(s));
    expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
    for (const x of [s, again]) engine.advanceMonth(x);
    expect(engine.hash(again)).toBe(engine.hash(s));
    engine.load(engine.save(s));
  }
}

describe('every line at work in a bank whose total capital is under nothing', () => {
  const b = companyBench(), { engine } = b;
  it.each([...GROUPS, ['a mortgage business, leasing and the two merchants’ and agents’ companies left', ['mortgage', 'equipment', 'merchantCompany', 'limitedAgency'], 'cdc'] as const])('%s', (_, ids, unfunded) => {
    const s = group(b, ids.includes('advisory') ? ids : [...ids, 'advisory'], unfunded);
    // More of it in the financial company than the bank will have left.
    const adviser = need(s.businesses.cases.find((x) => x.terms.line === 'advisory' && x.status === 'effective')).id;
    b.sign(s, { instrument: { action: 'contribute', entity: 2, authorized: true, amount: 800_000_000 } });
    b.play(s);
    for (let k = 0; k < 2; k++) { b.sign(s, b.batch(s, [adviser, 'capitalize', 300_000_000])); b.play(s); }
    lose(b, s, lossFor(b, s, (x) => capital(x).tangibleEquity, 350_000_000));
    b.play(s);
    expect(capital(s).tangibleEquity).toBe(350_000_000);
    expect(capital(s).totalCapital).toBeLessThan(0);
    const [before, equity] = [s.businesses.cases.map((x) => x.id), capital(s).tangibleEquity];
    goesOn(b, s);
    // No page tells a limit under nothing, once the desks have closed a month on that capital.
    for (const x of s.businesses.cases) {
      const view = engine.familyView(s, x.id);
      if (view?.family === 'files' || view?.family === 'correspondent') expect([view.single, view.aggregate].every((n) => n >= 0), x.terms.line).toBe(true);
      if (view?.family === 'swaps') expect(view.most, x.terms.line).toBeGreaterThanOrEqual(0);
    }
    expect(s.status).toBe('active');
    expect(capital(s).totalCapital).toBeLessThan(0);
    expect(capital(s).tangibleEquity).toBeLessThan(equity);
    expect(s.businesses.cases.map((x) => x.id)).toEqual(before);
  }, 60_000);
});

describe.each(['fund_finance', 'abl', 'warehouse_lending'] as const)('%s, with lines of its own out', (line) => {
  // Counties and pools where such borrowers are many.
  const markets = structuredClone(template), { meta } = markets.loanTam;
  for (const p of meta.nationalPools) if (['fundFinance', 'otherNonbankFinancial', 'mortgageWarehouse'].includes(p.id)) p.banks = 120e6;
  meta.mortgage.national = { purchase: 2e9, refinance: 1e9, governmentShare: 0.2 };
  const b = companyBench(bankConfig, true, { ...fixtureAssets(), industry: industryFixture(), markets }), { engine } = b;
  const start = (() => {
    const s = b.opening();
    b.sign(s, { instrument: { action: 'contribute', entity: 2, authorized: true, amount: 1_500_000_000 } });
    const [adviser = 0, id = 0] = b.authorize(s, lineOf('advisory'), { id: line, terms: need(engine.launchProposal(s, line, 'build')).terms, capital: 0 });
    b.form(s, adviser);
    b.open(s, adviser);
    b.sign(s, b.batch(s, [id, 'commit', exposure(b.caseOf(s, id).terms.route)]));
    for (let k = 0; k < 40 && !closeOf(s).stock; k++) b.play(s);
    return engine.save(s);
  })();
  function closeOf(s: GameState) {
    const h = need(s.entityBooks?.services?.desks.at(-1)).history.at(-1), x = h?.ndfi ?? h?.abl ?? h?.warehouse;
    return { stock: x?.stock ?? 0, won: h?.won, room: h?.room, balance: x?.balance ?? 0, single: x?.input.single, aggregate: x?.input.aggregate, book: x?.book, drew: x ? x.balance - x.draw + x.paid + x.charged : 0 };
  }
  it.each([-1, 0, 1])('at %i cents of total capital its limits are nothing, it takes nobody new, and what is owed it stays', (want) => {
    const s = engine.load(start);
    expect(closeOf(s).stock).toBeGreaterThan(0);
    lose(b, s, lossFor(b, s, (x) => capital(x).totalCapital, want));
    b.play(s);
    expect(capital(s).totalCapital).toBe(want);
    expect(s.status).toBe('active');
    const was = closeOf(s);
    goesOn(b, s, 1);
    const now = closeOf(s);
    expect(now).toMatchObject({ single: 0, aggregate: 0, room: 0, won: 0, drew: was.balance });
    expect(Object.is(now.single, 0) && Object.is(now.aggregate, 0)).toBe(true);
    // The lines there are, and no other.
    const known = new Set(was.book?.lines.map((x) => x.id));
    expect(now.book?.lines.length).toBeGreaterThan(0);
    expect(now.book?.lines.filter((x) => !known.has(x.id))).toEqual([]);
  });
});
