import { ENFORCEMENT_ACTIONS } from '@denovo/config';
import { settleCommon } from '../src/corporate/common';
import { noHold } from '../src/game/enforcement';
import { leafOf } from '../src/accounting/coa';
import { bankConfig, type Offering } from '@denovo/config';
import { it, expect } from 'vitest';
import { createEngine, marketRatesFromMacro, money, type GameState, type NewGameSetup } from '../src/index';
import { credit, debit, post } from '../src/index';
import { ownershipTest, type Register } from '../src/corporate/register';
import { builtIn, restrict, roll, usage } from '../src/bank/limitations';
import { commonProblem } from '../src/corporate/common-validation';
import { commonCommand } from '@denovo/config';
import fc from 'fast-check';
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
function start(months = 3, bhc = false) {
  const s = engine.newGame(setup);
  if (bhc) expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, months);
  return s;
}
it.each(['placement', 'rights', 'director', 'employee'] as const)('settles %s on the dated register', (action) => {
  const s = start(),
    t = offer(s, action, action === 'director' || action === 'employee' ? 30000 : 300003);
  const before = engine.hash(s);
  const preview = engine.previewCommon(s, t, { months: 6 });
  expect(engine.hash(s)).toBe(before);
  expect(preview.comparison?.executed).toBe(true);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  const copy = engine.load(engine.save(s));
  const packet = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(packet, { months: 6 })).toEqual(preview.forecast);
  play(s, 4);
  play(copy, 4);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  const o = s.common.orders[0],
    b = o?.final;
  expect(o?.status).toBe('settled');
  if (!b) throw Error('Missing book');
  expect(b.filled).toBeGreaterThan(0);
  expect(b.allocations.reduce((v, a) => v + a.allocated, 0)).toBe(b.filled);
  expect(b.net).toBe(b.filled * t.price - b.fees);
  expect(s.closes[t.settle]?.bank.flows.financing.capitalAndDistributions).toBe(b.net);
  expect(s.valuation.history[t.settle - 1]?.claim.shares).toBe(3000000);
  expect(s.valuation.history[t.settle]?.claim.shares).toBe(3000000 + b.filled);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});
it('keeps the external raise at the parent', () => {
  const s = start(4, true);
  expect(s.organization.parent).toBeTruthy();
  const t = offer(s);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 4);
  expect(s.common.orders[0]?.status).toBe('settled');
  expect(s.closes[t.settle]?.parent?.flows.financing.capitalAndDistributions).toBe(s.common.orders[0]?.result?.net);
  expect(s.closes[t.settle]?.bank.flows.financing.capitalAndDistributions).toBe(0);
  expect(engine.hash(engine.load(engine.save(s)))).toBe(engine.hash(s));
});

const save = (s: GameState) => engine.load(engine.save(s));
function earned() {
  const s = engine.newGame(setup);
  const { roles, chart } = engine.catalog;
  engine.submitDecisions(s, { modes: { securities: 'manual', funding: 'manual' }, minimumCashShareOfDeposits: 0.15 });
  post(chart, s.bank.ledger, {
    period: 0,
    phase: 'accrual',
    source: 'fixture.revenue',
    lines: [debit(roles.cash, $(10000000)), credit(roles.serviceCharges, $(10000000))],
  });
  play(s, 3);
  return s;
}
it.each(['expired', 'cancelled', 'failed'] as const)('leaves no equity or cash leg when %s', (status) => {
  const s = start(),
    t = offer(s);
  if (status === 'expired') t.settle = s.meta.monthIndex + bankConfig.governance.expires;
  if (status === 'failed') t.minimum = t.price * t.shares;
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  if (status === 'cancelled')
    expect(engine.submitDecisions(s, { common: { authorized: true, action: 'cancel', id: 1 } }).ok).toBe(true);
  play(s, 9);
  expect(save(s).common.orders[0]).toMatchObject({ status, result: null });
  expect(s.common.registers).toHaveLength(1);
  expect(s.closes.every((r) => r.bank.flows.financing.capitalAndDistributions === 0)).toBe(true);
});
it('retires actual willing sellers and preserves par and historic dividend rights', () => {
  const s = earned();
  expect(
    engine.submitDecisions(s, {
      dividend: {
        authorized: true,
        action: 'special',
        entity: 1,
        lag: 2,
        declare: 3,
        amount: 100000,
        seekExcess: false,
      },
    }).ok,
  ).toBe(true);
  play(s, 4);
  const t = offer(s, 'repurchase', 5000);
  t.price += 100;
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 4);
  const o = s.common.orders[0];
  expect(o?.reason).toContain('shares');
  expect(o?.result?.net).toBe(-t.price * 5000);
  expect(save(s).organization.entities[0]?.shares).toBe(2995000);
  const distribution = engine.distributions(s).orders[0];
  expect(distribution?.entitlements.reduce((sum, p) => sum + Number(p.amount), 0)).toBe(100000);
  const statement = engine.statements(s, { scope: 'company', to: t.settle, span: 'year' });
  expect(statement.common.outstanding).toBe(2995000);
  expect(statement.common.weighted).toBeGreaterThan(2995000);
  expect(engine.distributions(s).company.years[0]?.specialDps).toBe(100000 / 3000000);
});
it('preserves the board veto, explicit authorization and independent cash test', () => {
  const s = start(),
    t = offer(s, 'repurchase', 500);
  expect(commonCommand.safeParse({ ...t, authorized: false }).success).toBe(false);
  expect(engine.submitDecisions(s, { common: { ...t, issuer: 2 } }).ok).toBe(false);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 4);
  expect(s.common.orders[0]?.status).toBe('failed');
  expect(s.common.orders[0]?.result).toBeNull();
});
it('rechecks changed terms and rejects fabricated authority or registers', () => {
  const s = start();
  engine.submitDecisions(s, { common: offer(s) });
  const o = s.common.orders[0];
  if (!o) throw Error();
  o.terms.shares++;
  expect(commonProblem(engine.catalog, s)).toBeTruthy();
  o.terms.shares--;
  play(s, 4);
  const p = s.common.registers.at(-1)?.positions[0];
  if (!p) throw Error();
  p.shares++;
  expect(() => save(s)).toThrow();
});
it('follows a controlling placement through year end, annual appraisal, exchange and lookback', () => {
  const s = start(37),
    t = offer(s, 'placement', 6000000);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 10);
  const o = s.common.orders[0];
  expect(o?.result?.shift.change, o?.reason).toBe(true);
  expect(s.bank.tax.limits?.[0]?.annual).toBe(Math.round((o?.final?.q.value ?? 0) * 0.035));
  expect(s.governance.minutes.find((v) => v.proposal.common)?.vote?.passed).toBe(true);
  const before = save(s);
  expect(engine.submitDecisions(before, { filings: { bhc: true } }).ok).toBe(true);
  play(before, 5);
  expect(before.organization.parent?.shares).toBe(before.common.registers.at(-1)?.shares);
  expect(before.organization.parent?.tax.limits).toBeUndefined();
  expect(before.bank.tax.limits).toHaveLength(1);
  const copy = save(before);
  play(before, 30);
  play(copy, 30);
  expect(engine.hash(copy)).toBe(engine.hash(before));
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(copy)), { months: 3 })).toEqual(
    engine.forecast(copy, { months: 3 }),
  );
});
const register = (month: number, n: number, change = false): Register => ({
  month,
  change,
  shares: 10000,
  positions: [
    { id: 'old', holder: 'local', shares: 10000 - n },
    { id: 'new', holder: 'accredited', shares: n },
  ],
});
it('uses strict percentage points and rolling lows including a sale and subsequent purchase', () => {
  const start = register(-1, 0),
    test = ownershipTest,
    r = bankConfig.common;
  expect(test([start], register(1, 5000), r).change).toBe(false);
  expect(test([start], register(1, 5001), r).change).toBe(true);
  expect(test([start, register(1, 4500)], register(37, 5001), r).change).toBe(false);
  expect(test([start, register(1, 5200, true), register(2, 3000)], register(3, 8200), r).change).toBe(true);
  expect(test([start, register(1, 5200, true)], register(2, 8200), r).change).toBe(false);
});
it('conserves nested allowance with later free losses, YTD reversals, built-in losses and separate state capacity', () => {
  const t = start().bank.tax;
  t.nolAtYearStart = t.nol = t.stateNolAtYearStart = t.stateNol = 200000;
  t.ytdTaxableIncome = t.stateYtdTaxableIncome = 0;
  t.allowanceForLoansAtLastStep = 120000;
  restrict(engine.catalog, t, 6, 1000000);
  const limits = t.limits ?? [];
  expect(builtIn(t, 6, 60, 40000)).toBe(5000);
  expect(usage(limits, 'federal', 200000, 100000)).toBe(0);
  roll(t);
  expect(builtIn(t, 18, 60, 0)).toBe(-5000);
  expect(usage(limits, 'federal', 220000, 100000)).toBe(50000);
  expect(usage(limits, 'state', 220000, 10000)).toBe(10000);
  expect(usage(limits, 'federal', 220000, 0)).toBe(0);
  t.nolAtYearStart = t.nol = 220000;
  restrict(engine.catalog, t, 18, 500000);
  expect(usage(limits, 'federal', 220000, 100000)).toBe(17500);
});
it('conserves rights across rounding residues', () => {
  const s = start();
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 3000000 }), (n) => {
      const copy = { ...s };
      expect(engine.submitDecisions(copy, { common: offer(s, 'rights', n) }).ok).toBe(true);
      const quote = copy.common.orders[0]?.quote;
      expect(quote?.allocations.reduce((v, x) => v + x.declined + x.requested, 0)).toBe(n);
      expect(quote?.allocations.every((a) => Number.isInteger(a.allocated) && a.allocated <= a.entitled)).toBe(true);
    }),
    { numRuns: 30 },
  );
});

it('keeps a valid growth-stressed mandate unfunded when the plan leaves too little room', () => {
  const s = start();
  const t = offer(s, 'placement', 6000000);
  const control = save(s);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 4);
  play(control, 4);
  const order = s.common.orders[0];
  expect(order?.final?.filled).toBeGreaterThan(0);
  expect(order).toMatchObject({ status: 'failed', reason: 'Growth hold', result: null });
  expect(s.bank.ledger.balances).toEqual(control.bank.ledger.balances);
  expect(s.bank.capital).toEqual(control.bank.capital);
  expect(s.bank.tax.limits).toBeUndefined();
});

it('reserves both loss pools when a new parent block changes indirect bank ownership', () => {
  const s = start(4, true);
  const t = offer(s, 'placement', 8000000);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 5);
  expect(s.common.orders[0]?.result?.shift.change, s.common.orders[0]?.reason).toBe(true);
  expect(s.organization.parent?.tax.limits?.[0]?.federal.opening).not.toBe(s.bank.tax.limits?.[0]?.federal.opening);
  expect(save(s).organization.parent?.tax.recognizedLoss).toBe(0);
});

it('makes bank capital out of parent common proceeds only on a funded downstream leg', () => {
  const s = start(4, true);
  const t = offer(s, 'placement', 600000);
  const before = save(s);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(before, 4);
  play(s, 4);
  expect(s.bank.capital?.cet1).toBe(before.bank.capital?.cet1);
  const control = save(s);
  expect(
    engine.submitDecisions(s, { instrument: { action: 'contribute', entity: 2, authorized: true, amount: $(500000) } })
      .ok,
  ).toBe(true);
  play(s, 3);
  play(control, 3);
  const support = s.valuation.history.at(-1)?.capital;
  const baseline = control.valuation.history.at(-1)?.capital;
  expect(support?.parentCash).toBe(Number(baseline?.parentCash) - $(500000));
  expect(Number(s.bank.capital?.cet1) - Number(control.bank.capital?.cet1)).toBeGreaterThanOrEqual($(500000));
  expect(Math.abs(Number(support?.equity) - Number(baseline?.equity))).toBeLessThan($(50000));
  expect(save(s).common.registers).toHaveLength(2);
});

it('compares a valid subscription shortfall with the same operating path, not zero-dollar earnings', () => {
  const s = start(37);
  const t = offer(s, 'rights', 800003);
  const gross = t.price * t.shares;
  t.minimum = Math.floor(gross * 0.97);
  const failed = engine.previewCommon(s, t, { months: 12 });
  expect(failed.result.ok).toBe(true);
  expect(failed.comparison?.event?.status).toBe('failed');
  expect(failed.comparison?.event?.book?.filled).toBeLessThan(t.shares);
  expect(failed.comparison?.epsMonths).toBeNull();
  expect(failed.comparison?.bookMonths).toBeNull();
  expect(failed.forecast?.months).toEqual(failed.baseline?.months);
  const accepted = engine.previewCommon(s, { ...t, minimum: 1 }, { months: 12 });
  expect(accepted.comparison?.executed).toBe(true);
  const event = accepted.comparison?.event;
  expect(event?.result?.after).toBe(3000000 + Number(event?.book?.filled));
  expect(accepted.forecast?.common?.[2]?.weighted).toBeCloseTo(3000000 + Number(event?.book?.filled) / 12);
  expect(accepted.comparison?.path[0]?.tbvps).toBeLessThan(0);
  expect(accepted.comparison?.bookMonths).toBeNull();
});

it('keeps a stale appraisal at its original share count and carries expiry into a worker packet', () => {
  const s = start(12);
  const appraisal = structuredClone(s.valuation.appraisals[0]);
  const t = offer(s, 'rights', 10003);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 4);
  expect(s.valuation.appraisals[0]).toEqual(appraisal);
  expect(s.valuation.appraisals[0]?.shares).not.toBe(s.common.registers.at(-1)?.shares);
  const pending = offer(s, 'employee', 9000);
  pending.settle = s.meta.monthIndex + bankConfig.governance.expires;
  expect(engine.submitDecisions(s, { common: pending }).ok).toBe(true);
  play(s, bankConfig.governance.expires);
  const copy = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(copy, { months: 1 }).common?.[0]?.transaction?.status).toBe('expired');
  expect(s.common.orders.at(-1)?.status).toBe('pending');
});

it('closes subscription demand with changing conditions while preserving indicated and settled quantities', () => {
  const s = start();
  const t = offer(s, 'placement', 200000);
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  const q = s.common.orders[0]?.quote;
  play(s, 3);
  const b = s.common.orders[0]?.final;
  expect(q?.q.month).toBe(2);
  expect(b?.q.month).toBe(4);
  expect(b?.q.value).not.toBe(q?.q.value);
  expect(b?.participation).not.toBe(q?.participation);
  expect(Number(b?.filled)).toBeLessThan(t.shares);
  expect(b?.fees).toBe(Math.round(Number(b?.gross) * 0.035));
});

it('rechecks independent cash, targets, non-objection and conservation at retirement', () => {
  const s = earned();
  const t = offer(s, 'repurchase', 5000);
  t.price += 100;
  expect(engine.submitDecisions(s, { common: t }).ok).toBe(true);
  play(s, 2);
  const { chart, roles } = engine.catalog;
  for (const gate of ['Bank enforcement', 'Conservation allowance', 'independent cash', 'Bank targets']) {
    const copy = structuredClone(s);
    const cap = copy.bank.capital;
    if (!cap) throw Error('Missing measured capital');
    if (gate === 'Bank enforcement') copy.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('formal');
    if (gate === 'Conservation allowance') copy.bank.capital = { ...cap, maxPayoutShare: 0 };
    if (gate === 'independent cash') copy.bank.ledger.balances[leafOf(chart, roles.cash)] = 0;
    if (gate === 'Bank targets') copy.bank.capital = { ...cap, leverageRatio: 0 };
    settleCommon(engine.catalog, copy, t.settle, noHold());
    expect(copy.common.orders[0]?.reason).toContain(gate);
    expect(copy.common.orders[0]?.clearance).toBe('denied');
    expect(copy.common.registers).toEqual(s.common.registers);
  }
});
