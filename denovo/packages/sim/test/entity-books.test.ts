import { leafOf } from '../src/accounting/coa';
import { bankConfig, type Offering } from '@denovo/config';
import { it, expect } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { credit, debit, post } from '../src/index';
const $ = money.fromDollars;
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0411,
  treasury5y: 0.0421,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const setup: NewGameSetup = {
  seed: 'APPLICATIONS-1',
  bankName: 'Test Bank',
  homeState: 'CA',
  countyDeposits: 2_000_000_000,
  commonStock: $(3_000_000),
  surplus: $(27_000_000),
  preOpeningCosts: $(1_500_000),
  rates,
};
const engine = createEngine(bankConfig, { checkInvariants: true });

const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function offer(s: GameState, action: Offering['action'] = 'placement', shares = 300000): Offering {
  const q = engine.common(s).prices.find((p) => p.action === action)?.quote;
  if (!q) throw Error('Missing quote');
  return {
    authorized: true,
    action,
    shares,
    issuer: s.organization.parent ? 2 : 1,
    price: q.price,
    minimum: 1,
    settle: s.meta.monthIndex + 2,
  };
}

import { authoritySchema, CRA_RATINGS, entityBatch, type EntityOrder } from '@denovo/config';
import { ledgerBalance } from '../src/bank/bank';
import { accrueEntityTax } from '../src/bank/tax';
import { restrict } from '../src/bank/limitations';
import { closePeriod } from '../src/accounting/ledger';
import { form } from '../src/businesses/books';
import { checkCovered } from '../src/corporate/affiliates';
import { coverage } from '../src/businesses/books';
import fc from 'fast-check';

const { catalog: c } = engine;
const reload = (s: GameState) => engine.load(engine.save(s));
const order = (s: GameState, action: EntityOrder['action'], amount: number, id = 1): EntityOrder => ({
  action,
  month: s.meta.monthIndex,
  amount,
  id,
});
const request = (s: GameState, ...entityOrders: EntityOrder[]) => engine.submitDecisions(s, { entityOrders }).ok;
function qualified(s: GameState) {
  s.supervision.ratings.fill(1);
  s.cra.ratings[0] = CRA_RATINGS.indexOf('outstanding') + 1;
  s.supervision.nextExam = 99;
  s.supervision.reportDue = -1;
}
function launch(s: GameState, line: string, id = 1) {
  expect(
    engine.submitDecisions(s, {
      business: {
        action: 'launch',
        id,
        month: s.meta.monthIndex,
        terms: { line, ...(line==='advisory'?{wealth:{qualified:true,schedule:'blended',large:0,equity:0.6,fund:0,model:0,expires:240}}:{}), route: { mode: 'build', producers: 2, rampMonths: 6, platformCents: $(10000) } },
      },
    }).ok,
  ).toBe(true);
}
function ready(line = 'leasing', parent = false) {
  const s = engine.newGame({ ...setup, charter: 'national' });
  if (parent) {
    expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
    play(s, 4);
    expect(engine.submitDecisions(s, { common: offer(s) }).ok).toBe(true);
    play(s, 4);
    if (line === 'agency') {
      qualified(s);
      expect(engine.submitDecisions(s, { filings: { fhc: true } }).ok).toBe(true);
      play(s, 2);
    }
  } else play(s);
  qualified(s);
  launch(s, line);
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(false);
  play(s, line === 'advisory' || line === 'agency' ? 9 : 8);
  expect(engine.submitDecisions(s, { business: { action: 'renew', month: s.meta.monthIndex, id: 1 } }).ok).toBe(true);
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('effective');
  return s;
}
it.each(['leasing', 'advisory', 'processing', 'agency'])('settles %s once and reports only legal cash', (line) => {
  const parent = line === 'processing' || line === 'agency';
  const s = ready(line, parent);
  const o = order(s, 'capitalize', $(100000));
  expect(request(s, o)).toBe(true);
  expect(request(s, o)).toBe(false);
  const copy = reload(s);
  play(s);
  play(copy);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  const x = s.entityBooks?.children[0];
  expect(x, s.changes.at(-1)?.to?.toString()).toBeDefined();
  if (!x) throw Error();
  expect(x.owner).toBe(parent ? 2 : 1);
  expect(x.id).toBe(3);
  expect(ledgerBalance(c, x.ledger, c.roles.cash)).toBe($(100000));
  expect(s.bank.capital?.deductedInvestments ?? 0).toBe(line === 'advisory' ? $(100000) : 0);
  expect(request(s, order(s, 'commit', $(9999)))).toBe(false);
  expect(request(s, order(s, 'commit', $(10000)))).toBe(true);
  play(s);
  expect(request(s, order(s, 'commit', $(10000)))).toBe(false);
  const child = engine.entityStatements(s, 3, 'trailing');
  expect(child.cashFlow).toMatchObject({ opening: 0, closing: $(90000), operating: -$(10000), financing: $(100000) });
  expect(child.rows.at(-1)?.tax).toMatchObject({
    allowance: $(2700),
    federal: { loss: $(10000) },
    state: { loss: $(10000) },
  });
  const company = engine.statements(s);
  expect(engine.profitability(s).totals.net).toBe(company.income.totals.netIncome);
  for (const span of ['trailing', 'ytd', 'month', 'quarter'] as const) {
    const management = engine.profitability(s, { span });
    expect(management.totals.net).toBe(engine.statements(s, { span }).income.totals.netIncome);
    expect(engine.profitability(s, { entity: 3, span }).totals.net).toBe(
      engine.entityStatements(s, 3, span).income.totals.netIncome,
    );
    if (parent)
      for (const scope of ['parent', 'consolidated'] as const)
        expect(engine.profitability(s, { scope, span }).totals.net).toBe(
          engine.statements(s, { scope, span }).income.totals.netIncome,
        );
  }
  const bank = engine.statements(s, { scope: 'bank' });
  expect(company.cashFlow.closing).toBe(
    bank.cashFlow.closing + $(90000) + (parent ? engine.statements(s, { scope: 'parent' }).cashFlow.closing : 0),
  );
  expect(company.returns.length).toBe(parent ? 3 : 2);
  if (parent) {
    const books = engine.organization(s).books;
    expect(books?.doubleLeverage).toBe(((books?.investment ?? 0) + $(90000)) / (books?.parent.equity ?? 0));
    expect(company.income.totals.netIncome).toBe(engine.statements(s, { scope: 'parent' }).income.totals.netIncome);
  }
  expect(engine.hash(reload(s))).toBe(engine.hash(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
});

it('protects closed data and completes a signed order exactly once through recovery, runoff and forecast', () => {
  const s = ready();
  const capital = order(s, 'capitalize', $(50000));
  const before = engine.hash(s);
  const q = engine.previewEntities(s, [capital], { months: 2 });
  expect(q.forecast?.businesses[0]?.[0]?.entity?.id).toBe(3);
  expect(q.baseline?.businesses[0]?.[0]?.entity).toBeNull();
  expect(engine.hash(s)).toBe(before);
  expect(request(s, capital)).toBe(true);
  const tampered = structuredClone(s);
  if (tampered.entityBooks) tampered.entityBooks.pending[0] = order(s, 'capitalize', $(50001));
  expect(() => reload(tampered)).toThrow();
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 2 })).toEqual(q.forecast);
  play(s);
  expect(request(s, capital)).toBe(false);
  expect(request(s, order(s, 'advance', $(20000)))).toBe(true);
  play(s);
  const x = engine.entityStatements(s, 3);
  expect(x.cashFlow.closing).toBe($(69887.5));
  expect(x.rows[0]).toMatchObject({ fee: $(112.5), collateral: $(49887.5), tax: { allowance: $(30.38) } });
  expect(x.balance.totalLiabilities).toBe($(20000));
  const company = engine.statements(s);
  expect(engine.profitability(s).totals.net).toBe(company.income.totals.netIncome);
  const bank = engine.statements(s, { scope: 'bank' });
  expect(company.income.totals.netIncome).toBe(bank.income.totals.netIncome);
  expect(company.balance.totalAssets).toBe(bank.balance.totalAssets);
  expect(company.cashFlow.closing).toBe(bank.cashFlow.closing + $(69887.5));
  expect(engine.submitDecisions(s, { business: { id: 1, month: s.meta.monthIndex, action: 'runoff' } }).ok).toBe(true);
  const copy = reload(s);
  play(s);
  play(copy);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  expect(engine.entityStatements(s, 3).cashFlow.closing).toBe($(49887.5));
  expect(request(s, order(s, 'advance', $(500)))).toBe(false);
  play(s, 39);
  const after = reload(s);
  const bounded = engine.loadForecast(engine.forecastPacket(after));
  expect(bounded.entityBooks?.children[0]?.ledger.journal.length).toBe(0);
  expect(engine.forecast(bounded, { months: 3 })).toEqual(engine.forecast(after, { months: 3 }));
  expect(engine.entityStatements(after, 3, 'quarter', capital.month)).toMatchObject({ from: capital.month });
  expect(engine.statements(after, { to: capital.month, span: 'ytd' }).cashFlow.closing).toBe(
    engine.statements(after, { to: capital.month, scope: 'bank' }).cashFlow.closing + capital.amount,
  );
});

it('rejects forged authority, cash, tax, covered credit and ownership history', () => {
  const s = ready();
  expect(request(s, order(s, 'capitalize', $(50000)))).toBe(true);
  play(s);
  expect(request(s, order(s, 'advance', $(1000)))).toBe(true);
  play(s);
  for (const field of ['owner', 'tax', 'deposits', 'collateral', 'permit', 'period', 'duplicate', 'lost']) {
    const copy = structuredClone(s);
    const x = copy.entityBooks?.children[0],
      row = x?.history[1];
    if (!x || !row) throw Error();
    if (field === 'owner') x.owner = 2;
    if (field === 'tax') x.tax.nol++;
    if (field === 'collateral') row.collateral = 0;
    if (field === 'period') row.period++;
    if (field === 'deposits') x.ledger.balances[leafOf(c.chart, c.roles.serviceCharges)] = 1;
    if (field === 'permit') copy.governance.minutes.pop();
    if (field === 'duplicate') copy.entityBooks?.children.push(x);
    if (field === 'lost') delete copy.entityBooks;
    expect(() => reload(copy), field).toThrow();
  }
});

it('does not upstream paid-in capital or create uncollateralized credit', () => {
  const s = ready();
  expect(request(s, order(s, 'capitalize', $(10000)))).toBe(true);
  play(s);
  for (const action of ['distribute', 'advance'] as const) {
    // 2026-12-25, Stage 34 (U4): what is signed is what settles. Until then both were accepted here and refused at 11a.
    expect(request(s, order(s, action, $(10000)))).toBe(false);
    play(s);
    expect(engine.entityStatements(s, 3).rows[0]?.order).toBeNull();
    expect(engine.entityStatements(s, 3).cashFlow.closing).toBe($(10000));
  }
});
it('checks the last cent of both gross limits and refuses substituted market terms', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 1000000 }), (n) => {
      const item = coverage(c, form(c, 1, 'bhc_sub', 4), n, Math.ceil((n * 130) / 100));
      const other = { ...item, affiliate: 4 };
      expect(checkCovered(n * 10, [other], item).remaining).toBe(0);
      expect(() => checkCovered(n * 10, [other, { ...item, affiliate: 5, amount: 1 }], item)).toThrow();
      expect(() => checkCovered(n * 10, [], { ...item, amount: n + 1 })).toThrow();
      expect(() => checkCovered(n * 10, [], { ...item, marketTerms: false })).toThrow();
      expect(() =>
        checkCovered(n * 10, [], coverage(c, form(c, 1, 'bhc_sub', 4), n, Math.ceil((n * 130) / 100) - 1)),
      ).toThrow();
    }),
  );
});
it('accepts only dated exact cents and refuses player-supplied exemptions and arbitrary powers', () => {
  const o = { month: 4, id: 1, action: 'advance', amount: 123 };
  for (const item of [
    { ...o, exempt: true },
    { ...o, amount: 1.1 },
    { ...o, id: -1 },
    { ...o, amount: 0 },
    { ...o, action: 'deposit' },
  ])
    expect(entityBatch.safeParse([item]).success).toBe(false);
  expect(entityBatch.safeParse([o, o]).success).toBe(false);
  const a = bankConfig.authority;
  expect(authoritySchema.safeParse({ ...a, books: { ...a.books, benchmark: 'none' } }).success).toBe(false);
  expect(authoritySchema.safeParse({ ...a, profiles: [{ ...a.profiles[0], entity: 'financial_sub' }] }).success).toBe(
    false,
  );
});

import { determineFailure } from '../src/game/month/bank';
import { monthIndex } from '../src/core/ids';
import { createCalendar } from '../src/core/time';
import { settleEntities } from '../src/businesses/settle';

it('calculates separate 80% loss utilization with a narrower §382 ceiling only on the changed interest', () => {
  for (const change of [false, true]) {
    const x = form(c, 1, 'bank_sub', 5);
    const journal = (period: number, dr: string, cr: string, amount: number) =>
      post(c.chart, x.ledger, {
        period,
        phase: 'corporate',
        source: 'fixture',
        lines: [debit(dr, $(amount)), credit(cr, $(amount))],
      });
    journal(5, c.roles.cash, c.roles.surplus, 2000);
    journal(5, '8390', c.roles.cash, 1000);
    const loss = accrueEntityTax(c, x, 5, { yearEnd: true, quarterEnd: true }, 0, 0);
    closePeriod(c.chart, x.ledger);
    expect(loss.allowance).toBe($(270));
    if (change) restrict(c, x.tax, 6, $(10000));
    journal(6, c.roles.cash, '7190', 1000);
    const profit = accrueEntityTax(c, x, 6, { yearEnd: false, quarterEnd: false }, 0, 0);
    expect(profit.federal.used).toBe($(change ? 350 : 800));
    expect(profit.state.used).toBe($(change ? 350 : 800));
    expect(profit.current).toBe($(change ? 175.5 : 54));
    expect(profit.deferred).toBe(0);
  }
});
it('publishes separate positive returns, timing and OCI and eliminates the distribution once', () => {
  const s = ready();
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s);
  const x = s.entityBooks?.children[0];
  if (!x) throw Error();
  const journal = (dr: string, cr: string, n: number) =>
    post(c.chart, x.ledger, {
      period: s.meta.monthIndex,
      phase: 'corporate',
      source: 'fixture',
      lines: [debit(dr, $(n)), credit(cr, $(n))],
    });
  journal(c.roles.cash, '7190', 1000);
  journal(c.roles.provision, c.roles.unfundedReserve, 100);
  journal(c.config.securities.ledger.unrealized, '9510', 200);
  play(s);
  const child = engine.entityStatements(s, 3);
  expect(child.rows[0]?.tax).toMatchObject({
    current: $(270),
    timingAsset: $(27),
    allowance: $(27),
    ociLiability: $(54),
  });
  expect(child.income.totals).toMatchObject({ netIncome: $(630), otherComprehensiveIncome: $(146) });
  const co = engine.statements(s);
  expect(engine.profitability(s, { entity: 3 }).totals).toMatchObject({ net: $(630), tax: $(270), oci: $(146) });
  expect(engine.profitability(s).totals.oci).toBe(co.income.totals.otherComprehensiveIncome);
  expect(co.income.totals.netIncome).toBe(engine.statements(s, { scope: 'bank' }).income.totals.netIncome);
  expect(co.income.totals.incomeTax).toBe(engine.statements(s, { scope: 'bank' }).income.totals.incomeTax + $(270));
  expect(request(s, order(s, 'distribute', $(500)))).toBe(true);
  play(s);
  expect(engine.entityStatements(s, 3).cashFlow.financing).toBe(-$(500));
  expect(engine.statements(s).cashFlow.investing).toBe(
    engine.statements(s, { scope: 'bank' }).cashFlow.investing - $(500),
  );
  expect(engine.hash(reload(s))).toBe(engine.hash(s));
});
it('rechecks an atomic two-issuer batch and refuses a late rescue even with cash at a subsidiary', () => {
  const s = ready();
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s);
  qualified(s);
  launch(s, 'advisory', 2);
  play(s, 9);
  expect(engine.submitDecisions(s, { business: { action: 'renew', id: 2, month: s.meta.monthIndex } }).ok).toBe(true);
  play(s);
  // 2026-12-25, Stage 34 (U4): what is signed is what settles. The batch is refused whole as it is signed, for the advance alone; until then it was refused whole at 11a, and said so in the month's changes.
  expect(request(s, order(s, 'capitalize', $(100000), 2), order(s, 'advance', $(100000)))).toBe(false);
  play(s);
  expect(s.entityBooks?.children.length).toBe(1);
  expect(engine.entityStatements(s, 3).balance.totalLiabilities).toBe(0);
  expect(s.changes.filter((v) => v.control.startsWith('business.')).length).toBe(0);
  const m = s.meta.monthIndex;
  if (!s.bank.capital) throw Error();
  determineFailure(s, monthIndex(m - 1), s.bank.capital, -1, 3, () => undefined);
  const hash = engine.hash(s);
  expect(request(s, order(s, 'distribute', 1))).toBe(false);
  expect(() =>
    settleEntities(c, null, s, { phase: 'corporate', month: m, calendar: createCalendar(c.config.game.startDate) }),
  ).toThrow();
  expect(engine.hash(s)).toBe(hash);
});
it('keeps a due claim after suspension and never advances on missing authority', () => {
  const s = ready('advisory');
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s);
  expect(request(s, order(s, 'advance', $(10000)))).toBe(true);
  play(s);
  s.supervision.ratings.fill(4);
  play(s);
  expect(s.businesses.cases[0]?.status).toBe('suspended');
  expect(engine.entityStatements(s, 3).balance.totalLiabilities).toBe(0);
  expect(request(s, order(s, 'capitalize', 1))).toBe(false);
});

it('tests gross exposure before elimination and preserves the bank deduction only at bank scope', () => {
  const s = ready('advisory', true);
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s);
  expect(s.bank.capital?.deductedInvestments).toBe($(100000));
  expect(s.organization.parent?.review?.capital.deductedInvestments ?? 0).toBe(0);
  expect(request(s, order(s, 'advance', $(20000)))).toBe(true);
  play(s);
  const row = s.entityBooks?.children[0]?.history.at(-1);
  if (!row) throw Error();
  expect(row.fee).toBe($(112.5));
  expect(engine.statements(s, { scope: 'consolidated' }).returns).toHaveLength(3);
  row.collateral--;
  row.capital = 1;
  expect(() => engine.statements(s, { scope: 'consolidated' })).toThrow(/Regulation W/);
});

it('blocks competing orders when the issuer cannot fund both and excludes unauthorised and stale actions', () => {
  const s = ready();
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s);
  expect(request(s, order(s, 'commit', $(10000)), order(s, 'advance', $(20000)))).toBe(false);
  expect(request(s, order(s, 'commit', $(10000)))).toBe(true);
  const m = s.governance.minutes.at(-1);
  if (!m) throw Error();
  m.withdrawn = true;
  play(s);
  expect(engine.entityStatements(s, 3).cashFlow.closing).toBe($(100000));
  expect(s.entityBooks?.children[0]?.committed).toBeNull();
});

it('carries subsidiary operating obligations after consuming the quoted capital without charging it twice', () => {
  const s = ready('advisory');
  expect(request(s, order(s, 'capitalize', $(10000)))).toBe(true);
  play(s);
  expect(request(s, order(s, 'commit', $(10000)))).toBe(true);
  play(s);
  const paid = s.entityBooks?.children[0]?.committed;
  play(s);
  const d = s.entityBooks?.services?.desks[0],
    r = d?.history.at(-1);
  expect(r).toMatchObject({ funding: false, technology: false, won: 0, revenue: 0, payroll: 0 });
  expect(r?.unpaid).toBe(Number(r?.fixed) + Number(r?.shared) + c.config.wealth.review);
  const x = s.entityBooks?.children[0];
  if (!x || !r) throw Error();
  expect(ledgerBalance(c, x.ledger, c.roles.cash)).toBe(0);
  expect(ledgerBalance(c, x.ledger, c.roles.accruedExpenses)).toBe(-r.unpaid);
  expect(x.committed).toBe(paid);
  expect(x.ledger.periods.at(-1)?.netIncome).toBe(-r.unpaid);
  expect(engine.hash(reload(s))).toBe(engine.hash(s));
  expect(request(s, order(s, 'capitalize', $(100000)))).toBe(true);
  play(s, 2);
  expect(s.entityBooks?.services?.desks[0]?.history.at(-1)?.unpaid).toBe(0);
  expect(engine.hash(reload(s))).toBe(engine.hash(s));
});
