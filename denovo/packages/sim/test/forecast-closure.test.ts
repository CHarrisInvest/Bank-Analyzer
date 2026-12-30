import { bankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import {
  createEngine, FAN_FIGURES, fanView, forecastView, houseWaterfall, impactBetween, money,
  SCENARIOS, type Forecast, type GameState, type Scenario,
} from '../src/index';
import { COSTLY } from './costly-config';
import { fixtureAssets } from './macro-fixture';

const engine = createEngine(bankConfig, { checkInvariants: true, assets: fixtureAssets() });
const costly = createEngine(COSTLY, { checkInvariants: true, assets: fixtureAssets() });
const $ = money.fromDollars;
/** A bank that puts nearly all its cash into notes as it opens. A purchase is cut to the cash there, so one meant to close sooner has less capital to begin with. */
function opened(amount: number, sim = engine, surplus = 27_000_000) {
  const game = sim.newGame({
    seed: 'OAK-7', bankName: 'Boundary Bank', homeState: 'CA', countyDeposits: 50_000_000,
    commonStock: $(3_000_000), surplus: $(surplus), preOpeningCosts: $(1_500_000), style: 'handsOn',
  });
  const waterfall = houseWaterfall(sim.catalog).map(({ step }) => ({ step, use: step === 'fedFunds' || step === 'sellSecurities' }));
  const result = sim.submitDecisions(game, { waterfall, orders: [{ kind: 'buy', classIndex: 1, designation: 'htm', maturityMonths: 120, amount: $(amount) }] });
  expect(result.ok).toBe(true);
  return game;
}

describe('closing months in projections', () => {
  it.each([[24, 24_500_000, 24_000_000], [36, 26_600_000, 27_000_000], [60, 23_000_000, 27_000_000]])('includes closure in the last of %i months', (months, amount, surplus) => {
    const state = opened(amount, engine, surplus);
    const path = engine.forecast(state, { months });
    expect(path).toMatchObject({ requestedMonths: months, simulatedMonths: months, failure: { month: months - 1, reason: 'liquidity' } });
    expect(path.months).toHaveLength(months);
    const view = forecastView(engine.catalog, engine.calendar, state, path);
    expect(view.failure).toEqual({ month: view.months.at(-1)?.month, reason: 'liquidity' });
    expect(view.months.at(-1)?.equity).toBe((path.months.at(-1)?.equity ?? 0) / 100);
    expect(impactBetween(path, path, 12).changed.failure).toBeNull();
  });

  it('compares both directions through the common closing month, preserving separate reasons', () => {
    const path = (amount: number) => costly.forecast(opened(amount, costly), { months: 12 });
    const safe = path(25_000_000);
    const earlier = path(27_000_000);
    const later = path(26_900_000);
    expect(impactBetween(safe, safe)).toMatchObject({ months: 12, closesBank: false, baseline: { failure: null }, changed: { failure: null } });
    expect(impactBetween(later, safe)).toMatchObject({ months: 12, closesBank: false, baseline: { failure: later.failure }, changed: { failure: null } });
    const difference = (a: Forecast, b: Forecast) => b.months.slice(0, 11).reduce((sum, m, i) => sum + m.netIncome - (a.months[i]?.netIncome ?? 0), 0) / 100;
    expect(impactBetween(earlier, later)).toMatchObject({ months: 11, closesBank: true, netIncome: difference(earlier, later), baseline: { failure: { month: 10 } }, changed: { failure: { month: 11 } } });
    expect(impactBetween(later, earlier)).toMatchObject({ months: 11, closesBank: true, netIncome: difference(later, earlier), baseline: { failure: { month: 11 } }, changed: { failure: { month: 10 } } });
    expect(impactBetween(later, later)).toMatchObject({ months: 12, closesBank: true, netIncome: 0 });
    const other = { ...later, failure: { month: 11, reason: 'capital' } } as const;
    expect(impactBetween(later, other)).toMatchObject({ baseline: { failure: later.failure }, changed: { failure: other.failure } });
  });

  it('reports every scenario through its own last operating month and preserves the dynamic rate horizons', () => {
    const state = opened(24_500_000, engine, 24_000_000);
    const scenarios: Scenario[] = [...SCENARIOS, { custom: [{ series: 'unemploymentRate', shape: 'instant', change: 0.01 }] }];
    for (const scenario of scenarios) {
      const path = engine.forecast(state, { months: 36, scenario });
      const view = forecastView(engine.catalog, engine.calendar, state, path);
      expect(view.months).toHaveLength(path.failure ? path.failure.month + 1 : 36);
      expect(view.economy?.policyRate).toHaveLength(view.months.length);
      expect(view.failure?.reason).toBe(path.failure?.reason);
    }
    const rates = engine.rateRisk(state, { dynamic: true });
    expect(rates.outcomes?.base.failure).toEqual({ month: 23, reason: 'liquidity' });
    expect(rates.base.dynamic?.at(-1)).toBeTypeOf('number');
    expect(rates.outcomes?.moved).toHaveLength(rates.scenarios.length);
    rates.scenarios.forEach((row, i) => {
      const path = rates.outcomes?.moved[i];
      expect(row.dynamic?.[1] === null).toBe((path?.simulatedMonths ?? 0) < 24);
    });
  });

  it('uses the whole sample for closures and the remaining open population for every band', () => {
    const game = opened(27_000_000, costly);
    const fan = costly.fan(game, 13);
    const view = fanView(costly.calendar, fan);
    expect(view.survivors).toEqual([50, 50, 50, 50, 50, 50, 50, 49, 49, 48, 14, 0, 0]);
    expect(view.shareClosed).toBe(1);
    for (const [i, open] of view.survivors.entries()) {
      expect(open + fan.failures.filter((f) => f.month <= i).length).toBe(fan.paths);
      for (const id of FAN_FIGURES) {
        const band = view.figures[id];
        const values = [band.p10[i], band.p50[i], band.p90[i]];
        if (!open) expect(values).toEqual([null, null, null]);
        else {
          expect(values.every(Number.isFinite)).toBe(true);
          expect(band.p10[i]).toBeLessThanOrEqual(band.p50[i] as number);
          expect(band.p50[i]).toBeLessThanOrEqual(band.p90[i] as number);
        }
      }
    }
    const partial = costly.fan(game, 11);
    expect(partial.shareClosed).toBe(partial.failures.length / partial.paths);
    expect(partial.shareClosed).toBeGreaterThan(0);
    expect(partial.shareClosed).toBeLessThan(1);
    expect(partial.survivors.at(-1)).toBe(partial.paths - partial.failures.length);
  });

  it('continues through actual failure identically after reload and private projections', () => {
    const live = opened(26_900_000, costly);
    costly.advance(live, { target: { months: 6 }, stopOn: [] });
    expect(live.status).toBe('active');
    const resumed = costly.load(costly.save(live));
    const before = costly.hash(live);
    costly.forecast(resumed, { months: 12, scenario: 'adverse' });
    costly.fan(resumed, 12);
    expect(costly.hash(resumed)).toBe(before);
    for (let i = 0; i < 30 && live.status === 'active'; i++) {
      const actual = costly.advanceMonth(live);
      expect(costly.advanceMonth(resumed)).toEqual(actual);
      expect(costly.hash(resumed)).toBe(costly.hash(live));
    }
    expect(live.failure).toEqual({ month: live.meta.monthIndex - 1, reason: 'liquidity' });
    expect(costly.load(costly.save(resumed))).toEqual(live);
  });

  it('preserves the record and generates no later observations for an already closed bank', () => {
    const state: GameState = opened(28_400_000, costly);
    costly.advance(state, { target: { months: 36 }, stopOn: [] });
    expect(state.status).toBe('failed');
    const before = structuredClone(state.failure);
    const projection = costly.forecast(state, { months: 12 });
    expect(projection).toMatchObject({ failure: before, months: [], simulatedMonths: 0 });
    expect(costly.fan(state, 1)).toMatchObject({ survivors: [0], shareClosed: 1 });
    expect(state.failure).toEqual(before);
  });
});
