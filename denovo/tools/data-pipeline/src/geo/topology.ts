import { feature, neighbors, quantize } from 'topojson-client';
import { topology as buildTopologyFrom } from 'topojson-server';
import { filter, presimplify, simplify } from 'topojson-simplify';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Layout, RawCounty, XY } from './layout';
import { polygonArea } from './metrics';

/** A county's kept polygon parts in canvas coordinates; each part is exterior ring then holes. */
export type ProjectedParts = XY[][][];

export type CountyTopology = Topology<{ counties: GeometryCollection }>;

/** Project every county into its frame, dropping parts the frame does not draw. */
export function projectCounties(
  counties: readonly RawCounty[],
  layout: Layout,
): { parts: ProjectedParts[]; droppedParts: number } {
  let droppedParts = 0;
  const parts = counties.map((county) => {
    const frame = layout.frameFor(county);
    const kept = county.polygons.filter((polygon) => frame.keeps(polygon));
    droppedParts += county.polygons.length - kept.length;
    if (kept.length === 0) throw new Error(`County ${county.fips}: every part lies outside frame ${frame.id}`);
    return kept.map((polygon) => polygon.map((ring) => ring.map((point) => frame.project(point))));
  });
  return { parts, droppedParts };
}

/** Regular polygon standing in for a market that has no boundary file. */
export function circleParts(center: XY, radius: number, segments = 24): ProjectedParts {
  const ring: XY[] = [];
  for (let i = 0; i <= segments; i += 1) {
    const angle = (2 * Math.PI * (i % segments)) / segments;
    ring.push([center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
  }
  return [[ring]];
}

/**
 * Topology with one geometry per county, in index order, `id` = county index. Shared borders become
 * shared arcs. Coordinates are matched exactly: snapping them to a grid first loses short borders.
 */
export function buildTopology(parts: readonly ProjectedParts[]): CountyTopology {
  const collection = {
    type: 'FeatureCollection' as const,
    features: parts.map((polygons, idx) => ({
      type: 'Feature' as const,
      id: idx,
      properties: null,
      geometry: { type: 'MultiPolygon' as const, coordinates: polygons },
    })),
  };
  return buildTopologyFrom({ counties: collection }) as unknown as CountyTopology;
}

/** Counties sharing at least one border arc, as sorted index lists. */
export function adjacency(topology: CountyTopology): number[][] {
  return neighbors(topology.objects.counties.geometries).map((list) => [...list].sort((a, b) => a - b));
}

export interface LodOptions {
  minArea: number;
  minPartArea: number;
  outputQuantization: number;
}

function partsOf(topology: CountyTopology, index: number): ProjectedParts {
  const geometry = topology.objects.counties.geometries[index];
  if (!geometry || geometry.type === null) return [];
  const converted = feature(topology, geometry);
  if (converted.type !== 'Feature') return [];
  const shape = converted.geometry;
  if (shape.type === 'Polygon') return [shape.coordinates as XY[][]];
  if (shape.type === 'MultiPolygon') return shape.coordinates as XY[][][];
  return [];
}

/**
 * Simplified copy of the topology: removes detail below `minArea`, then drops island parts smaller
 * than `minPartArea` (always keeping each county's largest part), then quantizes coordinates.
 */
export function buildLod(source: CountyTopology, options: LodOptions): CountyTopology {
  const simplified = simplify(presimplify(source), options.minArea) as unknown as CountyTopology;

  const drop = new Set<string>();
  simplified.objects.counties.geometries.forEach((geometry, index) => {
    if (geometry.type !== 'MultiPolygon') return;
    const areas = partsOf(simplified, index).map((part) => polygonArea(part));
    let largest = 0;
    areas.forEach((area, i) => {
      if (area > (areas[largest] ?? 0)) largest = i;
    });
    geometry.arcs.forEach((polygon, i) => {
      const exterior = polygon[0];
      if (i !== largest && exterior && (areas[i] ?? 0) < options.minPartArea) drop.add(exterior.join(','));
    });
  });
  const pruned = filter(simplified, (ring, interior) => interior || !drop.has(ring.join(','))) as unknown as CountyTopology;
  return quantize(pruned, options.outputQuantization) as unknown as CountyTopology;
}

/** Total planar area of each county in a topology (0 when its geometry has collapsed). */
export function countyAreas(topology: CountyTopology): number[] {
  return topology.objects.counties.geometries.map((_, index) =>
    partsOf(topology, index).reduce((sum, part) => sum + polygonArea(part), 0),
  );
}

export { partsOf };
