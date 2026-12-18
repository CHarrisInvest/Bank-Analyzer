import { noHold } from '../src/game/enforcement';
import { settleCommon } from '../src/corporate/common';
import { settleInstruments } from '../src/corporate/instruments';
import { regulatoryBase } from '../src/bank/capital';
import { instrumentSchema } from '@denovo/config';
import { wipe } from './wipe-equity';
import { holderAdjustment, playerAssessmentFigures } from '../src/game/assessments';
import { priceAssessment } from '../src/bank/assessment';
import { notePrice } from '../src/corporate/bank-notes';
import { bankConfig, instruments as rules, type InstrumentCommand, type Issue } from '@denovo/config';
import fc from 'fast-check';
import { it, expect } from 'vitest';
import {
  ratePositions,
  houseDepositAssumptions,
  economicValue,
  shockedRates,
  staticIncome,
  incomeWork,
  RATE_LINES,
  post,
  debit,
  credit,
  createEngine,
  marketRatesFromMacro,
  money,
  type GameState,
  type NewGameSetup,
} from '../src/index';
import { tierTwo, validIssue } from '../src/corporate/terms';
import { fixtureAssets } from './macro-fixture';
import { FIXTURE_BANKS, industryFixture } from './industry-fixture';
import { marketsFixture } from './markets-fixture';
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
const file = (s: GameState, kind: 'bhc' | 'fhc') => engine.submitDecisions(s, { filings: { [kind]: true } }).ok;
function must<T>(value: T | null | undefined) {
  if (value === null || value === undefined) throw Error('Missing fixture');
  return value;
}
const sub: Issue = {
  authorized: true,
  entity: 1,
  action: 'issue',
  kind: 'sub',
  rate: 'hybrid',
  months: 120,
  amount: $(1e6),
  callable: true,
};
const term: Issue = { ...sub, kind: 'term', rate: 'floating', months: 60, entity: 2, callable: false };
const pref: Issue = { ...sub, kind: 'preferred', months: 0, rate: 'reset' };
const submit = (s: GameState, instrument: InstrumentCommand) => engine.submitDecisions(s, { instrument }).ok;
function opening(group = false) {
  const s = engine.newGame(setup);
  if (group) expect(file(s, 'bhc')).toBe(true);
  play(s, group ? 4 : 2);
  if (group) expect(s.organization.parent).toBeTruthy();
  return s;
}
function check(s: GameState) {
  const h = engine.hash(s);
  const copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(h);
  const forecast = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(forecast, { months: 3 })).toEqual(engine.forecast(s, { months: 3 }));
  expect(engine.hash(s)).toBe(h);
  return copy;
}
it('runs off only qualifying principal in completed years', () => {
  expect([61, 60, 59, 48, 47, 36, 24, 12, 11, 0].map((m) => tierTwo(100, 120, m))).toEqual([
    100, 100, 80, 80, 60, 60, 40, 20, 0, 0,
  ]);
  expect(tierTwo(100, 59, 59)).toBe(0);
  expect(tierTwo(100, 0, null)).toBe(100);
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1e9 }), fc.integer({ min: 0, max: 600 }), (face, left) => {
      const got = tierTwo(face, 600, left);
      return got >= 0 && got <= face && got <= tierTwo(face, 600, left + 1);
    }),
  );
});
it('restricts tenors, entities, coupons, reservations and market access', () => {
  for (const m of [35, 36, 37, 119, 120, 121])
    expect(validIssue({ ...term, kind: 'senior', months: m })).toBe(m >= 36 && m <= 120);
  for (const m of [59, 60, 61]) expect(validIssue({ ...sub, rate: 'fixed', months: m })).toBe(m >= 60);
  expect(validIssue({ ...term, entity: 1 })).toBe(false);
  const s = opening(),
    h = engine.hash(s);
  expect(submit(s, { ...sub, authorized: false } as unknown as Issue)).toBe(false);
  const q = engine.quote(s, sub);
  expect(q?.available).toBe(true);
  expect(q?.underwriting).toBe($(20000));
  expect(q?.coupon).toBeCloseTo(must(rates.curveYields[4]) + must(q).spread);
  expect(engine.previewInstrument(s, sub).result.ok).toBe(true);
  expect(engine.hash(s)).toBe(h);
  s.rates = { ...s.rates, creditSpread: rules.stressClose + rules.benchmark };
  expect(submit(s, sub)).toBe(false);
});
it.each([sub, pref, { ...sub, kind: 'perpetual', months: 0 } as Issue])(
  'settles a bank $kind once, retains the schedule and reconciles capital',
  (t) => {
    const s = opening();
    expect(submit(s, t)).toBe(true);
    expect(submit(s, t)).toBe(false);
    const copy = check(s);
    play(s, 2);
    play(copy, 2);
    expect(engine.hash(s)).toBe(engine.hash(copy));
    const i = must(s.bank.finance.issues[0]);
    expect(i.par).toBe(t.amount);
    expect(i.eligible).toBe(t.kind === 'preferred' ? 0 : t.amount);
    expect(must(s.bank.capital).tier1 - must(s.bank.capital).cet1).toBe(t.kind === 'preferred' ? i.quote.net : 0);
    play(s, 3);
    if (t.kind === 'preferred') expect(i.skipped).toBe(i.start + 3);
    else expect(i.accrued).toBe(0);
    check(s);
  },
);
it('funds the parent independently and eliminates a subsequent authorized contribution', () => {
  const s = opening(true),
    control = engine.load(engine.save(s));
  expect(submit(s, term)).toBe(true);
  play(s, 2);
  play(control, 2);
  expect(s.bank.ledger.balances).toEqual(control.bank.ledger.balances);
  expect(must(s.organization.parent).unpaidSince).toBeNull();
  expect(must(must(control.organization.parent).review).input.overdue).toBe(true);
  const copy = check(s);
  expect(submit(s, { action: 'contribute', entity: 2, authorized: true, amount: $(5e5) })).toBe(true);
  play(s, 2);
  play(copy, 2);
  const earnings = must(s.bank.ledger.periods.at(-1)).netIncome - must(copy.bank.ledger.periods.at(-1)).netIncome;
  expect(must(s.bank.capital).cet1 - must(copy.bank.capital).cet1).toBe($(5e5) + earnings);
  expect(must(must(s.organization.parent).review).capital.cet1).toBe(
    must(must(copy.organization.parent).review).capital.cet1 + earnings,
  );
  play(s, 5);
  check(s);
  engine.statements(s, { scope: 'company', span: 'year' });
});
it('invests only against identified external supply', () => {
  const e = createEngine(bankConfig, {
    assets: { ...fixtureAssets(), industry: industryFixture(), markets: marketsFixture() },
    checkInvariants: true,
  });
  const settings = { ...setup, homeCounty: 0 };
  delete settings.rates;
  const s = e.newGame(settings);
  expect(
    e.submitDecisions(s, {
      modes: { securities: 'manual' },
      securitiesPolicy: { targetCashShareOfAssets: 1, targetShareOfAssets: 0 },
    }).ok,
  ).toBe(true);
  e.advance(s, { target: { months: 2 }, stopOn: [] });
  const buy = { entity: 1, action: 'buyBond', amount: $(100000), issuer: 1, authorized: true } as const;
  expect(e.submitDecisions(s, { instrument: { ...buy, issuer: 0 } }).ok).toBe(false);
  expect(e.submitDecisions(s, { instrument: buy }).ok).toBe(true);
  e.advance(s, { target: { months: 4 }, stopOn: [] });
  expect(s.bank.finance.orders[0]?.reason).toContain('Non-objection');
  expect(s.bank.finance.holdings[0]?.issuer).toBe(1);
  expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
});

function transact(s: GameState, t: InstrumentCommand) {
  expect(submit(s, t)).toBe(true);
  play(s, 2);
  return must(s.bank.finance.orders.at(-1));
}
function earned(group = false) {
  const s = engine.newGame({ ...setup, commonStock: $(10000000), surplus: $(90000000) });
  if (group) expect(file(s, 'bhc')).toBe(true);
  expect(
    engine.submitDecisions(s, {
      modes: { securities: 'manual', funding: 'manual' },
      minimumCashShareOfDeposits: 0.15,
    }).ok,
  ).toBe(true);
  const { roles, chart } = engine.catalog;
  post(chart, s.bank.ledger, {
    period: 0,
    phase: 'accrual',
    source: 'fixture.revenue',
    lines: [debit(roles.cash, $(20000000)), credit(roles.serviceCharges, $(20000000))],
  });
  play(s, group ? 4 : 2);
  return s;
}
it('prices actual subscription, denomination, premium, discount and placement costs', () => {
  const s = opening();
  const ask = { ...sub, amount: $(5e7) };
  expect(engine.quote(s, ask)?.available).toBe(false);
  const q = must(engine.quote(s, { ...ask, minimum: $(1e6) }));
  expect(q.subscribed).toBeLessThan(ask.amount);
  expect(q.subscribed % $(1000)).toBe(0);
  expect(q.available).toBe(true);
  expect(q.privatePlacement).toBe(true);
  expect(q.base_bps).toBeGreaterThanOrEqual(400);
  expect(q.spread).toBeCloseTo((q.base_bps + q.size_bps + q.liquidity_bps) / 10000 + q.market);
  for (const retail of [false, true]) {
    const issue = must(engine.quote(s, { ...pref, retail }));
    expect(issue.type_bps).toBe(125);
    expect(issue.underwriting).toBe(retail ? $(31500) : $(12500));
    expect(validIssue({ ...pref, retail, amount: pref.amount + $(25) })).toBe(retail);
  }
  const coupons = [0.95, 1, 1.05].map((price) => {
    const q = must(engine.quote(s, { ...sub, price, rate: 'fixed' }));
    expect(q.proceeds).toBe(sub.amount * price);
    expect(q.net).toBe(q.proceeds - q.legal - q.underwriting);
    return q.coupon;
  });
  expect(new Set(coupons).size).toBe(3);
  expect([...coupons].sort((a, b) => a - b)).toEqual(coupons);
});
it('can withdraw on market disruption between authorization and settlement', () => {
  const s = opening();
  expect(submit(s, sub)).toBe(true);
  play(s);
  const loaded = check(s);
  loaded.rates = { ...rates, creditSpread: rules.slippage + rules.benchmark + 0.001 };
  play(loaded);
  expect(loaded.bank.finance.orders[0]?.status).toBe('denied');
  expect(loaded.bank.finance.postings).toHaveLength(0);
  expect(loaded.bank.finance.issues).toHaveLength(0);
});
it('services and amortizes a discounted bullet to the last cent through year boundaries', () => {
  const s = earned(),
    t = { ...sub, months: 60, rate: 'fixed', price: 0.97 } as const;
  const order = transact(s, t);
  const i = must(s.bank.finance.issues[0]);
  expect(i.adjustment).toBe($(65000));
  play(s);
  expect(i.eligible).toBe($(800000));
  expect(i.accrued).toBe(money.roundHalfAway((t.amount * i.coupon) / 12));
  play(s, 58);
  expect(i.eligible).toBe(0);
  const copy = check(s);
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect([i.par, i.accrued, i.adjustment]).toEqual([0, 0, 0]);
  expect(i.retired).toBe(order.due + 60);
  const lines = s.bank.finance.postings;
  expect(lines.filter((p) => p.source === 'note.amortize').reduce((v, p) => v + p.amount, 0)).toBe($(65000));
  expect(lines.filter((p) => p.source === 'note.repaid').map((p) => p.amount)).toEqual([t.amount]);
  check(s);
});
it('calls 10NC5 only at or after 60 completed months and rechecks capital', () => {
  const s = earned();
  const issue = transact(s, sub);
  const i = must(s.bank.finance.issues[0]);
  const call = { authorized: true, entity: 1, action: 'call', id: issue.id, amount: sub.amount } as const;
  play(s, 57);
  const copy = check(s);
  expect(transact(s, call).status).toBe('denied');
  expect(i.par).toBe(sub.amount);
  play(copy);
  expect(transact(copy, call).status).toBe('settled');
  expect(copy.bank.finance.issues[0]?.retired).toBe(issue.due + 60);
  check(copy);
});
it('fixes a hybrid at observation, leaves the completed coupon intact and resets prospectively', () => {
  const s = earned();
  transact(s, sub);
  const i = must(s.bank.finance.issues[0]);
  play(s, 59);
  const old = i.coupon;
  expect(old).toBe(i.quote.coupon);
  s.rates = { ...rates, sofr: 0.09 };
  const copy = check(s);
  play(s);
  play(copy);
  expect(engine.hash(s)).toBe(engine.hash(copy));
  expect(i.coupon).toBeCloseTo(0.09 + i.quote.spread);
  expect(i.nextReset).toBe(i.start + 63);
  expect(s.bank.finance.postings.filter((p) => p.source === 'note.interestPaid').at(-1)?.amount).toBe(
    3 * money.roundHalfAway((old * i.par) / 12),
  );
  play(s);
  expect(i.accrued).toBe(money.roundHalfAway((i.coupon * i.par) / 12));
  check(s);
});
it('skips without debt arrears, restores priority on payment and charges repurchases against equity', () => {
  const s = earned();
  const o = transact(s, pref),
    i = must(s.bank.finance.issues[0]);
  play(s, 3);
  expect(i.skipped).toBe(i.start + 3);
  expect(i.accrued).toBe(0);
  expect(engine.distributions(s, $(1)).limits[0]?.reasons).toContain('Prior-ranking claim');
  play(s);
  const action = {
    authorized: true,
    id: o.id,
    entity: 1,
    action: 'dividend',
    amount: money.roundHalfAway((i.par * i.coupon) / 4),
  } as const;
  expect(transact(s, action).status).toBe('settled');
  expect(i.skipped).toBeNull();
  expect(s.bank.finance.postings.find((p) => p.source === 'preferred.payment')?.amount).toBe(action.amount);
  for (const amount of [$(25000), $(25000), $(1000)]) {
    expect(transact(s, { ...action, action: 'purchase', amount }).status).toBe(
      amount === $(1000) ? 'denied' : 'settled',
    );
  }
  const premiums = s.bank.finance.postings.filter((p) => p.source === 'preferred.premium').map((p) => p.amount);
  expect(must(premiums[1])).toBeGreaterThan(must(premiums[0]));
  for (const amount of [$(99000), $(250000), $(100000)]) {
    expect(transact(s, { ...action, action: 'tender', amount }).status).toBe(
      amount === $(250000) ? 'settled' : 'denied',
    );
  }
  expect(i.par).toBe($(700000));
  check(s);
});
it('keeps previously contracted parent principal due without an automatic rollover', () => {
  const s = opening(true);
  const o = transact(s, { ...term, months: 12 });
  play(s, 11);
  const copy = check(s);
  play(s);
  play(copy);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  const i = must(s.bank.finance.issues[0]);
  expect(i.par).toBe(term.amount);
  expect(i.missed).toBe(o.due + 12);
  expect(i.accrued).toBeGreaterThan(0);
  expect(s.organization.parent?.review?.input.overdue).toBe(true);
  expect(s.bank.finance.issues).toHaveLength(1);
  expect(s.status).toBe('active');
  check(s);
});

function withUpstream() {
  const s = earned(true);
  const dividend = {
    entity: 1,
    authorized: true,
    action: 'special',
    declare: s.meta.monthIndex,
    lag: 0,
    seekExcess: false,
    amount: $(2500000),
  } as const;
  expect(engine.submitDecisions(s, { dividend }).ok).toBe(true);
  play(s, 2);
  expect(s.distributions.orders.at(-1)?.status).toBe('paid');
  return s;
}
it('reserves stock once, charges unused commitment, limits draws and restores line after repayment', () => {
  const s = withUpstream();
  const o = transact(s, { ...term, kind: 'line' });
  expect(o.status).toBe('settled');
  const i = must(s.bank.finance.issues[0]);
  expect(i.par).toBe(0);
  play(s);
  expect(i.accrued).toBe(money.roundHalfAway((term.amount * rules.commitment) / 12));
  expect(transact(s, term).status).toBe('denied');
  const draw = { action: 'draw', entity: 2, authorized: true, id: o.id, amount: term.amount } as const;
  expect(transact(s, draw).status).toBe('settled');
  expect(transact(s, { ...draw, amount: 1 }).status).toBe('denied');
  expect(i.par).toBe(term.amount);
  expect(transact(s, { ...draw, action: 'repay' }).status).toBe('settled');
  expect(i.par).toBe(0);
  expect(i.retired).toBeNull();
  expect(engine.instruments(s).issues[0]?.available).toBe(term.amount);
  check(s);
});
it.each(['senior', 'sub', 'preferred'] as const)(
  'distinguishes external parent %s from subsidiary capital',
  (kind) => {
    const s = withUpstream(),
      control = check(s);
    const t: Issue = { ...(kind === 'preferred' ? pref : sub), entity: 2, kind };
    const o = transact(s, t);
    expect(o.status).toBe('settled');
    play(control, 2);
    expect(s.bank.capital).toEqual(control.bank.capital);
    const before = must(control.organization.parent?.review),
      after = must(s.organization.parent?.review);
    expect(after.capital.cet1).toBe(before.capital.cet1);
    expect(after.capital.tier1 - before.capital.tier1).toBe(kind === 'preferred' ? o.quote?.net : 0);
    expect(after.capital.tier2 - before.capital.tier2).toBe(kind === 'sub' ? t.amount : 0);
    expect(after.debt.debt).toBe(kind === 'preferred' ? 0 : t.amount);
    play(s, 3);
    check(s);
  },
);
it('refinances with separately funded cash ahead of the bullet and does not reuse it', () => {
  const s = withUpstream();
  const o = transact(s, { ...term, months: 12 });
  play(s, 8);
  const replacement = transact(s, { ...sub, kind: 'senior', entity: 2 });
  expect(replacement.status).toBe('settled');
  expect(replacement.quote?.type_bps).toBe(-60);
  play(s, 2);
  expect(s.bank.finance.issues[0]?.retired).toBe(o.due + 12);
  expect(engine.valuation(s).current?.debt.parent.face).toBe(sub.amount);
  expect(s.organization.parent?.review?.debt.debt).toBe(sub.amount);
  check(s);
});
it('reconciles unencumbered cash, subsidiary preferred and the common investment', () => {
  const s = withUpstream();
  const o = transact(s, pref);
  play(s);
  const i = must(s.bank.finance.issues[0]);
  const dividend = {
    action: 'dividend',
    entity: 1,
    authorized: true,
    id: o.id,
    amount: money.roundHalfAway((i.par * i.coupon) / 4),
  } as const;
  expect(transact(s, dividend).status).toBe('settled');
  for (const scope of ['company', 'bank', 'parent', 'consolidated'] as const)
    engine.statements(s, { scope, span: 'year' });
  check(s);
});

it('separates the issuer benefit and the holder surcharge at the deductible', () => {
  const s = opening();
  transact(s, sub);
  const cfg = bankConfig.assessments;
  const figures = playerAssessmentFigures(engine.catalog, s, 'establishedSmall');
  const price = priceAssessment(cfg, figures, 0.014);
  expect(price.unsecuredAdjustment).toBeGreaterThan(0);
  expect(price.unsecuredAdjustment).toBeLessThanOrEqual(Math.min(price.initial / 2, 5));
  expect(priceAssessment(cfg, { ...figures, pricing: 'newSmall' }, 0.014).unsecuredAdjustment).toBe(0);
  const tier = $(1e6),
    base = $(5e6);
  expect([$(29999), $(30000), $(30001)].map((held) => holderAdjustment(held, tier, base))).toEqual([
    0, 0, 0.00001,
  ]);
  expect(holderAdjustment($(130000), tier, base)).toBe(1);
  expect(priceAssessment(cfg, { ...figures, dida: 1 }, 0.014).total).toBeCloseTo(price.total + 1);
});
it('values named clean price and risk and never transfers a failed note to a resolution buyer', () => {
  const banks = FIXTURE_BANKS.map((v, index) =>
    index === 2 ? { ...v, values: { ...v.values, cash: 32000000, subordinatedDebt: 2000000 } } : v,
  );
  const e = createEngine(bankConfig, {
    assets: { ...fixtureAssets(), industry: industryFixture({ banks }), markets: marketsFixture() },
    checkInvariants: true,
  });
  const settings = { ...setup, homeCounty: 0 };
  delete settings.rates;
  const s = e.newGame(settings);
  expect(
    e.submitDecisions(s, { modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 })
      .ok,
  ).toBe(true);
  const step = (months: number) => e.advance(s, { target: { months }, stopOn: [] });
  step(2);
  const buy = { entity: 1, action: 'buyBond', amount: $(1500000), issuer: 2, authorized: true } as const;
  const offer = must(e.bankNote(s, 2));
  expect(offer.supply).toBeGreaterThan(buy.amount);
  expect(offer.name).toBeTruthy();
  expect(e.submitDecisions(s, { instrument: buy }).ok).toBe(true);
  const hash = e.hash(s);
  expect(e.forecast(e.loadForecast(e.forecastPacket(s)), { months: 4 })).toEqual(e.forecast(s, { months: 4 }));
  expect(e.hash(s)).toBe(hash);
  step(3);
  const h = must(s.bank.finance.holdings[0]);
  const v = e.securities(s);
  expect(v.totals.par).toBe(1500000);
  expect(v.totals.marketValue).toBe((h.cost + h.mark) / 100);
  expect(v.totals.interestReceivable).toBe(7500);
  expect(v.totals.pledged).toBe(0);
  expect(v.totals.freeToSell).toBe(0);
  expect(v.totals.durationYears).toBeCloseTo(h.duration);
  expect(v.principalDue[h.due - s.meta.monthIndex]).toBe(1500000);
  expect(must(s.bank.capital).items.find((x) => x.id === 'security:sub_debt_banks')?.exposure).toBe(h.cost);
  expect(e.rateRisk(s).base.value).toBeGreaterThan(0);
  // Isolate this AFS holding from the rest of the portfolio. Its fixed
  // coupon survives a shock, but EVE must move by its full clean mark once.
  const c = e.catalog;
  const positions = ratePositions(c, s.bank, s.rates, s.meta.monthIndex, houseDepositAssumptions(c), 36).filter(
    (p) => p.line === RATE_LINES.indexOf('securities'),
  );
  expect(positions).toHaveLength(1);
  const shock = must(bankConfig.rateRisk.scenarios.find((v) => v.id === 'up200'));
  for (const scenario of [shock, null])
    expect(staticIncome(c, positions, incomeWork(positions, 12), s.rates, 12, scenario)).toBeCloseTo(
      h.coupon * h.par,
      4,
    );
  const without = { ...s.bank, finance: { ...s.bank.finance, holdings: [] } };
  const move = economicValue(c, s.bank, positions, s.rates, shock) - economicValue(c, without, [], s.rates, shock);
  const price = notePrice(shockedRates(c, s.rates, shock), h.grade, h.due - s.meta.monthIndex + 1, h.coupon);
  expect(move).toBeCloseTo(price.price * h.par - h.cost - h.mark, 4);
  expect(move).toBeLessThan(0);
  expect(playerAssessmentFigures(e.catalog, s, 'newSmall').dida).toBeGreaterThan(0);
  const before = e.load(e.save(s));
  expect(
    e.submitDecisions(before, {
      instrument: { action: 'sellBond', id: h.id, amount: h.par, entity: 1, authorized: true },
    }).ok,
  ).toBe(true);
  e.advance(before, { target: { months: 2 }, stopOn: [] });
  expect(before.bank.finance.holdings).toHaveLength(0);
  expect(e.hash(e.load(e.save(before)))).toBe(e.hash(before));
  wipe(s, h.issuer, e);
  step(1);
  expect(s.industry?.closed[h.issuer]).toBe(s.meta.monthIndex - 1);
  expect(s.industry?.failures.at(-1)?.kind).toBe('wholeBank');
  expect(h.failed).toBe(true);
  expect(e.bankNote(s, h.issuer)).toBeNull();
  const copy = e.load(e.save(s));
  const forecast = e.forecast(e.loadForecast(e.forecastPacket(s)), { months: 2 });
  expect(forecast).toEqual(e.forecast(s, { months: 2 }));
  step(1);
  e.advanceMonth(copy);
  expect(e.hash(copy)).toBe(e.hash(s));
  expect(s.bank.finance.holdings).toHaveLength(0);
  expect(s.bank.finance.events.at(-1)?.detail).toMatch(/receivership/);
  expect(e.hash(e.load(e.save(s)))).toBe(e.hash(s));
});
it('marks a worse public rating down without repricing the coupon', () => {
  const good = notePrice(rates, 3, 120, 0.06),
    bad = notePrice(rates, 8, 120, 0.06);
  expect(good.price).toBeGreaterThan(bad.price);
  expect(good.yield).toBeLessThan(bad.yield);
  expect(good.duration).toBeGreaterThan(0);
  expect(good.duration).toBeLessThan(10);
  expect(notePrice(rates, 3, 120, good.yield).price).toBeCloseTo(1, 10);
});

it('keeps signed mandates dormant after the bank has failed', () => {
  const s = opening(true);
  expect(submit(s, sub)).toBe(true);
  expect(submit(s, term)).toBe(true);
  const period = s.meta.monthIndex,
    loss = $(4e7),
    c = engine.catalog;
  post(c.chart, s.bank.ledger, {
    period,
    phase: 'opex',
    source: 'fixture.loss',
    lines: [debit('8390', loss), credit(c.roles.cash, loss)],
  });
  play(s);
  expect(s.status).toBe('failed');
  expect(s.bank.finance.postings).toHaveLength(0);
  expect(submit(s, term)).toBe(false);
  const copy = engine.load(engine.save(s));
  expect(engine.forecast(copy, { months: 12 }).months).toHaveLength(0);
  expect(copy.bank.finance.issues).toHaveLength(0);
});
it('uses the prior preferred coupon on a five-year reset and does not accumulate the skips', () => {
  const s = earned();
  transact(s, pref);
  play(s, 58);
  const i = must(s.bank.finance.issues[0]);
  const old = money.roundHalfAway((i.par * i.coupon) / 4);
  s.rates = { ...rates, curveYields: rates.curveYields.map((y) => y + 0.01) };
  expect(transact(s, { authorized: true, entity: 1, action: 'dividend', id: i.id, amount: old }).status).toBe(
    'settled',
  );
  expect(i.coupon).toBeCloseTo(i.quote.coupon + 0.01);
  expect(i.nextReset).toBe(i.start + 120);
  expect(i.skipped).toBeNull();
  expect(s.bank.finance.postings.filter((p) => p.source === 'preferred.payment').map((p) => p.amount)).toEqual([
    old,
  ]);
  check(s);
});
it('rejects inconsistent authority, carrying balance and coupon on a freshly encoded file', () => {
  const s = opening();
  transact(s, sub);
  const i = must(s.bank.finance.issues[0]);
  const clean = engine.save(s);
  for (const change of [
    { par: i.par + 1 },
    { coupon: i.coupon + 0.01 },
    { adjustment: i.adjustment - 1 },
    { eligible: 0 },
  ]) {
    const copy = engine.load(clean);
    Object.assign(must(copy.bank.finance.issues[0]), change);
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
  must(s.bank.finance.orders[0]).command.amount += 1;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('uses gross holdings independently at each scope after a capital loss', () => {
  const base = (common: number, items: Parameters<typeof regulatoryBase>[4]) =>
    regulatoryBase(bankConfig.capital, common, { timing: 0, lossCarryforward: 0 }, 0, items);
  const bank = base(400, () => [{ id: 'security:sub_debt_banks', exposure: 105, weight: 1 }]);
  expect(bank.deductedInvestments).toBe(5);
  expect(bank.cet1).toBe(395);
  expect(bank.riskWeightedAssets).toBe(100);
  expect(base(420, () => bank.items).deductedInvestments).toBe(0);
  expect(base(396, () => bank.items).deductedInvestments).toBe(6);
});
it('validates the placement tables, forecast settlements and persisted fixings', () => {
  expect(instrumentSchema.safeParse({ ...rules, tenderMin: rules.tenderMax + 0.01 }).success).toBe(false);
  const s = opening();
  const t = { ...sub, rate: 'floating' } as const;
  const projected = engine.previewInstrument(s, t).forecast?.instruments;
  expect(projected?.[1]?.orders[0]?.status).toBe('settled');
  expect(projected?.[1]?.postings.length).toBeGreaterThan(0);
  expect(s.bank.finance.orders).toHaveLength(0);
  transact(s, t);
  play(s, 3);
  check(s);
  must(s.bank.finance.issues[0]).coupon += 0.005;
  expect(() => engine.load(engine.save(s))).toThrow();
});
it('keeps preferred proceeds out of the common book return, including across exchange', () => {
  const s = opening();
  const o = transact(s, pref);
  expect(o.status).toBe('settled');
  expect(file(s, 'bhc')).toBe(true);
  play(s, 5);
  expect(s.organization.parent).toBeTruthy();
  const company = must(engine.statements(s, { scope: 'company', span: 'quarter' }));
  expect(s.governance.quarters.at(-1)?.book).toBe(company.commonEquity);
  expect(company.balance.totalEquity - company.commonEquity).toBe(o.quote?.net);
  check(s);
});

it('values only external common through formation, direct issuance and downstream settlement',()=>{
  const base=opening(true);
  const path=(issue?:Issue,support=false)=>{
    const s=engine.load(engine.save(base));
    if(issue)expect(submit(s,issue)).toBe(true);
    play(s,2);
    if(support)expect(submit(s,{action:'contribute',entity:2,authorized:true,amount:$(500000)})).toBe(true);
    play(s,6);
    const v=must(engine.valuation(s).current);
    const group=must(s.organization.parent?.review);
    expect(v.claim.book).toBe(group.capital.tangibleEquity-v.debt.preferred);
    expect(v.claim.shares).toBe(3000000);
    expect(v.capital.investment).toBe(v.capital.bankEquity-v.debt.preferred);
    expect(v.power.formation).toBe(7537085);
    expect(v.power.parentTax).toBe(0);
    expect(v.power.overhead).toBeGreaterThan(0);
    expect(v.power.earnings).toBe(v.power.bankPretax-v.power.bankTax+v.power.parentPretax-v.debt.bank.preferred);
    return v;
  };
  const plain=path(),loan=path(term),support=path(term,true),bond=path(sub),preferred=path(pref);
  expect(plain.funding.defaulted).toBe(true);
  expect(bond.funding.defaulted).toBe(true);
  expect(loan.funding.defaulted).toBe(false);
  expect(loan.capital.bankEquity).toBe(plain.capital.bankEquity);
  expect(loan.claim.book).toBeLessThan(plain.claim.book);
  expect(loan.power.earnings).toBeLessThan(plain.power.earnings);
  expect(support.capital.parentCash).toBe(Number(loan.capital.parentCash)-$(500000));
  expect(support.claim.book-loan.claim.book).toBe(support.power.reported-loan.power.reported+support.capital.aoci-loan.capital.aoci);
  expect(bond.debt.bank.interest).toBeGreaterThan(0);
  expect(preferred.debt.bank.preferred).toBeGreaterThan(0);
  expect(preferred.debt.preferred).toBeGreaterThan(0);
  expect(preferred.claim.book-plain.claim.book).toBe(preferred.power.reported-plain.power.reported+preferred.capital.aoci-plain.capital.aoci);
});

it.each([
  ['preferred', pref],
  ['premium note', { ...sub, rate: 'fixed', price: 1.05 }],
  ['discount note', { ...sub, rate: 'fixed', price: 0.98 }],
] satisfies [string, Issue][])(
  'reserves growth room once across a bank %s and common settlement at 11a', (_, issue) => {
    const s = opening();
    play(s);
    const price = must(engine.common(s).prices.find(p => p.action === 'placement')?.quote).price;
    const settle = s.meta.monthIndex + 2;
    expect(engine.submitDecisions(s, {
      common: { action: 'placement', issuer: 1, authorized: true, price, shares: 100000, minimum: 1, settle },
    }).ok).toBe(true);
    play(s);
    expect(submit(s, issue)).toBe(true);
    play(s);
    const { net, subscribed } = must(s.bank.finance.orders.at(-1)?.quote);
    const charge = issue.kind === 'preferred' || issue.price === 1.05 ? net : subscribed;
    const trial = (room: number) => {
      const copy = engine.load(engine.save(s));
      const hold = { ...noHold(), borrowRoom: room, termRoom: subscribed };
      settleInstruments(engine.catalog, copy, settle, hold, null);
      expect(copy.bank.finance.orders.at(-1)?.status).toBe('settled');
      settleCommon(engine.catalog, copy, settle, hold);
      return { order: must(copy.common.orders.at(-1)), hold };
    };
    const common = must(trial(Infinity).order.result).net;
    expect(common).toBeGreaterThan(0);
    const tight = trial(charge + common - 1);
    expect(tight.order.status).toBe('failed');
    expect(tight.order.reason).toBe('Growth hold');
    expect(tight.hold.borrowRoom).toBe(common - 1);
    const exact = trial(charge + common);
    expect(exact.order.status).toBe('settled');
    expect(exact.hold.borrowRoom).toBe(0);
    expect(exact.hold.termRoom).toBe(issue.kind === 'preferred' ? subscribed : 0);
  },
);
