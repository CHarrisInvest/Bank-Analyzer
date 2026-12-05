import type { XY } from './layout';

const EARTH_RADIUS_MILES = 3958.7613;
const RADIANS = Math.PI / 180;

/** Great-circle distance in miles between two lon/lat points (haversine). */
export function greatCircleMiles(a: readonly [number, number], b: readonly [number, number]): number {
  const dLat = (b[1] - a[1]) * RADIANS;
  const dLon = (b[0] - a[0]) * RADIANS;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RADIANS) * Math.cos(b[1] * RADIANS) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Signed area of a planar ring (shoelace); sign depends on winding. */
export function ringArea(ring: readonly XY[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[j];
    const b = ring[i];
    if (!a || !b) continue;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

/** Area of a planar polygon: exterior minus holes. */
export function polygonArea(rings: readonly (readonly XY[])[]): number {
  let area = 0;
  rings.forEach((ring, index) => {
    const a = Math.abs(ringArea(ring));
    area += index === 0 ? a : -a;
  });
  return area;
}

/** Area centroid of a planar polygon with holes. Falls back to the vertex mean when the area is zero. */
export function polygonCentroid(rings: readonly (readonly XY[])[]): XY {
  let areaSum = 0;
  let cx = 0;
  let cy = 0;
  rings.forEach((ring, index) => {
    const signed = ringArea(ring);
    if (signed === 0) return;
    let rx = 0;
    let ry = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[j];
      const b = ring[i];
      if (!a || !b) continue;
      const cross = a[0] * b[1] - b[0] * a[1];
      rx += (a[0] + b[0]) * cross;
      ry += (a[1] + b[1]) * cross;
    }
    // Ring centroid is (rx, ry) / (6 * signed); weight by unsigned area, negative for holes.
    const weight = (index === 0 ? 1 : -1) * Math.abs(signed);
    cx += (rx / (6 * signed)) * weight;
    cy += (ry / (6 * signed)) * weight;
    areaSum += weight;
  });
  if (areaSum > 0) return [cx / areaSum, cy / areaSum];
  const exterior = rings[0] ?? [];
  if (exterior.length === 0) throw new Error('Cannot take the centroid of an empty polygon');
  let sx = 0;
  let sy = 0;
  for (const [x, y] of exterior) {
    sx += x;
    sy += y;
  }
  return [sx / exterior.length, sy / exterior.length];
}

export interface NeighborPair {
  a: number;
  b: number;
  miles: number;
}

/** Every pair of points (a < b) within `maxMiles` of each other, sorted by a then b. */
export function neighborPairs(points: readonly (readonly [number, number])[], maxMiles: number): NeighborPair[] {
  const pairs: NeighborPair[] = [];
  // A degree of latitude is about 69 miles everywhere, which gives a cheap first cut.
  const maxLatGap = maxMiles / 68.9;
  const order = points.map((_, i) => i).sort((p, q) => (points[p]?.[1] ?? 0) - (points[q]?.[1] ?? 0));
  for (let m = 0; m < order.length; m += 1) {
    const i = order[m];
    const pi = i === undefined ? undefined : points[i];
    if (i === undefined || !pi) continue;
    for (let n = m + 1; n < order.length; n += 1) {
      const j = order[n];
      const pj = j === undefined ? undefined : points[j];
      if (j === undefined || !pj) continue;
      if (pj[1] - pi[1] > maxLatGap) break;
      const miles = greatCircleMiles(pi, pj);
      if (miles <= maxMiles) pairs.push({ a: Math.min(i, j), b: Math.max(i, j), miles });
    }
  }
  return pairs.sort((p, q) => p.a - q.a || p.b - q.b);
}
