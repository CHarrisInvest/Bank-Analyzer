/**
 * County shapes for the map (05_markets_and_geography.md §7): the pipeline's
 * `geo/counties.topo.json`, already projected onto the map's canvas, turned into plain rings.
 */
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

/** One piece of a county: an outer ring and any holes, each a closed list of canvas points. */
export interface CountyShape {
  readonly county: number;
  readonly polygon: number[][][];
}

export interface CountyShapes {
  /** The canvas the points are on. */
  readonly width: number;
  readonly height: number;
  readonly shapes: readonly CountyShape[];
  /** Counties with at least one piece. */
  readonly counties: number;
}

/** The pieces of every county in a topology whose `counties` geometries carry the county's position as their id. */
export function shapesOf(raw: unknown, canvas: { readonly width: number; readonly height: number }): CountyShapes {
  const topology = raw as Topology<{ counties: GeometryCollection }>;
  if (!topology || topology.type !== 'Topology' || topology.objects?.counties?.type !== 'GeometryCollection') throw new Error('the county shapes are not a topology of counties');
  const shapes: CountyShape[] = [];
  const seen = new Set<number>();
  for (const county of feature(topology, topology.objects.counties).features) {
    const id = Number(county.id);
    if (!Number.isInteger(id) || id < 0) throw new Error('a county shape has no county position');
    const geometry = county.geometry;
    const pieces = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
    for (const polygon of pieces) {
      if (polygon.length === 0 || (polygon[0]?.length ?? 0) < 4) continue;
      shapes.push({ county: id, polygon });
      seen.add(id);
    }
  }
  return { width: canvas.width, height: canvas.height, shapes, counties: seen.size };
}

/**
 * Upper bounds of `classes` groups holding about as many of the values each: counties differ by
 * orders of magnitude, so equal steps would put nearly all of them in the lowest. Fewer bounds
 * come back when the values repeat. A value belongs to the first group whose bound it does not
 * exceed.
 */
export function quantileBreaks(values: readonly (number | null)[], classes: number): number[] {
  // A zero below zero is a zero: else the top bound could be -0 where the largest figure is 0.
  const sorted = values.filter((value): value is number => value !== null && Number.isFinite(value)).map((value) => (value === 0 ? 0 : value)).sort((a, b) => a - b);
  if (sorted.length === 0 || classes < 1) return [];
  const breaks: number[] = [];
  for (let k = 1; k <= classes; k++) {
    const bound = sorted[Math.min(sorted.length - 1, Math.ceil((k * sorted.length) / classes) - 1)] as number;
    if (breaks.length === 0 || bound > (breaks[breaks.length - 1] as number)) breaks.push(bound);
  }
  return breaks;
}

/** The group a value falls in, 0 for the lowest; -1 for no value. */
export function classOf(value: number | null, breaks: readonly number[]): number {
  if (value === null || !Number.isFinite(value) || breaks.length === 0) return -1;
  for (let k = 0; k < breaks.length; k++) if (value <= (breaks[k] as number)) return k;
  return breaks.length - 1;
}

/** Spreads `count` groups over a ramp of `steps` colors, lowest group on the first step and highest on the last. */
export function rampSteps(count: number, steps: number): number[] {
  if (count <= 1) return count === 1 ? [steps - 1] : [];
  return Array.from({ length: count }, (_, k) => Math.round((k * (steps - 1)) / (count - 1)));
}
