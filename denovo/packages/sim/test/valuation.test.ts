import { bankConfig, valuation as r, valuationSchema } from '@denovo/config';
import fc from 'fast-check';
import { it, expect } from 'vitest';
import {
  createEngine,
  marketRatesFromMacro,
  money,
  type GameState,
  type NewGameSetup,
  impactBetween,
} from '../src/index';
import { appraisal, fundamental, growthRoom, type Claim } from '../src/corporate/fundamental';
import { requiredReturn } from '../src/corporate/valuation';
import { earningPower, claims } from '../src/corporate/earning-power';
import { compare } from '../src/corporate/comparables';
import { valuationProblem } from '../src/corporate/valuation-validation';
import { fixtureAssets } from './macro-fixture';
import { industryFixture } from './industry-fixture';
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

const claim: Claim = {
  month: 11,
  shares: 1000,
  assets: 1e8,
  book: 1e7,
  economic: 1e7,
  earnings: 15e5,
  coe: 0.12,
  baseCost: 0.11,
  growth: 0.04,
  streak: 0,
  months: 12,
  failed: false,
};
const cohort = Array.from({ length: 20 }, (_, bank) => ({
  bank,
  distance: bank,
  assets: 100,
  averageAssets: 100,
  equity: 10,
  economic: 10,
  income: 1.2,
  fees: 0.5,
  afterTaxFees: 0.4,
}));
const peers = compare(cohort, r, 8);
it('bridges a deferred benefit, sale gain and one-off fee without capitalizing them', () => {
  const s = engine.newGame(setup);
  play(s, 12);
  const history = s.valuation.window.map((h) => ({ ...h, fees: $(5000) }));
  const measure = () => earningPower(engine.catalog, s, 11, history, claims(engine.catalog, s, 11));
  const before = measure();
  const last = history.at(-1);
  if (!last) throw Error('Missing test close');
  const gain = $(100000), fee = $(200000), release = $(400000);
  last.release += release;
  last.deferred -= release;
  last.fees = money.cents(last.fees + fee);
  last.gains = money.cents(last.gains + gain);
  last.bankPretax = money.cents(last.bankPretax + gain + fee);
  last.groupPretax = money.cents(last.groupPretax + gain + fee);
  last.reported += release + gain + fee;
  const after = measure();
  expect(after.reported - before.reported).toBe(release + gain + fee);
  expect(after.observedFees - before.observedFees).toBe(fee);
  expect(after.recurring).toBe(before.recurring);
  expect(after.earnings).toBe(before.earnings);
  last.provision = money.cents(last.provision + $(240000));
  expect(measure().earnings).toBeLessThan(after.earnings);
});
it('reconciles both approaches and keeps the P/E disagreement visible', () => {
  const a = fundamental(claim, peers, r);
  expect(a.justified).toBeCloseTo((0.15 - 0.03) / (0.12 - 0.03));
  expect(a.proxy?.ptbv).toBeCloseTo((0.12 - 0.03) / (0.11 - 0.03));
  const adjusted = (0.12 - 0.03 + 0.5 * (0.15 - 0.12)) / (0.12 - 0.03);
  expect(a.proxy?.adjusted).toBeCloseTo(adjusted);
  expect(a.value).toBe(Math.round(1e7 * ((0.7 * 4) / 3 + 0.3 * adjusted)));
  expect(a.price).toBe(Number(a.value) / 1000);
  expect(a.check).toBe(Math.round((15e5 * (0.12 - 0.03)) / (0.12 * (0.12 - 0.03))));
  expect(a.difference).toBe(Number(a.value) - Number(a.check));
  expect(fundamental({ ...claim, streak: 10 }, peers, r).blended).toBeCloseTo(Number(a.blended) * 1.02);
});
it('rejects unsupported estimates and never divides by a negligible spread', () => {
  for (const changes of [{ book: 0 }, { book: -1 }, { economic: 1 }, { months: 11 }, { earnings: -1 }, { coe: 0 }]) {
    const a = fundamental({ ...claim, ...changes }, peers, r);
    expect(a.value).toBeNull();
    expect(a.proxy).toBeNull();
  }
  expect(fundamental({ ...claim, failed: true }, peers, r).value).toBe(0);
  const high = fundamental({ ...claim, growth: 1, coe: 0.04 }, null, { ...r, growth: 1 });
  expect(high.growth).toBeCloseTo(0.005);
  expect(high.justified).toBeCloseTo(0.145 / 0.035);
  expect(growthRoom(1, 10, 0.05, 0.08, true)).toBe(0);
  expect(growthRoom(1, 10, 0.05, 0.08, false)).toBe(0.05);
  expect(growthRoom(1, 10, 0.05, 0.01, false)).toBe(0.01);
});
it('gives fee outliers full weight in totals and one vote each in the median', () => {
  const rows = cohort.map((x) => (x.bank < 2 ? { ...x, fees: 100, income: 81.2, afterTaxFees: 80 } : x));
  const p = compare(rows, r, 8);
  expect(p.topShare).toBeGreaterThan(0.9);
  expect(p.aggregateRoa).toBeGreaterThan(0.08);
  expect(p.stressedRoa).toBeLessThan(0.012);
  expect(p.selected.map((x) => x.bank)).toContain(0);
  expect(p.rotce).toBe(peers.rotce);
  expect(fundamental(claim, p, r).value).toBe(fundamental(claim, peers, r).value);
  for (const file of [null, compare(rows.slice(0, 7), r, 8), compare(rows, r, 11), compare(rows, r, 5)]) {
    const a = fundamental(claim, file, r);
    expect(a.proxy).toBeNull();
    expect(a.blended).toBe(a.justified);
  }
});
it('uses the larger distress indication once and recognizes franchise durability', () => {
  const neutral = {
    credit: 0,
    concentration: 0,
    marks: 0,
    funding: 0,
    condition: 0,
    volatility: 0,
    grade: 0,
    franchise: 0,
  };
  const cost = (change: Partial<typeof neutral>) => requiredReturn(r, 0.04, 1e8, { ...neutral, ...change }).coe;
  for (const key of ['credit', 'concentration', 'marks', 'funding', 'volatility', 'condition']) {
    expect(cost({ [key]: 1 })).toBeGreaterThan(cost({}));
  }
  expect(cost({ franchise: 1 })).toBeLessThan(cost({}));
  expect(cost({ condition: 1, grade: 11 })).toBe(cost({ condition: 1 }));
  expect(cost({ grade: 10 })).toBeGreaterThan(cost({}));
});
it('reconciles the full private discount range, limited liability and integer rounding', () => {
  for (const discount of [0.199, 0.351]) expect(valuationSchema.safeParse({ ...r, discount }).success).toBe(false);
  fc.assert(
    fc.property(
      fc.integer({ min: 20, max: 35 }),
      fc.integer({ min: 0, max: 1e10 }),
      fc.integer({ min: 1, max: 1e7 }),
      (d, v, n) => {
        const a = appraisal(11, 1, v, n, { ...r, discount: d / 100 });
        expect(Math.abs(Number(a.amount) - (v * (100 - d)) / 100)).toBeLessThanOrEqual(0.500001);
        expect(a.price).toBe(Number(a.amount) / n);
      },
    ),
  );
});
it('holds a dated annual result across formation and reload and never mutates the live game in a preview', () => {
  const s = engine.newGame(setup);
  expect(engine.valuation(s).current).toBeNull();
  play(s, 11);
  expect(s.valuation.appraisals).toHaveLength(0);
  const before = engine.hash(s);
  const f = engine.forecast(s, { months: 14 });
  expect(engine.forecast(engine.loadForecast(engine.forecastPacket(s)), { months: 14 })).toEqual(f);
  expect(f.valuation?.[0]?.last?.month).toBe(11);
  expect(f.valuation?.at(-1)?.last?.month).toBe(23);
  const changed = engine.forecastState(s);
  expect(
    engine.submitDecisions(changed, { modes: { depositPricing: 'manual' }, depositRates: { mmda: 0.05 } }).ok,
  ).toBe(true);
  const after = engine.forecast(changed, { months: 14 });
  const impact = impactBetween(f, after);
  expect(impact.valuation?.changed).toEqual(after.valuation?.[impact.months - 1]);
  expect(impact.valuation?.baseline?.current?.power.interest).not.toEqual(
    impact.valuation?.changed?.current?.power.interest,
  );
  expect(engine.hash(s)).toBe(before);
  play(s);
  const first = structuredClone(s.valuation.appraisals[0]);
  expect(engine.submitDecisions(s, { filings: { bhc: true } }).ok).toBe(true);
  const copy = engine.load(engine.save(s));
  play(s, 6);
  play(copy, 6);
  expect(engine.hash(copy)).toBe(engine.hash(s));
  expect(engine.valuation(s)).toMatchObject({ last: first, age: 6, stale: true });
  expect(s.organization.issuer).toBe(2);
  play(s, 6);
  expect(s.valuation.appraisals.map((x) => [x.month, x.issuer, x.shares])).toEqual([
    [11, 1, 3e6],
    [23, 2, 3e6],
  ]);
  expect(engine.valuation(s).stale).toBe(false);
  const loaded = engine.load(engine.save(s));
  play(s);
  play(loaded);
  expect(engine.hash(loaded)).toBe(engine.hash(s));
});
it('carries only published peers into projections and marks them stale without another filing', () => {
  const e = createEngine(bankConfig, {
    checkInvariants: true,
    assets: { ...fixtureAssets(), industry: industryFixture() },
  });
  const founding = { ...setup };
  delete founding.rates;
  const s = e.newGame(founding);
  e.advance(s, { target: { months: 3 }, stopOn: [] });
  expect(s.valuation.reports).toHaveLength(0);
  e.advanceMonth(s);
  expect(s.valuation.reports[0]).toMatchObject({ through: 2, published: 3 });
  const before = e.hash(s);
  const packet = e.loadForecast(e.forecastPacket(s));
  expect(packet.industry).toBeNull();
  const base = e.forecast(s, { months: 6 });
  expect(e.forecast(packet, { months: 6 })).toEqual(base);
  expect(base.valuation?.map((x) => x.current?.result.stale)).toEqual([false, false, true, true, true, true]);
  const adverse = e.forecast(s, { months: 6, scenario: 'ratesUp' });
  expect(adverse.valuation?.at(-1)?.current?.costOfEquity.treasury).not.toEqual(
    base.valuation?.at(-1)?.current?.costOfEquity.treasury,
  );
  expect(e.hash(s)).toBe(before);
});
it('refuses altered histories and rehashed pricing, appraisal or calendar damage', () => {
  const s = engine.newGame(setup);
  play(s, 14);
  for (const change of [
    (x: GameState) => x.valuation.history.pop(),
    (x: GameState) => {
      const a = x.valuation.appraisals[0];
      if (a) a.discount = 0.21;
    },
    (x: GameState) => {
      const a = x.valuation.history[2];
      if (a) a.claim.coe += 0.01;
    },
    (x: GameState) => {
      const a = x.valuation.window[0];
      if (a) a.month++;
    },
  ]) {
    const copy = structuredClone(s);
    change(copy);
    expect(valuationProblem(engine.catalog, copy)).toBeTruthy();
    expect(() => engine.load(engine.save(copy))).toThrow();
  }
});
