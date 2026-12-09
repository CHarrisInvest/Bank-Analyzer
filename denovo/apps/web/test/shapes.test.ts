import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { loadGameData, type Fetcher } from '../src/data/assets';
import { classOf, quantileBreaks, rampSteps, shapesOf } from '../src/data/shapes';
import { buildFixtureData, buildMarketFixtureData, FIXTURE_VERSION, stripTopology, type FixtureFile } from './fixture-data';

const fetcherOf = (files: Map<string, FixtureFile>): Fetcher => async (path) => {
  const file = files.get(path);
  if (!file) return new Response('<!doctype html><title>Not found</title>', { status: 404, headers: { 'content-type': 'text/html' } });
  return new Response(file.body.slice().buffer, { headers: { 'content-type': file.contentType } });
};

describe('county shapes', () => {
  it('turns a topology of counties into rings on the canvas, one or more to a county', () => {
    const shapes = shapesOf(stripTopology(3, { width: 100, height: 100 }), { width: 100, height: 100 });
    expect(shapes).toMatchObject({ width: 100, height: 100, counties: 3 });
    expect(shapes.shapes.map((shape) => shape.county)).toEqual([0, 1, 2]);
    // The middle strip: a closed ring of five points, a third of the width inside the margins.
    const ring = shapes.shapes[1]?.polygon[0] ?? [];
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    expect(ring[0]?.[0]).toBeCloseTo(10 + 80 / 3, 9);
    expect(ring[1]?.[0]).toBeCloseTo(10 + 160 / 3, 9);
    // A county in two pieces keeps both; an empty geometry gives none.
    const islands = {
      type: 'Topology',
      objects: { counties: { type: 'GeometryCollection', geometries: [{ type: 'MultiPolygon', arcs: [[[0]], [[1]]], id: 7 }, { type: 'Polygon', arcs: [], id: 8 }] } },
      arcs: [
        [[0, 0], [1, 0], [1, 1], [0, 0]],
        [[5, 5], [6, 5], [6, 6], [5, 5]],
      ],
    };
    const pieces = shapesOf(islands, { width: 10, height: 10 });
    expect(pieces.shapes.map((shape) => shape.county)).toEqual([7, 7]);
    expect(pieces.counties).toBe(1);
  });

  it('refuses a file that is not a topology of counties, or a shape with no county', () => {
    expect(() => shapesOf({ type: 'FeatureCollection', features: [] }, { width: 1, height: 1 })).toThrow(/not a topology of counties/);
    expect(() => shapesOf(null, { width: 1, height: 1 })).toThrow(/not a topology of counties/);
    const unnamed = { type: 'Topology', objects: { counties: { type: 'GeometryCollection', geometries: [{ type: 'Polygon', arcs: [[0]] }] } }, arcs: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
    expect(() => shapesOf(unnamed, { width: 1, height: 1 })).toThrow(/no county position/);
  });

  it('is read with the data the first time the map asks, and says so when a data set has none', async () => {
    const data = await loadGameData(fetcherOf(buildMarketFixtureData()));
    const shapes = await data.countyShapes();
    expect(shapes.counties).toBe(3);
    expect(await data.countyShapes()).toBe(shapes);
    const files = buildFixtureData();
    files.delete(`${FIXTURE_VERSION}/geo/counties.topo.json`);
    const manifestPath = `${FIXTURE_VERSION}/manifest.json`;
    const manifest = JSON.parse(new TextDecoder().decode(files.get(manifestPath)?.body)) as { assets: { path: string }[] };
    files.set(manifestPath, { body: new TextEncoder().encode(JSON.stringify({ ...manifest, assets: manifest.assets.filter((asset) => asset.path !== 'geo/counties.topo.json') })), contentType: 'application/json' });
    const without = await loadGameData(fetcherOf(files));
    await expect(without.countyShapes()).rejects.toMatchObject({ reason: 'missing' });
    // A file that is there and is not shapes is named as the one at fault.
    const broken = buildFixtureData();
    broken.set(`${FIXTURE_VERSION}/geo/counties.topo.json`, { body: new TextEncoder().encode('{"type":"Nothing"}'), contentType: 'application/json' });
    await expect((await loadGameData(fetcherOf(broken))).countyShapes()).rejects.toMatchObject({ path: `${FIXTURE_VERSION}/geo/counties.topo.json`, reason: 'invalid' });
  });
});

describe('shading counties by a figure', () => {
  it('puts about as many counties in each group, however far apart their figures are', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 1000, 1_000_000];
    const breaks = quantileBreaks(values, 5);
    expect(breaks).toEqual([2, 4, 6, 8, 1_000_000]);
    expect(values.map((value) => classOf(value, breaks))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    // Counties with no figure are in no group, and are left out of the grouping.
    expect(quantileBreaks([null, 5, null, 9], 2)).toEqual([5, 9]);
    expect(classOf(null, breaks)).toBe(-1);
    expect(classOf(Number.NaN, breaks)).toBe(-1);
    expect(quantileBreaks([null, null], 5)).toEqual([]);
    expect(classOf(3, [])).toBe(-1);
  });

  it('uses fewer groups when many counties share a figure, and never an empty one', () => {
    const breaks = quantileBreaks([0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.3, 0.4], 5);
    expect(breaks).toEqual([0, 0.2, 0.4]);
    expect(classOf(0, breaks)).toBe(0);
    expect(classOf(0.4, breaks)).toBe(2);
    // A figure above every bound (the data moved since the bounds were set) is in the top group.
    expect(classOf(5, breaks)).toBe(2);
    // A zero below zero is a zero: the top bound is the largest figure, +0.
    expect(Object.is(quantileBreaks([-0, 0], 2).at(-1), 0)).toBe(true);
    expect(Object.is(quantileBreaks([0, -0], 2).at(-1), 0)).toBe(true);
    fc.assert(
      fc.property(fc.array(fc.double({ min: -1e6, max: 1e12, noNaN: true }), { minLength: 1, maxLength: 200 }), fc.integer({ min: 1, max: 9 }), (values, classes) => {
        const bounds = quantileBreaks(values, classes);
        expect(bounds.length).toBeGreaterThan(0);
        expect(bounds.length).toBeLessThanOrEqual(classes);
        // Bounds rise, the last is the largest figure, and every group has a county.
        bounds.forEach((bound, k) => expect(k === 0 || bound > (bounds[k - 1] as number)).toBe(true));
        // The same figure: zeros are one (their sign has its own test above).
        expect(bounds.at(-1) === Math.max(...values)).toBe(true);
        const used = new Set(values.map((value) => classOf(value, bounds)));
        expect(used.size).toBe(bounds.length);
        // A larger figure is never in a lower group.
        const sorted = [...values].sort((a, b) => a - b).map((value) => classOf(value, bounds));
        sorted.forEach((group, i) => expect(i === 0 || group >= (sorted[i - 1] as number)).toBe(true));
      }),
    );
  });

  it('spreads the groups over the ramp, least on its first step and most on its last', () => {
    expect(rampSteps(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rampSteps(3, 7)).toEqual([0, 3, 6]);
    expect(rampSteps(2, 7)).toEqual([0, 6]);
    expect(rampSteps(1, 7)).toEqual([6]);
    expect(rampSteps(0, 7)).toEqual([]);
  });
});
