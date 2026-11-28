/**
 * Map layout shared by the deposit-map build scripts.
 *
 * Every shape and branch point is projected here, at build time, into one flat
 * frame (FRAME.width x FRAME.height). The browser then draws the pre-projected
 * coordinates as they are, so it never runs projection math.
 *
 * The lower 48, Alaska and Hawaii use the same conic equal-area parameters as
 * d3.geoAlbersUsa. Puerto Rico with the U.S. Virgin Islands, Guam with the
 * Northern Mariana Islands, and American Samoa each get their own inset, a
 * fixed longitude/latitude window fitted to a box. The freely associated states
 * (Micronesia, the Marshall Islands, Palau) have no Census geometry, so each of
 * their reporting areas is drawn as a small circle in the Pacific strip.
 */

import { geoConicEqualArea, geoMercator } from 'd3-geo';

export const FRAME = { width: 1000, height: 662 };

// d3.geoAlbersUsa at scale 1300 fits a 975x610 box; shift it right a little to
// centre the lower 48 in the wider frame.
const K = 1300;
const TX = 487.5 + 12;
const TY = 300;

// Boxes for the fitted insets: [x0, y0, x1, y1] in frame units.
const BOXES = {
  prvi: [856, 566, 988, 612],
  gump: [358, 614, 376, 654],
  as: [386, 632, 414, 650],
};

// What each fitted inset shows: [west, south, east, north] in degrees, fitted
// to its box. They match what the insets showed when they were fitted to the
// earlier us-atlas shapes, and stay fixed so the layout doesn't move when the
// boundary source or its simplification changes which small islands exist.
const INSET_EXTENTS = {
  prvi: [-67.9402, 17.6845, -64.5735, 18.5144],
  gump: [144.6213, 13.2458, 145.8381, 18.8125],
  as: [-170.8453, -14.3739, -169.4239, -14.1574],
};

// Freely associated states: one circle per reporting area (FDIC county code).
// Positions run west to east along the Pacific strip, beside Guam.
export const FAS_AREAS = [
  { fips: '70150', st: '70', name: 'Koror', x: 426, y: 640 },
  { fips: '64060', st: '64', name: 'Yap', x: 438, y: 626 },
  { fips: '64002', st: '64', name: 'Chuuk', x: 450, y: 640 },
  { fips: '64040', st: '64', name: 'Pohnpei', x: 462, y: 626 },
  { fips: '64005', st: '64', name: 'Kosrae', x: 474, y: 640 },
  { fips: '68190', st: '68', name: 'Majuro', x: 488, y: 630 },
];
export const FAS_RADIUS = 3.6;

export const FAS_STATES = {
  64: 'Federated States of Micronesia',
  68: 'Marshall Islands',
  70: 'Palau',
};

/** Labelled frames drawn around the small insets. */
export const INSET_FRAMES = [
  { id: 'prvi', label: 'Puerto Rico & USVI', box: [850, 556, 994, 618] },
  { id: 'pacific', label: 'Pacific', box: [352, 606, 498, 658] },
];

function region(stateFips) {
  switch (stateFips) {
    case '02': return 'ak';
    case '15': return 'hi';
    case '72':
    case '78': return 'prvi';
    case '66':
    case '69': return 'gump';
    case '60': return 'as';
    default: return 'l48';
  }
}

/**
 * Where each region's shapes may be drawn, in frame units. Islands that land
 * outside are left off the map: the Northwestern Hawaiian Islands (the same
 * windows d3.geoAlbersUsa clips Alaska and Hawaii to), and the outlying
 * islands beyond the fixed inset extents above (Swains Island and Rose Atoll
 * in American Samoa; Asuncion, Maug and Farallon de Pajaros in the Northern
 * Mariana Islands).
 */
const pad = ([x0, y0, x1, y1], d) => [x0 - d, y0 - d, x1 + d, y1 + d];
export const REGION_WINDOWS = {
  ak: [TX - 0.425 * K, TY + 0.120 * K, TX - 0.214 * K, TY + 0.234 * K],
  hi: [TX - 0.214 * K, TY + 0.166 * K, TX - 0.115 * K, TY + 0.234 * K],
  prvi: INSET_FRAMES.find((f) => f.id === 'prvi').box,
  gump: pad(BOXES.gump, 1),
  as: pad(BOXES.as, 1),
};

function fitted(projection, box, [west, south, east, north]) {
  return projection.fitExtent([[box[0], box[1]], [box[2], box[3]]], {
    type: 'MultiPoint',
    coordinates: [[west, south], [east, north]],
  });
}

let cached;

/** The per-region projections, built once. */
export function buildProjections() {
  if (cached) return cached;
  const projections = {
    l48: geoConicEqualArea()
      .parallels([29.5, 45.5])
      .rotate([96, 0])
      .center([-0.6, 38.7])
      .scale(K)
      .translate([TX, TY]),
    ak: geoConicEqualArea()
      .rotate([154, 0])
      .center([-2, 58.5])
      .parallels([55, 65])
      .scale(0.35 * K)
      .translate([TX - 0.307 * K, TY + 0.201 * K]),
    hi: geoConicEqualArea()
      .rotate([157, 0])
      .center([-3, 19.9])
      .parallels([8, 18])
      .scale(K)
      .translate([TX - 0.205 * K, TY + 0.212 * K]),
    prvi: fitted(geoMercator().rotate([66, 0]), BOXES.prvi, INSET_EXTENTS.prvi),
    gump: fitted(geoMercator().rotate([-145.5, 0]), BOXES.gump, INSET_EXTENTS.gump),
    as: fitted(geoMercator().rotate([170, 0]), BOXES.as, INSET_EXTENTS.as),
  };
  cached = { projections, region };
  return cached;
}

/**
 * Project a longitude/latitude for a branch in the given state.
 * Freely associated states snap to their reporting-area circle.
 * @returns {[number, number] | null}
 */
export function projectPoint(stateFips, countyFips, lon, lat) {
  const st = String(stateFips).padStart(2, '0');
  if (FAS_STATES[Number(st)]) {
    const area = FAS_AREAS.find((a) => a.fips === countyFips) ||
      FAS_AREAS.find((a) => a.st === st);
    return area ? [area.x, area.y] : null;
  }
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  const { projections } = buildProjections();
  const p = projections[region(st)]([lon, lat]);
  return p && Number.isFinite(p[0]) ? p : null;
}

export { region as regionForState };
