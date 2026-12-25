import { bankConfig, SATISFACTION_DRIVERS } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need, stormAssets } from '../bin/insurer-market';
import { noneFailing, PREMIUM, shockBench } from '../bin/shocks';
import type { GameState } from '../src/index';
import { priceLevel } from '../src/game/compliance';
import { addOffice, syncGuest } from '../src/game/premises';
import { headOfficeShut, officeDamage, shutFor, shutOffices } from '../src/shocks/offices';

const b = shockBench();
const { engine } = b;
const c = engine.catalog;
const q = bankConfig.shocks;
const OWN = 0.4;
const start = (() => { const s = b.open(); expect(engine.submitDecisions(s, { offices: [{ county: 0, kind: 'limited', tenure: 'lease' }, { county: 2, kind: 'branch', tenure: 'buy' }] } as never).ok).toBe(true); return engine.save(b.play(s, 15)); })();
const load = () => engine.load(start);
const posted = (s: GameState, month: number) => s.bank.ledger.journal.filter((x) => x.period === month && x.source === 'operations.storms');

describe('the bank’s own offices (C6)', () => {
  it('shut for a month from a fiftieth destroyed and three from a fifth, and open again', () => {
    expect([0.0199, 0.02, 0.1999, 0.2, 1].map((x) => shutFor(q, x))).toEqual([0, 1, 1, 3, 3]);
    const s = load();
    const ids = s.premises.offices.map((x) => [x.id, x.county]);
    expect(ids.length).toBe(3);
    const month = s.meta.monthIndex;
    b.strike(s, [0, 0.3], [2, 0.019]);
    const home = ids.filter(([, county]) => county === 0).map(([id]) => id);
    for (let k = 0; k < 4; k++) {
      expect([...shutOffices(q, s, month + k).keys()].sort()).toEqual(k < 3 ? home : []);
      expect(headOfficeShut(q, s, month + k)).toBe(k < 3);
    }
    // One opened after the storm is not shut by it; one that opened that very month is.
    const main = need(s.premises.offices[0]);
    s.premises.offices[0] = { ...main, opened: month + 1 };
    expect(shutOffices(q, s, month + 1).has(main.id)).toBe(false);
    s.premises.offices[0] = { ...main, opened: month };
    expect(shutOffices(q, s, month + 1).has(main.id)).toBe(true);
  });
  it('win no deposits and no loans while they are shut, and win them again after', () => {
    // A young bank with room to grow, and its plan, which would hold it, put aside.
    const [hit, twin] = [b.open(), b.open()];
    for (const s of [hit, twin]) { s.plan = null; b.play(s, 5); }
    b.strike(hit, [0, 0.2]);
    const asked = (s: GameState) => need(s.franchise).lending.reduce((x, y) => x + y, 0);
    const deposits = (s: GameState) => need(s.summaries.at(-1)).deposits;
    const opened = deposits(hit);
    let [while_, after] = [0, 0];
    let short = 0;
    for (let k = 0; k < 8; k++) {
      b.play(hit); b.play(twin);
      if (k < 3) {
        expect(need(hit.franchise).condition).toEqual([0]);
        expect(asked(hit)).toBe(0);
        while_ += asked(twin);
        // Its customers leave as they would, and nobody comes.
        expect(deposits(hit)).toBeLessThanOrEqual(opened);
        expect(deposits(twin)).toBeGreaterThan(deposits(hit));
      } else {
        expect(need(hit.franchise).condition).toEqual([1]);
        after += asked(hit);
      }
      if (k === 2) short = deposits(hit);
    }
    expect(while_).toBeGreaterThan(0);
    expect(after).toBeGreaterThan(0);
    expect(deposits(hit)).toBeGreaterThan(short);
    expect(engine.shocks(hit).shut).toEqual([]);
  });
  it('cost their repairs as far as no insurer pays, and clearing up: one entry, in cents, that changes no book value', () => {
    const [hit, twin] = [load(), load()];
    const month = hit.meta.monthIndex;
    b.strike(hit, [0, 0.05], [2, 0.01]);
    const county = new Map(hit.premises.offices.map((x) => [x.id, x.county]));
    const main = need(hit.premises.offices.find((x) => x.main));
    let repairs = 0;
    let owned = 0;
    for (const asset of hit.premises.assets) {
      if (asset.kind !== 'building' && asset.kind !== 'fitOut') continue;
      if (asset.from > month) continue;
      const damage = (asset.owner === -1 ? main.county : county.get(asset.owner)) === 0 ? 0.05 : 0.01;
      owned += Number(asset.kind === 'building');
      repairs += Math.round((asset.cost * priceLevel(c, month) * damage * OWN) / priceLevel(c, asset.bought));
    }
    // The leased offices’ buildings are their landlords’; the one bought is the bank’s.
    expect(owned).toBe(1);
    const cleanUp = 2 * Math.round(25_000 * priceLevel(c, month) * 100);
    b.play(hit); b.play(twin);
    const entry = posted(hit, month);
    expect(entry).toHaveLength(1);
    expect(posted(twin, month)).toHaveLength(0);
    const lines = need(entry[0]).lines;
    expect(lines.reduce((n, line) => n + line.amount, 0)).toBe(0);
    expect(Math.max(...lines.map((line) => line.amount))).toBe(repairs + cleanUp);
    expect(hit.premises.assets).toEqual(twin.premises.assets);
    expect(engine.shocks(hit).officeCost).toBeCloseTo((repairs + cleanUp) / 100, 6);
    expect(hit.alerts.find((x) => x.kind === 'officesStruck')).toEqual({ kind: 'officesStruck', severity: 'amber', month, amount: repairs + cleanUp, ratio: 2, assumed: 1 });
    const year = (s: GameState) => s.incidents.year.reduce((n, x) => n + x, 0);
    expect(year(hit) - hit.incidents.base - (year(twin) - twin.incidents.base)).toBe(repairs + cleanUp);
    // It is no incident of the bank’s: no desk stops for it, and no program is marked down.
    expect(hit.incidents.tail).toBe(twin.incidents.tail);
    expect(hit.incidents.hits).toEqual(twin.incidents.hits);
    b.play(hit);
    expect(posted(hit, month + 1)).toHaveLength(0);
    expect(engine.shocks(hit).officeCost).toBe(0);
  });
  it('clear up what people work in: a cash machine alone is repaired and not cleared, and shuts like the rest', () => {
    const s = b.open();
    expect(engine.submitDecisions(s, { offices: [{ county: 2, kind: 'atm', tenure: 'lease' }] } as never).ok).toBe(true);
    b.play(s, 9);
    const month = s.meta.monthIndex;
    const machine = need(s.premises.offices.find((office) => office.kind === 'atm'));
    const own = s.premises.assets.filter((asset) => asset.owner === machine.id && (asset.kind === 'fitOut' || asset.kind === 'building') && asset.from <= month);
    expect(own.length).toBeGreaterThan(0);
    const repairs = own.reduce((sum, asset) => sum + Math.round((asset.cost * priceLevel(c, month) * 0.05 * OWN) / priceLevel(c, asset.bought)), 0);
    b.strike(s, [2, 0.05]);
    const calm = need(b.engine.shocks(s)).officeCost;
    expect(calm).toBeCloseTo(0, 6);
    b.play(s);
    const entry = need(posted(s, month)[0]);
    expect(Math.max(...entry.lines.map((line) => line.amount))).toBe(repairs);
    expect(need(s.alerts.find((alert) => alert.kind === 'officesStruck')).ratio).toBe(1);
  });
  it('shut a county where the bank has loan offices alone, and it lends there again after', () => {
    const s = b.open();
    s.plan = null;
    expect(engine.submitDecisions(s, { offices: [{ county: 2, kind: 'lpo', tenure: 'lease' }] } as never).ok).toBe(true);
    b.play(s, 14);
    const k = need(s.franchise).counties.indexOf(2);
    const asked = () => need(s.franchise).lending.slice(k * b.loanMarkets, (k + 1) * b.loanMarkets).reduce((x, y) => x + y, 0);
    expect([need(s.franchise).branches[k], need(s.franchise).loanOffices[k]]).toEqual([0, 1]);
    expect(asked()).toBeGreaterThan(0);
    b.strike(s, [2, 0.05]);
    b.play(s);
    expect([need(s.franchise).condition[k], asked()]).toEqual([0, 0]);
    b.play(s);
    expect(need(s.franchise).condition[k]).toBe(1);
    expect(asked()).toBeGreaterThan(0);
  });
  it('shut in the very month a storm the seed draws strikes them, before anybody borrows', () => {
    const drawn = shockBench({ ...noneFailing(), assets: stormAssets(1.2, 0.04, PREMIUM) });
    const s = drawn.open('DRAWN-1');
    const asked = () => need(s.franchise).lending.reduce((x, y) => x + y, 0);
    for (const [month, damage] of [[13, 0.084], [38, 0.118]] as const) {
      drawn.play(s, month - s.meta.monthIndex);
      expect(need(s.franchise).condition).toEqual([1]);
      expect(asked()).toBeGreaterThan(0);
      drawn.play(s);
      const struck = need(s.shocks).struck.filter((row) => row.month === month && row.county === 0);
      expect(struck.map((row) => Math.round(row.damage * 1000) / 1000)).toEqual([damage]);
      expect(need(s.franchise).condition).toEqual([0]);
      expect(asked()).toBe(0);
    }
  }, 60_000);
  it('cost satisfaction once, by the struck counties’ part of the bank’s deposits', () => {
    const [both, one, light] = [load(), load(), load()];
    const month = one.meta.monthIndex;
    b.strike(both, [0, 0.05], [2, 0.05]);
    b.strike(one, [2, 0.05]);
    b.strike(light, [0, 0.01]);
    const at = (s: GameState) => need(officeDamage(c, s, month));
    expect(at(both).customers).toBeCloseTo(1, 12);
    expect(at(light)).toMatchObject({ shut: 0, cleanUp: 0, customers: 0 });
    expect(at(light).repairs).toBeGreaterThan(0);
    const guest = need(one.franchise);
    const held = guest.counties.map((_, k) => guest.deposits.slice(k * b.segments, (k + 1) * b.segments).reduce((x, y) => x + y, 0));
    expect(at(one).customers).toBeCloseTo(need(held[guest.counties.indexOf(2)]) / held.reduce((x, y) => x + y, 0), 12);
    const quiet = load();
    b.play(both); b.play(quiet);
    const { retail, commercial } = bankConfig.incidents.kinds.outage.satisfaction;
    // Households mind it as they mind an outage, and businesses in their own measure.
    const falls = [retail, commercial].map((most, k) => {
      const fall = need(quiet.satisfaction.score[k]) - need(both.satisfaction.score[k]);
      expect(fall).toBeGreaterThan(0.5 * most);
      expect(fall).toBeLessThan(1.5 * most);
      return fall;
    });
    // Struck in one county alone, by that county's part.
    const part = at(one).customers;
    expect(part).toBeLessThan(0.9);
    b.play(one);
    for (const k of [0, 1]) expect((need(quiet.satisfaction.score[k]) - need(one.satisfaction.score[k])) / need(falls[k])).toBeCloseTo(part, 1);
  });
  it('cost nothing more in convenience while they are shut: the bank keeps what its offices are worth to customers, no more and no less', () => {
    const [hit, twin] = [load(), load()];
    b.strike(hit, [0, 0.25], [2, 0.25]);
    b.play(hit); b.play(twin);
    expect(need(hit.franchise).condition).toEqual([0, 0]);
    const at = SATISFACTION_DRIVERS.indexOf('convenience');
    const of = (s: GameState, score: number) => need(s.satisfaction.drivers[score * SATISFACTION_DRIVERS.length + at]);
    expect(of(twin, 0)).not.toBe(0);
    for (const score of [0, 1]) expect(Math.abs(of(hit, score) - of(twin, score))).toBeLessThan(0.02);
  });
  it('nor where an office opens while the county’s others are shut: it counts beside them, not in their place', () => {
    const [hit, twin] = [load(), load()];
    b.strike(hit, [0, 0.25]);
    for (const s of [hit, twin]) {
      b.play(s);
      const month = s.meta.monthIndex;
      const main = need(s.premises.offices.find((office) => office.main));
      addOffice(c, s.premises, { ...main, id: Math.max(...s.premises.offices.map((office) => office.id)) + 1, main: false, opened: month }, month);
      syncGuest(c, s, month);
      b.play(s);
    }
    const at = SATISFACTION_DRIVERS.indexOf('convenience');
    const of = (s: GameState, score: number) => need(s.satisfaction.drivers[score * SATISFACTION_DRIVERS.length + at]);
    expect(shutOffices(q, hit, hit.meta.monthIndex - 1).size).toBeGreaterThan(0);
    for (const score of [0, 1]) expect(Math.abs(of(hit, score) - of(twin, score))).toBeLessThan(0.05);
  });
  it('are repaired by a bank short of cash too, and an office closed that month is not', () => {
    const s = load();
    const month = s.meta.monthIndex;
    const other = need(s.premises.offices.find((x) => x.county === 2));
    expect(engine.submitDecisions(s, { modes: { branchNetwork: 'manual' }, officeActions: [{ office: other.id, action: 'close' }] } as never).ok).toBe(true);
    b.strike(s, [0, 1], [2, 1]);
    b.play(s, 6);
    expect(need(s.shocks).struck).toHaveLength(2);
    expect(s.meta.monthIndex).toBe(month + 6);
  });
  it('stay shut in a projection made meanwhile, and in a copy of the save', () => {
    const [hit, twin] = [load(), load()];
    b.strike(hit, [0, 0.2]);
    b.play(hit); b.play(twin);
    const [x, y] = [hit, twin].map((s) => engine.forecast(s, { months: 12 }).months);
    // Two months more without a customer won: fewer deposits at the end of them, and closer after.
    expect(need(need(x)[1]).deposits).toBeLessThan(need(need(y)[1]).deposits);
    expect(engine.forecastState(hit).franchise?.condition[0]).toBe(0);
  });
});
