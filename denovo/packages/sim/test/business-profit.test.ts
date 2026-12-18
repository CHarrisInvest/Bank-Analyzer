import { it, expect } from 'vitest';
import fc from 'fast-check';
import { profitConfig as cfg, profitSchema, serviceConfig as service, servicePools, bankConfig } from '@denovo/config';
import { split, allocate, fact } from '../src/businesses/profit';
import { duration, transferRate } from '../src/businesses/transfer';
import { contribution } from '../src/businesses/health';
import { indication, acquisition, sweep, curves } from '../src/businesses/economics';

it('rejects a hidden assumption, unknown version, inverted independent band and invalid loss', () => {
  for (const patch of [
    { unused: true },
    { schemaVersion: 0 },
    { bands: { ...cfg.bands, wealth: [300, 100] } },
    { distress: -1 },
  ])
    expect(profitSchema.safeParse({ ...cfg, ...patch }).success).toBe(false);
});
it('matches one month at 4.1%, twelve at 5.35%, and four equal payments at 2.5 months before prepay', () => {
  const r = {
    fedFunds: 0.04,
    sofr: 0.04,
    iorb: 0.04,
    prime: 0.07,
    mortgage30y: 0.06,
    curveMonths: [3, 12],
    curveYields: [0.041, 0.05],
  };
  expect(transferRate(r, 1, 0.001, 0.0035)).toBeCloseTo(0.041);
  expect(transferRate(r, 12, 0.001, 0.0035)).toBeCloseTo(0.0535);
  const p = { floats: false, payments: 4, quiet: 0, smm: 0, rate: 0, until: 4 };
  expect(duration(p)).toBe(2.5);
  expect(duration({ ...p, until: 2 })).toBe(1.75);
  expect(duration({ ...p, floats: true })).toBe(1);
  expect(duration({ ...p, smm: 0.5 })).toBe(1 + 0.375 + 0.125 + 0.03125);
});
it('splits $60 of processing and $40 of overhead, $25 tax. Only $20 provision is booked', () => {
  const rows = [
    {
      ...fact('A'),
      interestIncome: 30000,
      ftp: -5000,
      transactions: 3,
      rwa: 1000000,
      capital: 100000,
      provision: 2000,
      expected: 600,
    },
    { ...fact('B'), noninterestIncome: 15000, transactions: 1, rwa: 1000000, capital: 100000 },
    { ...fact('alm'), interestExpense: 5000, ftp: 5000 },
    { ...fact('shared'), driver: 'transactions' as const, noninterestExpense: 6000 },
    { ...fact('shared'), driver: 'overhead' as const, noninterestExpense: 4000 },
    { ...fact('tax'), incomeTax: 2500 },
  ];
  const a = allocate(rows, 'revenue'),
    b = allocate(rows, 'rwa');
  // $250 - $20 - $45 - $25 = $160. $150 - $15 - $15 = $120.
  expect(a[0]).toMatchObject({ allocated: 4500, overhead: 2500, pretax: 16000, taxShare: 1429, net: 14571 });
  expect(a[1]).toMatchObject({ allocated: 1500, overhead: 1500, pretax: 12000, taxShare: 1071 });
  expect(b[0]).toMatchObject({ overhead: 2000, pretax: 16500 });
  for (const path of [a, b]) {
    const total = contribution(path, 1, 0.12);
    expect(total).toMatchObject({
      ftp: 0,
      allocated: 0,
      overhead: 0,
      pretax: 28000,
      tax: 2500,
      net: 25500,
      expected: 600,
    });
    expect(total.raroc).toBeCloseTo(1.53);
    expect(total.spread).toBeCloseTo(1.41);
  }
});
it('preserves every signed cent through arbitrary splits and reversals', () => {
  fc.assert(
    fc.property(fc.integer(), fc.array(fc.nat({ max: 1000 }), { minLength: 1 }), (amount, weights) => {
      const shares = split(amount, weights);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(weights.some(Boolean) ? amount : 0);
      weights.forEach((w, i) => {
        if (!w) expect(Math.abs(Number(shares[i]))).toBe(0);
      });
    }),
  );
});
it('crosses at 2, drops at 3 and regains at 5. Six clients repay 250 cents at month six after ramp', () => {
  const t = { ...service.pools.treasury, fee: 125, payout: 0, each: 25, stepAt: 3, step: 300 };
  const m = { fixed: 200, capacity: 6, current: 3, prices: 1, share: 1, upfront: 250, ramp: 2 };
  const result = sweep(service, t, m, 'standard', 1, 12);
  expect(result.crossings.map((r) => r.volume)).toEqual([2, 3, 5]);
  expect(result.distance).toBe(2);
  // Month one -200 after the step, then +100. -250 -200 + 5*100 >= 0.
  expect(result.cases[2]).toEqual({ volume: 6, pretax: 100, payback: 6 });
  expect(sweep(service, t, { ...m, capacity: 1 }, 'premium', 1, 12)).toMatchObject({
    first: null,
    distance: null,
    crossings: [],
  });
});
it.each(servicePools)(
  'checks %s opening band independently and keeps price, stress, capacity and native units',
  (pool) => {
    const t = service.pools[pool],
      wealth = pool === 'wealth';
    const capacity = wealth ? 240 : 200;
    const fixed = wealth ? 3860000 : pool === 'treasury' ? 160000 : 120000;
    const result = curves(bankConfig, pool, {
      share: t.bankShare ?? 1,
      prices: 1,
      fixed,
      ramp: 1,
      current: 1,
      capacity,
      upfront: 0,
    });
    expect(result).toHaveLength(6);
    const [lo, hi] = cfg.bands[pool];
    const base = result[2];
    if (lo > capacity) expect(base?.first).toBeNull();
    else {
      expect(base?.first).toBeGreaterThanOrEqual(lo);
      expect(base?.first).toBeLessThanOrEqual(hi);
    }
    expect(base?.first).toBe(pool === 'treasury' ? 12 : pool === 'merchant' ? 69 : null);
    expect(result[3]?.cases[2]?.volume).toBe(capacity / 2);
    // Opening gross annual fee / ticket, before any counterparty split.
    expect((12 * t.fee) / 100 / t.unit).toBeCloseTo(
      { wealth: 0.008, insurance: 0.15, merchant: 0.004, treasury: 3000 }[pool],
      6,
    );
  },
);
it('values $100 sales / $20 profits at $160 before attrition, growth and cycle. Buy cannot settle', () => {
  expect(indication(cfg, 10000, 2000, 1, 0, false)).toBe(16000);
  expect(indication(cfg, 10000, 2000, 0.8, 0.1, true)).toBe(9856);
  expect(indication(cfg, 10000, -100, 1, 0, false)).toBe(7000);
  const p = acquisition({
    mode: 'buy',
    seller: 'vendor',
    priceCents: 9000,
    incomingBookCents: 12000,
    integrationCents: 500,
    integrationRisk: 0.25,
  });
  expect(p).toMatchObject({ available: false, settled: 0 });
  expect(p.cases.map((r) => r.netBookLessCost)).toEqual([2500, -500, -9500]);
});
it('brackets one-team builds before stress, including the agency step beyond capacity', () => {
  for (const pool of ['treasury', 'insurance'] as const) {
    const m = {
      fixed: pool === 'treasury' ? 1560000 : 1360000,
      capacity: pool === 'treasury' ? 100 : 600,
      share: 1,
      current: 0,
      upfront: 10000,
      ramp: 3,
      prices: 1,
    };
    const result = curves(bankConfig, pool, m);
    const base = result[2];
    const [lo, hi] = cfg.buildBands[pool];
    if (pool === 'treasury') {
      expect(base?.first).toBe(75);
      expect(base?.first).toBeGreaterThanOrEqual(lo);
      expect(base?.first).toBeLessThanOrEqual(hi);
    } else {
      expect(base?.first).toBeNull();
      expect(base?.cases[2]).toEqual({ volume: 600, pretax: -555000, payback: null });
      expect(lo).toBeGreaterThan(600);
      expect(Math.ceil(14400 / 14.75)).toBeLessThanOrEqual(hi);
    }
  }
});
