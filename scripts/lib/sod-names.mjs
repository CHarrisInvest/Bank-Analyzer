/**
 * Naming helpers for the Summary of Deposits build.
 *
 * The FDIC file carries bank names in their registered mixed case
 * ("JPMorgan Chase Bank, National Association") but holding company names
 * and cities in capitals ("JPMORGAN CHASE & CO.", "NEW YORK"). Capitals read
 * as shouting in a ranking table, so holding company names are re-cased using
 * the spelling the same words have in the bank names (which is how "JPMORGAN"
 * comes back as "JPMorgan" and "PNC" stays "PNC"), with plain rules as the
 * fallback.
 */

const FIXED = {
  INC: 'Inc', 'INC.': 'Inc.', CORP: 'Corp', 'CORP.': 'Corp.', CO: 'Co', 'CO.': 'Co.',
  LTD: 'Ltd', 'LTD.': 'Ltd.', LLC: 'LLC', LP: 'LP', LLP: 'LLP', MHC: 'MHC', ESOP: 'ESOP',
  USA: 'USA', 'U.S.': 'U.S.', US: 'US', II: 'II', III: 'III', IV: 'IV', 'N.A.': 'N.A.',
  NA: 'NA', 'S.A.': 'S.A.', SA: 'SA', 'AG': 'AG', 'NV': 'NV', 'PLC': 'plc', BHC: 'BHC',
  FSB: 'FSB', 'F.S.B.': 'F.S.B.', 'SSB': 'SSB', 'ESB': 'ESB', 'DBA': 'dba',
};
const MINOR = new Set(['OF', 'AND', 'THE', 'FOR', 'IN', 'AT', 'ON', 'DE', 'DEL', 'LA', 'BY']);

// Acronyms that contain a vowel, so the no-vowel rule below can't spot them.
const ACRONYMS = new Set([
  'BOK', 'BMO', 'CIBC', 'MUFG', 'BBVA', 'UBS', 'BNP', 'RBC', 'ICBC', 'OFG', 'UMB', 'BOH', 'NBT',
  'WSFS', 'TFS', 'ENB', 'PCB', 'ESL', 'OCB', 'BOA', 'BCB', 'ACNB', 'BRT', 'CIT', 'SVB', 'BOTJ', 'FCB',
  'ISB', 'USAA', 'UBT', 'MVB', 'FVCB', 'QNB', 'CCB', 'ANB', 'ONB', 'AIB', 'IBC', 'FB', 'BV',
]);

const WORD = /[A-Za-z][A-Za-z.']*/g;

// Abbreviations without vowels that are words, not acronyms.
const NOT_ACRONYMS = new Set(['MT', 'ST', 'FT', 'DR', 'JR', 'SR', 'MR', 'MRS', 'MS', 'LN', 'RD', 'PL', 'PK']);

// Brand spellings the rules can't infer.
const SPECIAL = { KEYCORP: 'KeyCorp', SOUTHSTATE: 'SouthState', BANKUNITED: 'BankUnited', FIRSTBANK: 'FirstBank' };

/**
 * Collect the mixed-case spellings of words from properly cased names.
 * @param {Iterable<string>} names
 * @returns {Map<string, string>} upper-case word -> preferred spelling
 */
export function buildCasingDictionary(names) {
  const counts = new Map();
  for (const name of names) {
    if (!name || name === name.toUpperCase()) continue; // all-caps names teach nothing
    for (const word of name.match(WORD) || []) {
      const key = word.toUpperCase();
      // Long all-caps words inside a mixed-case name are usually emphasis, not
      // acronyms; short ones (PNC, UMB, TD) are acronyms worth keeping.
      if (word === key && word.replace(/\./g, '').length > 4) continue;
      let variants = counts.get(key);
      if (!variants) counts.set(key, (variants = new Map()));
      variants.set(word, (variants.get(word) || 0) + 1);
    }
  }
  const dict = new Map();
  for (const [key, variants] of counts) {
    let best = null;
    let bestCount = -1;
    for (const [word, count] of variants) {
      if (count > bestCount) { best = word; bestCount = count; }
    }
    dict.set(key, best);
  }
  return dict;
}

function titleWord(word) {
  return word
    .split(/(-)/)
    .map((part) => {
      if (part === '-') return part;
      const lower = part.toLowerCase();
      // McLean, McAllen, McKinney
      if (/^mc[a-z]{2,}/.test(lower)) return `Mc${lower.charAt(2).toUpperCase()}${lower.slice(3)}`;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

/**
 * Re-case an all-caps name.
 * @param {string} name
 * @param {Map<string, string>} [dict]
 * @returns {string}
 */
export function recase(name, dict = new Map()) {
  if (!name) return '';
  let text = name.trim().replace(/\s+/g, ' ');
  if (text !== text.toUpperCase()) return text; // already mixed case

  // "PNC FINANCIAL SERVICES GROUP, INC., THE" -> "THE PNC FINANCIAL ..."
  const trailingThe = text.match(/^(.*?),?\s+THE$/);
  if (trailingThe) text = `THE ${trailingThe[1].replace(/,\s*$/, '')}`;

  let index = 0;
  return text.replace(WORD, (word) => {
    const first = index++ === 0;
    const key = word.toUpperCase();
    if (MINOR.has(key) && !first) return key.toLowerCase();
    if (FIXED[key]) return FIXED[key];
    if (ACRONYMS.has(key)) return key;
    if (SPECIAL[key]) return SPECIAL[key];
    const letters = key.replace(/[^A-Z]/g, '');
    if (letters.length > 1 && letters.length <= 4 && !/[AEIOUY]/.test(letters) && !NOT_ACRONYMS.has(letters)) {
      return key; // FNB, CNB, CSB
    }
    if (dict.has(key)) {
      const known = dict.get(key);
      if (/^Mc[a-z]/.test(known)) return titleWord(known); // the FDIC writes "Mclean"
      return first && known === known.toLowerCase() ? titleWord(known) : known;
    }
    return titleWord(word);
  });
}

/**
 * Normalise a company name for matching across sources
 * ("BANK OF AMERICA CORP /DE/" and "BANK OF AMERICA CORPORATION" agree).
 */
export function matchKey(name) {
  return String(name || '')
    .toUpperCase()
    .replace(/\/[A-Z]{2,4}\/?/g, ' ') // EDGAR state tags: /MD/, /NEW/, /MN
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['THE', 'INC', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LLC', 'INCORPORATED'].includes(w))
    .join(' ');
}

const STATE_ROWS = [
  ['01', 'AL', 'Alabama'], ['02', 'AK', 'Alaska'], ['04', 'AZ', 'Arizona'], ['05', 'AR', 'Arkansas'],
  ['06', 'CA', 'California'], ['08', 'CO', 'Colorado'], ['09', 'CT', 'Connecticut'], ['10', 'DE', 'Delaware'],
  ['11', 'DC', 'District of Columbia'], ['12', 'FL', 'Florida'], ['13', 'GA', 'Georgia'], ['15', 'HI', 'Hawaii'],
  ['16', 'ID', 'Idaho'], ['17', 'IL', 'Illinois'], ['18', 'IN', 'Indiana'], ['19', 'IA', 'Iowa'],
  ['20', 'KS', 'Kansas'], ['21', 'KY', 'Kentucky'], ['22', 'LA', 'Louisiana'], ['23', 'ME', 'Maine'],
  ['24', 'MD', 'Maryland'], ['25', 'MA', 'Massachusetts'], ['26', 'MI', 'Michigan'], ['27', 'MN', 'Minnesota'],
  ['28', 'MS', 'Mississippi'], ['29', 'MO', 'Missouri'], ['30', 'MT', 'Montana'], ['31', 'NE', 'Nebraska'],
  ['32', 'NV', 'Nevada'], ['33', 'NH', 'New Hampshire'], ['34', 'NJ', 'New Jersey'], ['35', 'NM', 'New Mexico'],
  ['36', 'NY', 'New York'], ['37', 'NC', 'North Carolina'], ['38', 'ND', 'North Dakota'], ['39', 'OH', 'Ohio'],
  ['40', 'OK', 'Oklahoma'], ['41', 'OR', 'Oregon'], ['42', 'PA', 'Pennsylvania'], ['44', 'RI', 'Rhode Island'],
  ['45', 'SC', 'South Carolina'], ['46', 'SD', 'South Dakota'], ['47', 'TN', 'Tennessee'], ['48', 'TX', 'Texas'],
  ['49', 'UT', 'Utah'], ['50', 'VT', 'Vermont'], ['51', 'VA', 'Virginia'], ['53', 'WA', 'Washington'],
  ['54', 'WV', 'West Virginia'], ['55', 'WI', 'Wisconsin'], ['56', 'WY', 'Wyoming'],
  ['60', 'AS', 'American Samoa'], ['64', 'FM', 'Micronesia'], ['66', 'GU', 'Guam'],
  ['68', 'MH', 'Marshall Islands'], ['69', 'MP', 'Northern Mariana Islands'], ['70', 'PW', 'Palau'],
  ['72', 'PR', 'Puerto Rico'], ['78', 'VI', 'U.S. Virgin Islands'],
];

/** State and territory FIPS -> { abbr, name }. */
export const STATES = new Map(STATE_ROWS.map(([fips, abbr, name]) => [fips, { abbr, name }]));

/**
 * Display name for a county or county equivalent, e.g. "Cook County, IL",
 * "Orleans Parish, LA", "Richmond (city), VA", "Capitol Planning Region, CT".
 */
export function countyDisplayName(fips, baseName) {
  const st = fips.slice(0, 2);
  const code = Number(fips.slice(2));
  const abbr = STATES.get(st)?.abbr || '';
  let name = baseName;
  if (st === '11' || ['60', '64', '66', '68', '69', '70', '78'].includes(st) || st === '02') {
    // DC, territories and Alaska boroughs/census areas: the bare name reads best
  } else if (st === '22') name = `${baseName} Parish`;
  else if (st === '72') name = `${baseName} Municipio`;
  else if (st === '09' && code >= 100) name = `${baseName} Planning Region`;
  else if (code >= 500 && ['24', '29', '32', '51'].includes(st)) {
    name = /city$/i.test(baseName) ? baseName : `${baseName} (city)`;
  } else name = `${baseName} County`;
  return st === '11' ? name : `${name}, ${abbr}`;
}

/**
 * Whether an SEC filer's name and the FDIC's name for its holder are the
 * same company's name, written two ways ("FNB CORP/PA/" and "F.N.B.
 * Corporation", "US BANCORP DE" and "U.S. Bancorp"), rather than two names
 * ("HILLTOP HOLDINGS INC." and "Diamond HTH Stock Company GP, LLC").
 */
export function sameCompanyName(a, b) {
  const compact = (s) => matchKey(s).replace(/ /g, '');
  const x = compact(a);
  const y = compact(b);
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x));
}

/**
 * An SEC filer's name for display: EDGAR's trailing state tag dropped
 * ("FNB CORP/PA/", "BROADWAY FINANCIAL CORP DE"), then re-cased.
 */
export function secDisplayName(name, dict) {
  const text = String(name || '').trim()
    .replace(/\s*\/[A-Z]{2,4}\/?\s*$/, '')
    .replace(/\s+([A-Z]{2}|N Y)$/, (m, st) => (st === 'N Y' || [...STATES.values()].some((x) => x.abbr === st) ? '' : m));
  return recase(text, dict);
}
