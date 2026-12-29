/** Banks paid off that held most of what is lent between banks (07 §9; the owner, 2026-12-22). Invented banks. */
import { bankConfig as q, type BankConfig } from '@denovo/config';
import { describe, expect, it } from 'vitest';
import { derivedRng } from '../src/core/rng';
import { buildIndustryModel, buildMarketModel, createIndustryCapital, createIndustryResolution, createIndustryState, createMarketState,
  industryCreditParts } from '../src/index';
import type { GameState } from '../src/index';
import { agent } from './loan-live-fixture';
import { marketsFixture } from './markets-fixture';
import { need } from './syndication-fixture';
import { participantIndustry } from './syndication-funding';

/** Nobody bids for a failed bank. */
const resolution = { ...q.resolution, bidders: { ...q.resolution.bidders, most: 0 } };

describe('a bank paid off that held nearly all of a remote pool', () => {
  const rates = { fedFunds: 0.04, iorb: 0.04, sofr: 0.04, prime: 0.07, mortgage30y: 0.06, curveMonths: [3, 360], curveYields: [0.04, 0.04] };
  const industry = buildIndustryModel(q.industry, q.tiers, q.cohorts.aiSeasoningBucketMonths, participantIndustry(), industryCreditParts(q), true);
  const model = buildMarketModel(q.markets, q.marketDynamics, industry, marketsFixture());
  const M = model.loanMarkets.length, C = model.counties, GONE = 6;
  const step = createIndustryResolution(industry, model, { config: resolution, capital: createIndustryCapital(industry, q.capital), loans: q.loanProducts });

  it('leaves the others what they had to the last figure, and no share above the whole', () => {
    const rng = derivedRng(27n, 'markets', 1, 0), n = industry.count;
    let off = 0;
    for (let game = 0; game < 60; game++) {
      const banks = createIndustryState(industry, rates), markets = createMarketState(model, industry, banks), L = industry.sheet.count;
      const line = (name: string) => GONE * L + industry.sheet.columns.indexOf(name);
      banks.sheet[GONE * L + industry.sheet.retainedEarnings] = Number(banks.sheet[GONE * L + industry.sheet.retainedEarnings]) - 1e12;
      banks.sheet[line('otherLiabilities')] = Number(banks.sheet[line('otherLiabilities')]) + 1e12;
      const own = new Float64Array(n * M);
      for (let m = 0; m < M; m++) {
        // One, two or three others have a few dollars in a thousand of it.
        const others = 1 + (game % 3), held = Array.from({ length: others }, () => 1e6 * (1 + rng.uniform()));
        const total = held.reduce((a, b) => a + b, 0) * (100 + 400 * rng.uniform());
        for (let b = 0; b < n; b++) markets.remoteShare[b * M + m] = b < others ? Number(held[b]) / total : 0;
        markets.remoteShare[GONE * M + m] = 1 - held.reduce((a, b) => a + b, 0) / total;
        for (let c = 0; c < C; c++) markets.loanRemote[c * M + m] = total / C;
        const pool = Array.from({ length: C }, (_, c) => Number(markets.loanRemote[c * M + m])).reduce((a, b) => a + b, 0);
        for (let b = 0; b < others; b++) own[b * M + m] = Number(markets.remoteShare[b * M + m]) * pool;
      }
      const done = step.step(banks, markets, { month: 0, rng: null, alarm: 0, exceptionMonths: 0, exceptionDraw: null, fund: true, quarterEnd: false, playerUninsured: 0 });
      expect(done.closed.map(x => [x.bank, x.buyer])).toEqual([[GONE, -1]]);
      for (let m = 0; m < M; m++) {
        let pool = 0;
        for (let c = 0; c < C; c++) pool += Number(markets.loanRemote[c * M + m]);
        for (let b = 0; b < n; b++) {
          const share = Number(markets.remoteShare[b * M + m]), had = Number(own[b * M + m]);
          expect(share).toBeLessThanOrEqual(1);
          if (had) off = Math.max(off, Math.abs(share * pool - had) / had);
        }
      }
    }
    // A few last places of what each holds, where the pool it came from had hundreds of times as much.
    expect(off).toBeLessThan(16 * Number.EPSILON);
  });
});

type Orders = NonNullable<GameState['loanMandates']>['plans'][number];

describe('a game whose banks with loan orders have all been paid off', () => {
  const config: BankConfig = { ...q, resolution };
  it('is saved and read back, and no other orders are let through', () => {
    const { engine, s, ...x } = agent({ config });
    x.selldown();
    x.submit({ loanActions: [] });
    let last: Orders | undefined;
    for (let k = 0; k < 12 && s.loanMandates?.plans.length !== 0; k++) {
      last = structuredClone(s.loanMandates?.plans[0]) ?? last;
      for (const p of k === 3 ? s.loanMandates?.plans ?? [] : []) x.ruin(p.bank);
      x.go();
    }
    const orders = need(s.loanMandates);
    expect(orders.plans).toEqual([]);
    const read = () => engine.load(engine.save(s)), copy = read();
    x.go(3, copy);
    x.go(3);
    expect(engine.hash(copy)).toBe(engine.hash(s));

    const kept = need(s.loanMandates), banks = need(s.industry);
    s.loanMandates = { ...kept, month: kept.month - 1 };
    expect(read).toThrow(/loan orders are of month/);
    // One that closed months ago has none.
    const { month } = kept, from = month - (month % 3);
    s.loanMandates = { month, made: 1, plans: [{ ...need(last), from, expires: from + 3 }] };
    expect(read).toThrow(/a closed bank has loan orders in force/);
    s.loanMandates = kept;
    // Had one been there as the quarter began, it would be there still or have closed since.
    const since = banks.closed.reduce((k, m) => k + (m >= from ? 1 : 0), 0);
    s.loanMandates = { ...kept, made: since + 1 };
    expect(read).toThrow(/loan orders are missing/);
    s.loanMandates = kept;
    expect(engine.hash(read())).toBe(engine.hash(s));
  });

  it('is saved and read back where no bank has had orders and none has closed', () => {
    const { engine, s, ...x } = agent();
    x.submit({ loanActions: [] });
    // Under an action of its examiners no bank buys or sells loans.
    need(s.industry).enforcement.fill(1);
    while (s.meta.monthIndex % 3) x.go();
    x.go();
    expect(s.loanMandates).toEqual({ month: s.meta.monthIndex - 1, plans: [], made: 0 });
    expect(need(s.industry).closed.every(m => m === -1)).toBe(true);
    const copy = engine.load(engine.save(s));
    x.go(2);
    x.go(2, copy);
    expect(engine.hash(copy)).toBe(engine.hash(s));
  });
});
