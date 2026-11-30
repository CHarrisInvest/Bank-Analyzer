/**
 * Classes of institution on the deposit map (charter, size, specialization,
 * de novo), for filtering the tables and branches and for coloring branch
 * dots, all from data already in the FDIC file. A bank is classed by its own
 * figures; a holding company by its largest bank, except for size, which is
 * its insured banks' combined assets. No imports beyond the market
 * arithmetic, so the unit tests run it under plain Node.
 */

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
