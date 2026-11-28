/**
 * Convert the Census Bureau downloads behind the deposit market share map into
 * the small files the map's build scripts read.
 *
 *   npm run sod:census -- path/to/cb_2023_us_county_500k.zip path/to/list1_2023.xlsx
 *
 * Either file can be given on its own. Inputs (official downloads):
 *   cb_2023_us_county_500k.zip  2023 cartographic boundary file, counties, 1:500,000
 *     https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_500k.zip
 *   list1_2023.xlsx             OMB's July 2023 core based statistical area delineations
 *     https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx
 *
 * Outputs (committed; see scripts/lib/census-sources.mjs):
 *   scripts/data/census/counties-2023.json  county TopoJSON in longitude/latitude, simplified
 *   scripts/data/census/cbsa-2023.json      county FIPS -> CBSA code and metro/micro flag
 *
 * `npm run sod:geo` and `npm run sod:data` read only those outputs, so they
 * never need the network or the downloads. Re-run this only for a new release.
 *
 * Simplification is topology-preserving: shared borders are simplified once,
 * so neighbouring counties never gap or overlap. Each point is weighed by the
 * area it covers on the map as drawn (scripts/lib/sod-geo-layout.mjs), so
 * Alaska, drawn at a third of the scale, gives up detail first and the Puerto
 * Rico inset, drawn at about twice the scale, keeps more.
 */

import { createHash } from 'crypto';
import { execFileSync } from 'child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { gzipSync } from 'zlib';
import shapefile from 'shapefile';
import { readSheet } from 'read-excel-file/node';
import { topology } from 'topojson-server';
import { presimplify, planarRingArea } from 'topojson-simplify';
import { feature, quantize } from 'topojson-client';
import { buildProjections } from './lib/sod-geo-layout.mjs';
import { COUNTIES_PATH, CBSA_PATH } from './lib/census-sources.mjs';

const COUNTY_BASE = 'cb_2023_us_county_500k';

// A point is dropped when the triangle it forms with its neighbours covers
// less than this on the map, in frame units squared (the frame is 1000 units
// wide; one unit is about 5 km in the lower 48). Tuned so the map's county
// file is no larger than the us-atlas one it replaced, while coastlines and
// small independent cities still hold their shape at county zoom.
const SIMPLIFY_AREA = 0.2;

// Islands (detached rings) smaller than this on the map are dropped, unless
// one is a county's largest piece. Same units.
const MIN_ISLAND_AREA = 0.002;

// Coordinates are quantized to 100,000 steps across the bounding box, as
// us-atlas does: 0.0036° of longitude by 0.0009° of latitude.
const QUANTIZE = 1e5;

// Places the map must show (Connecticut's planning regions replaced its
// counties in 2022), and territories that must each have counties.
const CT_PLANNING_REGIONS = ['09110', '09120', '09130', '09140', '09150', '09160', '09170', '09180', '09190'];
const TERRITORIES = { 72: 'Puerto Rico', 78: 'U.S. Virgin Islands', 66: 'Guam', 69: 'Northern Mariana Islands', 60: 'American Samoa' };

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

function arcIndexes(geometry, out = []) {
  const walk = (a) => {
    if (typeof a === 'number') out.push(a < 0 ? ~a : a);
    else a.forEach(walk);
  };
  if (geometry.arcs) walk(geometry.arcs);
  return out;
}

const polygonsOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []);

// ── Counties ────────────────────────────────────────────────────────────

async function prepCounties(zipPath) {
  const zip = readFileSync(zipPath);
  const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf-8' }).split('\n').map((s) => s.trim());
  for (const ext of ['shp', 'shx', 'dbf', 'prj']) {
    if (!listing.includes(`${COUNTY_BASE}.${ext}`)) throw new Error(`${zipPath} has no ${COUNTY_BASE}.${ext}`);
  }
  const entry = (ext) => execFileSync('unzip', ['-p', zipPath, `${COUNTY_BASE}.${ext}`], { maxBuffer: 1 << 30 });
  const prj = entry('prj').toString('utf-8');
  if (!/^GEOGCS\["GCS_North_American_1983"/.test(prj)) {
    throw new Error(`Expected unprojected NAD83 coordinates, found ${prj.slice(0, 60)}…`);
  }
  const source = await shapefile.read(entry('shp'), entry('dbf'), { encoding: 'utf-8' });

  // Check the records before building anything
  const features = source.features.map((f) => ({
    type: 'Feature',
    id: f.properties.GEOID,
    properties: { name: f.properties.NAME },
    geometry: f.geometry,
  })).sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Set();
  for (const f of features) {
    if (!/^\d{5}$/.test(f.id)) throw new Error(`Bad county code ${f.id}`);
    if (ids.has(f.id)) throw new Error(`Duplicate county ${f.id}`);
    if (!f.geometry || !/Polygon$/.test(f.geometry.type)) throw new Error(`County ${f.id} has no polygon`);
    if (!f.properties.name) throw new Error(`County ${f.id} has no name`);
    ids.add(f.id);
  }
  const missing = CT_PLANNING_REGIONS.filter((id) => !ids.has(id));
  if (missing.length) throw new Error(`Connecticut planning regions missing: ${missing.join(', ')}`);
  const perState = (st) => features.filter((f) => f.id.startsWith(st)).length;
  for (const [st, name] of Object.entries(TERRITORIES)) {
    if (!perState(st)) throw new Error(`No counties for ${name} (${st})`);
  }
  console.log(`${COUNTY_BASE}: ${features.length} counties; ` +
    `${Object.entries(TERRITORIES).map(([st, name]) => `${name} ${perState(st)}`).join(', ')}; ` +
    `Connecticut planning regions ${CT_PLANNING_REGIONS.length}`);

  // Topology: shared borders become shared arcs
  const topo = topology({ counties: { type: 'FeatureCollection', features } });
  const counties = topo.objects.counties.geometries;
  const fullPoints = topo.arcs.reduce((s, a) => s + a.length, 0);

  // Weigh every point by the area it covers on the map as drawn
  const { projections, region } = buildProjections();
  const arcRegion = new Array(topo.arcs.length);
  for (const g of counties) {
    const r = region(g.id.slice(0, 2));
    for (const i of arcIndexes(g)) {
      if (arcRegion[i] && arcRegion[i] !== r) throw new Error(`Arc ${i} is shared by regions ${arcRegion[i]} and ${r}`);
      arcRegion[i] = r;
    }
  }
  const projected = topo.arcs.map((arc, i) => arc.map((p) => projections[arcRegion[i]](p)));
  const weights = presimplify({ type: 'Topology', objects: topo.objects, arcs: projected })
    .arcs.map((arc) => arc.map((p) => p[2]));

  // Rings: drop small islands; make sure every ring that stays keeps a shape
  const ringUses = new Map();
  for (const g of counties) {
    for (const poly of polygonsOf(g)) {
      for (const ring of poly) {
        for (const a of ring) ringUses.set(a < 0 ? ~a : a, (ringUses.get(a < 0 ? ~a : a) || 0) + 1);
      }
    }
  }
  const attached = (ring) => ring.some((a) => ringUses.get(a < 0 ? ~a : a) > 1);
  const ringArea = (ring) => {
    const coords = [];
    for (const a of ring) {
      const arc = a < 0 ? projected[~a].slice().reverse() : projected[a];
      coords.push(...(coords.length ? arc.slice(1) : arc));
    }
    return planarRingArea(coords);
  };
  const keepRing = (ring) => {
    const points = [];
    for (const a of ring) {
      const i = a < 0 ? ~a : a;
      for (let j = 0; j < weights[i].length - 1; j++) points.push([i, j]);
    }
    const kept = points.filter(([i, j]) => weights[i][j] >= SIMPLIFY_AREA).length;
    if (kept >= 3) return;
    points.sort((p, q) => weights[q[0]][q[1]] - weights[p[0]][p[1]]);
    for (const [i, j] of points.slice(0, 3)) weights[i][j] = Infinity;
  };
  let islandsDropped = 0;
  for (const g of counties) {
    const polys = polygonsOf(g);
    const areas = polys.map((poly) => ringArea(poly[0]));
    const largest = areas.indexOf(Math.max(...areas));
    const kept = [];
    polys.forEach((poly, k) => {
      if (k !== largest && !attached(poly[0]) && areas[k] < MIN_ISLAND_AREA) {
        islandsDropped++;
        return;
      }
      kept.push([poly[0], ...poly.slice(1).filter((hole) => attached(hole) || ringArea(hole) >= MIN_ISLAND_AREA)]);
    });
    kept.flat().forEach(keepRing);
    if (kept.length === 1) Object.assign(g, { type: 'Polygon', arcs: kept[0] });
    else Object.assign(g, { type: 'MultiPolygon', arcs: kept });
  }

  // Simplify, drop arcs nothing uses any more, and quantize
  const used = [...new Set(counties.flatMap((g) => arcIndexes(g)))].sort((a, b) => a - b);
  const renumber = new Map(used.map((old, i) => [old, i]));
  const rewrite = (a) => (typeof a === 'number' ? (a < 0 ? ~renumber.get(~a) : renumber.get(a)) : a.map(rewrite));
  for (const g of counties) g.arcs = rewrite(g.arcs);
  const arcs = used.map((i) => topo.arcs[i].filter((_, j) => weights[i][j] >= SIMPLIFY_AREA));
  const simplified = quantize({ type: 'Topology', bbox: topo.bbox, objects: topo.objects, arcs }, QUANTIZE);

  // Every county must still have a drawable shape
  for (const f of feature(simplified, simplified.objects.counties).features) {
    const rings = f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0]);
    const ok = rings.some((ring) => new Set(ring.map((p) => p.join())).size >= 3);
    if (!ok) throw new Error(`County ${f.id} collapsed during simplification`);
  }

  const out = {
    type: 'Topology',
    source: {
      file: `${COUNTY_BASE}.zip`,
      sha256: sha256(zip),
      url: `https://www2.census.gov/geo/tiger/GENZ2023/shp/${COUNTY_BASE}.zip`,
    },
    bbox: simplified.bbox,
    transform: simplified.transform,
    objects: simplified.objects,
    arcs: simplified.arcs,
  };
  const json = JSON.stringify(out);
  mkdirSync(dirname(COUNTIES_PATH), { recursive: true });
  writeFileSync(COUNTIES_PATH, json);
  const points = simplified.arcs.reduce((s, a) => s + a.length, 0);
  console.log(`  ${fullPoints.toLocaleString()} points -> ${points.toLocaleString()} ` +
    `(${islandsDropped} islands under ${MIN_ISLAND_AREA} map units² dropped)`);
  console.log(`  wrote ${COUNTIES_PATH}: ${kb(json.length)} (${kb(gzipSync(json).length)} gzipped)`);
}

// ── Metro and micro areas ───────────────────────────────────────────────

const CBSA_COLUMNS = {
  code: 'CBSA Code',
  title: 'CBSA Title',
  type: 'Metropolitan/Micropolitan Statistical Area',
  state: 'FIPS State Code',
  county: 'FIPS County Code',
};
const CBSA_TYPES = { 'Metropolitan Statistical Area': 'metro', 'Micropolitan Statistical Area': 'micro' };

async function prepCbsa(xlsxPath) {
  const file = readFileSync(xlsxPath);
  const rows = await readSheet(xlsxPath);
  const text = (v) => (v == null ? '' : String(v).trim());

  // The header row sits under a title block
  const headerAt = rows.findIndex((r) => Object.values(CBSA_COLUMNS).every((name) => r.some((c) => text(c) === name)));
  if (headerAt < 0) throw new Error(`${xlsxPath}: no header row with ${Object.values(CBSA_COLUMNS).join(', ')}`);
  const index = Object.fromEntries(rows[headerAt].map((c, i) => [text(c), i]));
  const col = Object.fromEntries(Object.entries(CBSA_COLUMNS).map(([k, name]) => [k, index[name]]));

  const counties = {};
  const cbsaNames = {};
  let footnotes = 0;
  for (let n = headerAt + 1; n < rows.length; n++) {
    const r = rows[n];
    const code = text(r[col.code]);
    if (!/^\d{5}$/.test(code)) {
      // Blank rows and notes end the table; nothing after them may look like data
      footnotes++;
      continue;
    }
    if (footnotes) throw new Error(`${xlsxPath} row ${n + 1}: data after the notes at the end of the table`);
    const st = text(r[col.state]).padStart(2, '0');
    const co = text(r[col.county]).padStart(3, '0');
    const type = CBSA_TYPES[text(r[col.type])];
    const title = text(r[col.title]);
    if (!/^\d{2}$/.test(st) || !/^\d{3}$/.test(co) || !type || !title) {
      throw new Error(`${xlsxPath} row ${n + 1}: unexpected values ${JSON.stringify(r)}`);
    }
    const fips = st + co;
    if (counties[fips]) throw new Error(`${xlsxPath}: county ${fips} listed twice`);
    if (cbsaNames[code] && cbsaNames[code] !== title) throw new Error(`${xlsxPath}: CBSA ${code} has two titles`);
    counties[fips] = [code, type];
    cbsaNames[code] = title;
  }
  const n = Object.keys(counties).length;
  if (n < 1000) throw new Error(`${xlsxPath}: only ${n} counties found`);

  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  const out = {
    source: {
      file: 'list1_2023.xlsx',
      sha256: sha256(file),
      url: 'https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx',
    },
    cbsaNames: sorted(cbsaNames),
    counties: sorted(counties),
  };
  // One entry per line, so a new delineation shows up as a readable diff
  const block = (o) => `{\n${Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }`;
  const json = `{\n  "source": ${JSON.stringify(out.source)},\n  "cbsaNames": ${block(out.cbsaNames)},\n  "counties": ${block(out.counties)}\n}\n`;
  JSON.parse(json);
  mkdirSync(dirname(CBSA_PATH), { recursive: true });
  writeFileSync(CBSA_PATH, json);

  const count = (pairs) => pairs.reduce((t, [, type]) => ({ ...t, [type]: (t[type] || 0) + 1 }), {});
  const byCounty = count(Object.values(counties));
  const byArea = count([...new Map(Object.values(counties)).entries()]);
  console.log(`list1_2023.xlsx: ${n} counties (${byCounty.metro} metropolitan, ${byCounty.micro} micropolitan) ` +
    `in ${byArea.metro} metropolitan and ${byArea.micro} micropolitan areas; ${footnotes} rows after the table skipped`);
  console.log(`  wrote ${CBSA_PATH}: ${kb(json.length)}`);
}

// ── Main ────────────────────────────────────────────────────────────────

async function main() {
  const inputs = process.argv.slice(2).map((p) => resolve(p));
  const zip = inputs.find((p) => /\.zip$/i.test(p));
  const xlsx = inputs.find((p) => /\.xlsx$/i.test(p));
  if (!inputs.length || inputs.some((p) => p !== zip && p !== xlsx)) {
    console.error('Usage: node scripts/prep-census-sources.mjs [cb_2023_us_county_500k.zip] [list1_2023.xlsx]');
    process.exit(1);
  }
  if (zip) await prepCounties(zip);
  if (xlsx) await prepCbsa(xlsx);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
