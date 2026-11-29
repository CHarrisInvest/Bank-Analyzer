/**
 * Build the pre-projected map geometry for the deposit market share map.
 *
 *   node scripts/build-sod-geo.mjs
 *
 * Input: the Census Bureau's 2023 cartographic county boundaries
 * (cb_2023_us_county_500k), simplified and committed as
 * scripts/data/census/counties-2023.json by scripts/prep-census-sources.mjs
 * (Connecticut planning regions, Puerto Rico, the Virgin Islands, Guam, the
 * Northern Mariana Islands and American Samoa included). No network needed.
 * States and the nation outline are merged from the counties, so their
 * borders are the counties' own arcs.
 *
 * Output (public/data/sod/geo/):
 *   states.json   - states, territories and the nation outline only. Small;
 *                   the map draws from it on first paint.
 *   counties/<FIPS>.json - one state's counties on their own
 *   counties.json - counties plus the same states and nation objects, sharing
 *                   arcs, so state borders line up exactly. Loaded on demand;
 *                   metro areas are merged from its counties in the browser.
 *
 * Both are TopoJSON in frame coordinates (see scripts/lib/sod-geo-layout.mjs),
 * so the browser draws them with a null projection.
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { gzipSync } from 'zlib';
import { mergeArcs, quantize } from 'topojson-client';
import {
  FRAME, FAS_AREAS, FAS_RADIUS, FAS_STATES, INSET_FRAMES, REGION_WINDOWS,
  buildProjections, regionForState,
} from './lib/sod-geo-layout.mjs';
import { loadCountyTopology } from './lib/census-sources.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'data', 'sod', 'geo');

const QUANTIZE = 2e4; // ~0.05 frame units; finer than the source simplification

const polygonsOf = (g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs);
const geometryOf = (polygons) => (polygons.length === 1
  ? { type: 'Polygon', arcs: polygons[0] }
  : { type: 'MultiPolygon', arcs: polygons });

function arcIndexes(geometry, out = []) {
  const walk = (a) => {
    if (typeof a === 'number') out.push(a < 0 ? ~a : a);
    else a.forEach(walk);
  };
  if (geometry.arcs) walk(geometry.arcs);
  return out;
}

/** Decode a quantized, delta-encoded topology into absolute lon/lat arcs. */
function decodeArcs(topology) {
  const { scale, translate } = topology.transform;
  return topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
}

function circleRing(cx, cy, r, n = 20) {
  const ring = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    ring.push([cx + r * Math.cos(t), cy - r * Math.sin(t)]);
  }
  ring.push(ring[0]);
  return ring;
}

/** Keep only the named objects and the arcs they use, re-indexing arcs. */
function subset(topology, names) {
  const used = new Set();
  for (const name of names) {
    for (const g of topology.objects[name].geometries) arcIndexes(g).forEach((i) => used.add(i));
  }
  const order = [...used].sort((a, b) => a - b);
  const remap = new Map(order.map((old, i) => [old, i]));
  const rewrite = (a) => (typeof a === 'number'
    ? (a < 0 ? ~remap.get(~a) : remap.get(a))
    : a.map(rewrite));
  const objects = {};
  for (const name of names) {
    const obj = topology.objects[name];
    objects[name] = {
      ...obj,
      geometries: obj.geometries.map((g) => (g.arcs ? { ...g, arcs: rewrite(g.arcs) } : g)),
    };
  }
  return { ...topology, objects, arcs: order.map((i) => topology.arcs[i]) };
}

function main() {
  const source = loadCountyTopology();
  const { projections } = buildProjections();
  const lonlat = decodeArcs(source);

  // Each arc belongs to exactly one inset region (no region shares a border).
  const arcRegion = new Array(lonlat.length).fill(null);
  for (const g of source.objects.counties.geometries) {
    const r = regionForState(g.id.slice(0, 2));
    for (const i of arcIndexes(g)) {
      if (arcRegion[i] && arcRegion[i] !== r) {
        throw new Error(`Arc ${i} is shared by regions ${arcRegion[i]} and ${r}`);
      }
      arcRegion[i] = r;
    }
  }

  const arcs = lonlat.map((arc, i) => {
    const project = projections[arcRegion[i] || 'l48'];
    return arc.map((p) => {
      const q = project(p);
      return [q[0], q[1]];
    });
  });

  // Islands that land outside their region's window (the Northwestern
  // Hawaiian Islands, outlying islands beyond the Pacific insets) are left off.
  const ringUses = new Map();
  for (const g of source.objects.counties.geometries) {
    for (const i of arcIndexes(g)) ringUses.set(i, (ringUses.get(i) || 0) + 1);
  }
  const inWindow = (ring, [x0, y0, x1, y1]) => {
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const a of ring) {
      for (const [x, y] of arcs[a < 0 ? ~a : a]) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1;
  };
  const counties = [];
  const leftOff = [];
  for (const g of source.objects.counties.geometries) {
    const win = REGION_WINDOWS[regionForState(g.id.slice(0, 2))];
    const polygons = polygonsOf(g);
    const kept = win ? polygons.filter((poly) => inWindow(poly[0], win)) : polygons;
    for (const poly of polygons) {
      if (!kept.includes(poly) && poly[0].some((a) => ringUses.get(a < 0 ? ~a : a) > 1)) {
        throw new Error(`County ${g.id}: a shape outside the layout shares a border`);
      }
    }
    if (kept.length < polygons.length) {
      leftOff.push(`${g.properties.name} (${g.id})${kept.length ? `: ${polygons.length - kept.length} of ${polygons.length} islands` : ''}`);
    }
    if (!kept.length) continue;
    counties.push({ ...geometryOf(kept), id: g.id, properties: { n: g.properties.name } });
  }
  if (leftOff.length) console.log(`Outside the layout, not drawn: ${leftOff.join('; ')}`);

  // States and the nation, merged from the counties so borders share arcs
  const merged = { type: 'Topology', arcs, objects: {} };
  const byState = new Map();
  for (const g of counties) {
    const st = g.id.slice(0, 2);
    if (!byState.has(st)) byState.set(st, []);
    byState.get(st).push(g);
  }
  const states = [...byState.keys()].sort().map((st) => ({ ...mergeArcs(merged, byState.get(st)), id: st }));
  const nation = { type: 'GeometryCollection', geometries: [mergeArcs(merged, counties)] };

  // Freely associated states: circles, one per reporting area, as new arcs.
  const fasByState = {};
  for (const area of FAS_AREAS) {
    const index = arcs.length;
    arcs.push(circleRing(area.x, area.y, FAS_RADIUS));
    counties.push({ type: 'Polygon', arcs: [[index]], id: area.fips, properties: { n: area.name } });
    (fasByState[area.st] ||= []).push([[index]]);
  }
  for (const st of Object.keys(FAS_STATES)) {
    const polys = fasByState[String(st)];
    if (polys) states.push({ type: 'MultiPolygon', arcs: polys, id: String(st) });
  }

  const full = {
    type: 'Topology',
    bbox: [0, 0, FRAME.width, FRAME.height],
    frame: [FRAME.width, FRAME.height],
    insets: INSET_FRAMES,
    objects: {
      counties: { type: 'GeometryCollection', geometries: counties },
      states: { type: 'GeometryCollection', geometries: states },
      nation,
    },
    arcs,
  };

  // quantize() returns a fresh topology without custom members; put them back.
  // subset() also drops the arcs of shapes left off the map.
  const meta = { frame: full.frame, insets: full.insets };
  const countiesTopo = { ...meta, ...quantize(subset(full, ['counties', 'states', 'nation']), QUANTIZE) };
  const statesTopo = { ...meta, ...quantize(subset(full, ['states', 'nation']), QUANTIZE) };

  mkdirSync(outDir, { recursive: true });
  const write = (name, data) => {
    const json = JSON.stringify(data);
    writeFileSync(join(outDir, name), json);
    const points = data.arcs.reduce((n, arc) => n + arc.length, 0);
    console.log(`${name}: ${(json.length / 1024).toFixed(0)} KB, ` +
      `${(gzipSync(json, { level: 9 }).length / 1024).toFixed(0)} KB gzipped, ${points.toLocaleString()} points`);
  };
  write('counties.json', countiesTopo);
  write('states.json', statesTopo);

  // Each state's counties on their own, for a state or county view's first
  // paint (the national file follows when the view needs every county).
  // Quantized over the whole frame like counties.json, so the shapes match.
  mkdirSync(join(outDir, 'counties'), { recursive: true });
  let partBytes = 0;
  const stateCodes = [...new Set(counties.map((g) => g.id.slice(0, 2)))].sort();
  for (const st of stateCodes) {
    const part = {
      ...full,
      objects: { counties: { type: 'GeometryCollection', geometries: counties.filter((g) => g.id.slice(0, 2) === st) } },
    };
    const json = JSON.stringify(quantize(subset(part, ['counties']), QUANTIZE));
    writeFileSync(join(outDir, 'counties', `${st}.json`), json);
    partBytes += gzipSync(json, { level: 9 }).length;
  }
  console.log(`counties/<state>.json: ${stateCodes.length} files, ${(partBytes / 1024).toFixed(0)} KB gzipped in all`);
}

main();
