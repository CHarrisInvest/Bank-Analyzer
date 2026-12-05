import type { MacroUnit } from '@denovo/data-schema';
import { dollars } from '../deposits/report';
import type { MacroAssets } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const pct = (value: number, digits = 2): string => `${(value * 100).toFixed(digits)}%`;

/** A value in the way its unit is read. */
export function formatValue(value: number | null, unit: MacroUnit): string {
  if (value === null) return '';
  if (unit === 'rate') return pct(value);
  if (unit === 'share') return pct(value, 1);
  if (unit === 'dollars') return dollars(value);
  if (unit === 'count') return whole(value);
  if (unit === 'flag') return value === 1 ? 'yes' : 'no';
  return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const REGIME_LABELS: Record<string, string> = {
  expansion_early: 'Early expansion',
  expansion_mid: 'Mid expansion',
  expansion_late: 'Late expansion',
  recession: 'Recession',
  recovery: 'Recovery',
};

/** Dev-only validation report for the macro stage. */
export function renderMacroReport(assets: MacroAssets): string {
  const s = assets.summary;
  const r = s.regime;
  const i = r.indicators;
  const { equity, cre, bbb } = s.splices;
  const carried = (quarters: { quarter: string; value: number }[], unit: MacroUnit) =>
    quarters.map((entry) => `${entry.quarter}: ${formatValue(entry.value, unit)}`).join('; ') || 'none needed';
  const equityNote =
    equity.quarters.length === 0
      ? ''
      : equity.method === 'chained'
        ? `<p>Carried on by the growth of the index in ${esc(equity.chainFile)}.</p>`
        : `<p class="fail">These quarters are the Federal Reserve's baseline scenario, written in early 2026, not market data. No supplied file has an equity index after ${esc(equity.lastReported)}.
To replace them, put the FRED series SP500 at ${esc(equity.chainFile)} and rebuild.</p>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Macro history and initial state validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .fail{color:#b3261e;font-weight:600}
</style></head><body>
<h1>Macro history and initial state validation</h1>
<p>${whole(s.series.length)} national series, one row a month from ${esc(s.start)} to ${esc(s.end)} (${whole(s.rows)} rows). Rates are decimals per year in the files and shown here as percentages.</p>

<h2>Checks</h2>
${table(['Check', 'Result', 'Required', ''], s.gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'pass' : 'FAIL']))}
<p>The gaps compare quarterly figures rebuilt from the monthly series with the stress test history file's own, from ${s.crossCheckSinceYear} on. They catch a wrong unit or a wrong series, not revisions.</p>
${table(['Variable', 'Rebuilt as', 'Quarters', 'Typical gap, points', 'Largest gap, points', 'Allowed'], s.crossChecks.map((check) => [
    check.label, check.kind === 'average' ? 'average of the quarter' : 'annualized growth of the quarter average', check.quarters, check.medianGap.toFixed(3), check.maxGap.toFixed(3), check.tolerance,
  ]))}

<h2>Files</h2>
${table(['File', 'Size', 'Gzipped'], s.files.map((file) => [file.file, `${whole(file.bytes / 1024)} KB`, `${whole(file.gzipBytes / 1024)} KB`]))}

<h2>Where the cycle stands at ${esc(s.end)}</h2>
<p><strong>${esc(REGIME_LABELS[r.state] ?? r.state)}</strong>. The last recession ran from the month after ${esc(r.lastPeak)} ${r.lastTrough ? `to ${esc(r.lastTrough)}` : 'and has not ended'};
${r.inRecession ? `it is ${r.ageMonths} months old` : `the expansion is ${r.ageMonths} months old`}.</p>
${table(['Reading', 'Value'], [
    ['Unemployment, 3-month average, above its low of the previous 12 months', `${(i.unemploymentRise * 100).toFixed(2)} points`],
    ['10-year Treasury yield less 3-month bill rate', `${(i.termSpread * 100).toFixed(2)} points`],
    [`Months of the last ${i.curveInversionWindowMonths} with that spread below zero`, i.curveInversionMonths],
    ['Federal funds rate less inflation over 12 months', `${(i.realPolicyRate * 100).toFixed(2)} points`],
    ['Oil price, change over 12 months', pct(i.oilPriceChange12m, 1)],
    ['Equity index against its high', pct(i.equityDrawdown, 1)],
    [`Bank credit over GDP, against its ${i.creditToGdpGapYears}-year average`, `${(i.creditToGdpGap * 100).toFixed(1)} points`],
  ])}

<h2>Series carried past the end of the stress test history</h2>
<p><strong>Equity index</strong> (reported to ${esc(equity.lastReported)}): ${esc(carried(equity.quarters, 'index'))}.</p>
${equityNote}
<p><strong>Commercial real estate price index</strong> (reported to ${esc(cre.lastReported)}), by the change from a year earlier in the FRED series: ${esc(carried(cre.quarters, 'index'))}.</p>
<p><strong>10-year BBB yield</strong> (reported to ${esc(bbb.lastReported)}), from the bond index yield plus ${pct(bbb.gap)}, the average gap over the ${bbb.overlapQuarters} quarters both cover: ${esc(carried(bbb.quarters, 'rate'))}.</p>

<h2>Every series</h2>
<p>Quarterly series hold the quarter's value in each of its months.</p>
${table(['Series', 'Column', 'At the start', 'A year earlier', 'History from', 'To', 'Notes', 'Source'], s.series.map((series) => [
    series.label, series.name, formatValue(series.value, series.unit), formatValue(series.yearEarlier, series.unit), series.first, series.last,
    [series.frequency === 'quarterly' ? 'quarterly' : '', series.estimated ? 'latest quarters estimated' : '', series.filled.length > 0 ? `blank in the file, filled in: ${series.filled.join(', ')}` : '']
      .filter((note) => note !== '')
      .join('; '),
    series.source,
  ]))}

<h2>Optional files not supplied</h2>
${table(['Series', 'File'], s.skipped.map((entry) => [entry.id, entry.file]))}

<h2>Variables of the macro design with no supplied series</h2>
${s.notSupplied.length === 0 ? '<p class="none">None.</p>' : `<ul>${s.notSupplied.map((entry) => `<li>${esc(entry)}</li>`).join('')}</ul>`}

<h2>Severely adverse scenario</h2>
<p>From ${esc(s.severelyAdverse.jumpOff)} over ${s.severelyAdverse.quarters} quarters. The baseline and severely adverse paths are in macro/scenarios.json for calibrating recession severity.</p>
${table(['Measure', 'Scenario'], [
    ['Unemployment at its highest', `${pct(s.severelyAdverse.peakUnemployment, 1)} (up ${(s.severelyAdverse.unemploymentRise * 100).toFixed(1)} points)`],
    ['Real GDP, start to lowest', pct(s.severelyAdverse.realGdpPeakToTrough, 1)],
    ['House prices, start to lowest', pct(s.severelyAdverse.housePrices, 1)],
    ['Commercial real estate prices, start to lowest', pct(s.severelyAdverse.crePrices, 1)],
    ['Equity prices, start to lowest', pct(s.severelyAdverse.equityPrices, 1)],
  ])}

<h2>Assumptions in config</h2>
<p>None of these comes from a supplied file. They are in config/macro.json.</p>
${table(['What', 'Value'], s.assumptions.map((entry) => [entry.what, entry.value]))}
</body></html>
`;
}
