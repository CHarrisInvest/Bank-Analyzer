/**
 * The merger screen (src/utils/mergerScreen.js) and radius markets
 * (src/utils/radius.js), against hand-worked numbers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMarket, screenLevel, exceeds, SCREENS } from '../../src/utils/mergerScreen.js';
import { miles, fitAffine, parsePoint, formatPoint, nearest } from '../../src/utils/radius.js';
import { readParams, writeParams } from '../../src/utils/mapParams.js';

test('combining 30% and 20% raises HHI by 1,200', () => {
  // Shares 30 / 20 / 50 -> HHI 900 + 400 + 2500 = 3800; after, 50 / 50 -> 5000
  const r = mergeMarket([2, 500, 1, 0, 300, 2, 1, 200, 1], 0, 1);
  assert.ok(Math.abs(r.pre - 3800) < 1e-9);
  assert.ok(Math.abs(r.delta - 1200) < 1e-9);
  assert.ok(Math.abs(r.post - 5000) < 1e-9);
  assert.equal(r.share, 0.5);
  assert.equal(r.guidelines, true);
  assert.equal(r.bank, true);
});

test('the two screens differ between a change of 100 and 200', () => {
  assert.equal(exceeds(SCREENS.guidelines, 1900, 150), true);
  assert.equal(exceeds(SCREENS.bank, 1900, 150), false);
  assert.equal(exceeds(SCREENS.guidelines, 1800, 500), false, 'must be above 1,800');
  assert.equal(exceeds(SCREENS.guidelines, 1801, 100), false, 'change must be more than 100');
});

test('only markets where both have offices are screened', () => {
  const out = screenLevel({ a: [0, 10, 1, 1, 10, 1], b: [0, 10, 1, 2, 5, 1] }, 0, 1);
  assert.deepEqual([...out.keys()], ['a']);
  assert.equal(mergeMarket([0, 10, 1], 0, 1), null);
});

test('distances are great-circle miles', () => {
  // Dallas to Fort Worth city halls, about 30.6 miles
  const d = miles(32.7767, -96.797, 32.7555, -97.3308);
  assert.ok(d > 30 && d < 31.5, String(d));
  assert.equal(miles(40, -100, 40, -100), 0);
});

test('a local linear fit maps the frame to latitude and longitude', () => {
  // A made-up projection: x = 10 * lon, y = -12 * lat
  const pts = [[-97, 32], [-96.5, 32.2], [-96.8, 33], [-97.2, 32.6]].map(([lon, lat]) => ({ x: 10 * lon, y: -12 * lat, u: lat, v: lon }));
  const f = fitAffine(pts);
  const [lat, lon] = f(-968, -12 * 32.5);
  assert.ok(Math.abs(lat - 32.5) < 1e-9 && Math.abs(lon - -96.8) < 1e-9);
  assert.equal(fitAffine(pts.slice(0, 2)), null);
  assert.deepEqual(nearest([5, 1, 3], (v) => v, 2), [1, 3]);
});

test('points and the radius tool round-trip through the link', () => {
  assert.deepEqual(parsePoint('48_32.7767_-96.797'), { st: '48', lat: 32.7767, lon: -96.797, value: '48_32.7767_-96.797' });
  assert.equal(parsePoint('48_132_-96'), null);
  assert.equal(formatPoint('48', 32.77671, -96.79704), '48_32.7767_-96.7970');
  const p = readParams(new URLSearchParams('tool=radius&at=48_32.7767_-96.797&r=25'), { latest: 2026, years: [{ year: 2026 }] });
  assert.deepEqual([p.tool, p.at, p.r], ['radius', '48_32.7767_-96.797', 25]);
  assert.equal(writeParams(p, { latest: 2026 }).toString(), 'tool=radius&at=48_32.7767_-96.797&r=25');
  const m = readParams(new URLSearchParams('tool=merger&r=7'), null);
  assert.deepEqual([m.tool, m.at, m.r], ['merger', null, 10]);
});
