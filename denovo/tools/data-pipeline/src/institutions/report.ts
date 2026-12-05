import type { GeoContext } from '../geo/context';
import type { InstitutionAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

/**
 * Dev-only validation report for the institutions stage. It shows real names beside fictional
 * ones for review, so it must never be shipped (it is written under reports/, which is not).
 */
export function renderInstitutionsReport(assets: InstitutionAssets, geo: GeoContext): string {
  const s = assets.summary;
  const countyName = (fips: string) => {
    const county = geo.geoIndex.counties.find((c) => c.fips === fips);
    return county ? `${fips} ${county.name}` : fips;
  };
  const bank = (id: number) => assets.banks.banks[id]?.name ?? String(id);
  const hc = (id: number) => assets.holdingCompanies.holdingCompanies[id]?.name ?? String(id);
  const facts: [string, string][] = [
    ['Banks', String(s.banks)],
    ['Holding companies', `${s.holdingCompanies} (${Object.entries(s.hcTypes).map(([k, v]) => `${v} ${k}`).join(', ')})`],
    ['Banks with no holding company', String(s.banksWithoutHc)],
    ['Offices', String(s.branches)],
    ['Total deposits', `$${(s.totalDeposits / 1e12).toFixed(3)} trillion`],
    ['Counties with an office', String(s.countiesWithOffice)],
    ['Established date from FDIC file / from main office', `${s.established.fromFdic} / ${s.established.fromMainOffice}`],
    ['Offices whose metro status agrees with the delineation file', String(s.metroCheck.agree)],
    ['Holding company is top controlling parent in NIC', String(s.hcStructure.agree)],
  ];
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Institutions validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1200px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
.none{color:#6b7b8d} .warn{background:#fff4e0;padding:8px 12px;border-left:3px solid #c9862b}
</style></head><body>
<h1>Institutions validation</h1>
<p class="warn">Contains real institution names for review. Not a shipped asset.</p>
<h2>Counts</h2>
${table(['', ''], facts)}
<h2>Names</h2>
${table(['How the name was chosen', 'Count'], Object.entries(s.names.counts))}
<h2>Names not used exactly as supplied (${s.names.review.length})</h2>
<p>To choose a name yourself, add a row to <code>data/raw/names/overrides.csv</code> (columns <code>type</code> = bank or hc, <code>ref_id</code> = CERT or RSSD, <code>fake_name</code>).</p>
${table(
  ['Type', 'Real name', 'Supplied name', 'Shipped name', 'Reason'],
  s.names.review.map((r) => [r.kind === 'bank' ? 'Bank' : 'Holding company', r.realName, r.supplied ?? '', r.name, r.source]),
)}
<h2>Listing</h2>
${s.listing.supplied ? '' : '<p class="warn">No listing snapshot in data/raw/market/: every institution is marked private. Run <code>pnpm data:snapshot-listing</code>.</p>'}
${table(['Holding companies', 'Count'], Object.entries(s.listing.holdingCompanies))}
${table(['Banks (own shares)', 'Count'], Object.entries(s.listing.banks))}
<p>Listing rows with no exchange: ${s.listing.noExchange}. Rows matching no institution in the Summary of Deposits (SEC CIK): ${esc(s.listing.unmatched.join(', ') || 'none')}.</p>
<h2>County remaps (${s.countyRemaps.length})</h2>
${table(['Office', 'County code in file', 'Assigned county', 'Method'], s.countyRemaps.map((r) => [r.uninum, r.from, countyName(r.to), r.method]))}
<h2>Offices drawn at the county centroid (${s.centroidPlacements.length})</h2>
<p>Coordinates missing, or farther from the county than its size allows. The county assignment is unchanged.</p>
${table(['Office', 'County', 'Miles from centroid'], s.centroidPlacements.map((r) => [r.uninum, countyName(r.county), r.miles ?? 'no coordinates']))}
<h2>Banks whose office deposits differ from the bank total by more than rounding (${s.depositMismatches.length})</h2>
<p>A further ${s.roundingDifferences} banks differ only by rounding ($1 thousand per office). Bank deposits in the game are the sum of offices.</p>
${table(['Bank', 'Sum of offices ($000)', 'Reported ($000)'], s.depositMismatches.map((r) => [bank(r.instId), r.offices, r.reported]))}
<h2>Banks with no institution total in the file (${s.noReportedTotal.length})</h2>
<p>Deposits are taken as the sum of their offices; assets are left at zero until the call report stage.</p>
${table(['Bank'], s.noReportedTotal.map((id) => [bank(id)]))}
<h2>Counties whose metro status differs from the delineation file (${s.metroCheck.disagree.length})</h2>
${table(['County', 'Summary of Deposits', 'Delineation file', 'Offices'], s.metroCheck.disagree.map((r) => [countyName(r.county), r.sod, r.delineation, r.offices]))}
<h2>Holding company structure against NIC</h2>
<p>The Summary of Deposits holding company is used as given. These are the cases where NIC, as of the data date, shows something else.</p>
<h3>NIC shows a controlling parent above the holding company (${s.hcStructure.notTopTier.length})</h3>
${table(['Bank', 'Holding company'], s.hcStructure.notTopTier.map((r) => [bank(r.bank), hc(r.hc)]))}
<h3>NIC control chain does not reach the holding company (${s.hcStructure.notAncestor.length})</h3>
${table(['Bank', 'Holding company'], s.hcStructure.notAncestor.map((r) => [bank(r.bank), hc(r.hc)]))}
<h3>Holding companies absent from NIC (${s.hcStructure.missingFromNic.length})</h3>
${table(['Holding company'], s.hcStructure.missingFromNic.map((id) => [hc(id)]))}
</body></html>
`;
}
