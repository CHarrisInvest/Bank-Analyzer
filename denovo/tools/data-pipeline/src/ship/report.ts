import type { ShippingSummary } from './build';

const esc = (text: string | number): string =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const table = (head: string[], rows: (string | number)[][]): string =>
  rows.length === 0
    ? '<p class="none">None.</p>'
    : `<table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows
        .map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`)
        .join('')}</table>`;

const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const kb = (bytes: number): string => `${whole(bytes / 1024)} KB`;
const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
const VARIANT_LABELS = { all: 'every client', desktop: 'wide screens only', mobile: 'narrow screens only' } as const;

/** Dev-only report for the manifest and shipping stage. It quotes any real name found, so it never ships. */
export function renderShippingReport(s: ShippingSummary): string {
  const bytes = s.assets.reduce((total, asset) => total + asset.bytes, 0);
  const gzipBytes = s.assets.reduce((total, asset) => total + asset.gzipBytes, 0);
  const bySize = [...s.assets].sort((a, b) => b.gzipBytes - a.gzipBytes);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Shipped assets validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1280px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse;margin-bottom:8px} td,th{padding:3px 14px 3px 0;text-align:left;border-bottom:1px solid #e3e7ec;vertical-align:top}
td:not(:first-child),th:not(:first-child){font-variant-numeric:tabular-nums}
.none{color:#6b7b8d} .fail{color:#b3261e;font-weight:600}
</style></head><body>
<h1>Shipped assets validation</h1>
<p>Data version <strong>${esc(s.dataVersion)}</strong>: ${whole(s.assets.length)} files, ${mb(bytes)}, ${mb(gzipBytes)} gzipped.</p>

<h2>Checks</h2>
${table(['Check', 'Result', 'Required', ''], s.gates.map((gate) => [gate.label, gate.value, gate.limit, gate.pass ? 'pass' : 'FAIL']))}
<p>Nothing is copied to the app unless every check passes.</p>

<h2>Real-name scan</h2>
<p>${whole(s.scan.strings)} pieces of text in ${whole(s.scan.files)} files were compared with ${whole(s.scan.realNames)} real names of banks, holding companies and credit unions.
Not scanned, as they hold numbers only: ${esc(s.scan.notScanned.join(', ') || 'none')}.</p>
<p>Properties left out of the scan:</p>
${table(['File', 'Properties', 'Why'], s.scan.exempt.map((entry) => [entry.path, entry.keys.join(', '), entry.reason]))}
<p>Words of the files' own schema that are also the whole name of some institution, excused when spelled exactly so: ${esc(s.scan.vocabulary.map((entry) => `${entry.word} (${entry.count})`).join(', ') || 'none')}.</p>
${s.scan.hits.length === 0 ? '<p class="none">No real name found.</p>' : `<p class="fail">Real names found:</p>${table(['File', 'Text'], s.scan.hits.map((hit) => [hit.path, hit.text]))}`}

<h2>Schemas</h2>
<p>${whole(s.schemas.checked)} of ${whole(s.assets.length)} shipped files were read with the schema the game reads them with; a table is compared with the file that describes its rows and columns.
Not covered by any schema: ${esc(s.schemas.unchecked.join(', ') || 'none')}.</p>
${s.schemas.problems.length === 0 ? '<p class="none">Every file checked matches its schema.</p>' : `<p class="fail">Files that do not match:</p>${table(['File', 'Problem'], s.schemas.problems.map((entry) => [entry.path, entry.problem]))}`}

<h2>Initial load</h2>
${table(['Client', 'Gzipped', 'Budget'], [
    ['Wide screen', mb(s.initialLoad.desktop), mb(s.initialLoad.limit)],
    ['Narrow screen', mb(s.initialLoad.mobile), mb(s.initialLoad.limit)],
  ])}

<h2>Shipped files, largest first</h2>
${table(['File', 'Size', 'Gzipped', 'Share of the wide-screen load', 'Loaded by', 'SHA-256'], bySize.map((asset) => [
    asset.path, kb(asset.bytes), kb(asset.gzipBytes), asset.variant === 'mobile' ? '' : `${((asset.gzipBytes / s.initialLoad.desktop) * 100).toFixed(1)}%`, VARIANT_LABELS[asset.variant], asset.sha256.slice(0, 16),
  ]))}

<h2>Not shipped</h2>
${table(['File', 'Size', 'Why'], s.excluded.map((file) => [file.path, kb(file.bytes), file.reason]))}
</body></html>
`;
}
