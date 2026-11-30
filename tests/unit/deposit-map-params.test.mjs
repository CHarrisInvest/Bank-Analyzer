/**
 * The deposit map's link settings (src/utils/mapParams.js) and its marker
 * palette (src/components/depositMap/metrics.js): how many institutions fit
 * on the map, which markers they get, and when branches show.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SELECTED, parseSelection, readParams, writeParams, withAdded,
} from '../../src/utils/mapParams.js';
import { COLORS, COLOR_PICKER_ORDER, SHAPES } from '../../src/components/depositMap/metrics.js';

const INDEX = { latest: 2026, years: [{ year: 2026 }] };
const read = (q) => readParams(new URLSearchParams(q), INDEX);

test('the map takes up to five institutions, each with its own color and shape', () => {
  assert.equal(MAX_SELECTED, 5);
  assert.deepEqual(parseSelection('1,2,3,4,5,6,7'), ['1', '2', '3', '4', '5']);
  assert.deepEqual(parseSelection('1,1,2'), ['1', '2'], 'no repeats');
  assert.ok(COLORS.length >= MAX_SELECTED && SHAPES.length >= MAX_SELECTED);
  const p = read('inst=1,2,3,4,5');
  assert.equal(new Set(p.colors).size, 5);
  assert.equal(new Set(p.shapes).size, 5);
});

test('default colors run black, violet, green, yellow, then orange; red and navy stay in the picker', () => {
  assert.deepEqual(read('inst=1,2,3,4,5').colors, ['black', 'violet', 'green', 'yellow', 'orange']);
  for (const key of ['red', 'navy']) {
    assert.ok(COLORS.some((c) => c.key === key), key);
    assert.ok(COLOR_PICKER_ORDER.includes(key), key);
  }
  assert.deepEqual([...COLOR_PICKER_ORDER].sort(), COLORS.map((c) => c.key).sort(), 'the picker offers every color');
});

test('adding a fifth works, a sixth is refused, and adding turns branches on', () => {
  let p = read('');
  assert.equal(p.branches, false, 'branches are off by default');
  for (const id of ['a', 'b', 'c', 'd', 'e']) {
    const added = withAdded(p, id);
    assert.ok(added, id);
    assert.equal(added.branches, true);
    p = { ...p, ...added };
  }
  assert.equal(p.sel.length, 5);
  assert.equal(withAdded(p, 'f'), null, 'the map is full');
  assert.equal(withAdded(p, 'a'), null, 'already on the map');
});

test('a chosen marker survives the round trip; a taken one falls back to a free one', () => {
  const p = read('inst=1,2&colors=red,red&shapes=plus');
  assert.deepEqual(p.colors, ['red', 'black']);
  assert.deepEqual(p.shapes, ['plus', 'circle']);
  const again = read(writeParams(p, INDEX).toString());
  assert.deepEqual(again.colors, p.colors);
  assert.deepEqual(again.shapes, p.shapes);
});

test('branches are written as branches=on, and older branches=off links still read as off', () => {
  assert.equal(read('branches=on').branches, true);
  assert.equal(read('branches=off').branches, false);
  assert.equal(read('branches=yes').branches, false);
  assert.equal(writeParams({ ...read(''), branches: true }, INDEX).toString(), 'branches=on');
  assert.equal(writeParams(read('branches=off'), INDEX).toString(), '', 'the default says nothing');
});

test('an older link with a selection and no branches setting opens with branches on', () => {
  // Branches used to be on by default, so such a link meant on
  assert.equal(read('inst=h1').branches, true);
  assert.equal(read('inst=h1&branches=off').branches, false);
  assert.equal(read('').branches, false, 'no selection: off, as before');
  // A selection with branches off now says so, so it reads back as off
  const off = writeParams({ ...read('inst=h1'), branches: false }, INDEX).toString();
  assert.equal(off, 'inst=h1&branches=off');
  assert.equal(read(off).branches, false);
  assert.equal(writeParams(read('inst=h1'), INDEX).toString(), 'inst=h1&branches=on');
});

test('the defaults write an empty link', () => {
  assert.equal(writeParams(read(''), INDEX).toString(), '');
  const full = 'by=hc&geo=county&area=s50&inst=h1&view=h1&branches=on&lock=on';
  assert.equal(writeParams(read(full), INDEX).toString(), full);
});

test('the filter and branch coloring round-trip through the link; the old exclusion switch is ignored', () => {
  assert.equal(writeParams(read('excl=on'), INDEX).toString(), '', 'the exclusion switch was removed');
  const p = read('only=cls-sav&color=size');
  assert.equal(p.only, 'cls-sav');
  assert.equal(p.color, 'size');
  assert.equal(writeParams(p, INDEX).toString(), 'only=cls-sav&color=size');
  const bad = read('only=cls-zz&color=rainbow');
  assert.deepEqual([bad.only, bad.color], [null, null]);
});
