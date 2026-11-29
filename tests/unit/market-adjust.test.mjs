/**
 * Classing institutions on the deposit map (src/utils/marketAdjust.js),
 * against hand-worked markets.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFilter, matchList, classList, groupShare, SCHEMES,
} from '../../src/utils/marketAdjust.js';

// Three banks; bank 0 and bank 1 share holding company 0, bank 2 is alone
const parentOf = [0, 0, 1];

test('filters and classes read a holding company by its largest bank, and size by its own', () => {
  const data = { banks: [{ cls: 'N', size: 2, spec: 2, denovo: 0 }, { cls: 'SB', size: 0, spec: 5, denovo: 1 }] };
  const parents = [{ kind: 'parent', children: [0, 1], size: 3 }];
  assert.deepEqual([...matchList(parents, data, parseFilter('cls-n'))], [1]);
  assert.deepEqual([...matchList(parents, data, parseFilter('size-3'))], [1]);
  assert.deepEqual([...matchList(data.banks, data, parseFilter('cls-sav'))], [0, 1]);
  assert.deepEqual([...classList(data.banks, data, 'spec')], [1, 2]);
  assert.equal(parseFilter('cls-zz'), null);
  for (const s of Object.values(SCHEMES)) assert.ok(s.classes.length >= 2);
});

test('a group\'s share of a market counts only its members', () => {
  const g = groupShare([0, 600, 2, 1, 300, 1, 2, 100, 1], Uint8Array.from([0, 1, 1]));
  assert.deepEqual(g, { deposits: 400, share: 0.4, n: 2, total: 1000 });
  assert.equal(groupShare([0, 600, 2, 1, 300, 1, 2, 100, 1], Uint8Array.from([1, 0]), parentOf).share, 0.9);
});
