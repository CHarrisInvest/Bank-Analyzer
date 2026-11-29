/**
 * Two ways the deposit map can narrow what it counts, both from data already
 * in the FDIC file. No imports beyond the market arithmetic, so the unit
 * tests run it under plain Node.
 *
 * 1. Excluding single-office deposit concentrations: offices that each hold
 *    at least half the deposits of a bank with $10 billion or more (listed in
 *    core.json by scripts/build-sod-data.mjs). Their deposits and the office
 *    itself are taken out of every market they sit in, and the shares, ranks
 *    and HHI of those markets are worked out again. The banks' other offices
 *    still count.
 *
 * 2. Classes of institution (charter, size, specialization, de novo), for
 *    filtering the tables and branches and for coloring branch dots. A bank
 *    is classed by its own figures; a holding company by its largest bank,
 *    except for size, which is its insured banks' combined assets.
 */

import { rollUp, summarize } from './depositMarket.js';

const LEVEL_FIELD = { state: 'state', msa: 'msa', county: 'county' };

/**
 * What the excluded offices take out: by market (level -> code -> bank
 * index -> { deposits, offices }), by bank and by holding company.
 * @param {{ bank: number, deposits: number, state: string, county: string, msa: string }[]} excluded
 * @param {ArrayLike<number>} parentOf - bank index -> holding company index
 */
export function exclusionIndex(excluded, parentOf) {
  const byLevel = { state: new Map(), msa: new Map(), county: new Map() };
  const byBank = new Map();
  const byParent = new Map();
  const add = (map, key, dep) => {
    const cur = map.get(key) || { deposits: 0, offices: 0 };
    cur.deposits += dep;
    cur.offices += 1;
    map.set(key, cur);
  };
  for (const x of excluded || []) {
    for (const level of Object.keys(byLevel)) {
      const code = x[LEVEL_FIELD[level]];
      if (!byLevel[level].has(code)) byLevel[level].set(code, new Map());
      add(byLevel[level].get(code), x.bank, x.deposits);
    }
    add(byBank, x.bank, x.deposits);
    add(byParent, parentOf[x.bank], x.deposits);
  }
  return { byLevel, byBank, byParent };
}

/**
 * A market's [bank, deposits, offices] triples with some offices taken out,
 * largest first again. A bank left with no offices there drops out.
 * @param {number[]} flat
 * @param {Map<number, { deposits: number, offices: number }>} removals - by bank index
 */
export function subtractFromFlat(flat, removals) {
  const rows = [];
  for (let i = 0; i < flat.length; i += 3) {
    const r = removals.get(flat[i]);
    const dep = r ? flat[i + 1] - r.deposits : flat[i + 1];
    const br = r ? flat[i + 2] - r.offices : flat[i + 2];
    if (br > 0) rows.push([flat[i], Math.max(0, dep), br]);
  }
  rows.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  return rows.flat();
}

const round4 = (v) => (v == null ? null : Math.round(v * 10000) / 10000);

/** A market's summary figures from its triples, as core.json carries them. */
export function summaryOf(flat, parentOf) {
  const s = summarize(flat);
  const p = summarize(rollUp(flat, parentOf));
  return {
    deposits: s.deposits,
    branches: s.branches,
    bank: { n: s.count, hhi: s.hhi == null ? null : Math.round(s.hhi), top: s.top, topShare: round4(s.topShare) },
    parent: { n: p.count, hhi: p.hhi == null ? null : Math.round(p.hhi), top: p.top, topShare: round4(p.topShare) },
  };
}

/**
 * The exclusion rule in words, from core.json's excludeRule (see
 * CONCENTRATION_RULE in scripts/build-sod-data.mjs).
 */
export function describeRule(rule) {
  const r = rule || {};
  const bn = (k) => `$${Math.round(k / 1e6)} billion`;
  const pct = (v) => (v === 0.5 ? 'half' : v === 0.25 ? 'a quarter' : `${Math.round(v * 100)}%`);
  let text = `offices that hold at least ${pct(r.minShare ?? 0.5)} the deposits of a bank with ${bn(r.minBankDeposits ?? 1e7)} or more`;
  if (r.largeBankDeposits) text += ` (${pct(r.largeMinShare)} for a bank with ${bn(r.largeBankDeposits)} or more)`;
  if (r.thinDepositsPerOffice) {
    text += `, or ${pct(r.thinMinShare)} of any bank averaging ${bn(r.thinDepositsPerOffice)} or more per office (online and other banks with few offices)`;
  }
  const local = r.localMinOffices
    ? `, unless the bank mostly serves that state (at least ${r.localMinOffices} other offices, ${Math.round(r.localMinShare * 100)}% or more of them there)`
    : '';
  return { offices: text, local };
}

const adjusted = new WeakMap();

/**
 * The year's data with single-office concentrations left out. Only what they
 * touch is copied (the markets they sit in, their banks and holding
 * companies, the national totals); everything else is shared with the year's
 * own data. Levels load later (loadLevel fills in metro areas and counties),
 * so the result is kept per set of loaded levels and made again when one
 * arrives.
 * @param {object} data - a year from loadYear (depositData.js)
 */
export function withExclusions(data) {
  if (!data?.excluded?.length) return data;
  const sig = ['state', 'msa', 'county'].map((l) => (data.members[l] ? 1 : 0)).join('');
  let cache = adjusted.get(data);
  if (cache?.sig === sig) return cache.value;

  const ex = exclusionIndex(data.excluded, data.parentOf);
  const members = {};
  const areas = {};
  for (const level of ['state', 'msa', 'county']) {
    const orig = data.members[level];
    if (!orig) { members[level] = null; areas[level] = data.areas[level]; continue; }
    const m = { ...orig };
    const a = data.areas[level] ? new Map(data.areas[level]) : null;
    for (const [code, removals] of ex.byLevel[level]) {
      if (!orig[code]) continue;
      m[code] = subtractFromFlat(orig[code], removals);
      const area = a?.get(code);
      if (area) {
        const out = { deposits: 0, offices: 0 };
        for (const r of removals.values()) { out.deposits += r.deposits; out.offices += r.offices; }
        a.set(code, { ...area, ...summaryOf(m[code], data.parentOf), excludedHere: out });
      }
    }
    members[level] = m;
    areas[level] = a;
  }

  const banks = data.banks.map((b) => {
    const r = ex.byBank.get(b.i);
    return r ? { ...b, deposits: b.deposits - r.deposits, branches: b.branches - r.offices, excluded: r } : b;
  });
  const parents = data.parents.map((p) => {
    const r = ex.byParent.get(p.i);
    return r ? { ...p, deposits: p.deposits - r.deposits, branches: p.branches - r.offices, excluded: r } : p;
  });

  // The nation: every bank's remaining offices
  const usFlat = [];
  banks.forEach((b) => { if (b.branches > 0) usFlat.push(b.i, b.deposits, b.branches); });
  const usOrder = [];
  for (let i = 0; i < usFlat.length; i += 3) usOrder.push([usFlat[i], usFlat[i + 1], usFlat[i + 2]]);
  usOrder.sort((x, y) => y[1] - x[1] || x[0] - y[0]);
  let exTotal = 0;
  for (const x of data.excluded) exTotal += x.deposits;
  const us = {
    ...data.us,
    ...summaryOf(usOrder.flat(), data.parentOf),
    excludedHere: { deposits: exTotal, offices: data.excluded.length },
  };

  const value = {
    ...data,
    banks,
    parents,
    bankById: new Map(banks.map((b) => [b.id, b])),
    parentById: new Map(parents.map((p) => [p.id, p])),
    us,
    areas,
    members,
    exclusions: ex,
    excluding: true,
  };
  adjusted.set(data, { sig, value });
  return value;
}

/**
 * Which of a market's institutions lost deposits to the exclusion there, at
 * the level ranked (bank or holding company): index -> { deposits, offices }.
 * The nation counts every excluded office.
 */
export function excludedIn(data, level, code, entity) {
  const ex = data?.exclusions;
  if (!ex) return null;
  if (level === 'us') return entity === 'bank' ? ex.byBank : ex.byParent;
  const byBank = ex.byLevel[level]?.get(code);
  if (!byBank || entity === 'bank') return byBank || null;
  const out = new Map();
  for (const [b, r] of byBank) {
    const p = data.parentOf[b];
    const cur = out.get(p) || { deposits: 0, offices: 0 };
    cur.deposits += r.deposits;
    cur.offices += r.offices;
    out.set(p, cur);
  }
  return out;
}

// ── Classes of institution ──────────────────────────────────────────────

const SAVINGS = new Set(['SB', 'SL', 'SA']);
const SPEC_OTHER = new Set([0, 7, 8, 9]);

/**
 * Each way of classing institutions, with its classes in a fixed order.
 * label: as a menu or legend reads it; phrase: within a sentence.
 */
export const SCHEMES = {
  cls: {
    label: 'Charter',
    classes: [
      { key: 'n', label: 'National banks', test: (a) => a.cls === 'N' },
      { key: 'sm', label: 'State banks, Fed members', phrase: 'state banks that are Fed members', test: (a) => a.cls === 'SM' },
      { key: 'nm', label: 'State banks, not Fed members', phrase: 'state banks that aren’t Fed members', test: (a) => a.cls === 'NM' },
      { key: 'sav', label: 'Savings institutions', test: (a) => SAVINGS.has(a.cls) },
      { key: 'oi', label: 'U.S. branches of foreign banks', test: (a) => a.cls === 'OI' },
    ],
  },
  size: {
    label: 'Size',
    classes: [
      { key: '0', label: 'Under $1 billion in assets', phrase: 'institutions with under $1 billion in assets', short: 'Under $1B', test: (a) => a.size === 0 },
      { key: '1', label: '$1–10 billion in assets', phrase: 'institutions with $1–10 billion in assets', short: '$1–10B', test: (a) => a.size === 1 },
      { key: '2', label: '$10–100 billion in assets', phrase: 'institutions with $10–100 billion in assets', short: '$10–100B', test: (a) => a.size === 2 },
      { key: '3', label: '$100 billion or more in assets', phrase: 'institutions with $100 billion or more in assets', short: '$100B+', test: (a) => a.size === 3 },
    ],
  },
  spec: {
    label: 'Specialization',
    classes: [
      { key: 'com', label: 'Commercial lenders', test: (a) => a.spec === 4 },
      { key: 'ag', label: 'Agricultural lenders', test: (a) => a.spec === 2 },
      { key: 'mtg', label: 'Mortgage lenders', test: (a) => a.spec === 5 },
      { key: 'con', label: 'Consumer and credit card lenders', test: (a) => a.spec === 3 || a.spec === 6 },
      { key: 'intl', label: 'International banks', test: (a) => a.spec === 1 },
      { key: 'oth', label: 'No specialty', phrase: 'institutions with no specialty', test: (a) => SPEC_OTHER.has(a.spec) },
    ],
  },
  denovo: {
    label: 'De novo',
    classes: [
      { key: 'y', label: 'De novo banks', test: (a) => a.denovo === 1 },
      { key: 'n', label: 'Established banks', test: (a) => a.denovo !== 1 },
    ],
  },
};

/** The schemes the filter offers, in order (de novo offers only "De novo banks"). */
export const FILTER_SCHEMES = ['cls', 'size', 'spec', 'denovo'];

/** "cls-n" (as the link carries it) -> { scheme, key, value, cls }, or null. */
export function parseFilter(value) {
  const m = /^([a-z]+)[-:]([a-z0-9]+)$/.exec(String(value || ''));
  const scheme = m?.[1];
  const cls = m && Object.hasOwn(SCHEMES, scheme) ? SCHEMES[scheme].classes.find((c) => c.key === m[2]) : null;
  return cls ? { scheme, key: cls.key, value: `${scheme}-${cls.key}`, cls } : null;
}

/** The class a filter or coloring reads, for a bank or holding company. */
export function attributesOf(entity, data) {
  if (entity.kind !== 'parent') return entity;
  const lead = data.banks[entity.children[0]];
  return { cls: lead?.cls, spec: lead?.spec, denovo: lead?.denovo, size: entity.size };
}

/**
 * For every bank or holding company: whether it passes a filter
 * (Uint8Array, by index).
 */
export function matchList(entities, data, filter) {
  const out = new Uint8Array(entities.length);
  entities.forEach((e, i) => { out[i] = filter.cls.test(attributesOf(e, data)) ? 1 : 0; });
  return out;
}

/** For every bank or holding company: its class in a scheme (index into classes). */
export function classList(entities, data, scheme) {
  const classes = SCHEMES[scheme].classes;
  const out = new Uint8Array(entities.length);
  entities.forEach((e, i) => {
    const a = attributesOf(e, data);
    const k = classes.findIndex((c) => c.test(a));
    out[i] = k < 0 ? classes.length - 1 : k;
  });
  return out;
}

/**
 * A market's deposits held by the institutions that pass a filter: their
 * combined deposits, share and number. flat is the market's bank triples;
 * match is by bank index, or by holding company index with parentOf.
 */
export function groupShare(flat, match, parentOf) {
  let total = 0;
  let deposits = 0;
  const who = new Set();
  for (let i = 0; i < flat.length; i += 3) {
    total += flat[i + 1];
    const k = parentOf ? parentOf[flat[i]] : flat[i];
    if (match[k]) { deposits += flat[i + 1]; who.add(k); }
  }
  return { deposits, share: total > 0 ? deposits / total : 0, n: who.size, total };
}
