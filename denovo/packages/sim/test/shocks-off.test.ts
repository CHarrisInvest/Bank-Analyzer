import { bankConfig } from '@denovo/config';
import { expect, it } from 'vitest';
import { need, stormAssets } from '../bin/insurer-market';
import { calm, PREMIUM, shockBench } from '../bin/shocks';

const off = { ...bankConfig, shocks: { ...bankConfig.shocks, storms: { ...bankConfig.shocks.storms, drawn: false }, suppliers: { ...bankConfig.shocks.suppliers, drawn: false } } };

it('with the storms switched off a stormy coast is the calm one, and nothing is recorded (G2)', () => {
  // The same draws and the same data but for the hazards, which nothing else reads.
  const [a, c] = [shockBench({ config: off, assets: stormAssets(1.2, 0.02, PREMIUM) }), shockBench({ config: off, assets: calm() })];
  const [x, y] = [a.play(a.open(), 16), c.play(c.open(), 16)];
  expect(x.shocks).toBeUndefined();
  expect(y.shocks).toBeUndefined();
  expect(a.engine.hash(x)).toBe(c.engine.hash(y));
  expect(a.engine.shocks(x)).toMatchObject({ drawn: false, nation: { counties: 0, destroyed: 0 }, strikes: 0, own: [], shut: [], officeCost: 0 });
}, 60_000);

it('with them on the bank hears of what strikes its own counties, and sees what is to come of it', () => {
  const b = shockBench();
  const s = b.play(b.open(), 2);
  b.strike(s, [0, 0.01], [2, 0.3]);
  b.play(s);
  const value = Math.round(80e6 * 0.45 * 140);
  expect(s.alerts.filter((x) => x.kind === 'disasterStruck')).toEqual([{ kind: 'disasterStruck', severity: 'amber', month: 2, policy: 'hurricane', amount: value, ratio: 0.01, assumed: 1 }]);
  b.play(s, 12);
  expect(s.alerts.some((x) => x.kind === 'disasterStruck')).toBe(false);
  const own = b.engine.shocks(s).own;
  expect(own).toHaveLength(1);
  const { aid, aidCome, aidThere, rebuilding, rebuildingSoFar, destroyed } = need(own[0]);
  expect(destroyed).toBeCloseTo(0.01 * value, 0);
  expect(aid).toBeCloseTo(0.4 * destroyed, 0);
  expect(aidCome).toBeCloseTo(aid, 0);
  expect(aidThere).toBeCloseTo(aid * (1 - 3 / 27), 0);
  expect(rebuildingSoFar).toBeCloseTo((rebuilding * 10) / 34, 0);
});
