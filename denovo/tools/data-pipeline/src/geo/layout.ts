/**
 * Composite map layout: the contiguous states in one Albers frame, with every other area drawn in
 * its own inset frame on the same canvas (02_data_pipeline.md §2.1). Projection is applied point
 * by point, so a border shared by two counties projects to identical coordinates on both sides.
 */
import { geoConicEqualArea, geoMercator, type GeoProjection } from 'd3-geo';
import type { FrameConfig, GeographyConfig } from './config';

export type LonLat = readonly [number, number];
export type XY = [number, number];
export type Ring = LonLat[];
/** A polygon is an exterior ring followed by any holes. */
export type PolygonRings = Ring[];

export interface RawCounty {
  fips: string;
  state: string;
  polygons: PolygonRings[];
}

export interface Frame {
  id: string;
  label: string;
  box: readonly [number, number, number, number];
  project(point: LonLat): XY;
  invert(point: XY): [number, number];
  /** False for polygon parts lying wholly outside the frame's fit bounds (they are not drawn). */
  keeps(polygon: PolygonRings): boolean;
}

export interface Layout {
  canvas: { width: number; height: number };
  frames: Frame[];
  frameFor(county: Pick<RawCounty, 'fips' | 'state'>): Frame;
}

function baseProjection(config: FrameConfig['projection']): GeoProjection {
  const projection = config.type === 'mercator' ? geoMercator() : geoConicEqualArea();
  projection.rotate([config.rotate[0], config.rotate[1]]);
  if (config.type === 'conicEqualArea') {
    if (!config.parallels) throw new Error('conicEqualArea projection needs parallels');
    (projection as ReturnType<typeof geoConicEqualArea>).parallels([config.parallels[0], config.parallels[1]]);
  }
  // Fit on unclipped points: scale 1, no translation, then solve scale and offset from the extent.
  return projection.scale(1).translate([0, 0]);
}

function withinBounds(polygon: PolygonRings, bounds: readonly [number, number, number, number]): boolean {
  const [west, south, east, north] = bounds;
  const exterior = polygon[0] ?? [];
  return exterior.some(([lon, lat]) => lon >= west && lon <= east && lat >= south && lat <= north);
}

function buildFrame(config: FrameConfig, counties: readonly RawCounty[]): Frame {
  const projection = baseProjection(config.projection);
  const bounds = config.fitBounds;
  const keeps = (polygon: PolygonRings) => (bounds ? withinBounds(polygon, bounds) : true);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const extend = (point: LonLat) => {
    const projected = projection([point[0], point[1]]);
    if (!projected) throw new Error(`Frame ${config.id}: cannot project ${point.join(',')}`);
    minX = Math.min(minX, projected[0]);
    maxX = Math.max(maxX, projected[0]);
    minY = Math.min(minY, projected[1]);
    maxY = Math.max(maxY, projected[1]);
  };
  if (bounds) {
    const [west, south, east, north] = bounds;
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const lon = west + ((east - west) * i) / steps;
      const lat = south + ((north - south) * i) / steps;
      extend([lon, south]);
      extend([lon, north]);
      extend([west, lat]);
      extend([east, lat]);
    }
  } else {
    for (const county of counties) for (const polygon of county.polygons) for (const point of polygon[0] ?? []) extend(point);
  }
  if (!Number.isFinite(minX)) throw new Error(`Frame ${config.id}: no geometry to fit`);

  const [x0, y0, x1, y1] = config.box;
  const scale = Math.min((x1 - x0) / (maxX - minX || 1), (y1 - y0) / (maxY - minY || 1));
  const offsetX = x0 + (x1 - x0 - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetY = y0 + (y1 - y0 - (maxY - minY) * scale) / 2 - minY * scale;
  projection.scale(scale).translate([offsetX, offsetY]);

  return {
    id: config.id,
    label: config.label,
    box: config.box,
    keeps,
    project(point) {
      const projected = projection([point[0], point[1]]);
      if (!projected) throw new Error(`Frame ${config.id}: cannot project ${point.join(',')}`);
      return [projected[0], projected[1]];
    },
    invert(point) {
      const inverted = projection.invert?.(point);
      if (!inverted) throw new Error(`Frame ${config.id}: cannot invert ${point.join(',')}`);
      return [inverted[0], inverted[1]];
    },
  };
}

export function buildLayout(config: GeographyConfig, counties: readonly RawCounty[]): Layout {
  const byGeoid = new Map<string, string>();
  const byState = new Map<string, string>();
  let defaultFrame: string | undefined;
  for (const frame of config.frames) {
    for (const geoid of frame.geoids ?? []) byGeoid.set(geoid, frame.id);
    for (const state of frame.states ?? []) byState.set(state, frame.id);
    if (!frame.geoids && !frame.states) {
      if (defaultFrame) throw new Error('Only one frame may omit both states and geoids');
      defaultFrame = frame.id;
    }
  }
  if (!defaultFrame) throw new Error('One frame must omit states and geoids to take the remaining counties');
  const fallback = defaultFrame;
  const frameIdFor = (county: Pick<RawCounty, 'fips' | 'state'>) =>
    byGeoid.get(county.fips) ?? byState.get(county.state) ?? fallback;

  const members = new Map<string, RawCounty[]>();
  for (const county of counties) {
    const id = frameIdFor(county);
    const list = members.get(id);
    if (list) list.push(county);
    else members.set(id, [county]);
  }
  const frames = config.frames.map((frame) => buildFrame(frame, members.get(frame.id) ?? []));
  const frameById = new Map(frames.map((frame) => [frame.id, frame]));

  return {
    canvas: config.canvas,
    frames,
    frameFor(county) {
      const frame = frameById.get(frameIdFor(county));
      if (!frame) throw new Error(`No frame for county ${county.fips}`);
      return frame;
    },
  };
}

function ringContains(ring: readonly XY[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/**
 * Boxes of every inset must be disjoint from each other and from the main frame's land: no
 * main-frame vertex inside a box, and no box corner or center inside a main-frame polygon.
 * `mainFrameRings` are the exterior rings of the main frame's polygons.
 */
export function findFrameCollisions(
  layout: Layout,
  mainFrameId: string,
  mainFrameRings: readonly (readonly XY[])[],
  margin = 2,
): string[] {
  const problems: string[] = [];
  const insets = layout.frames.filter((frame) => frame.id !== mainFrameId);
  for (const frame of layout.frames) {
    const [x0, y0, x1, y1] = frame.box;
    if (x0 < 0 || y0 < 0 || x1 > layout.canvas.width || y1 > layout.canvas.height) {
      problems.push(`Frame ${frame.id} extends outside the canvas`);
    }
  }
  for (let i = 0; i < insets.length; i += 1) {
    for (let j = i + 1; j < insets.length; j += 1) {
      const a = insets[i];
      const b = insets[j];
      if (!a || !b) continue;
      if (a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]) {
        problems.push(`Frames ${a.id} and ${b.id} overlap`);
      }
    }
  }
  const hits = new Map<string, number>();
  const inland = new Set<string>();
  for (const ring of mainFrameRings) {
    for (const [x, y] of ring) {
      for (const frame of insets) {
        const [x0, y0, x1, y1] = frame.box;
        if (x > x0 - margin && x < x1 + margin && y > y0 - margin && y < y1 + margin) {
          hits.set(frame.id, (hits.get(frame.id) ?? 0) + 1);
        }
      }
    }
    for (const frame of insets) {
      if (inland.has(frame.id)) continue;
      const [x0, y0, x1, y1] = frame.box;
      const probes: XY[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [(x0 + x1) / 2, (y0 + y1) / 2]];
      if (probes.some(([x, y]) => ringContains(ring, x, y))) inland.add(frame.id);
    }
  }
  for (const [id, count] of hits) problems.push(`Frame ${id} covers ${count} vertices of the ${mainFrameId} frame`);
  for (const frame of insets) {
    if (inland.has(frame.id) && !hits.has(frame.id)) problems.push(`Frame ${frame.id} lies inside land of the ${mainFrameId} frame`);
  }
  return problems;
}
