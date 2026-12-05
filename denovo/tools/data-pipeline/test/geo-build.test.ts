import { describe, expect, it } from 'vitest';
import { buildGeography } from '../src/geo/build';
import { geographyConfigSchema, type GeographyConfig } from '../src/geo/config';
import type { ShapeCounty } from '../src/geo/counties';
import type { DelineationRow } from '../src/geo/delineation';
import { buildLayout, findFrameCollisions, type LonLat } from '../src/geo/layout';
import { adjacency, buildLod, buildTopology, circleParts, countyAreas, projectCounties } from '../src/geo/topology';

const rect = (west: number, south: number, east: number, north: number): LonLat[][] => [
  [
    [west, south],
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ],
];

const county = (fips: string, polygons: LonLat[][][], extra: Partial<ShapeCounty> = {}): ShapeCounty => ({
  fips,
  state: fips.slice(0, 2),
  name: `County ${fips}`,
  stateAbbr: 'AA',
  stateName: `State ${fips.slice(0, 2)}`,
  landSqMi: 100,
  polygons,
  ...extra,
});

// Two mainland counties sharing a border, a mainland county with a far-off islet, and an island territory.
const COUNTIES: ShapeCounty[] = [
  county('01001', [rect(-100, 40, -99, 41)]),
  county('01003', [rect(-99, 40, -98, 41)]),
  county('02001', [rect(-98, 40, -97, 41), rect(-97.5, 39.5, -97.49, 39.51)]),
  county('15001', [rect(-156, 19, -155, 20), rect(-170, 25, -169.9, 25.1)], { stateAbbr: 'HI' }),
  county('72001', [rect(-66.5, 18, -66, 18.4)], { stateAbbr: 'PR' }),
];

const CONFIG: GeographyConfig = geographyConfigSchema.parse({
  schemaVersion: 1,
  expectedShapefileCounties: 5,
  mainFrame: 'main',
  canvas: { width: 300, height: 140 },
  frames: [
    { id: 'main', label: 'Main', box: [10, 10, 290, 90], projection: { type: 'conicEqualArea', rotate: [98.5, 0], parallels: [39, 42] } },
    { id: 'hi', label: 'Islands', states: ['15'], box: [10, 100, 50, 130], fitBounds: [-157, 18, -154, 21], projection: { type: 'mercator', rotate: [155.5, 0] } },
    { id: 'pr', label: 'Territory', geoids: ['72001'], box: [60, 100, 100, 130], projection: { type: 'mercator', rotate: [66, 0] } },
  ],
  pointMarketFrame: { id: 'points', label: 'Point markets', box: [110, 100, 170, 130], radius: 5 },
  pointMarkets: [{ fips: '64002', name: 'Atoll', state: '64', lon: 151.85, lat: 7.45 }],
  freelyAssociatedStates: [{ fips: '64', abbr: 'FM', name: 'Micronesia' }],
  lods: [
    { id: 'desktop', file: 'a.json', minArea: 0, minPartArea: 0, outputQuantization: 100000, maxGzipBytes: 100000 },
    { id: 'mobile', file: 'b.json', minArea: 0, minPartArea: 5, outputQuantization: 10000, maxGzipBytes: 100000 },
  ],
  neighbors: { maxMiles: 150, file: 'neighbors.bin' },
});

const DELINEATION: DelineationRow[] = [
  { fips: '01001', cbsaCode: '10000', cbsaTitle: 'Alpha', type: 'metro', divisionCode: null, divisionTitle: null, csaCode: '100', csaTitle: 'Alpha-Beta', central: true },
  { fips: '01003', cbsaCode: '10000', cbsaTitle: 'Alpha', type: 'metro', divisionCode: null, divisionTitle: null, csaCode: '100', csaTitle: 'Alpha-Beta', central: false },
  { fips: '02001', cbsaCode: '20000', cbsaTitle: 'Beta', type: 'micro', divisionCode: null, divisionTitle: null, csaCode: '100', csaTitle: 'Alpha-Beta', central: true },
];

describe('layout', () => {
  const layout = buildLayout(CONFIG, COUNTIES);

  it('assigns frames by geoid, then state, then the main frame', () => {
    expect(COUNTIES.map((c) => layout.frameFor(c).id)).toEqual(['main', 'main', 'main', 'hi', 'pr']);
  });

  it('fits each frame inside its box and inverts back to lon/lat', () => {
    for (const c of COUNTIES) {
      const frame = layout.frameFor(c);
      const [x0, y0, x1, y1] = frame.box;
      for (const polygon of c.polygons.filter((p) => frame.keeps(p))) {
        for (const point of polygon[0] ?? []) {
          const [x, y] = frame.project(point);
          expect(x).toBeGreaterThanOrEqual(x0 - 1e-6);
          expect(x).toBeLessThanOrEqual(x1 + 1e-6);
          expect(y).toBeGreaterThanOrEqual(y0 - 1e-6);
          expect(y).toBeLessThanOrEqual(y1 + 1e-6);
          const [lon, lat] = frame.invert([x, y]);
          expect(lon).toBeCloseTo(point[0], 6);
          expect(lat).toBeCloseTo(point[1], 6);
        }
      }
    }
  });

  it('drops only the parts outside a frame fit bounds', () => {
    const { parts, droppedParts } = projectCounties(COUNTIES, layout);
    expect(droppedParts).toBe(1);
    expect(parts.map((p) => p.length)).toEqual([1, 1, 2, 1, 1]);
  });

  it('reports insets that overlap each other or cover the main frame', () => {
    const land = (x0: number, y0: number, x1: number, y1: number): [number, number][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]];
    expect(findFrameCollisions(layout, 'main', [land(100, 20, 200, 80)])).toEqual([]);
    expect(findFrameCollisions(layout, 'main', [land(5, 20, 20, 110)])).toEqual(['Frame hi covers 1 vertices of the main frame']);
    // An inset wholly inside one large polygon touches none of its vertices but is still on land.
    expect(findFrameCollisions(layout, 'main', [land(0, 0, 300, 140)])).toContain('Frame pr lies inside land of the main frame');
    const overlapping = geographyConfigSchema.parse({
      ...CONFIG,
      frames: CONFIG.frames.map((f) => (f.id === 'pr' ? { ...f, box: [40, 100, 100, 130] } : f)),
    });
    expect(findFrameCollisions(buildLayout(overlapping, COUNTIES), 'main', [])).toEqual(['Frames hi and pr overlap']);
  });
});

describe('topology', () => {
  const layout = buildLayout(CONFIG, COUNTIES);
  const { parts } = projectCounties(COUNTIES, layout);
  const topology = buildTopology(parts);

  it('finds counties that share a border and none for islands', () => {
    expect(adjacency(topology)).toEqual([[1], [0, 2], [1], [], []]);
  });

  it('drops small island parts at a coarse level of detail but never a whole county', () => {
    const fine = buildLod(topology, { minArea: 0, minPartArea: 0, outputQuantization: 100000 });
    const coarse = buildLod(topology, { minArea: 0, minPartArea: 5, outputQuantization: 10000 });
    const polygons = (t: typeof fine, i: number) => {
      const g = t.objects.counties.geometries[i];
      return g?.type === 'MultiPolygon' ? g.arcs.length : 0;
    };
    expect(polygons(fine, 2)).toBe(2);
    expect(polygons(coarse, 2)).toBe(1);
    expect(countyAreas(coarse).every((area) => area > 0)).toBe(true);
    // The territory county is far smaller than the threshold but is its county's largest part.
    expect(polygons(coarse, 4)).toBe(1);
  });

  it('draws point markets as closed regular polygons', () => {
    const ring = circleParts([10, 10], 5, 12)[0]?.[0] ?? [];
    expect(ring).toHaveLength(13);
    expect(ring[0]).toEqual(ring[12]);
    for (const [x, y] of ring) expect(Math.hypot(x - 10, y - 10)).toBeCloseTo(5, 9);
  });
});

describe('buildGeography', () => {
  const assets = buildGeography({ counties: COUNTIES, delineation: DELINEATION }, CONFIG);
  const byFips = new Map(assets.geoIndex.counties.map((c) => [c.fips, c]));

  it('indexes markets by FIPS with the point market included', () => {
    expect(assets.geoIndex.counties.map((c) => c.fips)).toEqual(['01001', '01003', '02001', '15001', '64002', '72001']);
    expect(assets.geoIndex.counties.map((c) => c.idx)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(byFips.get('64002')).toMatchObject({ pointMarket: true, frame: 'points', lon: 151.85, lat: 7.45, landSqMi: null, adjacent: [] });
  });

  it('places centroids at the middle of each county', () => {
    const c = byFips.get('01003');
    expect(c?.lon).toBeCloseTo(-98.5, 1);
    expect(c?.lat).toBeCloseTo(40.5, 1);
    // The islet does not pull the centroid of 02001 away from its main part.
    expect(byFips.get('02001')?.lat).toBeCloseTo(40.5, 1);
  });

  it('records borders and distance neighbors', () => {
    expect(byFips.get('01003')?.adjacent).toEqual([0, 2]);
    expect(assets.geoIndex.neighbors.pairs).toBe(3);
    expect(assets.summary.isolated.map((c) => c.fips)).toEqual(['15001', '64002', '72001']);
  });

  it('builds states, CBSAs and CSAs with county indices', () => {
    expect(assets.states.states.map((s) => [s.fips, s.freelyAssociated, s.counties])).toEqual([
      ['01', false, [0, 1]],
      ['02', false, [2]],
      ['15', false, [3]],
      ['64', true, [4]],
      ['72', false, [5]],
    ]);
    expect(assets.msas.cbsas).toMatchObject([
      { code: '10000', type: 'metro', csa: 0, counties: [0, 1], centralCounties: [0] },
      { code: '20000', type: 'micro', csa: 0, counties: [2], centralCounties: [2] },
    ]);
    expect(assets.msas.csas).toEqual([{ idx: 0, code: '100', title: 'Alpha-Beta', cbsas: [0, 1] }]);
    expect(assets.geoIndex.counties.map((c) => c.cbsa)).toEqual([0, 0, 1, null, null, null]);
  });

  it('fails on a wrong county count, an unknown delineation county, or an inset over the mainland', () => {
    expect(() => buildGeography({ counties: COUNTIES.slice(1), delineation: [] }, CONFIG)).toThrow(/expected 5/);
    const stray = [{ ...DELINEATION[0], fips: '99999' } as DelineationRow];
    expect(() => buildGeography({ counties: COUNTIES, delineation: stray }, CONFIG)).toThrow(/99999/);
    const colliding = geographyConfigSchema.parse({
      ...CONFIG,
      frames: CONFIG.frames.map((f) => (f.id === 'pr' ? { ...f, box: [100, 30, 140, 60] } : f)),
    });
    expect(() => buildGeography({ counties: COUNTIES, delineation: [] }, colliding)).toThrow(/Map frames collide/);
  });

  it('is deterministic', () => {
    const again = buildGeography({ counties: COUNTIES, delineation: DELINEATION }, CONFIG);
    expect(JSON.stringify(again.geoIndex)).toBe(JSON.stringify(assets.geoIndex));
    expect(JSON.stringify(again.lods)).toBe(JSON.stringify(assets.lods));
    expect([...again.neighbors]).toEqual([...assets.neighbors]);
  });
});
