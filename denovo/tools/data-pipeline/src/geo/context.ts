import type { GeoIndex, GeoMsas, GeoStates } from '@denovo/data-schema';
import type { ShapeCounty } from './counties';
import type { Layout, LonLat, XY } from './layout';
import { greatCircleMiles } from './metrics';

/** What later stages need from geography: the index plus point lookups against the real shapes. */
export interface GeoContext {
  geoIndex: GeoIndex;
  states: GeoStates;
  msas: GeoMsas;
  /** County of the given state containing the point; else the nearest centroid in that state. */
  locateInState(stateFips: string, lon: number, lat: number): { fips: string; method: 'contains' | 'nearest' } | null;
  /** Canvas position of a point drawn in the given county's frame; null for point markets. */
  project(countyFips: string, lon: number, lat: number): XY | null;
}

function ringContains(ring: readonly LonLat[], lon: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    if (a[1] > lat !== b[1] > lat && lon < ((b[0] - a[0]) * (lat - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

export function countyContains(county: Pick<ShapeCounty, 'polygons'>, lon: number, lat: number): boolean {
  return county.polygons.some(
    (polygon) =>
      polygon[0] !== undefined &&
      ringContains(polygon[0], lon, lat) &&
      !polygon.slice(1).some((hole) => ringContains(hole, lon, lat)),
  );
}

export function buildGeoContext(
  counties: readonly ShapeCounty[],
  layout: Layout,
  assets: { geoIndex: GeoIndex; states: GeoStates; msas: GeoMsas },
): GeoContext {
  const shapes = new Map(counties.map((county) => [county.fips, county]));
  const byState = new Map<string, ShapeCounty[]>();
  for (const county of counties) {
    const list = byState.get(county.state);
    if (list) list.push(county);
    else byState.set(county.state, [county]);
  }
  const indexed = new Map(assets.geoIndex.counties.map((county) => [county.fips, county]));
  return {
    ...assets,
    locateInState(stateFips, lon, lat) {
      const candidates = byState.get(stateFips) ?? [];
      const hit = candidates.find((county) => countyContains(county, lon, lat));
      if (hit) return { fips: hit.fips, method: 'contains' };
      let best: { fips: string; miles: number } | null = null;
      for (const county of candidates) {
        const entry = indexed.get(county.fips);
        if (!entry) continue;
        const miles = greatCircleMiles([lon, lat], [entry.lon, entry.lat]);
        if (!best || miles < best.miles) best = { fips: county.fips, miles };
      }
      return best ? { fips: best.fips, method: 'nearest' } : null;
    },
    project(countyFips, lon, lat) {
      const shape = shapes.get(countyFips);
      return shape ? layout.frameFor(shape).project([lon, lat]) : null;
    },
  };
}
