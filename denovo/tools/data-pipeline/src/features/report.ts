import { IMPUTATION_LEVELS, type FeatureUnit } from '@denovo/data-schema';
import type { GeoContext } from '../geo/context';
import type { CountyFeatureAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');

export function formatFeature(value: number, unit: FeatureUnit): string {
  if (unit === 'dollars') {
    const size = Math.abs(value);
    if (size >= 1e12) return `$${(value / 1e12).toFixed(2)} trillion`;
    if (size >= 1e9) return `$${(value / 1e9).toFixed(2)} billion`;
    return `$${whole(value)}`;
  }
  if (unit === 'share' || unit === 'rate') return `${(value * 100).toFixed(1)}%`;
  if (unit === 'count') return whole(value);
  return value.toFixed(2);
}

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(0)} KB`;

/** Dev-only validation report for the county features stage. */
export function renderCountyFeaturesReport(assets: CountyFeatureAssets, geo: Pick<GeoContext, 'geoIndex' | 'states'>): string {
  const s = assets.summary;
  const countyName = (index: number) => {
    const county = geo.geoIndex.counties[index];
    return county ? `${county.name}, ${geo.states.states[county.state]?.abbr ?? ''}` : String(index);
  };
  const codes = (list: string[]) => (list.length === 0 ? 'none' : `${list.slice(0, 30).join(' ')}${list.length > 30 ? ` and ${list.length - 30} more` : ''}`);
  const labelOf = new Map(assets.meta.features.columns.map((column) => [column.name, column.label]));
  const seriesOf = new Map(assets.meta.history.series.map((series) => [series.flag, series]));
  const coverageRows = (which: 'features' | 'history') => s.coverage.filter((entry) => entry.table === which).map((entry) => {
    const series = which === 'history' ? seriesOf.get(entry.flag) : undefined;
    const what = series
      ? `${series.label}, ${series.periods[0] ?? ''} to ${series.periods.at(-1) ?? ''} (${series.frequency})`
      : entry.columns.length === 1
        ? (labelOf.get(entry.columns[0] ?? '') ?? entry.flag)
        : `${entry.columns.length} columns: ${entry.columns.slice(0, 3).join(', ')}${entry.columns.length > 3 ? ', ...' : ''}`;
    return [what, ...entry.levels];
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>County features validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px} h3{font-size:14px;margin:18px 0 4px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .warn{background:#fff4e0;padding:8px 12px;border-left:3px solid #c9862b}
.pair{display:flex;gap:40px;flex-wrap:wrap}
</style></head><body>
<h1>County features validation</h1>
<p>${s.counties} markets. Labor-market snapshot: ${esc(s.asOf)}.</p>
<h2>Files</h2>
${table(['File', 'Columns', 'Size', 'Gzipped'], s.files.map((f) => [f.file, f.columns, kb(f.bytes), kb(f.gzipBytes)]))}
<h2>Sources matched to the county index</h2>
<p>"Counties covered" counts the markets of the game for which the file has a value. Codes not in the game are old county definitions, statewide rows or areas the game does not model.</p>
${table(
  ['Source', 'Period', 'County rows in file', 'Counties covered', 'Codes in the file that are not counties of the game'],
  s.joins.map((j) => [j.title, j.period, j.rows, j.matched, `${j.unmatched.length}: ${codes(j.unmatched)}`]),
)}
<h3>Where population comes from</h3>
${table(['Source', 'Markets'], Object.entries(s.populationSources))}
<h2>Figures that rest on an assumption in the pipeline config</h2>
<p class="warn">No supplied file covers these. Replace the figures in <code>denovo/tools/data-pipeline/config/county-features.json</code> if you have better ones.</p>
${table(['Assumption', 'Basis', 'Markets affected'], s.assumptions.map((a) => [a.what, a.basis, a.counties]))}
<h2>National totals</h2>
${table(['Measure', 'Sum of all markets'], s.totals.map((t) => [t.label, formatFeature(t.value, t.unit)]))}
<h3>Counties against the published state totals (50 states and DC)</h3>
${table(['Measure', 'Sum of counties with a published value', 'Sum of state lines', 'Gap'], s.nationalChecks.map((c) => [c.label, formatFeature(c.counties, 'dollars'), formatFeature(c.published, 'dollars'), `${(c.gap * 100).toFixed(3)}%`]))}
<h3>BEA combined areas, divided among their counties by population</h3>
${table(['Area code', 'Counties', 'Population in BEA file', 'Population of the counties'], s.combinedAreas.map((a) => [a.code, a.members.join(' '), whole(a.published), whole(a.counties)]))}
<h3>GDP by sector</h3>
<p>${whole(s.gdpCellsEstimated)} of ${whole(s.gdpCells)} county-by-sector values are withheld by BEA. Each is estimated by dividing the county's undisclosed remainder among its withheld sectors in proportion to their size in the state, so sectors always add to the county total.</p>
<h2>How each value was obtained (markets at each level)</h2>
<p>reported = published for the county; split = published for a combined area and divided by population; metro, state, national = estimated from the counties of the same metro or micro area, state or nation; assumed = rests on a config figure.</p>
<h3>Current values (county-features.bin)</h3>
${table(['Feature', ...IMPUTATION_LEVELS], coverageRows('features'))}
<h3>History (county-history.bin)</h3>
<p>A series counts at its weakest level: one estimated year puts the whole series in that column.</p>
${table(['Series', ...IMPUTATION_LEVELS], coverageRows('history'))}
<h2>Highest and lowest</h2>
<p>Markets with no residents are left out.</p>
${s.extremes
  .map(
    (e) => `<h3>${esc(e.label)}</h3><div class="pair">
${table(['Highest', ''], e.top.map((r) => [countyName(r.county), formatFeature(r.value, e.unit)]))}
${table(['Lowest', ''], e.bottom.map((r) => [countyName(r.county), formatFeature(r.value, e.unit)]))}</div>`,
  )
  .join('\n')}
</body></html>
`;
}
