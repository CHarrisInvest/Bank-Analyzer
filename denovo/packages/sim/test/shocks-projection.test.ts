import { bankConfig, type BankConfig, type BusinessTerms } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { need } from '../bin/insurer-market';
import { noneFailing, shockBench } from '../bin/shocks';
import type { GameState } from '../src/index';
import { DEPOSIT_MARKET, DM, LMK, LOAN_MARKET } from '../src/markets/guest';
import { buyer, open, quiet } from './loan-live-fixture';
import { commitment, mandate } from './syndication-fixture';

/** What a projection goes on with after a storm, each part by itself and reckoned here by hand. A projection of a struck game stands beside one of the same game with its record of storms taken away. */
const Q = bankConfig.shocks;
type Part = 'aid' | 'rebuilding' | 'jobs';
/** The figures as shipped, but for the parts of a storm not asked for. */
function only(...parts: readonly Part[]): BankConfig {
  const on = (part: Part) => parts.includes(part);
  const { config } = noneFailing();
  return {
    ...config,
    shocks: {
      ...config.shocks,
      jobs: on('jobs') ? Q.jobs : { ...Q.jobs, unemployment: { ...Q.jobs.unemployment, perShare: 0 }, income: { ...Q.jobs.income, perShare: 0 } },
      aid: on('aid') ? Q.aid : { ...Q.aid, throughAccounts: 0, federal: 0 },
      rebuilding: on('rebuilding') ? Q.rebuilding : { ...Q.rebuilding, borrowed: 0 },
      late: { ...Q.late, property: 0, other: 0 },
      offices: { ...Q.offices, closed: [{ from: 1, months: 1 }] },
    },
  };
}
const DAMAGE = 0.1;
/** Dollars destroyed in the home county: a tenth of buildings worth what its $80 million of premium insures (45% on property, 140 times the premium). */
const LOST = DAMAGE * 80e6 * 0.45 * 140;
/** A storm at home in month 2 and that month played; the same game with no storm; and the first with its record gone. */
function scene(...parts: readonly Part[]) {
  const b = shockBench({ config: only(...parts) });
  const s = b.open();
  s.plan = null;
  // Its board allows it more wholesale funding than the house's 25%, or the cap would decide its loans, storm or none: this bank stood over it at 26% to
  // 33% from month 13, and since the review of Phase 9 (2.5) it is held inside.
  expect(b.engine.submitDecisions(s, { modes: { marketing: 'manual', rateRisk: 'manual', loanPricing: 'manual', depositPricing: 'manual' }, marketing: { budget: 0 }, liquidityLimits: { wholesale: 0.35 } } as never).ok).toBe(true);
  b.play(s, 2);
  const calm = structuredClone(s);
  b.strike(s, [0, DAMAGE]);
  b.play(s);
  b.play(calm);
  const bare = structuredClone(s);
  delete bare.shocks;
  return { b, s, calm, bare };
}
/** By month, how much more of a figure the projection of the first has than that of the second, dollars. */
const beside = (b: ReturnType<typeof shockBench>, x: GameState, y: GameState, of: 'deposits' | 'loans', months = 36) => {
  const [p, q] = [x, y].map((s) => b.engine.forecast(s, { months }).months.map((m) => m[of] / 100));
  return need(p).map((v, i) => v - need(need(q)[i]));
};
const steps = (path: readonly number[]) => path.map((v, i) => v - (i > 0 ? need(path[i - 1]) : 0));

describe('a projection after a storm goes on with', () => {
  it('the money: a ninth of it in each of nine months, and out again by twenty-sevenths, the bank with its share of both', () => {
    const { b, s, calm, bare } = scene('aid');
    // Insurers pay 60% of what was destroyed and half of that passes through accounts; federal aid is another tenth.
    const month = (LOST * (0.6 * 0.5 + 0.1)) / 9;
    const path = steps(beside(b, s, bare, 'deposits'));
    // The bank's share of it, by the game itself over the same nine months, where every bank stands for its own.
    b.play(s, 9);
    b.play(calm, 9);
    const county = b.deposits(s, 0) - b.deposits(calm, 0);
    expect(county / (9 * month)).toBeCloseTo(1, 1);
    const share = (need(s.summaries.at(-1)).deposits - need(calm.summaries.at(-1)).deposits) / 100 / county;
    expect(share).toBeGreaterThan(0.02);
    const [into, out] = [path.slice(0, 9), path.slice(9)];
    for (const step of into) expect(step / (share * month)).toBeCloseTo(0.9, 0);
    expect(into.reduce((x, y) => x + y, 0) / (share * 9 * month)).toBeGreaterThan(0.75);
    expect(into.reduce((x, y) => x + y, 0) / (share * 9 * month)).toBeLessThan(1.25);
    // A third as much a month leaves as came, for three times as long.
    for (const step of out) expect((-3 * step) / need(into[0])).toBeGreaterThan(0.7);
    for (const step of out) expect((-3 * step) / need(into[0])).toBeLessThan(1.1);
    expect(out).toHaveLength(27);
    expect(Math.abs(path.reduce((x, y) => x + y, 0))).toBeLessThan(0.1 * share * 9 * month);
  }, 60_000);
  it('the loans to rebuild: a thirty-fourth of a quarter of the damage a month from the third, the bank with its share of those it makes, and the county with all of them', () => {
    const { b, s, calm, bare } = scene('rebuilding');
    // Of its markets the bank lends to businesses alone, a fifth of what is borrowed.
    const month = (LOST * 0.25 * 0.2) / 34;
    const guest = need(s.franchise);
    const m = need(b.engine.markets).loanMarkets.findIndex((market) => market.id === 'ci');
    const cell = (of: keyof typeof LMK) => need(guest.loanMarket[m * LOAN_MARKET.length + LMK[of]]);
    // Its share of what the county's businesses borrowed in the month just played.
    const share = need(guest.lending[m]) / (cell('demand') + ((cell('stock') + need(guest.loans[m])) * cell('growth')) / 12);
    const path = beside(b, s, bare, 'loans');
    for (const k of [0, 1, 2]) expect(Math.abs(need(path[k]))).toBeLessThan(100);
    // Ten months of it, once applications have become loans.
    const ten = need(path[15]) - need(path[5]);
    expect(ten / (10 * share * month)).toBeGreaterThan(0.5);
    expect(ten / (10 * share * month)).toBeLessThan(1.5);
    // In the game itself the county's businesses borrow all of it, from whoever lends there.
    const lent = () => b.loans(s, 0, 'ci') - b.loans(calm, 0, 'ci');
    b.play(s, 2);
    b.play(calm, 2);
    expect(lent()).toBeCloseTo(0, 0);
    b.play(s, 4);
    b.play(calm, 4);
    expect(lent() / (4 * month)).toBeCloseTo(1, 1);
  }, 60_000);
  it('neither the lost jobs nor the lost income of a county it is about to enter: that county grows as it did', () => {
    const b = shockBench({ config: only('jobs') });
    const enter = (hit: boolean) => {
      const s = b.open();
      s.plan = null;
      b.play(s, 3);
      if (hit) b.strike(s, [2, 0.2]);
      b.play(s);
      expect(b.engine.submitDecisions(s, { offices: [{ county: 2, kind: 'branch', tenure: 'lease' }] } as never).ok).toBe(true);
      return s;
    };
    const [hit, twin] = [enter(true), enter(false)];
    const [x, y] = [hit, twin].map((s) => need(b.engine.forecastState(s).franchise));
    expect(need(x).counties).toEqual([0, 2]);
    // A county grows against the nation, of which this one is a part: that alone is left of the storm.
    const nation = (bankConfig.regional.deposits.populationElasticity * (need(twin.regional).nationalPopulationGrowth - need(hit.regional).nationalPopulationGrowth)) / 12;
    const grows = (f: typeof x, s: number) => need(need(f).depositMarket[(b.segments + s) * DEPOSIT_MARKET.length + DM.growth]);
    for (let s = 0; s < b.segments; s++) expect(grows(x, s) - nation).toBeCloseTo(grows(y, s), 10);
    const lends = (f: typeof x, m: number) => need(need(f).loanMarket[(b.loanMarkets + m) * LOAN_MARKET.length + LMK.growth]);
    for (let m = 0; m < b.loanMarkets; m++) expect(lends(x, m)).toBeCloseTo(lends(y, m), 9);
    // Three years on the bank there has what it would have had, but for that.
    for (const of of ['deposits', 'loans'] as const) {
      const [p, q] = [hit, twin].map((s) => need(b.engine.forecast(s, { months: 34 }).months.at(-1))[of]);
      expect(need(p) / need(q)).toBeGreaterThan(0.995);
      expect(need(p) / need(q)).toBeLessThan(1.05);
    }
  }, 60_000);
  it('an office that is shut: nobody borrows there until it opens, not even those who owe it already', () => {
    const b = shockBench(noneFailing());
    const s = b.open();
    s.plan = null;
    b.play(s, 30);
    b.strike(s, [0, 0.25]);
    b.play(s);
    expect(b.engine.shocks(s).shut).toHaveLength(1);
    // The same bank lending nobody anything: what it has shrinks as it is paid.
    const none = structuredClone(s);
    expect(b.engine.submitDecisions(none, { loanOffered: Object.fromEntries(b.engine.catalog.loans.map((loan) => [loan.id, false])) }).ok).toBe(true);
    const path = beside(b, s, none, 'loans', 7);
    // Two months more shut, but for a few dollars on lines; then loans come again.
    expect(Math.abs(need(path[1]))).toBeLessThan(1_000);
    expect(need(path[6])).toBeGreaterThan(100_000);
  }, 60_000);
});

/** Banks that have sold loans to one another, banks that never do, and a bank with a desk to lead credits that has led none: three roads by which a county's loans are cleared. */
it.each(['parts of loans held by others', 'none', 'none, and a desk for them'] as const)('a county rebuilds as it does whoever holds its loans: %s', (held) => {
  const config = only('rebuilding');
  const x = held === 'parts of loans held by others' ? buyer({ config }) : open({ config: quiet(config) });
  const { engine, s, go } = x;
  if (held === 'none') go(4);
  if (held === 'none, and a desk for them') {
    const terms: BusinessTerms = { line: 'syndications', syndication: mandate, route: { mode: 'partner', counterparty: 'agentPartner', bankShare: 0.6, setupCents: 500_000 } };
    x.submit({ modes: { securities: 'manual' } });
    go();
    x.submit({ business: { month: 1, id: 1, action: 'launch', terms } });
    for (let i = 0; i < 30 && s.businesses.cases[0]?.status !== 'effective'; i++) {
      if (s.businesses.cases[0]?.status === 'expired') x.submit({ business: { month: s.meta.monthIndex, id: 1, action: 'renew' } });
      go();
    }
    x.submit({ entityOrders: [{ id: 1, action: 'commit', month: s.meta.monthIndex, amount: commitment(terms) }] });
    go();
    expect(s.entityBooks?.syndications).toHaveLength(1);
  }
  expect(x.rights().length > 0).toBe(held === 'parts of loans held by others');
  const calm = structuredClone(s);
  const month = s.meta.monthIndex;
  s.shocks = { struck: [{ month, county: 0, hazard: 'hurricane', damage: DAMAGE, value: 5e9 }] };
  const model = need(engine.markets);
  const [M, m] = [model.loanMarkets.length, model.loanMarkets.findIndex((market) => market.id === 'ci')];
  const lent = (g: GameState) => {
    const held = need(g.markets);
    let sum = need(held.loanRemote[m]) + need(held.loanCreditUnions[m]) + need(held.loanOther[m]);
    for (let h = need(model.countyStart[0]); h < need(model.countyStart[1]); h++) if (need(model.holderPair[h]) >= 0) sum += need(held.loanLocal[need(model.holderPair[h]) * M + m]);
    const k = need(g.franchise).counties.indexOf(0);
    return sum + (k >= 0 ? need(need(g.franchise).loans[k * M + m]) : 0);
  };
  go(3);
  go(3, calm);
  // But for a few dollars of what the storm cost the bank.
  expect(Math.abs(lent(s) - lent(calm))).toBeLessThan(1_000);
  go(2);
  go(2, calm);
  expect((lent(s) - lent(calm)) / ((2 * DAMAGE * 5e9 * 0.25 * 0.2) / 34)).toBeCloseTo(1, 1);
}, 60_000);
