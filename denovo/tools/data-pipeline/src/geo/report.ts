import type { GeographyAssets } from './build';
import { partsOf } from './topology';

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(0)} KB`;

function mapSvg(assets: GeographyAssets): string {
  const lod = assets.lods.at(-1);
  if (!lod) return '';
  const { width, height } = assets.geoIndex.canvas;
  const paths = lod.topology.objects.counties.geometries.map((_, index) => {
    const d = partsOf(lod.topology, index)
      .flatMap((part) => part.map((ring) => `M${ring.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`))
      .join('');
    const county = assets.geoIndex.counties[index];
    return `<path d="${d}"><title>${escapeHtml(`${county?.fips ?? ''} ${county?.name ?? ''}`)}</title></path>`;
  });
  const frames = assets.geoIndex.frames
    .filter((frame) => frame.id !== 'lower48')
    .map(
      (frame) =>
        `<rect x="${frame.box[0]}" y="${frame.box[1]}" width="${frame.box[2] - frame.box[0]}" height="${frame.box[3] - frame.box[1]}"><title>${escapeHtml(frame.label)}</title></rect>`,
    );
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="County map preview">
<g class="counties">${paths.join('')}</g><g class="frames">${frames.join('')}</g></svg>`;
}

/** Dev-only validation report for the geography stage. */
export function renderGeographyReport(assets: GeographyAssets): string {
  const s = assets.summary;
  const facts: [string, string][] = [
    ['Shapefile counties', String(s.shapefileCounties)],
    ['Point markets (freely associated states)', String(s.pointMarkets)],
    ['Total markets', String(assets.geoIndex.counties.length)],
    ['States and territories', String(s.states)],
    ['CBSAs', `${s.cbsas} (${s.metros} metro, ${s.micros} micro)`],
    ['CSAs', String(s.csas)],
    ['Counties inside a CBSA', String(s.countiesInCbsa)],
    ['Bordering county pairs', String(s.borderPairs)],
    ['Counties with no bordering county', String(s.isolated.length)],
    [`County pairs within ${assets.geoIndex.neighbors.radiusMiles} miles`, String(s.neighborPairs)],
    ['Most neighbors for one county', String(s.maxNeighbors)],
    ['Polygon parts not drawn (outside a frame\'s bounds)', String(s.droppedParts)],
    [assets.geoIndex.neighbors.file, `${kb(s.neighborsBytes)} (${kb(s.neighborsGzipBytes)} gzipped)`],
    ['geo-index.json', `${kb(s.geoIndexBytes)} (${kb(s.geoIndexGzipBytes)} gzipped)`],
  ];
  const lodRows = s.lods
    .map(
      (lod) =>
        `<tr><td>${escapeHtml(lod.id)}</td><td>${escapeHtml(lod.file)}</td><td>${kb(lod.bytes)}</td><td>${kb(lod.gzipBytes)}</td><td>${kb(lod.maxGzipBytes)}</td><td>${lod.arcs}</td><td>${lod.collapsedCounties}</td></tr>`,
    )
    .join('');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Geography validation</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#1c2430;max-width:1100px}
h1{font-size:20px} h2{font-size:15px;margin-top:28px}
table{border-collapse:collapse} td,th{padding:4px 12px 4px 0;text-align:left;border-bottom:1px solid #e3e7ec}
svg{width:100%;height:auto;border:1px solid #d5dbe2;background:#f7f9fb}
.counties path{fill:#dfe6ee;stroke:#6b7b8d;stroke-width:.25}
.counties path:hover{fill:#f0b45a}
.frames rect{fill:none;stroke:#b3541e;stroke-width:.6;stroke-dasharray:3 2}
.isolated{columns:3;padding-left:18px}
</style></head><body>
<h1>Geography validation</h1>
<p>Preview drawn from the lowest level of detail. Dashed boxes are inset frames. Hover a county for its code and name.</p>
${mapSvg(assets)}
<h2>Counts</h2>
<table>${facts.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('')}</table>
<h2>Levels of detail</h2>
<table><tr><th>LOD</th><th>File</th><th>Size</th><th>Gzipped</th><th>Budget</th><th>Arcs</th><th>Zero-area counties</th></tr>${lodRows}</table>
<h2>Counties with no bordering county</h2>
<p>Expected for islands and point markets. Anything on the mainland here means the boundary file has a gap.</p>
<ul class="isolated">${s.isolated.map((c) => `<li>${escapeHtml(c.fips)} ${escapeHtml(c.name)}</li>`).join('')}</ul>
</body></html>
`;
}
