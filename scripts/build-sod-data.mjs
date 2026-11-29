/**
 * Build the deposit market share data from an FDIC Summary of Deposits file.
 *
 *   node scripts/build-sod-data.mjs path/to/FDIC_SOD_2026_branches.csv
 *   node scripts/build-sod-data.mjs path/to/FDIC_SOD_2026_branches.zip
 *
 * The input is the branch-level SOD download (one row per office, as of June
 * 30 of the survey year). Run it once per year; each run writes that year's
 * folder and refreshes the list of available years, so adding 2027 later is
 * the same command with the new file.
 *
 * Output (public/data/sod/):
 *   index.json                 years available, newest first
 *   <year>/core.json           institutions, holding companies, national and
 *                              state summaries: everything the first view needs;
 *                              also the single-office concentrations the map
 *                              can leave out (CONCENTRATION_RULE)
 *   <year>/state.json          bank positions in each state
 *   <year>/msa.json            metro-area summaries and bank positions
 *   <year>/county.json         county summaries and bank positions
 *                              (the level files load only when that level is used)
 *   <year>/county/<FIPS>.json  the same for one state's counties, for a state
 *                              or county view's first paint
 *   <year>/branches/<ST>.json  office points for one state, pre-projected,
 *                              loaded when the map zooms into that state
 *   <year>/offices/<ST>.json   the same offices' established year, latitude
 *                              and longitude, for the radius tool and a
 *                              profile's list of offices
 *
 * Dollar amounts stay in thousands, as published.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { geoBounds, geoContains, geoCentroid, geoDistance } from 'd3-geo';
import { feature } from 'topojson-client';
import { projectPoint, FAS_AREAS, FAS_STATES } from './lib/sod-geo-layout.mjs';
import { loadCbsaTable, loadCountyTopology } from './lib/census-sources.mjs';
import { buildCasingDictionary, recase, matchKey, STATES, countyDisplayName, sameCompanyName, secDisplayName } from './lib/sod-names.mjs';
import { summarize, rollUp, areaKey } from '../src/utils/depositMarket.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const outRoot = join(rootDir, 'public', 'data', 'sod');

// ── CSV ─────────────────────────────────────────────────────────────────

function readInput(path) {
  if (/\.zip$/i.test(path)) {
    const listing = execFileSync('unzip', ['-Z1', path], { encoding: 'utf-8' })
      .split('\n').filter((n) => /\.csv$/i.test(n));
    if (listing.length !== 1) throw new Error(`Expected one CSV in ${path}, found ${listing.length}`);
    return execFileSync('unzip', ['-p', path, listing[0]], { maxBuffer: 1 << 30 }).toString('utf-8');
  }
  return readFileSync(path, 'utf-8');
}

/** RFC 4180 parser: quoted fields may hold commas, quotes and newlines. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// ── Rules ───────────────────────────────────────────────────────────────

/**
 * Single-office deposit concentrations, which the map can leave out of
 * shares: offices that book deposits gathered nationally (online banks, card
 * banks, brokerage sweep and trust banks, a large bank's head office), which
 * would otherwise swamp their local market. An office counts when its bank
 * has $10 billion or more in deposits and the office holds at least half of
 * them, or at least a quarter for a bank with $100 billion or more. A bank
 * with a thin branch network for its size, averaging $2 billion or more in
 * deposits per office (online, card and fintech-partner banks, foreign
 * banks' agencies, most of them under $10 billion), has an office counted
 * when it holds at least half of the bank's deposits, whatever the bank's
 * size. A bank that mostly serves the office's own state keeps it: one with
 * at least 10 other offices, three-quarters or more of them in that state
 * (Banco Popular in San Juan, say). Amounts in thousands.
 *
 * The per-office bar was $1 billion until November 2026. That also caught
 * about ten genuinely local one-office banks of $1-2 billion (Bank of Utica,
 * Greene County Commercial, Truxton Trust, ...); at $2 billion they stay in,
 * and so do the digital banks between $1 and $2 billion per office
 * (Forbright, CFG, Grasshopper, Credit One, TAB, Pibank): the FDIC data has
 * no field that tells an online bank from a large local office.
 */
const CONCENTRATION_RULE = {
  minBankDeposits: 10_000_000,
  minShare: 0.5,
  largeBankDeposits: 100_000_000,
  largeMinShare: 0.25,
  thinDepositsPerOffice: 2_000_000,
  thinMinShare: 0.5,
  localMinOffices: 10,
  localMinShare: 0.75,
};

/** Asset-size classes, by total assets in thousands: under $1B, $1-10B, $10-100B, $100B+. */
const SIZE_BOUNDS = [1_000_000, 10_000_000, 100_000_000];
const sizeClass = (assets) => SIZE_BOUNDS.filter((b) => assets >= b).length;

// ── Helpers ─────────────────────────────────────────────────────────────

const num = (v) => {
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const round4 = (v) => (v == null ? null : Math.round(v * 10000) / 10000);

/**
 * "JPMorgan Chase Bank, National Association" -> "JPMorgan Chase Bank, N.A.";
 * the few names filed in capitals are re-cased like holding companies.
 */
function shortBankName(raw, dict) {
  const name = raw.replace(/\s+/g, ' ').trim(); // the file has stray double spaces ("Frost  Bank")
  const cased = name === name.toUpperCase() ? recase(name, dict) : name;
  return cased.replace(/,?\s+National Association$/i, ', N.A.');
}

function titleCity(city, dict) {
  return fixMc(recase(city || '', dict));
}

/** The FDIC writes "Mclean" and "Mcallen"; most readers expect McLean. */
function fixMc(text) {
  return String(text || '').replace(/\bMc([a-z])/g, (_, c) => `Mc${c.toUpperCase()}`);
}

function loadSecFilers() {
  const path = join(rootDir, 'public', 'data', 'banks.json');
  if (!existsSync(path)) return [];
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return [];
  }
}

// ── Main ────────────────────────────────────────────────────────────────

function main() {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: node scripts/build-sod-data.mjs <FDIC_SOD_YYYY_branches.csv|.zip>');
    process.exit(1);
  }
  const started = Date.now();
  const rows = parseCsv(readInput(resolve(input)));
  const header = rows.shift().map((h) => h.trim().replace(/^﻿/, ''));
  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  // Office coordinates (SIMS_*) are optional: without them offices are drawn
  // at their county's center.
  for (const need of ['YEAR', 'CERT', 'NAMEFULL', 'DEPSUMBR', 'STNUMBR', 'STCNTYBR', 'MSABR', 'MSANAMB',
    'RSSDHCR', 'NAMEHCR', 'ASSET']) {
    if (!(need in col)) throw new Error(`Column ${need} missing from input`);
  }
  const get = (r, name) => (col[name] === undefined ? '' : (r[col[name]] ?? '').trim());

  const years = new Set(rows.map((r) => get(r, 'YEAR')));
  if (years.size !== 1) throw new Error(`Expected one survey year, found ${[...years].join(', ')}`);
  const year = Number([...years][0]);
  console.log(`SOD ${year}: ${rows.length.toLocaleString()} offices`);

  // Geometry for county checks and fallbacks, and the official metro areas
  const countyTopo = loadCountyTopology();
  const countyShapes = feature(countyTopo, countyTopo.objects.counties).features;
  const countyById = new Map(countyShapes.map((f) => [f.id, f]));
  const fasIds = new Set(FAS_AREAS.map((a) => a.fips));
  const cbsa = loadCbsaTable();
  // Only metropolitan areas are markets of their own; counties in a
  // micropolitan area or outside any CBSA belong to the state's non-metro area.
  const officialMarket = (county) => {
    const [code, type] = cbsa.counties[county] || [];
    return type === 'metro' ? code : `N${county.slice(0, 2)}`;
  };
  const marketLabel = (code) => (code.startsWith('N')
    ? 'non-metro'
    : `${code} ${cbsa.cbsaNames[code] || offices.find((o) => o.msa === code)?.msaName || ''}`.trim());
  const countyLabel = (county) => `${county} ${countyById.get(county)?.properties.name || ''}, ${STATES.get(county.slice(0, 2))?.abbr || county.slice(0, 2)}`;

  const casing = buildCasingDictionary(rows.flatMap((r) => [get(r, 'NAMEFULL'), get(r, 'NAMEBR'), get(r, 'CITYBR'), get(r, 'CITY')]));

  // ── Pass 1: offices ──
  const banks = new Map(); // cert -> bank
  const offices = [];
  const fixes = [];
  const relocated = [];
  const countyBox = new Map();
  const nearCounty = (shape, lon, lat) => {
    let box = countyBox.get(shape.id);
    if (!box) countyBox.set(shape.id, (box = geoBounds(shape)));
    const [[x0, y0], [x1, y1]] = box;
    const pad = 0.25; // degrees; geocodes sit on or just outside county lines
    const inLon = x0 <= x1 ? lon >= x0 - pad && lon <= x1 + pad : lon >= x0 - pad || lon <= x1 + pad;
    return inLon && lat >= y0 - pad && lat <= y1 + pad;
  };

  for (const r of rows) {
    const cert = get(r, 'CERT');
    let bank = banks.get(cert);
    if (!bank) {
      const hcRssd = get(r, 'RSSDHCR');
      bank = {
        cert: Number(cert),
        name: shortBankName(get(r, 'NAMEFULL'), casing),
        city: fixMc(get(r, 'CITY')),
        st: get(r, 'STALP'),
        assets: num(get(r, 'ASSET')),
        deposits: 0,
        branches: 0,
        reportedDeposits: 0,
        cls: get(r, 'BKCLASS'),
        spec: Number(get(r, 'SPECGRP')) || 0,
        denovo: get(r, 'DENOVO') === '1' ? 1 : 0,
        rssd: Number(get(r, 'RSSDID')) || null,
        hc: hcRssd && hcRssd !== '0' ? hcRssd : null,
        hcName: get(r, 'NAMEHCR'),
        hcCity: get(r, 'CITYHCR'),
        hcSt: get(r, 'STALPHCR'),
      };
      banks.set(cert, bank);
    }
    const dep = num(get(r, 'DEPSUMBR'));
    bank.deposits += dep;
    bank.branches += 1;
    if (get(r, 'BKMO') === '1') bank.reportedDeposits = num(get(r, 'DEPSUM'));

    const st = get(r, 'STNUMBR').padStart(2, '0');
    let county = get(r, 'STCNTYBR').padStart(5, '0');
    let lat = parseFloat(get(r, 'SIMS_LATITUDE'));
    let lon = parseFloat(get(r, 'SIMS_LONGITUDE'));
    const hasPoint = Number.isFinite(lat) && Number.isFinite(lon);

    if (!countyById.has(county) && !fasIds.has(county)) {
      // Codes the 2023 county geometry doesn't have (Connecticut's old
      // counties, an old Northern Mariana Islands code): place the office by
      // its coordinates instead, within its own state.
      const candidates = countyShapes.filter((f) => f.id.startsWith(st));
      let hit = hasPoint ? candidates.find((f) => geoContains(f, [lon, lat])) : null;
      if (!hit && hasPoint && candidates.length) {
        hit = candidates.reduce((best, f) => {
          const d = geoDistance(geoCentroid(f), [lon, lat]);
          return !best || d < best.d ? { f, d } : best;
        }, null).f;
      }
      if (hit) {
        fixes.push(`${county} -> ${hit.id} (${get(r, 'CITYBR')}, ${get(r, 'STALPBR')})`);
        county = hit.id;
      }
    }

    // A geocode far outside the office's own county (one 2026 office sits in
    // Europe) would put its dot off the map; use the county's center instead.
    const countyShape = countyById.get(county);
    if (countyShape && (!hasPoint || !nearCounty(countyShape, lon, lat))) {
      [lon, lat] = geoCentroid(countyShape);
      relocated.push(`${get(r, 'NAMEBR')} (${get(r, 'CITYBR')}, ${get(r, 'STALPBR')})`);
    }

    const msaCode = get(r, 'MSABR');
    const msa = msaCode && msaCode !== '0' ? msaCode : `N${st}`;
    const brServ = Number(get(r, 'BRSERTYP'));
    const type = (get(r, 'BKMO') === '1' ? 2 : 0) | (brServ >= 20 ? 1 : 0);

    offices.push({
      cert, st, county, msa, dep, lat, lon, type, stAbbr: get(r, 'STALPBR'),
      est: Number((get(r, 'SIMS_ESTABLISHED_DATE').match(/(\d{4})$/) || [])[1]) || null,
      msaName: get(r, 'MSANAMB'),
      name: get(r, 'NAMEBR').replace(/\s+/g, ' '),
      addr: get(r, 'ADDRESBR').replace(/\s+/g, ' '),
      city: fixMc(get(r, 'CITYBR')),
    });
  }
  if (fixes.length) console.log(`Re-placed ${fixes.length} offices by coordinates:\n  ${[...new Set(fixes)].join('\n  ')}`);
  if (relocated.length) console.log(`Moved ${relocated.length} offices with implausible coordinates to their county's center:\n  ${relocated.join('\n  ')}`);

  // Each county belongs to the market most of its offices report, and every
  // office then counts in its county's market. That keeps metro totals equal
  // to the sum of their counties even when a stray office carries an old
  // county code or a missing metro code.
  const countyVotes = new Map();
  for (const o of offices) {
    if (!countyVotes.has(o.county)) countyVotes.set(o.county, new Map());
    const votes = countyVotes.get(o.county);
    votes.set(o.msa, (votes.get(o.msa) || 0) + 1);
  }
  const countyMsa = new Map();
  for (const [county, votes] of countyVotes) {
    countyMsa.set(county, [...votes.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0]);
  }
  let reassigned = 0;
  for (const o of offices) {
    const market = countyMsa.get(o.county);
    if (market !== o.msa) {
      if (!o.msaName || market.startsWith('N')) o.msaName = offices.find((x) => x.msa === market)?.msaName || o.msaName;
      o.msa = market;
      reassigned++;
    }
  }
  if (reassigned) console.log(`Counted ${reassigned} offices in their county's market instead of the code they carry`);

  const unknown = [...countyMsa.keys()].filter((c) => !countyById.has(c) && !fasIds.has(c));
  if (unknown.length) console.warn(`  Offices in counties the boundary file doesn't have: ${unknown.join(', ')}`);

  // Where the FDIC's metro coding of a county differs from OMB's delineation,
  // say so. The FDIC's coding stands: these are its deposits, and its offices
  // carry those codes.
  const disagree = [...countyMsa.entries()]
    .filter(([county, market]) => !fasIds.has(county) && market !== officialMarket(county))
    .sort(([a], [b]) => a.localeCompare(b));
  if (disagree.length) {
    console.warn(`  FDIC metro coding differs from OMB's July 2023 delineation for ${disagree.length} counties (FDIC kept):\n    ` +
      disagree.map(([county, market]) => `${countyLabel(county)}: FDIC ${marketLabel(market)}; OMB ${marketLabel(officialMarket(county))}`).join('\n    '));
  }

  // ── Institutions ──
  const bankList = [...banks.values()].sort((a, b) => b.deposits - a.deposits || a.cert - b.cert);
  const bankIndex = new Map(bankList.map((b, i) => [String(b.cert), i]));
  for (const b of bankList) {
    // Office figures are rounded individually, so a few thousand dollars of
    // drift against the institution total is normal; flag anything larger.
    if (b.reportedDeposits && Math.abs(b.reportedDeposits - b.deposits) > Math.max(25, b.reportedDeposits * 0.001)) {
      console.warn(`  CERT ${b.cert}: office deposits ${b.deposits} vs reported ${b.reportedDeposits}`);
    }
  }

  const secFilers = loadSecFilers();
  const secByCik = new Map(secFilers.filter((f) => f.cik).map((f) => [f.cik, f]));
  const secByKey = new Map();
  for (const f of secFilers) {
    const key = matchKey(f.bankName);
    if (!key) continue;
    secByKey.set(key, secByKey.has(key) ? null : f); // null marks an ambiguous name
  }

  const parents = new Map(); // id -> parent
  for (const b of bankList) {
    const id = b.hc ? `h${b.hc}` : `b${b.cert}`;
    let p = parents.get(id);
    if (!p) {
      p = b.hc
        ? { id, name: recase(b.hcName, casing), city: titleCity(b.hcCity, casing), st: b.hcSt, rssd: Number(b.hc), isHc: 1 }
        : { id, name: b.name, city: b.city, st: b.st, rssd: null, isHc: 0 };
      Object.assign(p, { assets: 0, deposits: 0, branches: 0, banks: 0, rawName: b.hc ? b.hcName : b.name });
      parents.set(id, p);
    }
    p.assets += b.assets;
    p.deposits += b.deposits;
    p.branches += b.branches;
    p.banks += 1;
    b.parentId = id;
  }

  // Link holding companies to BankSift's SEC-filer pages by the reviewed
  // identifier crosswalk (scripts/data/bank-ids.json, built by
  // scripts/build-bank-ids.mjs from SEC EINs and the Federal Reserve's NIC
  // data): each filer's FDIC holder. A filer the crosswalk doesn't know (a
  // new listing) falls back to matching names, only when the name matches
  // one filer and the deposit totals agree, and is reported so it can be
  // added to the crosswalk. Links are SEC CIKs, which never change; the
  // ticker a page is addressed by goes in the footprint summary below.
  const idsPath = join(rootDir, 'scripts', 'data', 'bank-ids.json');
  const crosswalk = existsSync(idsPath) ? JSON.parse(readFileSync(idsPath, 'utf-8')) : { filers: {} };
  if (crosswalk.survey && crosswalk.survey !== `${year}-06-30`) {
    console.warn(`  bank-ids.json was built for the ${crosswalk.survey} survey; links are checked against ${year}'s holders`);
  }
  let linked = 0;
  const linkedCiks = new Set();
  const tickerOf = (cik) => secByCik.get(cik)?.ticker || crosswalk.filers?.[cik]?.ticker || cik;
  for (const [cik, e] of Object.entries(crosswalk.filers || {})) {
    const p = e.holder && parents.get(e.holder);
    if (!p) continue;
    if (p.link) {
      console.warn(`  ${tickerOf(cik)} and ${tickerOf(p.link)} both map to ${p.name}; kept ${tickerOf(p.link)}`);
      continue;
    }
    p.link = cik;
    linkedCiks.add(cik);
    linked++;
  }
  // Fallback: names, for filers the crosswalk doesn't have
  const claims = new Map(); // cik -> [{ p, miss }]
  for (const p of parents.values()) {
    if (p.link) continue;
    const f = secByKey.get(matchKey(p.rawName));
    if (!f || !f.ticker || !f.cik || linkedCiks.has(f.cik) || crosswalk.filers?.[f.cik]) continue;
    const ratio = f.totalDeposits
      ? f.totalDeposits / 1000 / p.deposits
      : f.totalAssets ? f.totalAssets / 1000 / p.assets : null;
    if (ratio && ratio > 0.5 && ratio < 2) {
      if (!claims.has(f.cik)) claims.set(f.cik, []);
      claims.get(f.cik).push({ p, miss: Math.abs(Math.log(ratio)) });
    }
  }
  const byName = [];
  for (const [cik, list] of claims) {
    list.sort((a, b) => a.miss - b.miss);
    // Two near-equal matches can't be told apart: link neither
    if (list.length > 1 && list[1].miss - list[0].miss < 0.02) {
      console.warn(`  ${tickerOf(cik)}: ${list.map((c) => `${c.p.name} (${c.p.city}, ${c.p.st})`).join(' and ')} match equally; left unlinked`);
      continue;
    }
    list[0].p.link = cik;
    byName.push(`${tickerOf(cik)} -> ${list[0].p.name}`);
    linked++;
  }
  console.log(`Linked ${linked} holding companies to BankSift filer pages (${linked - byName.length} by bank-ids.json)`);
  if (byName.length) console.warn(`  Linked by name, not in bank-ids.json (add them: npm run bank-ids): ${byName.join('; ')}`);

  const parentList = [...parents.values()].sort((a, b) => b.deposits - a.deposits || a.id.localeCompare(b.id));
  const parentIndex = new Map(parentList.map((p, i) => [p.id, i]));
  const parentOf = bankList.map((b) => parentIndex.get(b.parentId));

  // ── Markets ──
  const levels = { state: new Map(), msa: new Map(), county: new Map() };
  const meta = { msa: new Map() };
  const add = (level, code, bi, dep) => {
    let m = levels[level].get(code);
    if (!m) levels[level].set(code, (m = new Map()));
    const cur = m.get(bi) || [0, 0];
    cur[0] += dep;
    cur[1] += 1;
    m.set(bi, cur);
  };
  for (const o of offices) {
    const bi = bankIndex.get(o.cert);
    add('state', o.st, bi, o.dep);
    add('msa', o.msa, bi, o.dep);
    add('county', o.county, bi, o.dep);

    if (!meta.msa.has(o.msa)) meta.msa.set(o.msa, { name: o.msaName, states: new Map(), counties: new Map() });
    const mm = meta.msa.get(o.msa);
    mm.states.set(o.st, (mm.states.get(o.st) || 0) + 1);
    mm.counties.set(o.county, (mm.counties.get(o.county) || 0) + 1);
  }

  const flatten = (m) => {
    const entries = [...m.entries()].sort((a, b) => b[1][0] - a[1][0] || a[0] - b[0]);
    const out = [];
    for (const [bi, [dep, br]] of entries) out.push(bi, dep, br);
    return out;
  };

  const summaryRow = (flat) => {
    const s = summarize(flat);
    const p = summarize(rollUp(flat, parentOf));
    return [
      s.deposits, s.branches,
      s.count, s.hhi == null ? null : Math.round(s.hhi), s.top, round4(s.topShare),
      p.count, p.hhi == null ? null : Math.round(p.hhi), p.top, round4(p.topShare),
    ];
  };
  const SUMMARY_COLS = ['deposits', 'branches', 'nBanks', 'hhiBank', 'topBank', 'topShareBank', 'nParents', 'hhiParent', 'topParent', 'topShareParent'];

  const members = { state: {}, msa: {}, county: {} };


  const states = [];
  for (const [code, m] of [...levels.state.entries()].sort()) {
    const flat = flatten(m);
    members.state[code] = flat;
    const info = STATES.get(code) || FAS_STATES[Number(code)] && { abbr: code, name: FAS_STATES[Number(code)] };
    if (!info) throw new Error(`Unknown state code ${code}`);
    states.push([code, info.abbr, info.name, ...summaryRow(flat)]);
  }

  const msas = [];
  for (const [code, m] of [...levels.msa.entries()].sort()) {
    const flat = flatten(m);
    members.msa[code] = flat;
    const mm = meta.msa.get(code);
    const stateCodes = [...mm.states.keys()].sort();
    let name;
    let principal;
    if (code.startsWith('N')) {
      principal = code.slice(1);
      name = `Non-metro ${STATES.get(principal)?.name || FAS_STATES[Number(principal)]}`;
    } else {
      name = mm.name;
      const firstAbbr = (name.split(', ')[1] || '').split('-')[0];
      principal = stateCodes.find((s) => STATES.get(s)?.abbr === firstAbbr) || stateCodes[0];
    }
    msas.push([code, name, principal, stateCodes, ...summaryRow(flat)]);
  }

  const counties = [];
  for (const [code, m] of [...levels.county.entries()].sort()) {
    const flat = flatten(m);
    members.county[code] = flat;
    const base = countyById.get(code)?.properties.name || FAS_AREAS.find((a) => a.fips === code)?.name || code;
    counties.push([code, countyDisplayName(code, base), countyMsa.get(code), ...summaryRow(flat)]);
  }

  // ── Footprints of linked companies, for their BankSift pages ──
  // Every office (pre-projected, as on the map's dot layer), the states it's
  // in with how many offices in each, and how many counties.
  const footprints = new Map(); // parent index -> footprint
  parentList.forEach((p, pi) => {
    if (p.link && /^\d{10}$/.test(p.link)) footprints.set(pi, { p, points: [], states: [], counties: 0 });
  });

  // ── Offices by state, pre-projected ──
  const countyLocal = (c) => Number(c.slice(2));
  const branchesByState = new Map();
  let unplaced = 0;
  for (const o of offices) {
    const p = projectPoint(o.st, o.county, o.lon, o.lat);
    if (!p) { unplaced++; continue; }
    if (!branchesByState.has(o.st)) branchesByState.set(o.st, []);
    const bi = bankIndex.get(o.cert);
    // The last three (established year, latitude, longitude) go to the
    // on-demand office files and are dropped from the branch file
    branchesByState.get(o.st).push([
      round2(p[0]), round2(p[1]), bi, o.dep, countyLocal(o.county), o.type,
      o.name, o.addr, o.city,
      o.est, o.lat, o.lon,
    ]);
    const fp = footprints.get(parentOf[bi]);
    if (fp) fp.points.push(round1(p[0]), round1(p[1]));
  }
  if (unplaced) console.warn(`  ${unplaced} offices without usable coordinates (left off the dot layer)`);

  // Each linked company's offices in each state, and its count of counties
  const stateAbbr = new Map(states.map((r) => [r[0], r[1]]));
  for (const level of ['state', 'county']) {
    for (const [code, flat] of Object.entries(members[level])) {
      const owners = rollUp(flat, parentOf);
      for (let i = 0; i < owners.length; i += 3) {
        const fp = footprints.get(owners[i]);
        if (!fp) continue;
        if (level === 'state') fp.states.push([code, owners[i + 2]]);
        else fp.counties++;
      }
    }
  }

  // ── Single-office concentrations (see CONCENTRATION_RULE) ──
  const R = CONCENTRATION_RULE;
  const officesIn = new Map(); // cert -> state -> offices
  for (const o of offices) {
    if (!officesIn.has(o.cert)) officesIn.set(o.cert, new Map());
    const m = officesIn.get(o.cert);
    m.set(o.st, (m.get(o.st) || 0) + 1);
  }
  const concentrated = (o, b) => {
    const large = b.deposits >= R.minBankDeposits
      && o.dep >= (b.deposits >= R.largeBankDeposits ? R.largeMinShare : R.minShare) * b.deposits;
    const thin = b.deposits / b.branches >= R.thinDepositsPerOffice && o.dep >= R.thinMinShare * b.deposits;
    if (!large && !thin) return false;
    const others = b.branches - 1;
    const sameState = officesIn.get(o.cert).get(o.st) - 1;
    return !(others >= R.localMinOffices && sameState >= R.localMinShare * others);
  };
  const excluded = offices
    .map((o) => ({ o, b: banks.get(o.cert) }))
    .filter(({ o, b }) => concentrated(o, b))
    .sort((x, y) => y.o.dep - x.o.dep)
    .map(({ o, b }) => [
      bankIndex.get(o.cert), o.dep, round4(o.dep / b.deposits), o.st, o.county, o.msa, o.name, o.city, o.stAbbr,
    ]);
  const excludedTotal = excluded.reduce((t, r) => t + r[1], 0);
  console.log(`Single-office concentrations: ${excluded.length} offices, $${(excludedTotal / 1e9).toFixed(2)}T`);

  // ── Totals ──
  let totalDeposits = 0;
  for (const b of bankList) totalDeposits += b.deposits;
  const usFlat = [];
  bankList.forEach((b, i) => usFlat.push(i, b.deposits, b.branches));
  const us = summaryRow(usFlat);

  const core = {
    v: 2,
    year,
    asOf: `${year}-06-30`,
    source: 'FDIC Summary of Deposits',
    built: new Date().toISOString().slice(0, 10),
    us,
    summaryCols: SUMMARY_COLS,
    // Total assets are used above only to confirm SEC name matches. They are
    // left out of the output: a holding company's figure would sum only its
    // insured banks, which understates it and invites misreading.
    // Instead, each carries its size class (SIZE_BOUNDS): a holding company's
    // by its insured banks' combined assets. Also each bank's charter class
    // (BKCLASS), the FDIC's specialization group (SPECGRP) and de novo flag.
    bankCols: ['cert', 'name', 'city', 'st', 'deposits', 'branches', 'parent', 'cls', 'size', 'spec', 'denovo'],
    banks: bankList.map((b, i) => [b.cert, b.name, b.city, b.st, b.deposits, b.branches, parentOf[i], b.cls, sizeClass(b.assets), b.spec, b.denovo]),
    parentCols: ['id', 'name', 'city', 'st', 'deposits', 'branches', 'banks', 'link', 'size'],
    parents: parentList.map((p) => [p.id, p.name, p.city, p.st, p.deposits, p.branches, p.banks, p.link || null, sizeClass(p.assets)]),
    // Offices the map can leave out as single-office concentrations
    excludeRule: CONCENTRATION_RULE,
    excludedCols: ['bank', 'deposits', 'shareOfBank', 'state', 'county', 'msa', 'name', 'city', 'st'],
    excluded,
    stateCols: ['code', 'abbr', 'name', ...SUMMARY_COLS],
    states,
  };

  // Market of every county, for drawing metro outlines. Counties that are part
  // of a metro area but have no offices don't appear in the data; without
  // them the metro outline would have a hole, so they take their official
  // metro area.
  const marketOf = new Map(countyMsa);
  const placed = [];
  const notPlaced = [];
  for (const county of Object.keys(cbsa.counties).sort()) {
    const market = officialMarket(county);
    if (countyMsa.has(county) || market.startsWith('N')) continue;
    if (!countyById.has(county)) notPlaced.push(`${county} (not in the boundary file)`);
    else if (!levels.msa.has(market)) notPlaced.push(`${countyLabel(county)} (${marketLabel(market)} has no offices)`);
    else {
      marketOf.set(county, market);
      placed.push(`${countyLabel(county)} -> ${marketLabel(market)}`);
    }
  }
  if (placed.length) console.log(`Metro-area counties with no offices, placed by the official delineation:\n  ${placed.join('\n  ')}`);
  if (notPlaced.length) console.warn(`  Metro-area counties with no offices left out of metro outlines: ${notPlaced.join(', ')}`);
  const countyMarket = Object.fromEntries([...marketOf.entries()].sort(([a], [b]) => a.localeCompare(b)));

  const levelFiles = {
    state: { members: members.state },
    msa: {
      cols: ['code', 'name', 'principal', 'states', ...SUMMARY_COLS],
      areas: msas,
      countyMarket,
      members: members.msa,
    },
    county: {
      cols: ['code', 'name', 'msa', ...SUMMARY_COLS],
      areas: counties,
      members: members.county,
    },
  };

  // ── Write ──
  const yearDir = join(outRoot, String(year));
  if (existsSync(yearDir)) rmSync(yearDir, { recursive: true });
  mkdirSync(join(yearDir, 'branches'), { recursive: true });
  mkdirSync(join(yearDir, 'offices'), { recursive: true });
  const write = (rel, data) => {
    const json = JSON.stringify(data);
    writeFileSync(join(yearDir, rel), json);
    return json.length;
  };
  // Each state's counties on their own, for a state or county view's first
  // paint; county.json, which has them all, follows when a view needs it
  mkdirSync(join(yearDir, 'county'), { recursive: true });
  let countyPartBytes = 0;
  const countiesByState = new Map();
  for (const row of counties) {
    const st = row[0].slice(0, 2);
    if (!countiesByState.has(st)) countiesByState.set(st, []);
    countiesByState.get(st).push(row);
  }
  for (const [st, rows] of countiesByState) {
    countyPartBytes += write(`county/${st}.json`, {
      cols: levelFiles.county.cols,
      areas: rows,
      members: Object.fromEntries(rows.map((r) => [r[0], members.county[r[0]]])),
    });
  }
  const sizes = {
    'core.json': write('core.json', core),
    'state.json': write('state.json', levelFiles.state),
    'msa.json': write('msa.json', levelFiles.msa),
    'county.json': write('county.json', levelFiles.county),
  };
  // Offices in each state, in a fixed order: by bank, then top to bottom.
  // The national file below lists them in the same order, so a dot there
  // finds its office here by position. (The order also packs both files
  // well: a bank's offices sit together.)
  let branchBytes = 0;
  const delta = (a) => a.map((v, i) => (i ? v - a[i - 1] : v));
  const pointStates = [];
  const pointX = [];
  const pointY = [];
  const pointBank = [];
  const POINT_SCALE = 20; // 0.05 frame units
  const stateLists = [...branchesByState.entries()]
    .map(([st, list]) => [STATES.get(st)?.abbr || { 64: 'FM', 68: 'MH', 70: 'PW' }[Number(st)], list])
    .sort(([a], [b]) => a.localeCompare(b));
  let officeBytes = 0;
  const LATLON_SCALE = 1e5; // about a meter
  for (const [abbr, list] of stateLists) {
    list.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0] || a[3] - b[3]);
    // More about each office, in the branch file's order, loaded only by the
    // tools that use it (the radius tool, a profile's list of offices): the
    // year it was established, and its latitude and longitude
    const lat = list.map((r) => Math.round(r[10] * LATLON_SCALE));
    const lon = list.map((r) => Math.round(r[11] * LATLON_SCALE));
    officeBytes += write(`offices/${abbr}.json`, {
      v: 1, scale: LATLON_SCALE, established: list.map((r) => r[9]), lat: delta(lat), lon: delta(lon),
    });
    for (const r of list) r.length = 9;
    branchBytes += write(`branches/${abbr}.json`, {
      cols: ['x', 'y', 'bank', 'deposits', 'county', 'type', 'name', 'address', 'city'],
      rows: list,
    });
    pointStates.push([abbr, list.length]);
    for (const r of list) {
      pointX.push(Math.round(r[0] * POINT_SCALE));
      pointY.push(Math.round(r[1] * POINT_SCALE));
      pointBank.push(r[2]);
    }
  }
  // Every office in the country for the national view's dots: position and
  // bank only, delta-encoded, in the state files' order
  const pointBytes = write('points.json', {
    v: 1,
    scale: POINT_SCALE,
    states: pointStates,
    x: delta(pointX),
    y: delta(pointY),
    bank: delta(pointBank),
  });
  // One small file per company for its bank page's map (offices and the
  // states they're in), and one summary of them all, which the bank page
  // carries in its own code so the card shows at once
  mkdirSync(join(yearDir, 'footprints'), { recursive: true });
  let footprintBytes = 0;
  const summary = {};
  for (const { p, points, states: inStates, counties: nCounties } of footprints.values()) {
    inStates.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    // Where the map opens: the state with most of the offices, if one has
    // most of them; otherwise the whole country
    const home = inStates[0] && inStates[0][1] / p.branches >= 0.5 ? areaKey('state', inStates[0][0]) : null;
    footprintBytes += write(`footprints/${p.link}.json`, {
      v: 2,
      year,
      id: p.id,
      branches: p.branches,
      stateCols: ['code', 'branches'],
      states: inStates,
      points,
    });
    // The SEC filer's own name, when the FDIC reports the company under
    // another (a mutual holding company, a trust, a controlling LLC), for
    // the map's profile
    const secName = secByCik.get(p.link)?.bankName;
    summary[p.link] = [
      tickerOf(p.link), p.id, p.name, p.branches, inStates.length, nCounties, p.deposits, home,
      inStates.length === 1 ? stateAbbr.get(inStates[0][0]) : null,
      inStates.some(([code]) => Number(code) > 56) ? 1 : 0,
      secName && !sameCompanyName(secName, p.rawName) ? secDisplayName(secName, casing) : null,
    ];
  }
  const footprintIndex = {
    year,
    asOf: core.asOf,
    // By SEC CIK; the ticker column is kept current by the daily listing
    // check (scripts/update-sec-status.cjs)
    cols: ['ticker', 'id', 'name', 'branches', 'states', 'counties', 'deposits', 'home', 'onlyState', 'territories', 'secName'],
    ciks: Object.fromEntries(Object.entries(summary).sort(([a], [b]) => a.localeCompare(b))),
  };
  footprintBytes += write('footprints/index.json', footprintIndex);
  for (const [k, v] of Object.entries(sizes)) console.log(`  ${k}: ${(v / 1024).toFixed(0)} KB`);
  console.log(`  county/<state>.json: ${(countyPartBytes / 1024).toFixed(0)} KB across ${countiesByState.size} files`);
  console.log(`  branches/*.json: ${(branchBytes / 1024).toFixed(0)} KB across ${branchesByState.size} files`);
  console.log(`  offices/*.json: ${(officeBytes / 1024).toFixed(0)} KB`);
  console.log(`  points.json: ${(pointBytes / 1024).toFixed(0)} KB (${pointX.length.toLocaleString()} offices)`);
  console.log(`  footprints/*.json: ${(footprintBytes / 1024).toFixed(0)} KB across ${footprints.size} files`);

  // ── Index of years ──
  const available = readdirSync(outRoot)
    .filter((d) => /^\d{4}$/.test(d) && existsSync(join(outRoot, d, 'core.json')))
    .map(Number)
    .sort((a, b) => b - a);
  const index = {
    latest: available[0],
    years: available.map((y) => {
      const c = y === year ? core : JSON.parse(readFileSync(join(outRoot, String(y), 'core.json'), 'utf-8'));
      return { year: y, asOf: c.asOf, deposits: c.us[0], branches: c.us[1], banks: c.banks.length };
    }),
  };
  writeFileSync(join(outRoot, 'index.json'), JSON.stringify(index, null, 2));

  // The latest year's footprint summary, for the bank pages
  const latestIndex = join(outRoot, String(index.latest), 'footprints', 'index.json');
  writeFileSync(join(outRoot, 'footprints.json'), existsSync(latestIndex)
    ? readFileSync(latestIndex, 'utf-8')
    : JSON.stringify({ year: index.latest, cols: [], ciks: {} }));

  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s: ${bankList.length} banks, ` +
    `${parentList.length} top-tier owners, $${(totalDeposits / 1e9).toFixed(2)}T in deposits.`);
}

main();
