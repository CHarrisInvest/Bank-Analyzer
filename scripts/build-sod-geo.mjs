/**
 * Build the pre-projected map geometry for the deposit market share map.
 *
 *   node scripts/build-sod-geo.mjs
 *
 * Input: the Census Bureau's 2023 cartographic county boundaries, as
 * redistributed by the @severo_bo/us-atlas-2023 package (Connecticut planning
 * regions, Puerto Rico, the Virgin Islands, Guam, the Northern Mariana Islands
 * and American Samoa included).
 *
 * Output (public/data/sod/geo/):
 *   states.json   - states, territories and the nation outline only. Small;
 *                   the map draws from it on first paint.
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
import { quantize } from 'topojson-client';
import {
  FRAME, FAS_AREAS, FAS_RADIUS, FAS_STATES, INSET_FRAMES,
  buildProjections, loadAtlas, regionForState,
} from './lib/sod-geo-layout.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'data', 'sod', 'geo');

const QUANTIZE = 2e4; // ~0.05 frame units; finer than the source simplification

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
  const atlas = loadAtlas();
  const { projections } = buildProjections(atlas);
  const lonlat = decodeArcs(atlas);

  // Each arc belongs to exactly one inset region (no region shares a border).
  const arcRegion = new Array(lonlat.length).fill(null);
  for (const g of atlas.objects.counties.geometries) {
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

  const counties = atlas.objects.counties.geometries.map((g) => ({
    type: g.type,
    arcs: g.arcs,
    id: g.id,
    properties: { n: g.properties.name },
  }));
  const states = atlas.objects.states.geometries.map((g) => ({
    type: g.type,
    arcs: g.arcs,
    id: g.id,
  }));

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
      nation: atlas.objects.nation,
    },
    arcs,
  };

  // quantize() returns a fresh topology without custom members; put them back.
  const meta = { frame: full.frame, insets: full.insets };
  const countiesTopo = { ...meta, ...quantize(full, QUANTIZE) };
  const statesTopo = { ...meta, ...quantize(subset(full, ['states', 'nation']), QUANTIZE) };

  mkdirSync(outDir, { recursive: true });
  const write = (name, data) => {
    const json = JSON.stringify(data);
    writeFileSync(join(outDir, name), json);
    console.log(`${name}: ${(json.length / 1024).toFixed(0)} KB`);
  };
  write('counties.json', countiesTopo);
  write('states.json', statesTopo);
}

main();
