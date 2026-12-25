import { bankConfig, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { shockBench } from '../bin/shocks';
import type { GameState } from '../src/index';
import { LATE, LATE_SLOTS } from '../src/kernels/loan-grid';

/** One storm in the home county, each of its parts by itself: a game with that part alone beside the same game with no storm. */
type Part = 'collateral' | 'late' | 'jobs' | 'aid' | 'rebuilding' | 'offices';
const PARTS: readonly Part[] = ['collateral', 'late', 'jobs', 'aid', 'rebuilding', 'offices'];
function only(...parts: readonly Part[]): BankConfig {
  const { shocks: q, insurer } = bankConfig;
  const on = (part: Part) => parts.includes(part);
  return {
    ...bankConfig,
    // With everything insured owners bear nothing: neither the collateral nor the bank's own repairs.
    insurer: on('collateral') ? insurer : { ...insurer, catastrophe: { ...insurer.catastrophe, insured: 1 } },
    shocks: {
      ...q,
      suppliers: { ...q.suppliers, drawn: false },
      jobs: on('jobs') ? q.jobs : { ...q.jobs, unemployment: { ...q.jobs.unemployment, perShare: 0 }, income: { ...q.jobs.income, perShare: 0 } },
      late: on('late') ? q.late : { ...q.late, property: 0, other: 0 },
      // Insurers' payments are held to the 60% of the shipped figure, whatever stands above.
      aid: on('aid') ? { ...q.aid, throughAccounts: (q.aid.throughAccounts * insurer.catastrophe.insured) / (on('collateral') ? insurer.catastrophe.insured : 1) } : { ...q.aid, throughAccounts: 0, federal: 0 },
      rebuilding: on('rebuilding') ? q.rebuilding : { ...q.rebuilding, borrowed: 0 },
      offices: on('offices') ? q.offices : { ...q.offices, closed: [{ from: 1, months: 1 }] },
    },
  };
}
const DAMAGE = 0.1;
/** What the bank's books, and its counties, show at the end of the month of the storm and four months on. */
function read(b: ReturnType<typeof shockBench>, s: GameState) {
  const { grid, allowance } = s.bank.loans;
  const sum = (x: ArrayLike<number>) => Array.from(x).reduce((n, v) => n + v, 0);
  const real = b.engine.catalog.loans.map((p) => bankConfig.shocks.late.realProperty.includes(p.collateral));
  const per = grid.tiers * grid.buckets;
  let worth = 0;
  // The inherited allowance holds nothing against a loan that has missed one payment, since every one catches up (`chargeOffOdds`): what the like of them that pay carry.
  let unreserved = 0;
  for (let p = 0; p < grid.products; p++) {
    let [owed, behind, missed] = [0, 0, 0];
    for (let cell = p * per; cell < (p + 1) * per; cell++) {
      owed += need(grid.balance[cell]);
      behind += sum(need(grid.late).slice(cell * LATE_SLOTS, (cell + 1) * LATE_SLOTS));
      missed += need(grid.late?.[cell * LATE_SLOTS + LATE.missed]);
    }
    if (owed > behind) unreserved += (missed * need(allowance[p])) / (owed - behind);
  }
  for (let cell = 0; cell < grid.cells; cell++) if (real[Math.floor(cell / per)]) worth += need(grid.value?.[cell]) * need(grid.balance[cell]);
  return {
    worth,
    behind: sum(need(grid.late)),
    allowance: sum(allowance),
    reserve: sum(allowance) + unreserved,
    chargedOff: need(s.summaries.at(-1)).netChargeOffs,
    unemployment: need(need(s.regional).unemployment[0]),
    county: b.deposits(s, 0),
    asked: b.loans(s, 0, 'ci'),
    losses: s.incidents.year.reduce((n, x) => n + x, 0),
    cells: grid.cells * LATE_SLOTS,
  };
}
function twins(parts: readonly Part[]) {
  const b = shockBench({ config: only(...parts) });
  const start = b.engine.save(b.play(b.open(), 18));
  const [hit, twin] = [b.engine.load(start), b.engine.load(start)];
  b.strike(hit, [0, DAMAGE]);
  b.play(hit); b.play(twin);
  const [now, plain] = [read(b, hit), read(b, twin)];
  const books = hit.bank.ledger.balances.every((x, i) => x === twin.bank.ledger.balances[i]);
  b.play(hit, 4); b.play(twin, 4);
  const [later, plainLater] = [read(b, hit), read(b, twin)];
  const same = hit.bank.ledger.balances.every((x, i) => x === twin.bank.ledger.balances[i]);
  return { now, plain, later, plainLater, books, same };
}

const games = new Map<string, ReturnType<typeof twins>>();
const game = (...parts: Part[]) => {
  const key = parts.join();
  const found = games.get(key) ?? twins(parts);
  games.set(key, found);
  return found;
};

describe('one storm, each of its parts once (M4, E1 as far as the bank’s own loans, offices, deposits and lending)', () => {
  it('with every part taken out the bank’s books are the calm game’s to the cent, then and four months on', () => {
    const x = game();
    expect(x.books).toBe(true);
    expect(x.same).toBe(true);
    expect(x.now).toEqual(x.plain);
    expect(x.later).toEqual(x.plainLater);
  }, 60_000);
  it('collateral alone lowers what stands behind loans on real property; it makes no loan late of itself', () => {
    const { now, plain } = game('collateral');
    expect(now.worth / plain.worth).toBeCloseTo(1 - 0.4 * DAMAGE, 3);
    // Less cover raises the odds that a loan falls into trouble: a few, by the inherited model, and not the struck share.
    expect((now.behind - plain.behind) / plain.worth).toBeLessThan(0.005);
    expect(now.allowance).toBeGreaterThan(plain.allowance);
    expect(now.unemployment).toBe(plain.unemployment);
  }, 60_000);
  it('late loans alone move loans behind and leave the collateral, jobs and charge-offs of the month as they were', () => {
    const { now, plain } = game('late');
    expect(now.worth).toBe(plain.worth);
    expect(now.behind).toBeGreaterThan(1.5 * plain.behind);
    expect(now.chargedOff).toBe(plain.chargedOff);
    expect(now.unemployment).toBe(plain.unemployment);
    expect(now.allowance).toBeGreaterThan(plain.allowance);
  }, 60_000);
  it('jobs alone raise the odds of default through the county’s unemployment, and nothing else', () => {
    const { now, plain } = game('jobs');
    expect(now.unemployment - plain.unemployment).toBeCloseTo(0.05, 10);
    expect(now.worth / plain.worth).toBeCloseTo(1, 5);
    expect(now.allowance).toBeGreaterThan(plain.allowance);
    expect(now.behind - plain.behind).toBeLessThan(0.2 * (game('late').now.behind - game('late').plain.behind));
  }, 60_000);
  it('aid, rebuilding and offices alone leave the loans of the month as they were, and each shows in its own figure', () => {
    for (const part of ['aid', 'rebuilding', 'offices'] as const) {
      const { now, plain } = game(part);
      expect(now.worth, part).toBe(plain.worth);
      expect(now.behind, part).toBe(plain.behind);
      expect(now.chargedOff, part).toBe(plain.chargedOff);
      expect(now.unemployment, part).toBe(plain.unemployment);
    }
    const all = DAMAGE * 80e6 * 0.45 * 140;
    const aid = game('aid');
    // Four of nine parts in by then, grown a little; with the nation's income since the start.
    expect((aid.later.county - aid.plainLater.county) / ((all * 0.4 * 4) / 9)).toBeGreaterThan(0.95);
    expect((aid.later.county - aid.plainLater.county) / ((all * 0.4 * 4) / 9)).toBeLessThan(1.1);
    const lent = game('rebuilding');
    // Two months of thirty-four by then, a fifth of it business loans.
    expect((lent.later.asked - lent.plainLater.asked) / ((all * 0.25 * 0.2 * 2) / 34)).toBeGreaterThan(0.8);
    expect((lent.later.asked - lent.plainLater.asked) / ((all * 0.25 * 0.2 * 2) / 34)).toBeLessThan(1.1);
    const offices = game('offices');
    // With nothing uninsured there are no repairs: the clearing up alone, $25,000 at the month's prices, in cents.
    expect((offices.now.losses - offices.plain.losses) / 2_500_000).toBeGreaterThan(1);
    expect((offices.now.losses - offices.plain.losses) / 2_500_000).toBeLessThan(1.1);
  }, 110_000);
  it('together they come to what they are one by one, but for how they work on each other', () => {
    const whole = game(...PARTS);
    const rise = (x: ReturnType<typeof twins>, of: 'reserve' | 'behind') => x.now[of] - x.plain[of];
    for (const of of ['reserve', 'behind'] as const) {
      const parts = (['collateral', 'late', 'jobs'] as const).reduce((n, part) => n + rise(game(part), of), 0);
      expect(rise(whole, of) / parts, of).toBeGreaterThan(0.9);
      expect(rise(whole, of) / parts, of).toBeLessThan(1.25);
    }
    expect(whole.now.worth / whole.plain.worth).toBeCloseTo(1 - 0.4 * DAMAGE, 3);
  }, 60_000);
});
