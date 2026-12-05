/**
 * The deposit map page's title and description, for the pre-rendered page
 * (scripts/prerender.mjs) and the running one (src/pages/DepositMap.jsx), so
 * the two say the same thing: the page's tags don't change once its code
 * runs. No imports, so the build script and the unit tests run it under
 * plain Node.
 */

/**
 * The page's title, without the site's name.
 * @param {number | null} [year] - the survey year shown
 */
export function depositMapTitle(year) {
  return `Bank Deposit Market Share Map ${year ? `${year} ` : ''}by State, Metro Area and County`;
}

/**
 * The page's description.
 * @param {number | null} [year] - the survey year shown
 * @param {number | null} [banks] - how many institutions that survey covers
 */
export function depositMapDescription(year, banks) {
  const survey = `the FDIC Summary of Deposits${year ? ` as of June 30, ${year}` : ''}`;
  const count = banks ? `${banks.toLocaleString('en-US')} ` : '';
  return `Interactive map of bank deposit market share from ${survey}. Rank ${count}banks and their holding companies `
    + 'by deposits, share and offices in every state, metro area, county and U.S. territory.';
}
