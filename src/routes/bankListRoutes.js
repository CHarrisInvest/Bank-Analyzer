/**
 * Which pages need the bank list (public/data/banks.json) to show anything:
 * bank search, the screener and the bank pages. Every other page (the
 * deposit map, FAQs, metrics, insights, valuations, the glossary, the home
 * page) shows its content without it, so it neither waits for the list nor
 * downloads it ahead of what it shows. No imports, so the unit tests run it
 * under plain Node.
 */

/**
 * @param {string} pathname - route path, without the site's base
 * @returns {boolean}
 */
export function needsBankList(pathname) {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  return path === '/search' || path === '/screener' || path === '/bank' || path.startsWith('/bank/');
}
