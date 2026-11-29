/**
 * The SEC listing check (scripts/lib/sec-tickers.cjs, run daily by
 * scripts/update-sec-status.cjs), on fixtures rather than the network:
 * still listed, newly missing, a ticker change, a Form 25 found, the grace
 * period, the 240-day backstop and the fail-safe. Also how the app and the
 * pre-rendered pages read the result.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import lib from '../../scripts/lib/sec-tickers.cjs';
import { bankPath, findBank, findRetired } from '../../src/utils/bankPath.js';
import { listingNote, listingNoteText } from '../../src/utils/listingNote.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/sec-status/${name}`, import.meta.url), 'utf-8'));
const BANKS = fixture('banks.json');
const TICKERS = fixture('company_tickers.json');
const EXCHANGES = lib.parseTickerExchanges(fixture('company_tickers_exchange.json'));
const list = (json = TICKERS) => lib.parseCompanyTickers(json, 1);
/** The fixture list without some CIKs, or with some tickers swapped. */
const listWith = ({ drop = [], rename = {} } = {}) => {
  const out = {};
  for (const [k, row] of Object.entries(TICKERS)) {
    if (drop.includes(row.cik_str)) continue;
    out[k] = { ...row, ticker: rename[row.ticker] || row.ticker };
  }
  return list(out);
};
const DAY0 = '2026-11-01';
const first = () => lib.updateStatus(lib.emptyStatus(), BANKS, list(), EXCHANGES, DAY0).status;

test('the ticker list parses, and a short or malformed list is refused', () => {
  const m = list();
  assert.deepEqual(m.get('0000000101').tickers, ['ALPH', 'ALPH-PA']);
  assert.throws(() => lib.parseCompanyTickers(TICKERS), /expected at least 5000/);
  assert.throws(() => lib.parseCompanyTickers([]), /not an object/);
  assert.throws(() => lib.parseCompanyTickers(null), /not an object/);
  // A full-size list is accepted
  const big = {};
  for (let i = 0; i < 5000; i++) big[i] = { cik_str: 1000 + i, ticker: `T${i}`, title: `Co ${i}` };
  assert.equal(lib.parseCompanyTickers(big).size, 5000);
  assert.equal(EXCHANGES.get('0000000102').get('BETA'), 'NYSE');
});

test('still listed: every filer with a ticker is tracked, nothing changes on the next run', () => {
  const s = first();
  assert.deepEqual(Object.keys(s.filers), ['0000000101', '0000000102', '0000000103', '0000000104']);
  // The filer with no ticker that SEC doesn't list either is not tracked
  assert.equal(s.filers['0000000105'], undefined);
  const r = s.filers['0000000101'];
  assert.equal(r.ticker, 'ALPH'); // not the preferred
  assert.equal(r.listed, true);
  assert.equal(r.exchange, 'NASDAQ');
  assert.equal(r.firstSeen, DAY0);
  const next = lib.updateStatus(s, BANKS, list(), EXCHANGES, '2026-11-02');
  assert.deepEqual(next.changes, []);
  assert.equal(lib.statusChanged(s, next.status), false, 'only the date differs');
  const { banks, dropped } = lib.applyStatus(BANKS, next.status);
  assert.deepEqual(dropped, []);
  assert.ok(banks.every((b) => !b.delisted && !b.formerTickers));
});

test('newly missing: off the screener the next day, the page keeps a note', () => {
  const s0 = first();
  const { status, changes } = lib.updateStatus(s0, BANKS, listWith({ drop: [103] }), EXCHANGES, '2026-11-02');
  assert.deepEqual(changes, [{ cik: '0000000103', kind: 'delisted', ticker: 'GAMA', retired: false }]);
  const r = status.filers['0000000103'];
  assert.equal(r.listed, false);
  assert.equal(r.firstMissing, '2026-11-02');
  assert.equal(r.lastSeen, DAY0);
  assert.equal(r.ticker, 'GAMA', 'the last ticker is kept for the page address');
  assert.deepEqual(lib.formLookupsWanted(status), ['0000000103']);

  const { banks } = lib.applyStatus(BANKS, status);
  const gama = banks.find((b) => b.cik === '0000000103');
  assert.deepEqual(gama.delisted, { since: '2026-11-02', exchange: 'NASDAQ', form25: null, form15: null, retireOn: '2027-01-31' });
  // What the app hands the screener and search
  assert.deepEqual(banks.filter((b) => b.ticker && !b.delisted).map((b) => b.ticker), ['ALPH', 'BETA', 'DELT']);
});

test('a Form 25 and Form 15 are found; old ones are not', () => {
  const forms = lib.findDelistingForms(fixture('submissions-0000000103.json'), '2026-11-02');
  assert.deepEqual(forms, { form25: '2026-06-30', form15: '2026-07-10' });
  // Filed long before it left the list: another class, another time
  assert.deepEqual(lib.findDelistingForms(fixture('submissions-0000000103.json'), '2030-01-01'), { form25: null, form15: null });
  assert.deepEqual(lib.findDelistingForms({}, '2026-11-02'), { form25: null, form15: null });
});

test('the grace period: retired 90 days after leaving the list, then left out of banks.json', () => {
  let s = lib.updateStatus(first(), BANKS, listWith({ drop: [103] }), EXCHANGES, '2026-11-02').status;
  s.filers['0000000103'].form25 = '2026-06-30';
  s = lib.updateStatus(s, BANKS, listWith({ drop: [103] }), EXCHANGES, '2027-01-30').status;
  assert.equal(s.filers['0000000103'].retired, null, 'day 89: still in its grace period');
  assert.deepEqual(lib.formLookupsWanted(s), [], 'a form on record is not looked up again');
  const day90 = lib.updateStatus(s, BANKS, listWith({ drop: [103] }), EXCHANGES, '2027-01-31');
  assert.deepEqual(day90.changes, [{ cik: '0000000103', kind: 'retired', ticker: 'GAMA' }]);
  const r = day90.status.filers['0000000103'];
  assert.equal(r.retired, '2027-01-31');
  assert.equal(r.retiredReason, 'delisted');
  const { banks, dropped } = lib.applyStatus(BANKS, day90.status);
  assert.deepEqual(dropped, ['0000000103']);
  assert.equal(banks.find((b) => b.cik === '0000000103'), undefined);
  // Its address now finds the retired record, by ticker or CIK
  assert.equal(findRetired(day90.status, 'gama').cik, '0000000103');
  assert.equal(findRetired(day90.status, '103').ticker, 'GAMA');
  assert.equal(findRetired(day90.status, 'ALPH'), null);
  // Retired filers stay retired, and count for nothing in the fail-safe
  const later = lib.updateStatus(day90.status, banks, listWith({ drop: [103] }), EXCHANGES, '2027-02-01');
  assert.deepEqual(later.changes, []);
});

test('back on the list within the grace period: the note goes', () => {
  const s = lib.updateStatus(first(), BANKS, listWith({ drop: [103] }), EXCHANGES, '2026-11-02').status;
  const back = lib.updateStatus(s, BANKS, list(), EXCHANGES, '2026-11-09');
  assert.deepEqual(back.changes.map((c) => c.kind), ['relisted']);
  assert.equal(back.status.filers['0000000103'].firstMissing, null);
  assert.ok(!lib.applyStatus(BANKS, back.status).banks.find((b) => b.cik === '0000000103').delisted);
});

test('a ticker change carries through, and the old ticker still finds the bank', () => {
  const s0 = first();
  const { status, changes } = lib.updateStatus(s0, BANKS, listWith({ rename: { BETA: 'BETX' } }), EXCHANGES, '2026-11-02');
  assert.deepEqual(changes, [{ cik: '0000000102', kind: 'ticker', from: 'BETA', to: 'BETX', retired: false }]);
  const r = status.filers['0000000102'];
  assert.equal(r.ticker, 'BETX');
  assert.deepEqual(r.formerTickers, ['BETA']);
  assert.equal(r.listed, true);
  const { banks } = lib.applyStatus(BANKS, status);
  const beta = banks.find((b) => b.cik === '0000000102');
  assert.equal(beta.ticker, 'BETX');
  assert.deepEqual(beta.formerTickers, ['BETA']);
  assert.equal(findBank(banks, 'BETA'), beta);
  assert.equal(findBank(banks, 'betx'), beta);
  assert.equal(findBank(banks, '102'), beta);
  // A former ticker SEC gives to another company finds that company
  const reused = [...banks, { cik: '0000000200', ticker: 'BETA', bankName: 'NEW BETA' }];
  assert.equal(findBank(reused, 'BETA').cik, '0000000200');
  // While SEC still lists the old ticker for the CIK, it is kept
  const both = { ...TICKERS, 9: { cik_str: 102, ticker: 'BETX', title: 'Beta' } };
  assert.deepEqual(lib.updateStatus(s0, BANKS, list(both), EXCHANGES, '2026-11-02').changes, []);
});

test('a ticker SEC has given to a new filer: the old one is addressed by its CIK', () => {
  // A second-step conversion: the old registrant deregisters, a new CIK
  // trades under the same ticker (Columbia Financial, CLBK, in 2026)
  const s0 = first();
  const NEW = { cik: '0000000300', ticker: 'GAMA', bankName: 'GAMMA BANKSHARES INC /MD/', exchange: 'NASDAQ' };
  const banks = [...BANKS, NEW];
  const listed = list(Object.fromEntries(Object.entries(TICKERS).map(([k, r]) => [k, r.cik_str === 103 ? { ...r, cik_str: 300 } : r])));
  const { status } = lib.updateStatus(s0, banks, listed, EXCHANGES, '2026-11-02');
  assert.equal(status.filers['0000000103'].listed, false);
  assert.equal(status.filers['0000000300'].ticker, 'GAMA');
  const out = lib.applyStatus(banks, status).banks;
  const old = out.find((b) => b.cik === '0000000103');
  const now = out.find((b) => b.cik === '0000000300');
  assert.equal(old.tickerTakenBy, '0000000300');
  assert.equal(now.tickerTakenBy, undefined);
  assert.equal(bankPath(old), '0000000103');
  assert.equal(bankPath(now), 'GAMA');
  assert.equal(findBank(out, 'GAMA'), now);
  assert.equal(findBank(out, '103'), old);
  const note = listingNote({ delisted: old.delisted, tickerNow: { ticker: 'GAMA', path: '/bank/GAMA', label: NEW.bankName } });
  assert.match(listingNoteText(note), /No longer listed on NASDAQ since November 2, 2026\. The ticker GAMA now belongs to GAMMA BANKSHARES INC \/MD\/\./);
});

test('exchanges come from SEC\'s exchange file, and stay put without it', () => {
  const moved = lib.parseTickerExchanges({ ...fixture('company_tickers_exchange.json'),
    data: fixture('company_tickers_exchange.json').data.map((r) => (r[2] === 'DELT' ? [104, 'Delta Bancorp', 'DELT', 'TXSE'] : r)) });
  const { status } = lib.updateStatus(first(), BANKS, list(), moved, '2026-11-02');
  assert.equal(status.filers['0000000104'].exchange, 'TXSE');
  assert.equal(lib.applyStatus(BANKS, status).banks.find((b) => b.cik === '0000000104').exchange, 'TXSE');
  // No exchange file: banks.json's exchange is kept
  const without = lib.updateStatus(lib.emptyStatus(), BANKS, list(), null, DAY0).status;
  assert.deepEqual(lib.applyStatus(BANKS, without).banks.map((b) => b.exchange), BANKS.map((b) => b.exchange));
});

test('the 240-day backstop: a filer that leaves banks.json is retired at once', () => {
  const s0 = first();
  const without = BANKS.filter((b) => b.cik !== '0000000104');
  const { status, changes } = lib.updateStatus(s0, without, list(), EXCHANGES, '2026-11-02');
  assert.deepEqual(changes, [{ cik: '0000000104', kind: 'dropped', ticker: 'DELT' }]);
  assert.equal(status.filers['0000000104'].retiredReason, 'no-filings');
  assert.equal(status.filers['0000000104'].listed, true);
  // If it files again it comes back
  const back = lib.updateStatus(status, BANKS, list(), EXCHANGES, '2027-03-01');
  assert.deepEqual(back.changes.map((c) => c.kind), ['restored']);
  assert.equal(back.status.filers['0000000104'].retired, null);
});

test('the fail-safe: too many changes at once are refused', () => {
  // 100 tracked filers, all listed
  const banks = [];
  const tickers = {};
  for (let i = 0; i < 100; i++) {
    banks.push({ cik: String(5000 + i).padStart(10, '0'), ticker: `B${i}`, bankName: `BANK ${i}`, exchange: 'NASDAQ' });
    tickers[i] = { cik_str: 5000 + i, ticker: `B${i}`, title: `Bank ${i}` };
  }
  const s0 = lib.updateStatus(lib.emptyStatus(), banks, list(tickers), null, DAY0).status;
  const drop = (n) => {
    const t = Object.fromEntries(Object.entries(tickers).slice(n));
    return lib.updateStatus(s0, banks, list(t), null, '2026-11-02').changes;
  };
  assert.doesNotThrow(() => lib.checkChanges(s0, drop(5)), 'five of a hundred is allowed');
  assert.throws(() => lib.checkChanges(s0, drop(6)), /6 filers would be delisted, dropped or re-tickered at once \(more than 5 of 100\)/);
  // A truncated banks.json is caught the same way
  const dropped = lib.updateStatus(s0, banks.slice(10), list(tickers), null, '2026-11-02').changes;
  assert.throws(() => lib.checkChanges(s0, dropped), /10 filers/);
  // So is a list where many tickers changed at once
  const renamed = Object.fromEntries(Object.entries(tickers).map(([k, r], i) => [k, i < 20 ? { ...r, ticker: `X${i}` } : r]));
  assert.throws(() => lib.checkChanges(s0, lib.updateStatus(s0, banks, list(renamed), null, '2026-11-02').changes), /20 filers/);
  // The first run is measured against every filer it finds
  const firstRun = lib.updateStatus(lib.emptyStatus(), banks, list(Object.fromEntries(Object.entries(tickers).slice(10))), null, DAY0);
  assert.throws(() => lib.checkChanges(lib.emptyStatus(), firstRun.changes), /10 filers/);
  // A handful is always allowed, however few filers are tracked
  assert.doesNotThrow(() => lib.checkChanges(first(), lib.updateStatus(first(), BANKS, listWith({ drop: [101, 102, 103] }), EXCHANGES, '2026-11-02').changes));
});

test('one note for an acquisition and a delisting', () => {
  const delisted = { since: '2026-11-02', exchange: 'NASDAQ', form25: '2026-10-30', form15: null };
  const acquired = { date: '2026-10-31', name: 'Big Bank Corp' };
  const both = listingNote({ delisted, acquired, acquirer: { path: '/bank/BIG', label: 'Big Bank Corp (BIG)' } });
  assert.deepEqual(both[1], { text: 'Big Bank Corp (BIG)', to: '/bank/BIG' });
  assert.equal(listingNoteText(both),
    'Acquired by Big Bank Corp (BIG) on October 31, 2026. No longer listed on NASDAQ since November 2, 2026 ' +
    '(Form 25 filed October 30, 2026). The figures below are from its last SEC filings.');
  assert.equal(listingNoteText(listingNote({ acquired })),
    'Acquired by Big Bank Corp on October 31, 2026. The figures below are from its last SEC filings.');
  assert.equal(listingNoteText(listingNote({ delisted: { ...delisted, exchange: null, form25: null }, retired: true })),
    'No longer listed on an exchange since November 2, 2026. BankSift covers listed banks that file with the SEC, so this page is no longer updated.');
  assert.equal(listingNote({}), null);
});
