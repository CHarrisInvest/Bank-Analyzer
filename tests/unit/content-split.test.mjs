/**
 * The content split (scripts/split-content.mjs): every article gets a file
 * of its own, unchanged, and the index keeps every entry with the fields the
 * pages read.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitContent, INDEX_FIELDS } from '../../scripts/split-content.mjs';
import { FAQS } from '../../src/data/content/faqs.js';
import { METRICS } from '../../src/data/content/metrics.js';
import { VALUATION_METHODS } from '../../src/data/content/valuations.js';
import { ALL_INSIGHT_ARTICLES, INSIGHT_CATEGORIES } from '../../src/data/content/insights.js';

test('every article has a file of its own, the same as its source', async () => {
  const { files } = await splitContent();
  assert.equal(files.size, FAQS.length + METRICS.length + VALUATION_METHODS.length + ALL_INSIGHT_ARTICLES.length + INSIGHT_CATEGORIES.length);
  assert.deepEqual(files.get(`faqs/${FAQS[0].slug}.json`), FAQS[0]);
  assert.deepEqual(files.get(`metrics/${METRICS[3].slug}.json`), METRICS[3]);
  assert.equal(files.get(`hubs/${INSIGHT_CATEGORIES[0].slug}.json`).hubContent, INSIGHT_CATEGORIES[0].hubContent);
});

test('the index lists every entry, with only the light fields', async () => {
  const { index, glossary } = await splitContent();
  assert.equal(index.FAQS.length, FAQS.length);
  assert.equal(index.METRICS.length, METRICS.length);
  for (const m of index.METRICS) for (const k of Object.keys(m)) assert.ok(INDEX_FIELDS.metrics.includes(k), k);
  assert.ok(!('fullAnswer' in index.FAQS[0]));
  assert.ok(!('hubContent' in index.INSIGHT_CATEGORIES[0]));
  assert.equal(index.FAQ_SHORT[FAQS[0].slug], FAQS[0].shortAnswer);
  assert.equal(glossary.METRICS[0].description, METRICS[0].description);
});
