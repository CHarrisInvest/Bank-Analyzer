import { bankConfig } from '@denovo/config';
import { expect, it } from 'vitest';
import { need, stormAssets } from '../bin/insurer-market';
import { PREMIUM, shockBench } from '../bin/shocks';
import { consensusPath } from '../src/macro/outlook';
import { DEPOSIT_MARKET, DM, LMK, LOAN_MARKET } from '../src/markets/guest';

const b = shockBench();
const quiet = (s: ReturnType<typeof b.open>) => {
  // What the coming month decides from last month’s news is not what is shown here, nor what its plan holds it to.
  s.plan = null;
  expect(b.engine.submitDecisions(s, { modes: { marketing: 'manual', rateRisk: 'manual' }, marketing: { budget: 0 } } as never).ok).toBe(true);
  return s;
};

it('a projection draws nothing, changes nothing and goes on with what has struck: the money that is to leave leaves, once', () => {
  const [hit, twin] = [quiet(b.open()), quiet(b.open())];
  b.play(hit, 2); b.play(twin, 2);
  // Just under what shuts an office.
  b.strike(hit, [0, 0.019]);
  b.play(hit, 9); b.play(twin, 9);
  const hash = b.engine.hash(hit);
  const more = (n: number) => {
    const [x, y] = [hit, twin].map((s) => b.engine.forecast(s, { months: n }).months.map((m) => m.deposits / 100));
    return need(x).map((v, i) => v - need(need(y)[i]));
  };
  const path = more(36);
  expect(b.engine.hash(hit)).toBe(hash);
  const now = (need(hit.summaries.at(-1)).deposits - need(twin.summaries.at(-1)).deposits) / 100;
  expect(now).toBeGreaterThan(0);
  // One more month of aid, then it leaves: it never grows on.
  expect(Math.max(...path)).toBeLessThan(1.3 * now);
  for (let k = 2; k < 12; k++) expect(need(path[k])).toBeLessThan(need(path[k - 1]));
  expect(need(path[27])).toBeLessThan(0.5 * now);
  // And what the game then does, on the same quiet counties, goes the same way.
  b.play(hit, 24); b.play(twin, 24);
  const then = (need(hit.summaries.at(-1)).deposits - need(twin.summaries.at(-1)).deposits) / 100;
  expect(Math.abs(then - need(path[23]))).toBeLessThan(now);
}, 60_000);

it('the month of a storm is not repeated: no projection holds its growth for ever', () => {
  const [hit, twin] = [b.play(b.open(), 3), b.play(b.open(), 3)];
  b.strike(hit, [0, 0.2]);
  for (const months of [1, 1, 3, 6]) {
    b.play(hit, months); b.play(twin, months);
    const [x, y] = [b.engine.forecastState(hit), b.engine.forecastState(twin)].map((s) => need(s.franchise));
    // A county grows against the nation, a third of which is this one here: that alone is left of the storm.
    const nation = (bankConfig.regional.deposits.populationElasticity * (need(twin.regional).nationalPopulationGrowth - need(hit.regional).nationalPopulationGrowth)) / 12;
    for (let s = 0; s < b.segments; s++) expect(need(need(x).depositMarket[s * DEPOSIT_MARKET.length + DM.growth]) - nation).toBeCloseTo(need(need(y).depositMarket[s * DEPOSIT_MARKET.length + DM.growth]), 10);
    for (let m = 0; m < b.loanMarkets; m++) expect(need(need(x).loanMarket[m * LOAN_MARKET.length + LMK.growth])).toBeCloseTo(need(need(y).loanMarket[m * LOAN_MARKET.length + LMK.growth]), 9);
  }
  // A copy of a copy is the copy.
  const once = b.engine.forecastState(hit);
  expect(b.engine.hash(b.engine.forecastState(once))).toBe(b.engine.hash(once));
}, 60_000);

it('a worker’s copy projects the same, holds the bank’s own counties alone, and is not asked which storms struck elsewhere', () => {
  const c = shockBench({ assets: stormAssets(1.2, 0.02, PREMIUM) });
  const s = c.play(c.open(), 15);
  expect(new Set(need(s.shocks).struck.map((x) => x.county)).size).toBe(3);
  const copy = c.engine.loadForecast(c.engine.forecastPacket(s));
  expect(new Set(need(copy.shocks).struck.map((x) => x.county))).toEqual(new Set([0]));
  expect(c.engine.forecast(copy, { months: 30 }).months).toEqual(c.engine.forecast(s, { months: 30 }).months);
}, 60_000);

it('a given economy draws none and says so; what struck before goes on', () => {
  const c = shockBench({ assets: stormAssets(1.2, 0.02, PREMIUM) });
  const s = c.play(c.open(), 15);
  const before = need(s.shocks).struck;
  c.engine.playAlong(s, consensusPath(need(s.macro).outlook), 6);
  expect(need(s.shocks).struck).toEqual(before);
  // The months in which this seed holds storms, which the given economy sets aside.
  const free = c.play(c.open(), 21);
  const aside = [...new Set(need(free.shocks).struck.map((x) => x.month))].filter((month) => month >= 15);
  expect(aside.length).toBeGreaterThan(0);
  expect(need(s.shocks).given).toEqual(aside);
  expect(c.engine.hash(c.engine.load(c.engine.save(s)))).toBe(c.engine.hash(s));
  c.play(s, 3);
  expect(c.engine.hash(c.engine.load(c.engine.save(s)))).toBe(c.engine.hash(s));
}, 60_000);

it('a projection takes with it the storms of a county the bank has queued an office in and not entered', () => {
  const s = b.play(b.open(), 3);
  b.strike(s, [2, 0.1], [1, 0.1]);
  b.play(s);
  expect(need(s.franchise).counties).toEqual([0]);
  expect(b.engine.forecastState(s).shocks).toBeUndefined();
  expect(b.engine.submitDecisions(s, { offices: [{ county: 2, kind: 'branch', tenure: 'lease' }] } as never).ok).toBe(true);
  expect(need(s.franchise).counties).toEqual([0]);
  const copy = b.engine.forecastState(s);
  expect(need(copy.franchise).counties).toEqual([0, 2]);
  expect(need(copy.shocks).struck.map((x) => x.county)).toEqual([2]);
});
