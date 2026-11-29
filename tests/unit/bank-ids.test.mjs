/**
 * The bank identifier crosswalk (scripts/data/bank-ids.json, built by
 * scripts/build-bank-ids.mjs): every entry resolves, and the deposit map's
 * links to BankSift pages follow it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nameKey } from '../../scripts/build-bank-ids.mjs';

const read = (rel) => JSON.parse(readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf-8'));
const ids = read('scripts/data/bank-ids.json');
const filers = Object.values(ids.filers);
const year = ids.survey.slice(0, 4);
const core = read(`public/data/sod/${year}/core.json`);
const parentIds = new Set(core.parents.map((p) => p[core.parentCols.indexOf('id')]));
const certs = new Set(core.banks.map((b) => b[core.bankCols.indexOf('cert')]));

test('every filer with deposits in the survey resolves to an FDIC holder and its banks', () => {
  for (const e of filers.filter((x) => x.holder)) {
    assert.ok(parentIds.has(e.holder), `${e.ticker}: ${e.holder} not in the ${year} data`);
    assert.ok(e.banks.length > 0, `${e.ticker}: no banks`);
    for (const b of e.banks) assert.ok(certs.has(b.cert), `${e.ticker}: cert ${b.cert}`);
  }
});

test('every filer is linked, or was acquired before the survey', () => {
  for (const e of filers) {
    assert.ok(e.rssd, `${e.ticker}: no RSSD`);
    if (!e.holder) {
      assert.equal(e.status, 'acquired', `${e.ticker}: no holder and not acquired`);
      assert.ok(e.acquired.date < ids.survey, `${e.ticker}: acquired after the survey but no holder`);
    }
    if (e.acquired) assert.ok(e.acquired.date && e.acquired.name, `${e.ticker}: acquisition without a date or acquirer`);
  }
});

test('the bank pages’ footprints follow the crosswalk', () => {
  const fps = read('public/data/sod/footprints.json');
  for (const [ticker, row] of Object.entries(fps.tickers)) {
    assert.equal(row[0], ids.filers[ticker]?.holder, ticker);
  }
  for (const e of filers.filter((x) => x.holder)) assert.ok(fps.tickers[e.ticker], `${e.ticker}: no footprint`);
});

test('names compare without punctuation, suffixes or state tags', () => {
  assert.equal(nameKey('FNB CORP/PA/'), nameKey('FNB Corporation'));
  assert.equal(nameKey('Zions Bancorporation, National Association'), 'ZIONS BANCORPORATION');
});
