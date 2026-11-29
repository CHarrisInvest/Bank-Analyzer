/**
 * The note on a bank page whose company was acquired or has left SEC's list
 * of listed companies, as one paragraph: shared by the app (BankDetail) and
 * the pre-rendered pages (scripts/prerender.mjs).
 *
 * Returns a list of parts, each a string or { text, to } for a link, or
 * null when there is nothing to say.
 *
 *   delisted   banks.json's `delisted` (or a sec-status record's fields):
 *              { since, exchange, form25, form15 }
 *   acquired   { date, name } from the crosswalk, or null
 *   acquirer   { path, label } of the acquirer's BankSift page, or null
 *   tickerNow  { ticker, path, label }: the listed filer SEC now gives this
 *              company's last ticker to, or null
 *   retired    true on a retired page, which no longer shows any figures
 *   noFilings  retired because it stopped filing 10-Qs and 10-Ks
 */
export const longDate = (iso) => new Date(`${iso}T12:00:00Z`)
  .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function listingNote({ delisted, acquired, acquirer, tickerNow = null, retired = false, noFilings = false }) {
  if (!delisted && !acquired && !noFilings) return null;
  const parts = [];
  if (acquired) {
    parts.push('Acquired by ');
    parts.push(acquirer ? { text: acquirer.label, to: acquirer.path } : acquired.name);
    parts.push(` on ${longDate(acquired.date)}.`);
  }
  if (delisted) {
    const where = delisted.exchange ? `on ${delisted.exchange}` : 'on an exchange';
    const forms = [
      delisted.form25 && `Form 25 filed ${longDate(delisted.form25)}`,
      delisted.form15 && `Form 15 filed ${longDate(delisted.form15)}`,
    ].filter(Boolean);
    parts.push(`${parts.length ? ' ' : ''}No longer listed ${where} since ${longDate(delisted.since)}` +
      `${forms.length ? ` (${forms.join('; ')})` : ''}.`);
  } else if (noFilings) {
    parts.push(`${parts.length ? ' ' : ''}No 10-Q or 10-K filed with the SEC in over eight months.`);
  }
  if (tickerNow) {
    parts.push(` The ticker ${tickerNow.ticker} now belongs to `);
    parts.push({ text: tickerNow.label, to: tickerNow.path });
    parts.push('.');
  }
  parts.push(retired
    ? ' BankSift covers listed banks that file with the SEC, so this page is no longer updated.'
    : ' The figures below are from its last SEC filings.');
  return parts;
}

/** The note as plain text (titles, descriptions, tests). */
export function listingNoteText(parts) {
  return parts ? parts.map((p) => (typeof p === 'string' ? p : p.text)).join('') : '';
}
