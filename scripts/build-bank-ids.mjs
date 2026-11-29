/**
 * Build the bank identifier crosswalk: each BankSift filer (SEC CIK and
 * ticker) linked to the Federal Reserve's RSSD IDs and the FDIC's
 * certificate numbers, for the deposit map, the bank pages and future Call
 * Report and FR Y-9C features.
 *
 *   node scripts/build-bank-ids.mjs <files...>
 *
 * Files, by name (zips or the CSV/TXT inside them; none are committed):
 *   CSV_ATTRIBUTES_ACTIVE, CSV_ATTRIBUTES_CLOSED, CSV_RELATIONSHIPS,
 *   CSV_TRANSFORMATIONS   - FFIEC National Information Center bulk data
 *                           (ffiec.gov/npw/FinancialReport/DataDownload)
 *   FDIC_SOD_<year>_branches - the FDIC Summary of Deposits branch file
 *   <year>q<n>.zip or sub.txt - SEC financial statement data sets (the
 *                           sec-data release has them): each filer's EIN
 *
 * Writes:
 *   scripts/data/bank-ids.json  the crosswalk, committed and reviewed as a diff
 *   public/data/bank-ids.json   what the bank pages read (identifiers, and who
 *                               acquired a company that no longer files)
 *
 * Both are keyed by SEC CIK, which never changes; the ticker is a field,
 * kept current by the daily listing check (scripts/update-sec-status.cjs).
 * Overrides are keyed by CIK too.
 *
 * How a filer is linked, in order:
 *   1. its EIN (SEC) to an RSSD (NIC, active or closed institutions);
 *   2. its legal name to an RSSD (NIC), checked against its deposits;
 *   3. scripts/data/bank-ids-overrides.json, for a hand-checked answer.
 * The RSSD then leads to the holder the FDIC adds its deposits up to (the
 * top-tier holding company on the survey date, following NIC's ownership
 * records), which is the deposit map's holding company. A filer whose
 * company was merged away carries the acquirer and date (NIC's
 * transformations); one acquired before the survey date has no deposits of
 * its own that year. Anything unsure is listed under "review".
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'scripts', 'data', 'bank-ids.json');
const OVERRIDES = join(root, 'scripts', 'data', 'bank-ids-overrides.json');
const PUBLIC_OUT = join(root, 'public', 'data', 'bank-ids.json');

// NIC entity types: holding companies, and banks and savings institutions
const HC_TYPES = new Set(['FHD', 'BHC', 'SLHC', 'IHC', 'FBH']);
const BANK_TYPES = new Set(['NAT', 'SMB', 'NMB', 'SSB', 'FSB', 'SAL', 'NTC', 'FBK', 'INB', 'EDB', 'MTC']);
// A deposit check passes within this ratio (SEC totals include foreign
// offices, and the dates differ); outside it the link goes to review
const RATIO_OK = [0.67, 1.5];

// ── Reading ─────────────────────────────────────────────────────────────

function readText(path, inner) {
  if (/\.zip$/i.test(path)) {
    const names = execFileSync('unzip', ['-Z1', path], { encoding: 'utf-8' }).split('\n').filter(Boolean);
    const name = names.find((n) => inner.test(n));
    if (!name) throw new Error(`${path}: no ${inner} inside`);
    return execFileSync('unzip', ['-p', path, name], { maxBuffer: 1 << 30 }).toString('latin1');
  }
  return readFileSync(path, 'latin1');
}

/** Delimited text to objects (quoted fields may hold the delimiter). */
function parse(text, delim = ',') {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const head = rows.shift().map((h) => h.replace(/^﻿/, '').replace(/^#/, '').trim());
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const ein9 = (v) => (v && /^\d+$/.test(v) && Number(v) > 0 ? v.padStart(9, '0') : null);
const ymd = (d) => (d && d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : null);

/** Names compared without punctuation, legal suffixes or state tags. */
export function nameKey(s) {
  return String(s || '').toUpperCase()
    .replace(/\/[A-Z]{2}\/?/g, ' ')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\b(INC|CORP|CORPORATION|CO|COMPANY|THE|LTD|LLC|NA|N A|NATIONAL ASSOCIATION|HOLDINGS|HOLDING)\b/g, ' ')
    .split(/\s+/).filter(Boolean).join(' ');
}

// ── Main ────────────────────────────────────────────────────────────────

function main() {
  const files = process.argv.slice(2).map((f) => resolve(f));
  const pick = (re) => files.filter((f) => re.test(basename(f)));
  const one = (re, what) => {
    const f = pick(re)[0];
    if (!f) throw new Error(`Missing ${what} (a file named like ${re})`);
    return f;
  };
  const nicActive = parse(readText(one(/ATTRIBUTES_ACTIVE/i, 'NIC active attributes'), /\.csv$/i));
  const nicClosed = parse(readText(one(/ATTRIBUTES_CLOSED/i, 'NIC closed attributes'), /\.csv$/i));
  const relationships = parse(readText(one(/RELATIONSHIPS/i, 'NIC relationships'), /\.csv$/i));
  const transformations = parse(readText(one(/TRANSFORMATIONS/i, 'NIC transformations'), /\.csv$/i));
  const sod = parse(readText(one(/FDIC_SOD_\d{4}/i, 'FDIC Summary of Deposits file'), /\.csv$/i));
  const secFiles = pick(/^\d{4}q\d\.zip$|sub\.txt$/i).sort().reverse(); // newest first
  if (!secFiles.length) throw new Error('Missing SEC financial statement data sets (<year>q<n>.zip or sub.txt)');

  // SEC: each filer's EIN, from the newest quarter that has one
  const einOf = new Map();
  for (const f of secFiles) {
    for (const s of parse(readText(f, /^sub\.txt$/), '\t')) {
      const cik = String(s.cik).padStart(10, '0');
      const e = ein9(s.ein);
      if (e && !einOf.has(cik)) einOf.set(cik, e);
    }
  }

  // NIC: institutions (active first), by RSSD, EIN and name
  const nic = new Map();
  for (const x of nicActive) nic.set(x.ID_RSSD, { ...x, active: true });
  for (const x of nicClosed) if (!nic.has(x.ID_RSSD)) nic.set(x.ID_RSSD, { ...x, active: false });

  // FDIC: the survey date, each bank's cert and holder, and each holder's
  // deposits and banks, as the deposit map counts them
  const year = Number(sod[0].YEAR);
  const surveyDate = `${year}0630`;
  const bankOf = new Map(); // bank RSSD -> { cert, holder RSSD or null, name }
  const holders = new Map(); // "h<rssd>" or "b<cert>" -> { deposits, banks: [...], name }
  for (const r of sod) {
    const dep = Number(String(r.DEPSUMBR).replace(/,/g, '')) || 0;
    const hc = r.RSSDHCR && r.RSSDHCR !== '0' ? r.RSSDHCR : null;
    const id = hc ? `h${hc}` : `b${r.CERT}`;
    if (!bankOf.has(r.RSSDID)) bankOf.set(r.RSSDID, { cert: Number(r.CERT), holder: hc, name: r.NAMEFULL.replace(/\s+/g, ' ') });
    let h = holders.get(id);
    if (!h) holders.set(id, (h = { deposits: 0, banks: new Map(), name: hc ? r.NAMEHCR : r.NAMEFULL }));
    h.deposits += dep;
    h.banks.set(Number(r.CERT), Number(r.RSSDID));
  }

  // Institutions a filer can be: holding companies, banks, and anything the
  // FDIC adds deposits up to (NIC types some holding companies otherwise)
  const byEin = new Map();
  const byName = new Map();
  for (const x of nic.values()) {
    const type = x.ENTITY_TYPE;
    if (!HC_TYPES.has(type) && !BANK_TYPES.has(type) && !holders.has(`h${x.ID_RSSD}`)) continue;
    const e = ein9(x.ID_TAX);
    if (e) byEin.set(e, [...(byEin.get(e) || []), x]);
    const k = nameKey(x.NM_LGL);
    byName.set(k, [...(byName.get(k) || []), x]);
  }

  // NIC ownership on the survey date: an institution's controlling parents
  const parentsOf = new Map();
  for (const r of relationships) {
    if (r.CTRL_IND !== '1' || !(r.DT_START <= surveyDate && surveyDate <= r.DT_END)) continue;
    parentsOf.set(r.ID_RSSD_OFFSPRING, [...(parentsOf.get(r.ID_RSSD_OFFSPRING) || []), r.ID_RSSD_PARENT]);
  }
  const successors = new Map();
  for (const t of transformations) {
    successors.set(t.ID_RSSD_PREDECESSOR, [...(successors.get(t.ID_RSSD_PREDECESSOR) || []), t]);
  }

  /** The FDIC holder for an RSSD on the survey date: "h…"/"b…", or null. */
  const holderFor = (rssd) => {
    const seen = new Set();
    const queue = [rssd];
    while (queue.length) {
      const r = queue.shift();
      if (seen.has(r)) continue;
      seen.add(r);
      if (holders.has(`h${r}`)) return `h${r}`;
      const bank = bankOf.get(r);
      if (bank) return bank.holder ? `h${bank.holder}` : `b${bank.cert}`;
      queue.push(...(parentsOf.get(r) || []));
    }
    // A mid-tier company: the holder of a bank it owns
    for (const [bankRssd, b] of bankOf) {
      let p = parentsOf.get(bankRssd);
      for (let depth = 0; p?.length && depth < 6; depth++) {
        if (p.includes(rssd)) return b.holder ? `h${b.holder}` : `b${b.cert}`;
        p = p.flatMap((x) => parentsOf.get(x) || []);
      }
    }
    return null;
  };

  /** Where a merged-away company went: { date, rssd, name } of its last successor. */
  const acquiredOf = (rssd) => {
    let at = rssd;
    let out = null;
    for (let i = 0; i < 5; i++) {
      const t = (successors.get(at) || []).sort((a, b) => b.DT_TRANS.localeCompare(a.DT_TRANS))[0];
      if (!t) break;
      const s = nic.get(t.ID_RSSD_SUCCESSOR);
      out = { date: out?.date || ymd(t.DT_TRANS), rssd: Number(t.ID_RSSD_SUCCESSOR), name: s ? s.NM_LGL : null };
      if (!s || s.active) break;
      at = t.ID_RSSD_SUCCESSOR;
    }
    return out;
  };

  const overrides = existsSync(OVERRIDES) ? JSON.parse(readFileSync(OVERRIDES, 'utf-8')) : {};
  const filers = JSON.parse(readFileSync(join(root, 'public', 'data', 'banks.json'), 'utf-8')).filter((b) => b.ticker);

  const entries = {};
  const review = [];
  for (const f of filers) {
    const cik = String(f.cik).padStart(10, '0');
    const ein = einOf.get(cik) || null;
    const secDeposits = f.totalDeposits ? f.totalDeposits / 1000 : null; // thousands, like the FDIC
    const ratioTo = (holder) => (secDeposits && holders.get(holder)?.deposits ? secDeposits / holders.get(holder).deposits : null);
    const prefer = (list) => [...list].sort((a, b) => (HC_TYPES.has(b.ENTITY_TYPE) - HC_TYPES.has(a.ENTITY_TYPE))
      || (b.active - a.active) || String(b.DT_END).localeCompare(String(a.DT_END)));

    // Something to go on: deposits on the survey date, or a successor
    const useful = (c) => holderFor(c.ID_RSSD) || (!c.active && acquiredOf(c.ID_RSSD));
    let found = null;
    let linkedBy = null;
    const viaEin = ein ? prefer(byEin.get(ein) || []) : [];
    const einHit = viaEin.find(useful);
    if (einHit) { found = einHit; linkedBy = 'ein'; }
    if (!found) {
      // By name: the one whose deposits agree; with no SEC deposits to
      // compare, the only active one; or the one company merged away
      const cands = prefer(byName.get(nameKey(f.bankName)) || []);
      const scored = cands.map((c) => {
        const h = holderFor(c.ID_RSSD);
        return { c, r: h ? ratioTo(h) : null };
      });
      // Two companies can share a name (two FB Bancorps): the one
      // incorporated where the SEC name says ("/MD/"), then the one whose
      // deposits agree most closely
      const incState = (/\/([A-Z]{2})\/?\s*$/.exec(f.bankName) || [])[1];
      const agree = scored
        .filter((x) => x.r && x.r > RATIO_OK[0] && x.r < RATIO_OK[1])
        .sort((a, b) => (incState ? (b.c.STATE_INC_ABBR_NM === incState) - (a.c.STATE_INC_ABBR_NM === incState) : 0)
          || Math.abs(Math.log(a.r)) - Math.abs(Math.log(b.r)));
      const active = cands.filter((c) => c.active && holderFor(c.ID_RSSD));
      const gone = cands.filter((c) => !c.active && acquiredOf(c.ID_RSSD));
      if (agree.length) found = agree[0].c;
      // The only active company of that name: taken even when the deposits
      // disagree (an acquisition between the two dates), and listed for review
      else if (active.length === 1) found = active[0];
      else if (!active.length && gone.length === 1) found = gone[0];
      if (found) linkedBy = 'nic-name';
    }
    // An EIN that only finds a closed record with no successor (a company
    // that reorganized under a new RSSD) still says who the filer is
    if (!found && viaEin.length) { found = viaEin[0]; linkedBy = 'ein'; }

    const e = {
      ticker: f.ticker,
      cik,
      name: f.bankName,
      ein,
      rssd: found ? Number(found.ID_RSSD) : null,
      nicName: found ? found.NM_LGL : null,
      lei: found && found.ID_LEI && found.ID_LEI !== '0' ? found.ID_LEI : null,
      linkedBy,
      holder: null,
      holderName: null,
      banks: [],
      depositRatio: null,
      status: 'active',
      acquired: null,
    };
    // A closed record whose successor has the filer's own name is the same
    // company re-registered (a reorganization, a second-step conversion, a
    // holding company folded into its bank): follow it
    for (let i = 0; found && !found.active && i < 3; i++) {
      const next = acquiredOf(found.ID_RSSD);
      const succ = next && nic.get(String(next.rssd));
      // (or the filer's own SEC name: a registrant that took the name of the
      // company it merged with, as Bay Banks of Virginia became Blue Ridge)
      if (!succ || ![nameKey(found.NM_LGL), nameKey(f.bankName)].includes(nameKey(succ.NM_LGL))) break;
      found = succ;
    }
    if (found) {
      e.rssd = Number(found.ID_RSSD);
      e.nicName = found.NM_LGL;
      e.lei = found.ID_LEI && found.ID_LEI !== '0' ? found.ID_LEI : null;
      if (!found.active) {
        const a = acquiredOf(found.ID_RSSD);
        if (a) { e.status = 'acquired'; e.acquired = a; }
      }
      // On the survey date, still its own company: the holder it was then
      const independentThen = !e.acquired || e.acquired.date.replace(/-/g, '') > surveyDate;
      const holder = independentThen ? holderFor(found.ID_RSSD) : null;
      if (holder && holders.has(holder)) {
        const h = holders.get(holder);
        e.holder = holder;
        e.holderName = h.name;
        e.banks = [...h.banks].map(([cert, rssd]) => ({ cert, rssd }));
        e.depositRatio = ratioTo(holder) && Math.round(ratioTo(holder) * 1000) / 1000;
      }
    }
    // An override either gives the holder by hand ({ holder, note }) or
    // confirms the automatic link after review ({ reviewed: "why" }), which
    // keeps the link and stops listing the filer for review
    const o = overrides[cik];
    if (o?.reviewed && o.holder === undefined) e.note = o.reviewed;
    else if (o) {
      e.linkedBy = 'manual';
      e.holder = o.holder ?? null;
      e.note = o.note || null;
      if (e.holder && holders.has(e.holder)) {
        const h = holders.get(e.holder);
        e.holderName = h.name;
        e.banks = [...h.banks].map(([cert, rssd]) => ({ cert, rssd }));
        e.depositRatio = ratioTo(e.holder) && Math.round(ratioTo(e.holder) * 1000) / 1000;
      }
    }

    // What needs a person's eye
    const why = [];
    if (!found && !o) why.push('no RSSD found by EIN or name');
    if (found && !e.holder && e.status !== 'acquired') why.push('no deposits in the FDIC survey');
    if (e.depositRatio && (e.depositRatio < RATIO_OK[0] || e.depositRatio > RATIO_OK[1])) why.push(`SEC/FDIC deposits ${e.depositRatio}`);
    if (linkedBy === 'nic-name' && ein && found && ein9(found.ID_TAX) && ein9(found.ID_TAX) !== ein) why.push('linked by name and deposits; NIC has a different EIN');
    if (why.length && !o?.reviewed) review.push({ ticker: f.ticker, cik, name: f.bankName, reasons: why });
    entries[cik] = e;
  }

  // Acquirers that are BankSift filers, for links on the acquired company's
  // page (by CIK: the page finds the acquirer's current ticker)
  const cikOfRssd = new Map(Object.values(entries).filter((e) => e.rssd && e.status === 'active').map((e) => [e.rssd, e.cik]));
  for (const e of Object.values(entries)) {
    if (e.acquired) e.acquired.cik = cikOfRssd.get(e.acquired.rssd) || null;
  }
  // Two filers on one holder: both kept, flagged
  const byHolder = new Map();
  for (const e of Object.values(entries)) if (e.holder) byHolder.set(e.holder, [...(byHolder.get(e.holder) || []), e.ticker]);
  for (const [h, list] of byHolder) {
    if (list.length > 1) review.push({ ticker: list.join(', '), name: h, reasons: ['several filers on one FDIC holder'] });
  }

  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(OUT, `${JSON.stringify({
    v: 2,
    built: new Date().toISOString().slice(0, 10),
    survey: `${year}-06-30`,
    sources: {
      nic: files.filter((x) => /ATTRIBUTES|RELATIONSHIPS|TRANSFORMATIONS/i.test(basename(x))).map((x) => basename(x)),
      sec: secFiles.map((x) => basename(x)),
      fdic: basename(one(/FDIC_SOD_\d{4}/i, 'FDIC')),
    },
    filers: sorted,
    review,
  }, null, 1)}\n`);

  // For the bank pages: identifiers, and who acquired a company
  const pub = {
    v: 2,
    cols: ['rssd', 'certs', 'lei', 'acquiredDate', 'acquiredBy', 'acquiredByCik'],
    ciks: Object.fromEntries(Object.values(sorted).filter((e) => e.rssd || e.acquired).map((e) => [e.cik, [
      e.rssd, e.banks.map((b) => b.cert), e.lei, e.acquired?.date || null,
      e.acquired?.name ? titleCase(e.acquired.name) : null, e.acquired?.cik || null,
    ]])),
  };
  writeFileSync(PUBLIC_OUT, JSON.stringify(pub));

  const count = (fn) => Object.values(entries).filter(fn).length;
  console.log(`Bank IDs: ${filers.length} filers; ${count((e) => e.linkedBy === 'ein')} by EIN, ` +
    `${count((e) => e.linkedBy === 'nic-name')} by NIC name, ${count((e) => e.linkedBy === 'manual')} by hand, ` +
    `${count((e) => !e.linkedBy)} not linked; ${count((e) => e.holder)} with ${year} deposits; ` +
    `${count((e) => e.status === 'acquired')} acquired`);
  if (review.length) console.log(`For review:\n  ${review.map((r) => `${r.ticker} ${r.name}: ${r.reasons.join('; ')}`).join('\n  ')}`);
}

/** "FULTON FINANCIAL CORPORATION" -> "Fulton Financial Corporation", keeping short all-caps words. */
function titleCase(s) {
  return String(s).trim().toLowerCase().replace(/\b([a-z])([a-z']*)/g, (m, a, b) => (
    m.length <= 3 && !['inc', 'the', 'and', 'of', 'bank', 'corp'].includes(m) ? m.toUpperCase() : a.toUpperCase() + b
  )).replace(/\bOf\b/g, 'of').replace(/\bAnd\b/g, 'and');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
