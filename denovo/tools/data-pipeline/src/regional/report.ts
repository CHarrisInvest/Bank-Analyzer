import { IMPUTATION_LEVELS } from '@denovo/data-schema';
import type { GeoContext } from '../geo/context';
import type { Quantiles, RegionalAssets } from './build';
import type { RegionalConfig } from './config';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const points = (value: number, digits = 2): string => `${(value * 100).toFixed(digits)}`;
const pct = (value: number, digits = 1): string => `${(value * 100).toFixed(digits)}%`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Dev-only validation report for the regional stage. */
export function renderRegionalReport(assets: RegionalAssets, geo: Pick<GeoContext, 'geoIndex' | 'states'>, config: RegionalConfig): string {
  const s = assets.summary;
  const countyName = (index: number) => {
    const county = geo.geoIndex.counties[index];
    return county ? `${county.name}, ${geo.states.states[county.state]?.abbr ?? ''}` : String(index);
  };
  const spread = (q: Quantiles, show: (value: number) => string) => [show(q.min), show(q.p10), show(q.median), show(q.p90), show(q.max)];
  const variables = s.variables
    .map((v) => {
      const unit = v.form === 'level' ? 'points of rate' : 'points of growth a year';
      const half = (rho: number) => (rho > 0 && rho < 1 ? `${(Math.log(0.5) / Math.log(rho)).toFixed(0)} months` : rho >= 1 ? 'never' : 'at once');
      return `
<h2>${esc(v.label)}</h2>
<p>Fitted on ${v.years.length} years, ${v.years[0]} to ${v.years.at(-1)}, ${v.form === 'level' ? 'as the rate itself' : 'as yearly growth'}. The national figure averaged ${pct(v.nationalMean, 2)} over those years.
Before rescaling, the counties' weighted average response to the national figure was ${v.beforeRescaling.beta.toFixed(3)} (rescaled to 1) and their weighted intercept ${points(v.beforeRescaling.alpha)} points (removed).
${v.clamped.beta} responses and ${v.clamped.gap} average gaps were held at the limits in config.</p>
<div class="pair"><div>
<h3>Where each county's estimate comes from</h3>
${table(['Source', 'Counties'], IMPUTATION_LEVELS.map((level, l) => [level === 'reported' ? 'own history, pulled toward its area' : level === 'split' ? 'own history (a divided area), pulled toward its area' : level === 'metro' ? 'its metro or micro area' : level, v.levels[l] ?? 0]).filter((row) => row[1] !== 0))}
</div><div>
<h3>Spread across counties</h3>
${table(['Figure', 'Lowest', '10th pct', 'Median', '90th pct', 'Highest'], [
  ['Response to the national figure', ...spread(v.beta, (x) => x.toFixed(2))],
  [`Average gap to the nation, ${unit}`, ...spread(v.gap, (x) => points(x))],
  [`Unexplained part, yearly standard deviation, ${unit}`, ...spread(v.sd, (x) => points(x))],
  ['Weight on the county\'s own history', ...spread(v.ownWeight, (x) => x.toFixed(2))],
])}
</div></div>
<h3>How far true values spread around their priors (standard deviation)</h3>
${table(['Level', 'Average level', 'Response'], v.spread.map((entry) => [entry.level === 'state' ? 'states around the nation' : entry.level === 'area' ? 'areas around their state' : 'counties around their area', points(entry.center), entry.beta.toFixed(3)]))}
<h3>The unexplained part</h3>
<p>${pct(v.areaShare, 0)} of it is shared by the counties of an area. From one year to the next it correlates ${v.yearlyCorrelation.area.toFixed(2)} for the shared part and ${v.yearlyCorrelation.county.toFixed(2)} for a county's own,
which a monthly term gives when it carries over ${v.persistence.area.toFixed(3)} and ${v.persistence.county.toFixed(3)} a month (half gone in ${half(v.persistence.area)} and ${half(v.persistence.county)}).
${v.countyKind === 'deviation' ? "A county's own part reverses from year to year, so it is carried as a passing departure of the level from its path, not as a change in growth." : ''}</p>
<div class="pair"><div>
<h3>Strongest response</h3>
${table(['County', 'Response', 'Own weight'], v.highestBeta.map((row) => [countyName(row.county), row.beta.toFixed(2), row.weight.toFixed(2)]))}
</div><div>
<h3>Weakest response</h3>
${table(['County', 'Response', 'Own weight'], v.lowestBeta.map((row) => [countyName(row.county), row.beta.toFixed(2), row.weight.toFixed(2)]))}
</div></div>
<h3>What a sector's driver adds</h3>
<p>For a county with all of its output in the sector, the effect of a one-standard-deviation rise in the driver's yearly change, in ${unit}. Estimated across counties each year, then against the driver over the years. These are the starting point for the engine's sector sensitivities, which are set in <code>packages/config/data/macro/regional.json</code>; nothing here is read by the game.</p>
${table(['Sector', 'Driver', 'Driver, yearly change: mean', 'standard deviation', 'Effect', 'Standard error', 'Ratio', 'Years'], v.sensitivities.map((row) => [row.sector, row.driver, pct(row.driverMean), pct(row.driverSd), points(row.estimate), points(row.standardError), (row.estimate / row.standardError).toFixed(1), row.years]))}`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Regional economy and hazards validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:16px;margin-top:32px;border-top:1px solid #e3e7ec;padding-top:16px} h3{font-size:14px;margin:18px 0 4px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .warn{background:#fff4e0;padding:8px 12px;border-left:3px solid #c9862b}
.pair{display:flex;gap:40px;flex-wrap:wrap} p{max-width:90ch}
</style></head><body>
<h1>Regional economy and hazards validation</h1>
<p>${s.counties} markets as of ${esc(s.asOf)}, in ${s.areas.cbsa} metro and micro areas and ${s.areas.restOfState} rest-of-state areas (${s.areas.withSeveralCounties} areas have more than one county).
Each county's figure is fitted to the nation's, then pulled toward its area's, the area's toward its state's and the state's toward the nation's, by how noisy each estimate is.</p>
${table(['File', 'Columns', 'Bytes', 'Gzipped'], s.files.map((file) => [file.file, file.columns || '', file.bytes.toLocaleString('en-US'), file.gzipBytes.toLocaleString('en-US')]))}
<h3>Starting unemployment</h3>
<p>National rate at the data date ${pct(s.start.unemploymentNational, 2)}; the counties' starting rates, weighted by labor force, average ${pct(s.start.unemploymentWeighted, 2)}. ${s.start.smoothed} counties start from their smoothed monthly rates.</p>
${variables}

<h2>Sector shares of output</h2>
${table(['Sector', 'Share of national output', 'Driver', 'Counties of 10,000 people or more with the largest share'], s.sectors.map((sector) => [sector.label, pct(sector.nationalShare), config.sectors.find((entry) => entry.id === sector.id)?.driver ?? 'none: treated as steady', sector.highest.map((row) => `${countyName(row.county)} ${pct(row.share, 0)}`).join('; ')]))}

<h2>Hazards</h2>
<p>Events a year are of any size, as the risk index counts them. ${s.lossRatesCapped} loss rates were held at the ceiling of ${pct(config.hazards.highestLossRate, 0)} of building value a year.</p>
${table(['Hazard', 'Counties where it occurs', 'Events a year, all counties'], s.hazards.map((hazard) => [hazard.label, hazard.counties, hazard.eventsPerYear.toFixed(0)]))}
<h3>Seasons (share of a year's events by month)</h3>
${table(['Hazard', 'Season', 'Counties', ...MONTHS], s.hazards.flatMap((hazard) => hazard.seasons.map((season) => [hazard.id, season.label, season.counties, ...season.months.map((share) => (share === 0 ? '' : pct(share, 0)))])))}
<h3>Freely associated states</h3>
<p class="warn">The risk index does not cover these markets. Every figure below is a rough one entered by hand in <code>tools/data-pipeline/config/regional.json</code>, for the owner to replace. A hazard not listed does not occur.</p>
${table(['Market', 'Hazards (events a year, yearly loss as a share of building value)', 'Basis'], s.freelyAssociated.map((row) => [countyName(row.county), row.hazards.map((hazard) => `${hazard.id} ${hazard.perYear} (${pct(hazard.lossRate, 2)})`).join('; '), row.basis]))}

<h2>Figures that rest on judgment</h2>
${table(['What', 'Basis'], s.assumptions.map((row) => [row.what, row.basis]))}
</body></html>
`;
}
