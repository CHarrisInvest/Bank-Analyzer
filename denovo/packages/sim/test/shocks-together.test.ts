import { bankConfig, ENFORCEMENT_ACTIONS, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { marketBench, need, stormAssets } from '../bin/insurer-market';
import { failing, noneFailing, PREMIUM, shockBench } from '../bin/shocks';
import type { GameState } from '../src/index';
import { platformProvider } from '../src/shocks/companies';
import { interrupted } from '../src/shocks/interrupted';

const total = (x: ArrayLike<number>) => Array.from(x).reduce((n, v) => n + v, 0);

describe('two shocks in one month (E2)', () => {
  it('are the same whichever is written first, and one of their size where they strike one county', () => {
    const b = shockBench(noneFailing());
    const start = b.engine.save(b.play(b.open(), 6));
    const after = (...order: readonly (readonly [number, number])[]) => {
      const s = b.engine.load(start);
      b.strike(s, ...order);
      return b.play(s, 3);
    };
    const [first, second, one] = [after([0, 0.1], [0, 0.05]), after([0, 0.05], [0, 0.1]), after([0, 0.15])];
    expect(second.bank.ledger.balances).toEqual(first.bank.ledger.balances);
    first.bank.ledger.balances.forEach((x, i) => expect(Math.abs(x - need(one.bank.ledger.balances[i]))).toBeLessThanOrEqual(200));
    expect(first.shocks?.headOffice).toEqual(one.shocks?.headOffice);
  }, 60_000);
  it('a storm and a supplier: each loss once, one mark, and customers shaken by each', () => {
    const { config, suppliers } = noneFailing();
    const b = shockBench({ config });
    const s = b.play(b.open(), 6);
    const name = platformProvider('core');
    let games: GameState[] = [];
    failing(s, suppliers, name, (x) => {
      if (suppliers.annual === 0) return b.play(x);
      const odds = suppliers.annual;
      games = [false, true].flatMap((storm) => [false, true].map((supplier) => {
        const y = structuredClone(x);
        if (storm) b.strike(y, [0, 0.05]);
        suppliers.annual = supplier ? odds : 0;
        return b.play(y);
      }));
      return x;
    });
    const [none, supplier, storm, both] = games as [GameState, GameState, GameState, GameState];
    const year = (x: GameState) => total(x.incidents.year);
    expect(year(supplier)).toBeGreaterThan(year(none));
    expect(year(storm)).toBeGreaterThan(year(none));
    // The base losses are a share of the month's loans, which a shut office changes by a few cents to a dollar.
    expect(Math.abs(year(both) - year(none) - (year(supplier) - year(none)) - (year(storm) - year(none)))).toBeLessThanOrEqual(100);
    const marks = (x: GameState) => Array.from(x.incidents.hits);
    expect(marks(both)).toEqual(marks(supplier));
    expect(total(marks(supplier)) - total(marks(none))).toBe(1);
    expect(marks(storm)).toEqual(marks(none));
    // A line is stopped until the later of the two is over, not for both in turn.
    const back = (x: GameState) => Math.max(0, ...(x.shocks?.headOffice ?? []).map((row) => row.until), ...(x.shocks?.suppliers ?? []).map((row) => row.until));
    expect(back(both)).toBe(Math.max(back(storm), back(supplier)));
    const down = (x: GameState) => {
      let n = 0;
      while (interrupted({ ...x, incidents: { ...x.incidents, tail: 0 } }, 1, x.meta.monthIndex + n)) n++;
      return n;
    };
    expect(down(both)).toBe(Math.max(down(storm), down(supplier)));
    expect(down(storm)).toBeGreaterThan(0);
    for (const f of [0, 1]) expect(need(both.satisfaction.score[f])).toBeLessThan(Math.min(need(storm.satisfaction.score[f]), need(supplier.satisfaction.score[f])));
  }, 60_000);
});

/** A stormy coast where suppliers fail often, with this besides. Every check of the books runs every month. */
const Q = bankConfig.shocks;
const often: BankConfig = { ...bankConfig, shocks: { ...Q, suppliers: { ...Q.suppliers, annual: 0.5 } } };
const kinds = bankConfig.incidents.kinds;
const frauds: BankConfig = { ...often, incidents: { ...bankConfig.incidents, kinds: { ...kinds, fraud: { ...kinds.fraud, annual: 0.9 }, wireFraud: { ...kinds.wireFraud, annual: 0.9 }, cyber: { ...kinds.cyber, annual: 0.9 }, outage: { ...kinds.outage, annual: 0.9 } } } };
describe('storms and suppliers beside', () => {
  interface Beside {
    readonly config?: BankConfig;
    readonly begin?: (s: GameState) => void;
    /** Whether the other thing was there this month. */
    readonly shows: (s: GameState) => boolean;
  }
  const cases: Readonly<Record<string, Beside>> = {
    'frauds, a break-in and outages': { config: frauds, shows: (s) => total(s.incidents.counts) > 3 },
    'a run': { begin: (s) => {
        s.runs.player.score = bankConfig.runs.score.certain + 1;
      }, shows: (s) => s.runs.player.months > 0 },
    'a recession': {
      config: { ...often, macro: { ...bankConfig.macro, regime: { ...bankConfig.macro.regime, baseHazardMonthly: 0.5 } } },
      shows: (s) => need(s.macro).inRecession,
    },
    'a consent order': { begin: (s) => {
        s.enforcement.action = ENFORCEMENT_ACTIONS.indexOf('consent');
      }, shows: (s) => s.enforcement.action === ENFORCEMENT_ACTIONS.indexOf('consent') },
  };
  it.each(Object.keys(cases))('%s', (name) => {
    const { config = often, begin, shows } = need(cases[name]);
    const b = shockBench({ config, assets: stormAssets(1.2, 0.03, PREMIUM) });
    const s = b.play(b.open('BESIDE'), 6);
    begin?.(s);
    let [down, struck, seen] = [0, 0, false];
    for (let i = 0; i < 16 && s.status === 'active'; i++) {
      b.play(s);
      down += s.shocks?.suppliers?.length ?? 0;
      struck += s.shocks?.struck.filter((row) => row.month === s.meta.monthIndex - 1).length ?? 0;
      seen ||= shows(s);
      expect(total(s.bank.ledger.balances)).toBe(0);
      if (i % 4 === 3) expect(b.engine.hash(b.engine.load(b.engine.save(s)))).toBe(b.engine.hash(s));
    }
    expect([down > 0, struck > 0, seen]).toEqual([true, true, true]);
  }, 90_000);
  it('the group’s insurer taken over by its state', () => {
    const { insurer } = bankConfig;
    // A state that takes a company over at the first loss.
    const b = marketBench({ ...often, insurer: { ...insurer, capital: { ...insurer.capital, authorized: 1, takeover: 0.99 } } }, stormAssets(1.2, 0.12));
    const s = b.withAgency(b.writer(undefined, 0));
    let taken = false;
    for (let i = 0; i < 14 && s.status === 'active'; i++) {
      b.play(s);
      taken ||= need(b.engine.businesses(s).cases[0]?.insurer).takenOver !== null;
      if (i % 5 === 4) expect(b.engine.hash(b.engine.load(b.engine.save(s)))).toBe(b.engine.hash(s));
    }
    expect(taken).toBe(true);
    expect(s.shocks?.struck.length).toBeGreaterThan(0);
  }, 90_000);
});

describe('half of the home county destroyed (E3)', () => {
  it.each(['a new bank', 'a bank of a year'])('%s lives or fails by its own figures, with every check of the books each month for four years', (name) => {
    const b = shockBench({ config: often });
    const s = b.play(b.open('HALF'), name === 'a new bank' ? 1 : 12);
    b.strike(s, [0, 0.5]);
    for (let i = 0; i < 48 && s.status === 'active'; i++) {
      b.play(s);
      const { grid, allowance } = s.bank.loans;
      for (const list of [grid.balance, need(grid.late), need(grid.value), allowance, need(s.franchise).deposits, need(s.franchise).loans, need(s.regional).personalIncome]) for (const x of list) expect(x >= 0).toBe(true);
      expect(need(s.summaries.at(-1)).month).toBe(s.meta.monthIndex - 1);
      const rate = need(need(s.regional).unemployment[0]);
      expect(rate).toBeGreaterThan(0);
      expect(rate).toBeLessThan(0.6);
    }
    expect(['active', 'failed']).toContain(s.status);
    if (s.status === 'active') expect(s.shocks?.struck ?? []).toEqual([]);
  }, 110_000);
});
