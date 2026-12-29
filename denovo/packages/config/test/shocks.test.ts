import { expect, it } from 'vitest';
import { bankConfig, loanProducts, shocksConfig as q, shocksConfigSchema } from '../src/index';

const ok = (x: unknown) => shocksConfigSchema.safeParse(x).success;

it('the storms’ config is strict: shares, months in order, markets that take the whole, and nothing unknown', () => {
  expect(ok(q)).toBe(true);
  expect(ok({ ...q, more: 1 })).toBe(false);
  expect(ok({ ...q, aid: { ...q.aid, in: [1, 10] } })).toBe(false);
  expect(ok({ ...q, aid: { ...q.aid, out: [36, 10] } })).toBe(false);
  expect(ok({ ...q, aid: { ...q.aid, segments: ['a', 'a'] } })).toBe(false);
  expect(ok({ ...q, rebuilding: { ...q.rebuilding, markets: { ci: 0.9 } } })).toBe(false);
  expect(ok({ ...q, late: { ...q.late, most: 1.1 } })).toBe(false);
  expect(ok({ ...q, jobs: { ...q.jobs, source: '' } })).toBe(false);
});

it('names segments, markets and collateral there are, gives a reason for each figure, and keeps no second share insured', () => {
  const segments = Object.keys(bankConfig.marketDynamics.deposits.segments);
  for (const id of q.aid.segments) expect(segments).toContain(id);
  const collateral = new Set(loanProducts.map((product) => product.collateral));
  for (const id of q.late.realProperty) expect(collateral).toContain(id);
  for (const { source } of [q.storms, q.jobs, q.aid, q.rebuilding, q.late]) expect(source.length).toBeGreaterThan(200);
  expect(bankConfig.insurer.catastrophe.insured * q.aid.throughAccounts + q.aid.federal + q.rebuilding.borrowed).toBeLessThan(1);
  expect(JSON.stringify(q)).not.toContain('"insured"');
});
