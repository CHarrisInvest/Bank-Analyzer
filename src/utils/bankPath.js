/**
 * Canonical URL segment for a bank.
 *
 * Most banks are addressed by ticker, but nine live filers have none -- HSBC
 * USA and Santander Holdings USA among them, because their common stock is not
 * separately listed. Building the link from the ticker alone sent those to
 * /bank/undefined: the screener listed them and the row went nowhere.
 *
 * Falls back to the CIK, zero-padded the way the data files are named so the
 * URL, the JSON filename and the prerendered page all agree.
 */
export function bankPath(bank) {
  if (!bank) return '';
  // A delisted filer whose ticker a listed one now has (tickerTakenBy, set
  // by scripts/lib/sec-tickers.cjs) gives the address up and keeps its CIK
  if (bank.ticker && !bank.tickerTakenBy) return bank.ticker;
  return bank.cik || '';
}

/**
 * Match a URL segment against a bank.
 *
 * Accepts the ticker, the padded CIK and the unpadded CIK. The unpadded form
 * only ever appears in old external links; the padded form is what this app
 * now emits, and the previous lookup stripped leading zeros before comparing,
 * so it recognised the old shape and not its own.
 */
export function matchesBank(bank, segment) {
  if (!bank || !segment) return false;
  const seg = String(segment).trim();
  if (bank.ticker && !bank.tickerTakenBy && bank.ticker.toUpperCase() === seg.toUpperCase()) return true;
  if (!bank.cik) return false;
  const padded = String(bank.cik);
  return seg === padded || seg.replace(/^0+/, '') === padded.replace(/^0+/, '');
}

/**
 * The bank a URL segment names: by current ticker or CIK first, then by a
 * ticker it used to have (banks.json's formerTickers, from SEC's list), so a
 * ticker SEC has since given to another company finds that company.
 */
export function findBank(banks, segment) {
  if (!banks || !segment) return undefined;
  const direct = banks.find((b) => matchesBank(b, segment));
  if (direct) return direct;
  const seg = String(segment).trim().toUpperCase();
  return banks.find((b) => b.formerTickers?.some((t) => t.toUpperCase() === seg));
}

/** A ticker-keyed lookup (bank-keywords.json) by the current ticker, then former ones. */
export function byAnyTicker(table, bank) {
  if (!table || !bank) return undefined;
  for (const t of [bank.ticker, ...(bank.formerTickers || [])]) {
    if (t && table[t]) return table[t];
  }
  return undefined;
}

/** The retired record a URL segment (ticker, former ticker or CIK) names, with its cik, or null. */
export function findRetired(status, segment) {
  if (!status?.filers || !segment) return null;
  const seg = String(segment).trim().toUpperCase();
  const digits = /^\d+$/.test(seg) ? seg.padStart(10, '0') : null;
  const all = Object.entries(status.filers).filter(([, r]) => r.retired);
  const hit = all.find(([cik, r]) => cik === digits || (r.ticker && r.ticker.toUpperCase() === seg))
    || all.find(([, r]) => r.formerTickers?.some((t) => t.toUpperCase() === seg));
  return hit ? { cik: hit[0], ...hit[1] } : null;
}
