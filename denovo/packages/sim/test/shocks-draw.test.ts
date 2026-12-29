import { bankConfig, regionalModelConfig } from '@denovo/config';
import { describe, expect, it, vi } from 'vitest';
import { desk } from '../bin/insurer';
import { marketBench, need, stormAssets, work } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import { stormsOf } from '../src/businesses/insurer-catastrophe';
import { eventsOf, strikesOf, type Near } from '../src/businesses/insurer-storms';
import { derivedRng } from '../src/core/rng';
import { buildCatalog, buildRegionalModel } from '../src/index';
import { buildShockModel } from '../src/shocks/disasters';
import { past } from '../src/macro/state';
import { macroFixture } from './macro-fixture';
import { regionalFixture } from './regional-fixture';

const counted = vi.hoisted(() => ({ draws: [] as number[] }));
vi.mock('../src/shocks/disasters', async (load) => {
  const real = await load<{ buildShockModel: typeof buildShockModel }>();
  return {
    ...real,
    buildShockModel: (...x: Parameters<typeof buildShockModel>) => {
      const model = real.buildShockModel(...x);
      return model && { ...model, draw: (...y: Parameters<typeof model.draw>) => (counted.draws.push(y[0]), model.draw(...y)) };
    },
  };
});

const catalog = buildCatalog(bankConfig);
const row: Near = (county) => [county - 1, county + 1].filter((n) => n >= 0 && n < 8);
const near = { counties: 8, loanMarkets: [], assets: { geo: { counties: Array.from({ length: 8 }, (_, k) => ({ adjacent: row(k) })) }, loanTam: { meta: { fees: [] }, table: { columns: {} } } } } as never;
const off = { ...bankConfig, shocks: { ...bankConfig.shocks, storms: { ...bankConfig.shocks.storms, drawn: false } } };

describe('the nation’s storms (A1)', () => {
  // Twenty times as many events as the fixture has, so that a few thousand years tell the law.
  const plain = regionalFixture();
  const often = ['hurricane', 'hail', 'earthquake'].flatMap((id) => ['Frequency', 'LossRate'].map((of) => [id + of, Array.from(need(plain.table.columns[id + of]), (x) => 20 * x)]));
  const regional = buildRegionalModel(bankConfig.regional, regionalFixture({ columns: Object.fromEntries(often) }), catalog.macro);
  const model = need(buildShockModel(bankConfig, regional, near, null, catalog.macro, macroFixture()));
  it('are the shipped law’s, every county of it, bit for bit as an insurer’s state has always been drawn', () => {
    const every = Array.from({ length: 8 }, (_, k) => k);
    let events = 0;
    for (let month = 1; month <= 12; month++) {
      const strikes = strikesOf(bankConfig, regional, every, row, month);
      for (let seed = 1n; seed < 40n; seed++) {
        const drawn = model.draw(month, derivedRng(seed, 'disasters', 0, month));
        expect(drawn).toEqual(eventsOf(strikes, derivedRng(seed, 'disasters', 0, month)));
        events += drawn.length;
      }
    }
    expect(events).toBeGreaterThan(50);
  });
  it('are worked out afresh for the same counties on another map: whom an event reaches is kept by the map it was read from', () => {
    const counties = [0, 1, 2];
    const alone: Near = () => [];
    const reach = (near: Near, asked: readonly number[]) => strikesOf(bankConfig, regional, asked, near).map((x) => x.hits.map((h) => h.county));
    expect(reach(row, counties).some((hits) => hits.length > 1)).toBe(true);
    // With no neighbor, an event strikes the county it centers on and no other; and the first map again gives what it gave.
    expect(reach(alone, counties).every((hits) => hits.length === 1)).toBe(true);
    expect(reach(row, counties)).toEqual(reach(row, [...counties]));
  });
  it('strike each county as often in its season and as hard as its data says, by hazard', () => {
    const years = 1500;
    const seen = new Map<string, { n: number; lost: number }>();
    for (let year = 0; year < years; year++)
      for (let month = 1; month <= 12; month++)
        for (const { hazard, damage } of model.draw(month, derivedRng(11n, 'disasters', year, month)))
          for (const [county, share] of damage) {
            const key = `${hazard}:${county}`;
            const at = seen.get(key) ?? { n: 0, lost: 0 };
            seen.set(key, { n: at.n + 1, lost: at.lost + share });
            const h = need(regional.hazards.find((x) => x.id === hazard));
            expect(need(h.seasons[need(h.season[county])]?.months[month - 1])).toBeGreaterThan(0);
            expect(share).toBeGreaterThanOrEqual(regionalModelConfig.hazards.damagingLossShare * 0.999999);
            expect(share).toBeLessThanOrEqual(1);
          }
    let checked = 0;
    for (const h of regional.hazards)
      for (let county = 0; county < 8; county++) {
        const rate = need(h.damagingPerYear[county]);
        const got = seen.get(`${h.id}:${county}`)?.n ?? 0;
        if (rate === 0) expect(got).toBe(0);
        // Five standard deviations of a count.
        else expect(Math.abs(got - rate * years)).toBeLessThan(5 * Math.sqrt(rate * years) + 1);
        if (rate * years > 3000) {
          const shape = need(regionalModelConfig.hazards.tailShape[h.id]);
          const smallest = Math.max(regionalModelConfig.hazards.damagingLossShare, ((need(h.lossRate[county]) / need(h.frequency[county])) * (shape - 1)) / shape);
          // The mean of the tail, which stops at all the county has.
          const mean = smallest * (1 + (1 - smallest ** (shape - 1)) / (shape - 1));
          expect(Math.abs(need(seen.get(`${h.id}:${county}`)).lost / got / mean - 1)).toBeLessThan(0.1);
          checked++;
        }
      }
    expect(checked).toBeGreaterThan(0);
  }, 60_000);
  it('are drawn once a month, whether an insurer reads them or not, and never in a projection', () => {
    counted.draws.length = 0;
    const plain = shockBench({ assets: stormAssets(1.2, 0.004) });
    const s = plain.play(plain.open(), 4);
    expect(counted.draws).toEqual([7, 8, 9, 10]);
    plain.engine.forecast(s, { months: 12 });
    plain.engine.fan(s, 3);
    expect(counted.draws).toHaveLength(4);
    const b = marketBench(bankConfig, stormAssets(1.2, 0.004));
    const w = b.writer(undefined, 700000000);
    counted.draws.length = 0;
    // Hurricanes come from June to November: a month that nothing can strike is not drawn.
    b.play(w, 12);
    expect([...counted.draws].sort((x, y) => x - y)).toEqual([6, 7, 8, 9, 10, 11]);
  });
});

describe('an insurer (A2)', () => {
  it('takes the month’s list and draws nothing of its own; a storm that reaches none of its counties costs it nothing and moves no other draw', () => {
    const parts = { config: bankConfig } as never;
    const own = { book: { counties: [0, 1] } } as never;
    const property = (county: number) => [1000, 500][county] ?? 0;
    const events = () => { throw new Error('drew'); };
    const hit = { hazard: 'hurricane', damage: [[0, 0.1]] as [number, number][] };
    const away = { hazard: 'hail', damage: [[5, 0.9]] as [number, number][] };
    const run = (struck: (typeof hit)[]) => stormsOf(parts, {} as never, own, 3, { events, miss: derivedRng(1n, 'events', 7, 3), struck }, property);
    // 1,000 × 0.1 × $140 of buildings a dollar × the 60% insurers pay.
    expect(run([hit])[0]?.[0]).toBe(8400);
    expect(run([away, hit, away])).toEqual(run([hit]));
    expect(run([])).toEqual([]);
  });
  it('meets the very storms it met before where its state is the whole nation', () => {
    const assets = () => {
      const x = stormAssets(1.2, 0.004);
      x.markets.geo.counties.forEach((county) => (county.state = 0));
      need(x.markets.states?.states[0]).counties = [0, 1, 2];
      need(x.markets.states?.states[1]).counties = [];
      return x;
    };
    const rows = [bankConfig, off].map((config) => {
      const b = marketBench(config, assets());
      const s = b.writer(undefined, 700000000);
      for (let i = 0; i < 14; i++) { s.compliance.strength.fill(0.95); b.play(s); }
      expect(desk(s).book?.counties).toEqual([0, 1, 2]);
      expect(work(s)).toBeDefined();
      return desk(s).history.map((h) => [h.month, h.work?.storms?.length ?? 0]);
    });
    expect(rows[0]).toEqual(rows[1]);
    expect(need(rows[0]).reduce((n, [, x]) => n + Number(x), 0)).toBeGreaterThan(1);
  }, 60_000);
});

describe('what strikes a county (A3, A4)', () => {
  it('may cross a state line: one event, one hazard, one month', () => {
    const b = shockBench({ assets: stormAssets(1.2, 0.004) });
    const s = b.play(b.open(), 24);
    const struck = need(s.shocks).struck;
    // Of one draw of the tail, on counties of one law: the same share destroyed.
    // What was there to be struck: $140 for each dollar of the 45% of premium that is on property, grown with the nation's income since the start.
    const macro = need(s.macro);
    const { layout } = b.engine.catalog.macro;
    const income = (month: number) => past(layout, macro, need(layout.index.disposableIncome), s.meta.monthIndex - 1 - month);
    const last = need(struck.at(-1));
    expect(last.month).toBeGreaterThan(3);
    expect(last.value).toBe(Math.round(need([900e6, 300e6, 500e6][last.county]) * 0.45 * 140 * (income(last.month) / income(-1))));
    const both = struck.filter((x) => x.county === 1 && struck.some((y) => y.county === 2 && y.month === x.month && y.hazard === x.hazard && y.damage === x.damage));
    expect(both.length).toBeGreaterThan(0);
  });
  it('costs it jobs and income once, which come back at the county’s own pace; no other county moves but by people', () => {
    const b = shockBench();
    const [hit, twin] = [b.play(b.open(), 3), b.play(b.open(), 3)];
    b.strike(hit, [1, 0.04]);
    const regional = need(b.engine.regional);
    const [u, i] = [need(regional.variables[0]).countyPersistence, need(regional.variables[1]).countyPersistence];
    let [jobs, income] = [0.02, Math.log(0.96)];
    for (let k = 0; k < 20; k++) {
      b.play(hit); b.play(twin);
      const [x, y] = [need(hit.regional), need(twin.regional)];
      expect(need(x.unemployment[1]) - need(y.unemployment[1])).toBeCloseTo(jobs, 12);
      expect(Math.log(need(x.personalIncome[1]) / need(y.personalIncome[1]))).toBeCloseTo(income, 12);
      for (const c of [0, 2]) {
        expect(x.unemployment[c]).toBe(y.unemployment[c]);
        expect(x.personalIncome[c]).toBe(y.personalIncome[c]);
        expect(x.housePriceIndex[c]).toBe(y.housePriceIndex[c]);
        expect(Math.abs(need(x.depositIndex[c]) / need(y.depositIndex[c]) - 1)).toBeLessThan(0.002);
      }
      expect(x.housePriceIndex[1]).toBe(y.housePriceIndex[1]);
      jobs *= u; income *= i;
    }
  });
  it('takes no more than the caps, the storms of a month together, and stands alone where the game has no markets', () => {
    const b = shockBench();
    const [hit, twin] = [b.open(), b.open()];
    b.strike(hit, [1, 0.8], [1, 0.7], [0, 0.01], [0, 0.02]);
    b.play(hit); b.play(twin);
    const gap = (c: number) => need(need(hit.regional).unemployment[c]) - need(need(twin.regional).unemployment[c]);
    expect(gap(1)).toBeCloseTo(0.05, 12);
    expect(gap(0)).toBeCloseTo(0.015, 12);
    expect(need(need(hit.regional).personalIncome[1]) / need(need(twin.regional).personalIncome[1])).toBeCloseTo(0.9, 12);
    const { macro, regional } = stormAssets(1.2, 0.004);
    const alone = shockBench({ assets: { macro, regional } });
    const s = alone.play(alone.open('ALONE', undefined), 30);
    expect(need(s.shocks).struck.every((x) => x.value === 0)).toBe(true);
    expect(alone.engine.hash(alone.engine.load(alone.engine.save(s)))).toBe(alone.engine.hash(s));
  });
});
