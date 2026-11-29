#!/usr/bin/env node

/**
 * Daily listing check: which of BankSift's filers SEC still lists.
 *
 *   node scripts/update-sec-status.cjs            update the files below
 *   node scripts/update-sec-status.cjs --dry-run  report only; write nothing
 *
 * Reads SEC's ticker list (company_tickers.json; one request) and its
 * companion with exchanges (company_tickers_exchange.json; one request), and
 * for each filer that is off the list and has no delisting form on record,
 * one submissions request to find its Form 25 or Form 15 (a handful at most).
 * The rules are in scripts/lib/sec-tickers.cjs.
 *
 * Writes, only when something changed:
 *   public/data/sec-status.json   the record, keyed by CIK (kept run to run)
 *   public/data/banks.json        tickers, the "no longer listed" note,
 *                                 former tickers; retired filers removed
 *   public/data/banks/<cik>.json  removed for retired filers
 *   public/data/sec-data-index.json  the same
 *   scripts/data/bank-ids.json    the crosswalk's ticker field
 *   public/data/sod/footprints.json (and the year's footprints/index.json)
 *                                 the footprint summary's ticker column
 * (bank-keywords.json stays keyed by the ticker it was written for; pages
 * look a filer up by its former tickers too.)
 *
 * Fail-safe: if the list can't be downloaded or parsed, has fewer than
 * 5,000 companies, or would delist, drop or re-ticker more than 5% of the
 * filers at once, nothing is written and the script exits 1. A run that
 * really does change that much (the first run, say) is let through with
 * SEC_STATUS_ACCEPT=true (the workflow's accept_status_changes input).
 */

const fs = require('fs');
const path = require('path');
const lib = require('./lib/sec-tickers.cjs');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'public', 'data');
const FILES = {
  status: path.join(DATA, 'sec-status.json'),
  banks: path.join(DATA, 'banks.json'),
  bankDir: path.join(DATA, 'banks'),
  index: path.join(DATA, 'sec-data-index.json'),
  crosswalk: path.join(ROOT, 'scripts', 'data', 'bank-ids.json'),
  footprints: path.join(DATA, 'sod', 'footprints.json'),
};
const RATE_LIMIT_MS = 120; // ~8 requests a second, under SEC's 10

const DRY_RUN = process.argv.includes('--dry-run');
const ACCEPT = /^(1|true|yes)$/i.test(process.env.SEC_STATUS_ACCEPT || '');

// SEC's fair-access policy wants a User-Agent of exactly the shape
// "Company Name contact@domain"; anything fancier is refused with 403.
const CONTACT_EMAIL = process.env.SEC_CONTACT_EMAIL || process.env.VITE_CONTACT_EMAIL || '';
const USER_AGENT = `Bank Analyzer ${CONTACT_EMAIL}`;

const readJson = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : fallback);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => {
  console.log(`::error::${msg}`);
  console.error(`\nNothing was changed.`);
  process.exit(1);
};

async function download(file) {
  let res;
  try {
    res = await lib.getSecJson('www.sec.gov', `/files/${file}`, USER_AGENT);
  } catch (e) {
    return { error: e.message };
  }
  return res.json ? { json: res.json } : { error: `HTTP ${res.status}` };
}

async function main() {
  if (!CONTACT_EMAIL) console.log('::warning::No SEC contact email set (SEC_CONTACT_EMAIL or VITE_CONTACT_EMAIL); SEC will refuse every request.');
  const today = new Date().toISOString().slice(0, 10);
  const banks = readJson(FILES.banks, null);
  if (!Array.isArray(banks)) fail('public/data/banks.json is missing or not a list');
  const prev = readJson(FILES.status, null) || lib.emptyStatus();

  // ── SEC's lists ──
  const tickersFile = await download('company_tickers.json');
  if (tickersFile.error) fail(`Could not download SEC's ticker list (company_tickers.json): ${tickersFile.error}`);
  let secList;
  try {
    secList = lib.parseCompanyTickers(tickersFile.json);
  } catch (e) {
    fail(`SEC's ticker list looks wrong: ${e.message}`);
  }
  await sleep(RATE_LIMIT_MS);
  let exchanges = null;
  const exchangeFile = await download('company_tickers_exchange.json');
  if (exchangeFile.error) {
    console.log(`::warning::Could not download company_tickers_exchange.json (${exchangeFile.error}); exchanges come from banks.json`);
  } else {
    try {
      exchanges = lib.parseTickerExchanges(exchangeFile.json);
    } catch (e) {
      console.log(`::warning::company_tickers_exchange.json looks wrong (${e.message}); exchanges come from banks.json`);
    }
  }
  console.log(`SEC ticker list: ${secList.size} companies` + (exchanges ? `; with exchanges: ${exchanges.size}` : ''));

  // ── Today's status ──
  const { status, changes } = lib.updateStatus(prev, banks, secList, exchanges, today);
  let check;
  try {
    check = lib.checkChanges(prev, changes);
  } catch (e) {
    if (!ACCEPT) fail(`Fail-safe: ${e.message}. If this is real, re-run with accept_status_changes.`);
    console.log(`::warning::Accepted despite the fail-safe (SEC_STATUS_ACCEPT): ${e.message}`);
  }

  // Form 25 / Form 15 for filers off the list
  const wanted = lib.formLookupsWanted(status);
  if (wanted.length) console.log(`Looking up Form 25/15 for ${wanted.length} filer(s) off the list...`);
  for (const cik of wanted) {
    await sleep(RATE_LIMIT_MS);
    const r = status.filers[cik];
    let res;
    try {
      res = await lib.getSecJson('data.sec.gov', `/submissions/CIK${cik}.json`, USER_AGENT, 20000);
    } catch (e) {
      res = { status: e.message, json: null };
    }
    if (!res.json) {
      console.log(`  ${r.ticker || cik}: submissions unavailable (${res.status})`);
      continue;
    }
    const forms = lib.findDelistingForms(res.json, r.firstMissing);
    r.form25 = forms.form25;
    r.form15 = forms.form15;
    console.log(`  ${r.ticker || cik} ${r.name}: ${forms.form25 ? `Form 25 ${forms.form25}` : 'no Form 25'}, ${forms.form15 ? `Form 15 ${forms.form15}` : 'no Form 15'}`);
  }

  // ── Report ──
  const byKind = (k) => changes.filter((c) => c.kind === k);
  const live = Object.values(status.filers).filter((r) => !r.retired);
  console.log(`\nTracked filers: ${Object.keys(status.filers).length} (${live.length} live, ` +
    `${live.filter((r) => !r.listed).length} of them off the list and in their grace period)`);
  const label = (c) => `${c.ticker || c.cik} ${status.filers[c.cik]?.name || ''}`.trim();
  for (const [kind, title] of [['new', 'New'], ['delisted', 'Left the list'], ['relisted', 'Back on the list'],
    ['retired', 'Retired (grace period over)'], ['dropped', 'Retired (no recent 10-Q/10-K)'], ['restored', 'Restored']]) {
    const list = byKind(kind);
    if (list.length) console.log(`${title} (${list.length}): ${list.slice(0, 40).map(label).join('; ')}${list.length > 40 ? '; …' : ''}`);
  }
  for (const c of byKind('ticker')) console.log(`Ticker change: ${c.from} -> ${c.to} (${status.filers[c.cik].name})`);
  if (check) console.log(`Fail-safe: ${check.risky} risky change(s), ${check.allowed} allowed of ${check.base}`);

  // How company_tickers_exchange.json compares with the exchanges banks.json
  // has from the per-bank submissions refresh (update-exchanges.cjs), to
  // judge whether the one file can replace those requests
  if (exchanges) {
    let same = 0;
    const differ = [];
    const absent = [];
    for (const b of banks) {
      const r = b.cik && status.filers[b.cik];
      if (!r || !r.listed) continue;
      const fromFile = lib.normalizeExchange(exchanges.get(b.cik)?.get(r.ticker));
      if (!exchanges.has(b.cik)) absent.push(r.ticker);
      else if (fromFile === (b.exchange || null)) same++;
      else differ.push(`${r.ticker} ${b.exchange || '-'}→${fromFile || '-'}`);
    }
    console.log(`Exchange file vs banks.json: ${same} agree, ${differ.length} differ, ${absent.length} not in the exchange file`);
    if (differ.length) console.log(`  differ: ${differ.slice(0, 40).join(', ')}`);
    if (absent.length) console.log(`  absent: ${absent.slice(0, 40).join(', ')}`);
  }

  if (DRY_RUN) {
    console.log('\nDry run: nothing written.');
    return;
  }

  // ── Write ──
  const written = [];
  if (lib.statusChanged(prev, status)) {
    fs.writeFileSync(FILES.status, `${JSON.stringify(status, null, 1)}\n`);
    written.push('sec-status.json');
  }

  const applied = lib.applyStatus(banks, status);
  if (JSON.stringify(applied.banks) !== JSON.stringify(banks)) {
    fs.writeFileSync(FILES.banks, JSON.stringify(applied.banks, null, 2));
    written.push('banks.json');
  }
  const tickerOf = new Map(applied.banks.map((b) => [b.cik, b.ticker]));

  // Retired filers' statement files and index entries
  const index = readJson(FILES.index, null);
  let indexChanged = false;
  for (const cik of applied.dropped) {
    const f = path.join(FILES.bankDir, `${cik}.json`);
    if (fs.existsSync(f)) { fs.unlinkSync(f); written.push(`banks/${cik}.json (removed)`); }
    if (index?.banks?.[cik]) { delete index.banks[cik]; indexChanged = true; }
  }
  for (const [cik, e] of Object.entries(index?.banks || {})) {
    const t = tickerOf.get(cik);
    if (t && e.ticker !== t) { e.ticker = t; indexChanged = true; }
  }
  if (indexChanged) {
    index.metadata.bankCount = Object.keys(index.banks).length;
    fs.writeFileSync(FILES.index, JSON.stringify(index, null, 2));
    written.push('sec-data-index.json');
  }

  // The ticker wherever another file carries one, keyed by CIK
  const current = (cik) => status.filers[cik]?.ticker;
  const crosswalk = readJson(FILES.crosswalk, null);
  if (crosswalk?.filers) {
    let n = 0;
    for (const [cik, e] of Object.entries(crosswalk.filers)) {
      if (current(cik) && e.ticker !== current(cik)) { e.ticker = current(cik); n++; }
    }
    if (n) {
      fs.writeFileSync(FILES.crosswalk, `${JSON.stringify(crosswalk, null, 1)}\n`);
      written.push(`scripts/data/bank-ids.json (${n} ticker(s))`);
    }
  }
  const footprints = readJson(FILES.footprints, null);
  const tcol = footprints?.cols?.indexOf('ticker') ?? -1;
  if (footprints?.ciks && tcol >= 0) {
    let n = 0;
    for (const [cik, row] of Object.entries(footprints.ciks)) {
      if (current(cik) && row[tcol] !== current(cik)) { row[tcol] = current(cik); n++; }
    }
    if (n) {
      const json = JSON.stringify(footprints);
      fs.writeFileSync(FILES.footprints, json);
      const yearIndex = path.join(DATA, 'sod', String(footprints.year), 'footprints', 'index.json');
      if (fs.existsSync(yearIndex)) fs.writeFileSync(yearIndex, json);
      written.push(`sod/footprints.json (${n} ticker(s))`);
    }
  }
  console.log(written.length ? `\nWrote: ${written.join(', ')}` : '\nNo changes.');
}

main().catch((err) => fail(`Listing check failed: ${err.stack || err.message}`));
