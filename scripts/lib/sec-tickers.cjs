/**
 * SEC's ticker lists, and the listing status BankSift keeps for each filer
 * (public/data/sec-status.json).
 *
 * The downloads: https://www.sec.gov/files/company_tickers.json (every
 * company SEC currently lists with a ticker, about 10,000), its companion
 * company_tickers_exchange.json (the same with each ticker's exchange), and,
 * for a filer that has left the list, data.sec.gov/submissions to find its
 * Form 25 (delisting) or Form 15 (deregistration).
 *
 * The rules, as pure functions so the tests can run them on fixtures:
 *   - A filer is tracked from the first time it appears in banks.json with a
 *     ticker (or SEC lists one for its CIK). Records are keyed by CIK, which
 *     never changes; the ticker is a field.
 *   - listed: its CIK is on SEC's ticker list today. The first check that
 *     finds it missing sets firstMissing; it leaves the screener and search
 *     at once, and its page carries a note.
 *   - GRACE_DAYS after firstMissing the page is retired: the filer leaves
 *     banks.json and its URL becomes a small noindex "no longer listed" page.
 *   - A filer that leaves banks.json for another reason (no 10-Q or 10-K in
 *     the last 240 days, the older rule, kept as a backstop) is retired at once.
 *   - Its exchange is the one SEC's company_tickers_exchange.json gives its
 *     ticker (kept as it was when that file is unavailable or lacks it).
 *   - Its ticker follows SEC's list: kept while SEC still lists it for the
 *     CIK, otherwise SEC's best (common-stock) ticker. The old one is kept
 *     in formerTickers so old links still resolve.
 *   - Fail-safe: a list that will not download, does not parse, has fewer
 *     than MIN_ENTRIES companies, or would delist, drop or re-ticker more than
 *     MAX_CHANGE_SHARE of the tracked filers in one run, changes nothing.
 */

const https = require('https');

const GRACE_DAYS = 90;
const MIN_ENTRIES = 5000;
const MAX_CHANGE_SHARE = 0.05;
// Below this many tracked filers (the tests, a fresh fork) the share is
// meaningless; allow this many changes outright
const MIN_CHANGES_ALLOWED = 3;
// Submissions lookups in one run, for filers newly or still off the list
const MAX_FORM_LOOKUPS = 40;
// Form 25 or 15 filed this long before a filer left the list still counts
const FORM_LOOKBACK_DAYS = 365;

// ── Downloads ──────────────────────────────────────────────────────────

/**
 * GET a JSON document from SEC. Resolves { status, json }; json is null when
 * the status isn't 200 or the body doesn't parse. Rejects only on a network
 * error or timeout.
 *
 * SEC's fair-access policy wants a User-Agent of exactly the shape
 * "Company Name contact@domain"; anything else is refused with 403.
 */
function getSecJson(hostname, path, userAgent, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname,
      path,
      method: 'GET',
      headers: { 'User-Agent': userAgent, 'Accept': 'application/json' },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve({ status: res.statusCode, json: null });
        try {
          resolve({ status: 200, json: JSON.parse(Buffer.concat(chunks).toString('utf-8')) });
        } catch {
          resolve({ status: 'parse-error', json: null });
        }
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`timed out after ${timeoutMs / 1000}s`)));
    req.end();
  });
}

const pad = (cik) => String(cik).padStart(10, '0');

/**
 * company_tickers.json -> Map of padded CIK -> { name, tickers: [...] }, in
 * SEC's order. Throws when the shape is wrong or the list is implausibly short.
 */
function parseCompanyTickers(json, minEntries = MIN_ENTRIES) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('company_tickers.json is not an object');
  }
  const out = new Map();
  let entries = 0;
  for (const row of Object.values(json)) {
    if (!row || row.cik_str == null || !row.ticker) continue;
    entries++;
    const cik = pad(row.cik_str);
    if (!out.has(cik)) out.set(cik, { name: row.title || null, tickers: [] });
    const t = String(row.ticker).toUpperCase();
    if (!out.get(cik).tickers.includes(t)) out.get(cik).tickers.push(t);
  }
  if (entries < minEntries) {
    throw new Error(`company_tickers.json has ${entries} entries; expected at least ${minEntries}`);
  }
  return out;
}

/**
 * company_tickers_exchange.json ({ fields: [cik, name, ticker, exchange],
 * data: [...] }) -> Map of padded CIK -> Map of ticker -> exchange (or null).
 */
function parseTickerExchanges(json) {
  const fields = json?.fields;
  if (!Array.isArray(fields) || !Array.isArray(json.data)) {
    throw new Error('company_tickers_exchange.json has no fields/data');
  }
  const at = (f) => fields.indexOf(f);
  const [ci, ti, ei] = [at('cik'), at('ticker'), at('exchange')];
  if (ci < 0 || ti < 0 || ei < 0) throw new Error('company_tickers_exchange.json lacks cik/ticker/exchange');
  const out = new Map();
  for (const row of json.data) {
    if (!row || row[ci] == null || !row[ti]) continue;
    const cik = pad(row[ci]);
    if (!out.has(cik)) out.set(cik, new Map());
    out.get(cik).set(String(row[ti]).toUpperCase(), row[ei] || null);
  }
  return out;
}

/** company_tickers.json as Map of padded CIK -> [tickers]: what ticker resolution uses. */
async function fetchSecCompanyTickers(userAgent) {
  const { status, json } = await getSecJson('www.sec.gov', '/files/company_tickers.json', userAgent);
  if (!json) throw new Error(`company_tickers.json: HTTP ${status}`);
  const parsed = parseCompanyTickers(json);
  return new Map([...parsed].map(([cik, v]) => [cik, v.tickers]));
}

// ── Tickers and exchanges ──────────────────────────────────────────────

/** Preferred-share tickers (-P, -PA, ...), which are never a company's main ticker. */
function isPreferredTicker(ticker) {
  return !!ticker && /-P[A-Z]?$/i.test(ticker);
}

/** The common-stock ticker among several: not a preferred, then the shortest. */
function selectBestTicker(tickers) {
  if (!tickers || tickers.length === 0) return null;
  if (tickers.length === 1) return tickers[0];
  const common = tickers.filter((t) => !isPreferredTicker(t));
  const candidates = common.length > 0 ? common : tickers;
  return [...candidates].sort((a, b) => a.length - b.length)[0];
}

/** Exchange names as BankSift shows them. */
function normalizeExchange(raw) {
  if (!raw) return null;
  const upper = String(raw).toUpperCase().trim();
  if (['NYSE', 'NYSEARCA', 'NYSEAMERICAN', 'NYSE ARCA', 'NYSE MKT', 'NYSE AMERICAN'].includes(upper)) return 'NYSE';
  if (upper.startsWith('NASDAQ')) return 'NASDAQ';
  if (upper.startsWith('OTC')) return 'OTC';
  if (upper === 'CBOE' || upper === 'BATS') return upper;
  return String(raw).trim();
}

// ── Dates ──────────────────────────────────────────────────────────────

const DAY = 86400000;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ── Form 25 / Form 15 ──────────────────────────────────────────────────

/**
 * The latest Form 25 (25 or 25-NSE) and Form 15 (15-12B, 15-12G, 15-15D,
 * 15F-…) in a submissions document, filed no earlier than FORM_LOOKBACK_DAYS
 * before `since`: { form25, form15 }, dates or null.
 */
function findDelistingForms(submissions, since) {
  const recent = submissions?.filings?.recent;
  const out = { form25: null, form15: null };
  if (!recent || !Array.isArray(recent.form)) return out;
  const floor = since ? addDays(since, -FORM_LOOKBACK_DAYS) : '0000-00-00';
  recent.form.forEach((form, i) => {
    const date = recent.filingDate?.[i];
    if (!date || date < floor) return;
    const key = /^25(-NSE)?$/.test(form) ? 'form25' : /^15F?-(12B|12G|15D)$/.test(form) ? 'form15' : null;
    if (key && (!out[key] || date > out[key])) out[key] = date;
  });
  return out;
}

// ── The status record ──────────────────────────────────────────────────

function emptyStatus() {
  return { v: 1, checked: null, graceDays: GRACE_DAYS, filers: {} };
}

/**
 * Today's status from yesterday's, the filers in banks.json and SEC's list.
 *
 *   prev        the previous sec-status.json (or emptyStatus())
 *   banks       banks.json rows ({ cik, ticker, bankName, exchange })
 *   secList     parseCompanyTickers() output
 *   exchanges   parseTickerExchanges() output, or null
 *   today       'YYYY-MM-DD'
 *
 * Returns { status, changes }, where changes lists what happened, one entry
 * per filer: { cik, kind: 'new'|'delisted'|'relisted'|'ticker'|'retired'|
 * 'dropped'|'restored', ... }. Nothing is written; see checkChanges().
 */
function updateStatus(prev, banks, secList, exchanges, today) {
  const filers = {};
  for (const [cik, r] of Object.entries(prev?.filers || {})) {
    filers[cik] = { ...r, formerTickers: [...(r.formerTickers || [])] };
  }
  const changes = [];
  const inData = new Map();
  for (const b of banks) if (b.cik) inData.set(pad(b.cik), b);

  const exchangeOf = (cik, ticker, fallback) => {
    const ex = exchanges?.get(cik)?.get(ticker);
    return normalizeExchange(ex) || fallback || null;
  };

  // Filers in banks.json: new ones, and every tracked one's listing today
  for (const [cik, bank] of inData) {
    const sec = secList.get(cik);
    let r = filers[cik];
    if (!r) {
      // Untracked and unlisted, with no ticker of its own: a filer this site
      // has never shown (HSBC USA, Santander Holdings USA); leave it be
      if (!sec && !bank.ticker) continue;
      r = filers[cik] = {
        name: bank.bankName || sec?.name || null,
        ticker: bank.ticker || null,
        formerTickers: [],
        exchange: bank.exchange || null,
        listed: true,
        firstSeen: today,
        lastSeen: null,
        firstMissing: null,
        form25: null,
        form15: null,
        retired: null,
        retiredReason: null,
      };
      changes.push({ cik, kind: 'new', ticker: r.ticker });
    }
    if (bank.bankName) r.name = bank.bankName;
    if (r.retired && r.retiredReason === 'no-filings') {
      // Back in the data: it filed again
      r.retired = null;
      r.retiredReason = null;
      changes.push({ cik, kind: 'restored', ticker: r.ticker });
    }
  }

  // Listing, for every record that isn't retired for good
  for (const [cik, r] of Object.entries(filers)) {
    const sec = secList.get(cik);
    if (sec) {
      // On the list: keep the ticker while SEC still lists it for this CIK
      const keep = r.ticker && sec.tickers.includes(r.ticker);
      const next = keep ? r.ticker : selectBestTicker(sec.tickers);
      if (next && next !== r.ticker) {
        if (r.ticker && !r.formerTickers.includes(r.ticker)) r.formerTickers.push(r.ticker);
        r.formerTickers = r.formerTickers.filter((t) => t !== next);
        changes.push({ cik, kind: 'ticker', from: r.ticker, to: next, retired: !!r.retired });
        r.ticker = next;
      }
      r.exchange = exchangeOf(cik, r.ticker, inData.get(cik)?.exchange || r.exchange);
      if (!r.listed) {
        changes.push({ cik, kind: 'relisted', ticker: r.ticker, retired: r.retired });
        r.listed = true;
        r.firstMissing = null;
        r.lastSeen = null;
        r.form25 = null;
        r.form15 = null;
        if (r.retiredReason === 'delisted') {
          r.retired = null;
          r.retiredReason = null;
        }
      }
    } else if (r.listed) {
      r.listed = false;
      r.firstMissing = today;
      r.lastSeen = prev?.checked || null;
      // (a retired filer's listing is still followed, for its page's note,
      // but it doesn't count against the fail-safe)
      changes.push({ cik, kind: 'delisted', ticker: r.ticker, retired: !!r.retired });
    }
  }

  // Retirement: the grace period ran out, or the filer left banks.json
  for (const [cik, r] of Object.entries(filers)) {
    if (r.retired) continue;
    if (!r.listed && today >= addDays(r.firstMissing, GRACE_DAYS)) {
      r.retired = today;
      r.retiredReason = 'delisted';
      changes.push({ cik, kind: 'retired', ticker: r.ticker });
    } else if (!inData.has(cik)) {
      r.retired = today;
      r.retiredReason = 'no-filings';
      changes.push({ cik, kind: 'dropped', ticker: r.ticker });
    }
  }

  const sorted = Object.fromEntries(Object.entries(filers).sort(([a], [b]) => a.localeCompare(b)));
  return {
    status: { v: 1, checked: today, graceDays: GRACE_DAYS, filers: sorted },
    changes,
  };
}

/**
 * The fail-safe: throws when one run would delist, drop or re-ticker too
 * many filers at once, which is what a truncated or broken list looks like.
 * Counted against the filers that were live (tracked, not retired) before.
 */
function checkChanges(prev, changes, { maxShare = MAX_CHANGE_SHARE, minAllowed = MIN_CHANGES_ALLOWED } = {}) {
  const prevLive = Object.values(prev?.filers || {}).filter((r) => !r.retired).length;
  const newCount = changes.filter((c) => c.kind === 'new').length;
  // On the first run every filer is new; measure against all of them
  const base = Math.max(prevLive, prevLive ? 0 : newCount);
  const risky = changes.filter((c) => ['delisted', 'dropped', 'ticker'].includes(c.kind) && !c.retired);
  const allowed = Math.max(minAllowed, Math.floor(base * maxShare));
  if (risky.length > allowed) {
    const sample = risky.slice(0, 12).map((c) => `${c.kind} ${c.ticker || c.from || c.cik}`).join(', ');
    throw new Error(`${risky.length} filers would be delisted, dropped or re-tickered at once ` +
      `(more than ${allowed} of ${base}): ${sample}${risky.length > 12 ? ', …' : ''}`);
  }
  return { base, risky: risky.length, allowed };
}

/** The records whose Form 25/15 is worth looking up this run: off the list, not retired, none found yet. */
function formLookupsWanted(status, max = MAX_FORM_LOOKUPS) {
  return Object.entries(status.filers)
    .filter(([, r]) => !r.listed && !r.retired && !r.form25 && !r.form15)
    .map(([cik]) => cik)
    .slice(0, max);
}

/** Whether two status files differ in anything but the date they were checked. */
function statusChanged(a, b) {
  const strip = (s) => JSON.stringify({ ...(s || {}), checked: null });
  return strip(a) !== strip(b);
}

/**
 * banks.json as the status says: tickers as SEC lists them today, former
 * tickers kept, a note on filers off the list, and retired filers left out.
 * Filers the status doesn't track are passed through untouched.
 * Returns { banks, dropped: [cik] }.
 */
function applyStatus(banks, status) {
  const out = [];
  const dropped = [];
  for (const b of banks) {
    const r = b.cik && status?.filers?.[pad(b.cik)];
    if (!r) { out.push(b); continue; }
    if (r.retired && !r.listed) { dropped.push(pad(b.cik)); continue; }
    const next = { ...b, ticker: r.ticker || b.ticker, exchange: r.exchange || b.exchange || null };
    delete next.formerTickers;
    delete next.delisted;
    delete next.tickerTakenBy;
    if (r.formerTickers?.length) next.formerTickers = [...r.formerTickers];
    if (!r.listed) {
      next.delisted = {
        since: r.firstMissing,
        exchange: r.exchange || b.exchange || null,
        form25: r.form25 || null,
        form15: r.form15 || null,
        retireOn: addDays(r.firstMissing, status.graceDays || GRACE_DAYS),
      };
    }
    out.push(next);
  }
  // A filer off the list keeps its last ticker, which SEC may since have
  // given to a listed filer (Columbia Financial's second-step conversion: the
  // old registrant deregistered, the new one trades as CLBK). The listed
  // filer gets the address; the other is addressed by its CIK.
  const listedOwner = new Map();
  for (const b of out) if (b.ticker && !b.delisted) listedOwner.set(b.ticker, pad(b.cik));
  for (const b of out) {
    const owner = b.delisted && listedOwner.get(b.ticker);
    if (owner && owner !== pad(b.cik)) b.tickerTakenBy = owner;
  }
  return { banks: out, dropped };
}

module.exports = {
  GRACE_DAYS,
  MIN_ENTRIES,
  MAX_CHANGE_SHARE,
  getSecJson,
  parseCompanyTickers,
  parseTickerExchanges,
  fetchSecCompanyTickers,
  isPreferredTicker,
  selectBestTicker,
  normalizeExchange,
  addDays,
  findDelistingForms,
  emptyStatus,
  updateStatus,
  checkChanges,
  formLookupsWanted,
  statusChanged,
  applyStatus,
};
