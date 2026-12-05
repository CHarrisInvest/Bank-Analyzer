/**
 * The deposit map's branch dots as pixels (src/components/depositMap/dotPixels.js)
 * and the page's title and description (src/utils/depositMapMeta.js).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discSpans, stampInto } from '../../src/components/depositMap/dotPixels.js';
import { depositMapDescription, depositMapTitle } from '../../src/utils/depositMapMeta.js';

const W = 40;
const H = 20;
const T = { k: 1, x: 0, y: 0 };
const count = (buf, word) => buf.reduce((n, v) => n + (v === word ? 1 : 0), 0);

test('dots of several colors stamped in turn all stay, the later ones on top', () => {
  const buf = new Uint32Array(W * H);
  const RED = 0xff0000ff;
  const GREEN = 0xff00ff00;
  const BLUE = 0xffff0000;
  // (branches colored by class: one layer a class, commonest first)
  stampInto(buf, W, H, [5, 5, 15, 5, 25, 5], T, 1, 2, RED);
  stampInto(buf, W, H, [5, 15, 15, 15], T, 1, 2, GREEN);
  stampInto(buf, W, H, [35, 10], T, 1, 2, BLUE);
  assert.equal(count(buf, RED), 12, 'the first layer is still there');
  assert.equal(count(buf, GREEN), 8);
  assert.equal(count(buf, BLUE), 4);
  // A later dot on an earlier one covers it
  stampInto(buf, W, H, [5, 5], T, 1, 2, BLUE);
  assert.equal(count(buf, RED), 8);
  assert.equal(count(buf, BLUE), 8);
});

test('a dot follows the zoom and the screen\'s pixel density, and is clipped at the edges', () => {
  const buf = new Uint32Array(W * H);
  // Frame point (2, 3) at 4 px a unit, shifted by (1, 2), on a 2x screen: device pixel (18, 28)... off the 20-row buffer
  stampInto(buf, W, H, [2, 3], { k: 4, x: 1, y: 2 }, 2, 2, 7);
  assert.equal(count(buf, 7), 0, 'below the buffer');
  stampInto(buf, W, H, [2, 1], { k: 4, x: 1, y: 2 }, 2, 2, 7);
  assert.deepEqual([buf[11 * W + 17], buf[11 * W + 18], buf[12 * W + 17], buf[12 * W + 18]], [7, 7, 7, 7]);
  assert.equal(count(buf, 7), 4);
  // Half off the left edge: only the part inside is written, with no wrap to the row above
  buf.fill(0);
  stampInto(buf, W, H, [0, 10], T, 1, 4, 9);
  assert.ok(count(buf, 9) > 0 && count(buf, 9) < 16);
  for (let y = 0; y < H; y++) assert.notEqual(buf[y * W + W - 1], 9);
});

test('small dots are squares, larger ones discs', () => {
  assert.deepEqual(discSpans(2), [[0, 2], [0, 2]]);
  const spans = discSpans(6);
  assert.equal(spans.length, 6);
  assert.ok(spans[0][1] - spans[0][0] < spans[3][1] - spans[3][0], 'narrower at the top than the middle');
  assert.deepEqual(spans[2], spans[3], 'symmetric about the middle');
});

test('the map page\'s title and description name the survey year and its banks', () => {
  assert.equal(depositMapTitle(2026), 'Bank Deposit Market Share Map 2026 by State, Metro Area and County');
  assert.equal(depositMapTitle(null), 'Bank Deposit Market Share Map by State, Metro Area and County');
  assert.equal(
    depositMapDescription(2026, 4249),
    'Interactive map of bank deposit market share from the FDIC Summary of Deposits as of June 30, 2026. '
      + 'Rank 4,249 banks and their holding companies by deposits, share and offices in every state, metro area, county and U.S. territory.',
  );
  assert.ok(!depositMapDescription(null, null).includes('undefined'));
  assert.ok(depositMapDescription(2026).includes('Rank banks and their holding companies'));
});
