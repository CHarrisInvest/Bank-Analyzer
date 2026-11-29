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

test('the crosswalk is keyed by CIK, with the ticker as a field', () => {
  for (const [key, e] of Object.entries(ids.filers)) {
    assert.match(key, /^\d{10}$/, key);
    assert.equal(e.cik, key);
    assert.ok(e.ticker, `${key}: no ticker`);
    if (e.acquired?.cik) assert.ok(ids.filers[e.acquired.cik], `${e.ticker}: acquirer ${e.acquired.cik} not a filer`);
  }
  const pub = read('public/data/bank-ids.json');
  assert.equal(pub.cols.at(-1), 'acquiredByCik');
  for (const cik of Object.keys(pub.ciks)) assert.ok(ids.filers[cik], `public bank-ids: ${cik} not in the crosswalk`);
});

test('the bank pages’ footprints follow the crosswalk', () => {
  const fps = read('public/data/sod/footprints.json');
  const col = Object.fromEntries(fps.cols.map((c, i) => [c, i]));
  for (const [cik, row] of Object.entries(fps.ciks)) {
    assert.equal(row[col.id], ids.filers[cik]?.holder, cik);
    assert.equal(row[col.ticker], ids.filers[cik]?.ticker, `${cik}: footprint ticker`);
  }
  for (const e of filers.filter((x) => x.holder)) assert.ok(fps.ciks[e.cik], `${e.ticker}: no footprint`);
});

test('names compare without punctuation, suffixes or state tags', () => {
  assert.equal(nameKey('FNB CORP/PA/'), nameKey('FNB Corporation'));
  assert.equal(nameKey('Zions Bancorporation, National Association'), 'ZIONS BANCORPORATION');
});
