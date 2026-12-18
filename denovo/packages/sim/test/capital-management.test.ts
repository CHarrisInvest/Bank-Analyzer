import { noHold } from '../src/game/enforcement';
import { requestCommon, settleCommon } from '../src/corporate/common';
import { fixtureAssets } from './macro-fixture';
import { termsAt, tenderPrice } from '../src/corporate/programs';
import { bankConfig, type Tier } from '@denovo/config';
import { it, expect, beforeAll } from 'vitest';
import fc from 'fast-check';
import { createEngine, money, marketRatesFromMacro, type GameState } from '../src/index';
const $ = money.fromDollars;
const engine = createEngine(bankConfig, { checkInvariants: true });
const rates = marketRatesFromMacro({
  fedFundsEffective: 0.0363,
  interestOnReserves: 0.0365,
  sofr: 0.0363,
  primeRate: 0.0675,
  mortgage30y: 0.0649,
  treasury3m: 0.0381,
  treasury6m: 0.0387,
  treasury1y: 0.0391,
  treasury2y: 0.0421,
  treasury5y: 0.0411,
  treasury10y: 0.0447,
  treasury30y: 0.0495,
});
const play = (s: GameState, months = 1) => engine.advance(s, { target: { months }, stopOn: [] });
function need<T>(x: T | null | undefined) {
  if (x === null || x === undefined) throw Error('Missing fixture evidence');
  return x;
}
const setup = {
  seed: 'GOLDEN-1',
  bankName: 'Golden State Bank',
  homeState: 'CA',
  countyDeposits: 2000000000,
  commonStock: $(10000000),
  surplus: $(230000000),
  preOpeningCosts: $(1500000),
  rates,
};
const base = engine.newGame(setup);
function listed(tier: Tier, start = base) {
  const s = structuredClone(start);
  const price = need(engine.common(s).prices.find((x) => x.action === 'ipo')?.quote?.price);
  expect(
    engine.submitDecisions(s, {
      common: { issuer: 1, action: 'ipo', tier, price, authorized: true, shares: 10000000, minimum: 1, settle: 26 },
    }).ok,
  ).toBe(true);
  play(s, 6);
  return s;
}
let january: GameState;
beforeAll(() => {
  play(base, 24);
  january = listed('premier');
});
function continueBoth(s: GameState, months: number) {
  const hash = engine.hash(s),
    copy = engine.load(engine.save(s));
  expect(engine.hash(copy)).toBe(hash);
  const worker = engine.loadForecast(engine.forecastPacket(s));
  expect(engine.forecast(worker, { months })).toEqual(engine.forecast(s, { months }));
  expect(engine.hash(s)).toBe(hash);
  play(s, months);
  play(copy, months);
  expect(engine.hash(copy)).toBe(engine.hash(s));
}
type Action = 'market' | 'tender' | 'accelerated' | 'atm' | 'followOn' | 'split';
function command(s: GameState, action: Action) {
  const x = need(s.trading.rows.at(-1));
  const price = need(x.price);
  const buy = action === 'market' || action === 'accelerated';
  const settle = s.meta.monthIndex + 2;
  return {
    issuer: 1 as const,
    authorized: true as const,
    action,
    price:
      action === 'split'
        ? 0
        : Math.round(price * (action === 'tender' ? 1.15 : buy ? 1.3 : action === 'followOn' ? 0.92 : 0.7)),
    shares: action === 'split' ? x.shares : action === 'atm' ? 500000 : action === 'market' ? 50000 : 10000,
    minimum: action === 'split' ? 0 : 1,
    settle,
    ...(action === 'atm' || action === 'market' ? { until: settle + 2 } : {}),
  };
}
it.each(['market', 'tender', 'atm', 'followOn', 'split'] as const)('executes %s', (action) => {
  const s = structuredClone(january);
  const common = command(s, action);
  const hash = engine.hash(s);
  const preview = engine.previewCommon(s, common, { months: 6 });
  expect(preview.comparison?.executed).toBe(true);
  expect(engine.hash(s)).toBe(hash);
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  continueBoth(s, 3);
  const o = need(s.common.orders[1]);

  expect(o.status, o.reason).toBe('settled');
  const b = need(o.final),
    result = need(o.result);
  expect(b.gross).toBe(b.filled * b.price);
  expect(b.filled).toBe(b.allocations.reduce((n, p) => n + p.allocated, 0));
  expect(result.after).toBe(s.organization.entities[0]?.shares);
  expect(result.net).toBe(result.par + result.surplus);
  const market = need(b.q.market);
  if (action === 'market') expect(b.filled).toBeLessThanOrEqual(Math.floor((market.volume / 21) * 0.25));
  if (action === 'atm' || action === 'followOn') {
    expect(b.net).toBe(b.gross - Math.round(b.gross * (action === 'atm' ? 0.0175 : 0.03)));
    expect(b.filled).toBeLessThanOrEqual(market.capacity);
    expect(result.dilution).toBeGreaterThan(0);
    expect(result.impact).toBeLessThan(0);
  } else if (action === 'split') {
    const control = structuredClone(january);
    play(control, 3);
    expect(s.bank.capital).toEqual(control.bank.capital);
    expect(result.after).toBe(2 * result.before);
    expect(result.shift.change).toBe(false);
    expect(result.net).toBe(0);
    expect(result.tbvps).toBe(result.proFormaTbvps);
    expect(result.forwardEps).toBe(result.proFormaEps);
    expect(preview.comparison?.path[0]).toMatchObject({ eps: 0, tbvps: 0, shares: 0 });
    expect(s.trading.rows.at(-1)?.tsr).toBeCloseTo(Number(control.trading.rows.at(-1)?.tsr), 10);
    expect(s.access.at(-1)?.evidence.float).toEqual(control.access.at(-1)?.evidence.float);
  } else {
    expect(result.impact).toBeGreaterThan(0);
    expect(b.allocations.some((a) => a.holder === 'organizers')).toBe(false);
    if (action === 'tender') expect(b.price / Number(market.quote)).toBeGreaterThanOrEqual(1.09);
  }
  continueBoth(s, 3);
  expect(s.common.orders.slice(1).reduce((n, v) => n + (v.result ? (v.final?.filled ?? 0) : 0), 0)).toBeLessThanOrEqual(
    common.shares,
  );
});

it('plans from actual closes on baseline and severe paths without moving the live game', () => {
  const sim = createEngine(bankConfig, { assets: fixtureAssets(), checkInvariants: true });
  const { rates: fixed, ...opening } = setup;
  expect(fixed).toBeDefined();
  const s = sim.newGame(opening);
  sim.advance(s, { target: { months: 12 }, stopOn: [] });
  const hash = sim.hash(s);
  const plan = sim.capitalPlanning(s, 12);
  expect(plan.baseline.months).toHaveLength(12);
  expect(plan.severelyAdverse?.months).toHaveLength(12);
  expect(plan.severelyAdverse?.months.at(-1)?.capital).not.toEqual(plan.baseline.months.at(-1)?.capital);
  expect(sim.capitalPlanning(sim.loadForecast(sim.forecastPacket(s)), 12)).toEqual(plan);
  expect(sim.hash(s)).toBe(hash);
});
it('withdraws only unused authority after a partial fill and rejects duplicate submissions', () => {
  const s = structuredClone(january),
    common = command(s, 'atm');
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  expect(engine.submitDecisions(s, { common }).ok).toBe(false);
  play(s, 3);
  const id = need(s.common.orders.at(-1)).id;
  expect(id).toBe(3);
  expect(engine.submitDecisions(s, { common: { action: 'cancel', authorized: true, id } }).ok).toBe(true);
  continueBoth(s, 4);
  expect(s.common.registers.length).toBe(3);
  expect(s.common.orders.at(-1)?.status).toBe('cancelled');
});
it('requires actual prior depth, listing, signing, independent consent and large-cap access', () => {
  const s = structuredClone(january);
  const common = command(s, 'atm');
  expect(engine.submitDecisions(s, { common: command(s, 'accelerated') }).ok).toBe(false);
  expect(engine.submitDecisions(base, { common: { ...common, settle: 26 } }).ok).toBe(false);
  expect(engine.submitDecisions(s, { common: { ...common, authorized: false as true } }).ok).toBe(false);
  s.governance.sentiment = 0;
  expect(engine.submitDecisions(s, { common }).ok).toBe(false);
  s.governance.sentiment = 90;
  need(s.trading.rows.at(-1)).volume = 0;
  expect(engine.submitDecisions(s, { common }).ok).toBe(false);
});
it('limits the accelerated dealer block and settles with identified independent sellers', () => {
  const big = engine.newGame({ ...setup, surplus: $(8000000000) });
  play(big, 24);
  const s = listed('premier', big);
  const common = command(s, 'accelerated');
  expect(
    engine.submitDecisions(s, { common }).ok,
    JSON.stringify([s.trading.rows.at(-1)?.cap, s.governance.minutes.at(-1)?.reason]),
  ).toBe(true);
  continueBoth(s, 3);
  const o = need(s.common.orders.at(-1));
  expect(o.status, o.reason).toBe('settled');
  expect(o.final?.filled).toBeLessThanOrEqual(Number(o.final?.q.market?.volume) * 0.5);
});
it('never uses scenario indications or exceeds a whole-share daily ceiling', () => {
  const s = structuredClone(january);
  const x = need(s.trading.rows.at(-1));
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 10000000 }), (v) => {
      x.volume = v;
      expect(termsAt(engine.catalog, s, 'market', 1000, 30).capacity).toBe(Math.floor(v / 84));
    }),
  );
  x.scenario = true;
  expect(termsAt(engine.catalog, s, 'atm', 1, 30).capacity).toBe(0);
});

it.each(['chair', 'handsOn', 'balanced'] as const)('always asks and rechecks standing in %s mode', (style) => {
  const opening = engine.newGame({ ...setup, style });
  play(opening, 24);
  const s = listed('national', opening);
  const common = command(s, 'followOn');
  expect(engine.submitDecisions(s, { common: { ...common, authorized: false as true } }).ok).toBe(false);
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  play(s, 2);
  expect(s.common.orders.at(-1)?.clearance).toBe('approved');
  s.governance.sentiment = 0;
  play(s, 1);
  expect(s.common.orders.at(-1)?.status).toBe('expired');
  expect(s.common.registers).toHaveLength(2);
});
it('requires new approval after expiry, permits a funded uplisting and preserves all dated registers', () => {
  const s = listed('national');
  const common = command(s, 'followOn');
  expect(
    engine.submitDecisions(s, {
      common: { ...common, minimum: common.shares * common.price, shares: 100000000, price: common.price, settle: 38 },
    }).ok,
  ).toBe(true);
  play(s, 9);
  expect(s.common.orders.at(-1)?.status).toBe('expired');
  const again = { ...command(s, 'followOn'), price: 100, tier: 'premier' as const };
  expect(engine.submitDecisions(s, { common: again }).ok).toBe(true);
  continueBoth(s, 3);
  expect(s.organization.listing, s.common.orders.at(-1)?.reason).toBe('premier');
  expect(s.access.at(-1)?.registered).toBe(true);
});
it('preserves the per-share dividend series through a split, while keeping historic entitlements', () => {
  const s = structuredClone(january);
  expect(
    engine.submitDecisions(s, {
      dividend: {
        entity: 1,
        action: 'policy',
        authorized: true,
        mode: 'policy',
        policy: { kind: 'fixed', cents: 2 },
        limit: $(500000),
        seekExcess: true,
        lag: 1,
      },
    }).ok,
  ).toBe(true);
  expect(engine.submitDecisions(s, { common: command(s, 'split') }).ok).toBe(true);
  continueBoth(s, 12);
  const paid = s.distributions.orders.filter((o) => o.paid !== null);
  expect(paid.length).toBeGreaterThan(1);
  expect(paid[0]?.amount).toEqual(paid[1]?.amount);
  expect(s.trading.rows.some((x) => x.dividend.kind === 'cut')).toBe(false);
});

it('debits excise only beyond the annual exemption and nets later common issuance', () => {
  const s = structuredClone(january);
  const common = { ...command(s, 'tender'), shares: 400000 };
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  continueBoth(s, 3);
  const o = need(s.common.orders.at(-1));
  expect(o.status, o.reason).toBe('settled');
  const b = need(o.final);
  expect(b.gross).toBeGreaterThan($(1000000));
  expect(b.tax).toBe(Math.round(b.gross / 100));
  expect(o.result?.net).toBe(-b.gross - b.tax);
  const sale = { ...command(s, 'followOn'), price: 100, shares: 100000 };
  expect(engine.submitDecisions(s, { common: sale }).ok).toBe(true);
  continueBoth(s, 3);
  const sold = need(s.common.orders.at(-1)?.final);
  expect(sold.tax).toBe(Math.round((b.gross - sold.gross) / 100) - b.tax);
});
it('keeps public placement cash at the parent and the bank share certificate unchanged', () => {
  const s = engine.newGame(setup);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  play(s, 6);
  const offer = need(engine.common(s).prices.find((x) => x.action === 'placement')?.quote?.price);
  expect(
    engine.submitDecisions(s, {
      common: {
        action: 'placement',
        authorized: true,
        price: offer,
        issuer: 2,
        shares: 1500000,
        minimum: 1,
        settle: 8,
      },
    }).ok,
  ).toBe(true);
  play(s, 18);
  expect(s.organization.issuer).toBe(2);
  const price = need(engine.common(s).prices.find((x) => x.action === 'ipo')?.quote?.price);
  expect(
    engine.submitDecisions(s, {
      common: {
        authorized: true,
        action: 'ipo',
        issuer: 2,
        price,
        minimum: 1,
        shares: 10000000,
        tier: 'premier',
        settle: 26,
      },
    }).ok,
  ).toBe(true);
  play(s, 6);
  const initial = s.organization.entities[0]?.shares;
  const common = { ...command(s, 'followOn'), price: 100, issuer: 2 as const };
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  continueBoth(s, 3);
  const o = need(s.common.orders.at(-1));
  expect(o.status, o.reason).toBe('settled');
  expect(o.result?.bankCash).toBe(0);
  expect(o.result?.parentCash).toBeGreaterThan(0);
  expect(s.organization.entities[0]?.shares).toBe(initial);
  expect(engine.capitalPlanning(s, 3).current?.group).toBeTruthy();
});
it('preserves a refused net minimum and rejects falsified depth on reload', () => {
  const s = structuredClone(january);
  const common = { ...command(s, 'atm'), minimum: $(1000000), shares: 1500000 };
  expect(engine.submitDecisions(s, { common }).ok).toBe(true);
  play(s, 3);
  const failed = need(s.common.orders.at(-1));
  expect(failed.status).toBe('failed');
  expect(failed.result).toBeNull();
  expect(s.common.registers).toHaveLength(2);
  const altered = structuredClone(january);
  expect(engine.submitDecisions(altered, { common: command(altered, 'market') }).ok).toBe(true);
  play(altered, 3);
  need(altered.common.orders[1]?.final?.q.market).volume++;
  expect(() => engine.load(engine.save(altered))).toThrow();
});

it('keeps shareholder rejection independent of board approval and refuses an unfunded tender', () => {
  const s = structuredClone(january);
  const c = engine.catalog;
  const governance = { ...c.config.governance, votes: { organizers: 100, local: 100, community: 100 } };
  s.governance.sentiment = 85;
  expect(requestCommon({ ...c, config: { ...c.config, governance } }, s, command(s, 'split'))?.ok).toBe(false);
  const vote = need(s.governance.minutes.at(-1));
  expect(vote.decision).toBe('approved');
  expect(vote.vote).toMatchObject({ eligible: s.common.registers.at(-1)?.shares, passed: false, yes: 0 });
  const tender = command(s, 'tender');
  Object.assign(need(s.summaries.at(-1)), { cash: tender.price * tender.shares - 1 });
  expect(requestCommon(c, s, tender)?.ok).toBe(false);
  expect(s.governance.minutes.at(-1)?.decision).toBe('refused');
  expect(s.common.orders).toHaveLength(1);
});

it('rechecks a restriction that begins after clearance and does not settle a missed window', () => {
  const s = structuredClone(january);
  const order = command(s, 'market');
  expect(engine.submitDecisions(s, { common: order }).ok).toBe(true);
  play(s, 2);
  const late = structuredClone(s);
  expect(s.common.orders.at(-1)?.clearance).toBe('approved');
  need(s.trading.rows.at(-1)).restricted = true;
  settleCommon(engine.catalog, s, order.settle, noHold());
  expect(s.common.orders.at(-1)).toMatchObject({ status: 'failed', reason: 'Restricted period', result: null });
  settleCommon(engine.catalog, late, order.settle + 1, noHold());
  expect(late.common.orders.at(-1)).toMatchObject({ status: 'expired', result: null });
  expect(s.common.registers).toEqual(late.common.registers);
  expect(s.common.registers).toEqual(january.common.registers);
});

it('applies both tender price boundaries in whole cents', () => {
  expect([109, 110, 115, 120, 121].map((p) => tenderPrice(100, p))).toEqual([false, true, true, true, false]);
  const s = structuredClone(january);
  const tender = command(s, 'tender');
  for (const price of [Math.floor(need(s.trading.rows.at(-1)?.price)), tender.price * 2]) {
    expect(engine.submitDecisions(s, { common: { ...tender, price } }).ok).toBe(false);
  }
});

it('keeps prior closes as filed while aligning comparative reports and releases after a split', () => {
  const s = structuredClone(january);
  const to = s.meta.monthIndex - 1;
  const original = engine.statements(s, {to});
  expect(engine.capitalPlanning(s,12).severelyAdverse).toBeNull();
  expect(engine.submitDecisions(s,{common:command(s,'split')}).ok).toBe(true);
  play(s,3);
  const shareDate = s.meta.monthIndex - 1;
  const compared = engine.statements(s,{to,shareDate});
  expect(compared.common.weighted).toBe(original.common.weighted * 2);
  expect(compared.common.eps).toBe(original.common.eps / 2);
  expect(compared.common.tbvps).toBe(original.common.tbvps / 2);
  expect(compared.balance).toEqual(original.balance);
  expect(engine.statements(s,{to}).common).toEqual(original.common);
  expect(()=>engine.statements(s,{to,shareDate:shareDate+1})).toThrow(/comparison date/);
  const market=engine.trading(s);
  const originalRelease = need(market.releases[0]);
  expect(market.adjustedReleases[0]?.eps).toBe(originalRelease.quarter.eps/2);
  expect(market.adjustedReleases[0]?.surprise).toBe(originalRelease.quarter.surprise===null?null:originalRelease.quarter.surprise/2);
});
