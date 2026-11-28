/**
 * Deposit market share arithmetic (src/utils/depositMarket.js) and the
 * naming rules the Summary of Deposits build applies (scripts/lib/sod-names.mjs).
 *
 * The map's rankings, HHIs and holding-company roll-ups all come from these
 * few functions, so they are pinned here against hand-worked numbers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hhi, concentration, rollUp, summarize, sortRows, formatThousands, formatShare,
  parseAreaKey, areaKey, quantileBreaks, classify,
} from '../../src/utils/depositMarket.js';
import {
  recase, buildCasingDictionary, matchKey, countyDisplayName,
} from '../../scripts/lib/sod-names.mjs';

test('HHI is the sum of squared percentage shares', () => {
  assert.equal(hhi([100]), 10000);
  assert.equal(hhi([50, 50]), 5000);
  assert.equal(Math.round(hhi([60, 30, 10])), 3600 + 900 + 100);
  assert.equal(hhi([0, 0]), null); // an empty market has no concentration
});

test('concentration bands follow the guideline thresholds', () => {
  assert.equal(concentration(999).key, 'low');
  assert.equal(concentration(1000).key, 'moderate');
  assert.equal(concentration(1800).key, 'moderate');
  assert.equal(concentration(1801).key, 'high');
  assert.equal(concentration(null), null);
});

test('rolling banks up to holding companies adds deposits and offices', () => {
  // banks 0 and 2 share owner 0; bank 1 is owned by 1
  const flat = [0, 50, 2, 1, 30, 3, 2, 20, 1];
  const parentOf = [0, 1, 0];
  assert.deepEqual(rollUp(flat, parentOf), [0, 70, 3, 1, 30, 3]);
});

test('a market summary names the leader and its share', () => {
  const s = summarize([4, 60, 2, 9, 30, 1, 7, 10, 1]);
  assert.equal(s.deposits, 100);
  assert.equal(s.branches, 4);
  assert.equal(s.count, 3);
  assert.equal(s.top, 4);
  assert.equal(s.topShare, 0.6);
  assert.equal(Math.round(s.hhi), 4600);
});

test('sorting keeps missing values last and breaks ties by deposits', () => {
  const rows = [
    { name: 'B', deposits: 10, assets: null },
    { name: 'A', deposits: 30, assets: 5 },
    { name: 'C', deposits: 20, assets: 5 },
  ];
  assert.deepEqual(sortRows(rows, 'assets', 'desc').map((r) => r.name), ['A', 'C', 'B']);
  assert.deepEqual(sortRows(rows, 'assets', 'asc').map((r) => r.name), ['A', 'C', 'B']);
  assert.deepEqual(sortRows(rows, 'name', 'asc').map((r) => r.name), ['A', 'B', 'C']);
});

test('dollar amounts in thousands format to readable units', () => {
  assert.equal(formatThousands(2226790000), '$2.23T');
  assert.equal(formatThousands(900890000), '$901B');
  assert.equal(formatThousands(5457310), '$5.5B');
  assert.equal(formatThousands(378000), '$378M');
  assert.equal(formatThousands(20500), '$20.5M');
  assert.equal(formatThousands(640), '$640K');
  assert.equal(formatThousands(null), '–');
});

test('shares format with precision that suits their size', () => {
  assert.equal(formatShare(0.635), '63.5%');
  assert.equal(formatShare(0.0544), '5.44%');
  assert.equal(formatShare(0.00004), '<0.01%');
  assert.equal(formatShare(0), '0%');
});

test('area keys round-trip, including non-metro areas', () => {
  for (const [level, code] of [['state', '48'], ['msa', '19100'], ['msa', 'N48'], ['county', '48113']]) {
    const key = areaKey(level, code);
    const parsed = parseAreaKey(key);
    assert.equal(parsed.level, level);
    assert.equal(parsed.code, code);
  }
  assert.equal(parseAreaKey('x12'), null);
  assert.equal(parseAreaKey(''), null);
});

test('choropleth classes split at the break points', () => {
  const breaks = [10, 20, 30];
  assert.equal(classify(5, breaks), 0);
  assert.equal(classify(10, breaks), 1);
  assert.equal(classify(25, breaks), 2);
  assert.equal(classify(99, breaks), 3);
  const q = quantileBreaks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
  assert.ok(q.every((b, i) => i === 0 || b > q[i - 1]), 'breaks ascend');
});

test('holding company names lose their capitals but keep acronyms and brands', () => {
  const dict = buildCasingDictionary([
    'JPMorgan Chase Bank, National Association',
    'PNC Bank, National Association',
    'First Bank of Ohio',
  ]);
  assert.equal(recase('JPMORGAN CHASE & CO.', dict), 'JPMorgan Chase & Co.');
  assert.equal(recase('PNC FINANCIAL SERVICES GROUP, INC., THE', dict), 'The PNC Financial Services Group, Inc.');
  assert.equal(recase('FIRST BANCORP OF OHIO', dict), 'First Bancorp of Ohio');
  assert.equal(recase('CNB FINANCIAL CORP', dict), 'CNB Financial Corp');
  assert.equal(recase('KEYCORP', dict), 'KeyCorp');
  assert.equal(recase('MCLEAN', dict), 'McLean');
  assert.equal(recase('Already Mixed Case', dict), 'Already Mixed Case');
});

test('company names match across the FDIC and SEC spellings', () => {
  assert.equal(matchKey('BANK OF AMERICA CORP /DE/'), matchKey('BANK OF AMERICA CORPORATION'));
  assert.equal(matchKey('WELLS FARGO & COMPANY/MN'), matchKey('WELLS FARGO & COMPANY'));
  assert.equal(matchKey('KEYCORP /NEW/'), matchKey('KEYCORP'));
  assert.notEqual(matchKey('FIRST BANCORP'), matchKey('FIRST BANCSHARES'));
});

test('county names carry the right kind of county equivalent', () => {
  assert.equal(countyDisplayName('17031', 'Cook'), 'Cook County, IL');
  assert.equal(countyDisplayName('22071', 'Orleans'), 'Orleans Parish, LA');
  assert.equal(countyDisplayName('51760', 'Richmond'), 'Richmond (city), VA');
  assert.equal(countyDisplayName('32510', 'Carson City'), 'Carson City, NV');
  assert.equal(countyDisplayName('09110', 'Capitol'), 'Capitol Planning Region, CT');
  assert.equal(countyDisplayName('72127', 'San Juan'), 'San Juan Municipio, PR');
  assert.equal(countyDisplayName('11001', 'District of Columbia'), 'District of Columbia');
  assert.equal(countyDisplayName('02020', 'Anchorage'), 'Anchorage, AK');
});
