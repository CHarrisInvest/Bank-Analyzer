/** How far a holding company has borrowed to invest in its companies (06 §1): one figure, on every page and in every month. */
import { bankConfig, CRA_RATINGS, type Offering } from '@denovo/config';
import { expect, it } from 'vitest';
import { companyBench, lineOf, need } from '../bin/company-lines';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';

// The same bank and financing as entity-books.test.ts.
const $ = money.fromDollars;
const rates = marketRatesFromMacro({ fedFundsEffective: 0.0363, interestOnReserves: 0.0365, sofr: 0.0363, primeRate: 0.0675, mortgage30y: 0.0649, treasury3m: 0.0381, treasury6m: 0.0387, treasury1y: 0.0391, treasury2y: 0.0411, treasury5y: 0.0421, treasury10y: 0.0447, treasury30y: 0.0495 });
const setup: NewGameSetup = { seed: 'APPLICATIONS-1', bankName: 'Test Bank', homeState: 'CA', countyDeposits: 2_000_000_000, commonStock: $(3_000_000), surplus: $(27_000_000), preOpeningCosts: $(1_500_000), rates };
const engine = createEngine(bankConfig, { checkInvariants: true });
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function offer(s: GameState, action: Offering['action'] = 'placement', shares = 300000): Offering {
  const q = engine.common(s).prices.find((p) => p.action === action)?.quote;
  if (!q) throw Error('Missing quote');
  return { authorized: true, action, shares, issuer: s.organization.parent ? 2 : 1, price: q.price, minimum: 1, settle: s.meta.monthIndex + 2 };
}
function funded(setupForGame: NewGameSetup) {
  const s = engine.newGame(setupForGame);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 4);
  expect(engine.submitDecisions(s, { common: offer(s) }).ok).toBe(true);
  play(s, 4);
  return s;
}

it('includes a directly owned processing company in parent double leverage', () => {
  const s = funded({ ...setup, charter: 'national' });
  // Use the approval fixture from entity-books.test.ts for this test alone.
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
  const terms = { line: 'processing', route: { mode: 'build', producers: 2, rampMonths: 6, platformCents: $(10000) } } as const;
  expect(engine.submitDecisions(s, { business: { action: 'launch', id: 1, month: s.meta.monthIndex, terms } }).ok).toBe(true);
  play(s, 8);
  expect(engine.submitDecisions(s, { business: { action: 'renew', id: 1, month: s.meta.monthIndex } }).ok).toBe(true);
  play(s);
  for (const [action, amount] of [['capitalize', $(100000)], ['commit', $(10000)]] as const) {
    expect(engine.submitDecisions(s, { entityOrders: [{ action, amount, id: 1, month: s.meta.monthIndex }] }).ok).toBe(true);
    play(s);
  }
  const report = engine.statements(s, { scope: 'parent' });
  expect(report.parent?.doubleLeverage).toBe(engine.organization(s).books?.doubleLeverage);
  expect(report.parent?.doubleLeverage).toBe(0.9773980498429357);
});

it('is the parent’s in its companies over its equity in every month, with one company under it and one under the bank, each counted once', () => {
  const b = companyBench(), s = b.opening();
  for (const id of b.authorize(s, lineOf('leasing'), lineOf('merchantCompany'))) b.form(s, id);
  const seen: number[] = [];
  b.play(s, 3);
  const children = need(s.entityBooks).children;
  expect(children.map((x) => x.owner).sort()).toEqual([1, 2]);
  const own = (id: number, month: number) => { const x = need(children.find((y) => y.owner === id)); return b.c.chart.leaves.reduce((n, a) => n - (a.class === 'equity' ? Number(x.ledger.periods.find((p) => p.period === month)?.closing[a.leaf] ?? 0) : 0), 0); };
  for (let month = need(s.organization.entities[1]).since; month < s.meta.monthIndex; month++) {
    const { parent } = b.engine.statements(s, { scope: 'parent', to: month }), books = need(s.organization.parent).ledger.periods.find((p) => p.period === month);
    if (!parent || !books) throw Error('Missing parent');
    const bank = b.c.chart.leaves.reduce((n, a) => n - (a.class === 'equity' ? Number(s.bank.ledger.periods.find((p) => p.period === month)?.closing[a.leaf]) : 0), 0);
    // The bank's worth has its own company's in it already.
    expect(parent.investment).toBe(bank);
    expect(parent.doubleLeverage, `month ${month}`).toBe((bank + own(2, month)) / parent.equity);
    if (own(2, month) && own(1, month)) seen.push(month);
  }
  expect(seen.length).toBeGreaterThan(1);
  const now = need(b.engine.statements(s, { scope: 'parent' }).parent).doubleLeverage;
  expect([b.engine.organization(s).books?.doubleLeverage, b.engine.common(s).current?.doubleLeverage, s.organization.parent?.review?.debt.doubleLeverage]).toEqual([now, now, now]);
  const again = b.engine.load(b.engine.save(s));
  expect(b.engine.common(again).current?.doubleLeverage).toBe(now);
  expect(b.engine.forecast(b.engine.loadForecast(b.engine.forecastPacket(s)), { months: 2 })).toEqual(b.engine.forecast(s, { months: 2 }));
});
