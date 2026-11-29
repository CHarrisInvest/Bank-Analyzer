/**
 * Radius markets for the deposit map: the offices within a distance of a
 * point. The map's frame is projected (with insets for Alaska, Hawaii and
 * the territories), so a click is turned into latitude and longitude, and a
 * point back into the frame, by fitting a local linear map to the nearest
 * offices, whose positions are known both ways. No imports, so the unit
 * tests run it under plain Node.
 */

export const RADII = [5, 10, 25]; // miles
const EARTH_MILES = 3958.8;
const RAD = Math.PI / 180;

/** Great-circle distance in miles. */
export function miles(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Solve a 3x3 linear system (Cramer's rule); null when singular. */
function solve3(m, v) {
  const det = (a) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
    - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
    + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return null;
  return [0, 1, 2].map((c) => det(m.map((row, r) => row.map((x, k) => (k === c ? v[r] : x)))) / d);
}

/**
 * The least-squares affine map from (x, y) to (u, v) over matched points:
 * returns f(x, y) -> [u, v], or null when the points don't span a plane.
 * @param {{x: number, y: number, u: number, v: number}[]} pts
 */
export function fitAffine(pts) {
  if (pts.length < 3) return null;
  // Normal equations, centred for stability
  let mx = 0; let my = 0;
  for (const p of pts) { mx += p.x; my += p.y; }
  mx /= pts.length; my /= pts.length;
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const bu = [0, 0, 0];
  const bv = [0, 0, 0];
  for (const p of pts) {
    const r = [p.x - mx, p.y - my, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) M[i][j] += r[i] * r[j];
      bu[i] += r[i] * p.u;
      bv[i] += r[i] * p.v;
    }
  }
  const cu = solve3(M, bu);
  const cv = solve3(M, bv);
  if (!cu || !cv) return null;
  return (x, y) => [cu[0] * (x - mx) + cu[1] * (y - my) + cu[2], cv[0] * (x - mx) + cv[1] * (y - my) + cv[2]];
}

/**
 * The k points nearest (px, py), by a distance function, from a list.
 * @template T
 * @param {T[]} list
 * @param {(t: T) => number} dist
 * @param {number} k
 */
export function nearest(list, dist, k) {
  return list
    .map((t) => ({ t, d: dist(t) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, k)
    .map((x) => x.t);
}

/** "48_32.7767_-96.797" (state FIPS, latitude, longitude) -> { st, lat, lon, value }, or null. */
export function parsePoint(value) {
  const m = /^(\d{2})_(-?\d{1,2}(?:\.\d+)?)_(-?\d{1,3}(?:\.\d+)?)$/.exec(String(value || ''));
  if (!m) return null;
  const lat = Number(m[2]);
  const lon = Number(m[3]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { st: m[1], lat, lon, value: `${m[1]}_${lat}_${lon}` };
}

/** The link's form of a point, to four decimals (about 10 meters). */
export function formatPoint(st, lat, lon) {
  return `${st}_${lat.toFixed(4)}_${lon.toFixed(4)}`;
}
